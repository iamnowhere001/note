import { expect, test, type Page } from '@playwright/test';
import { SEND_KEY, sendNote, trackErrors, waitReady } from './helpers.ts';

const COMPOSER = '[aria-label="笔记内容"][contenteditable]';
const EDITOR = '[aria-label="编辑笔记"][contenteditable]';
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lV3oWQAAAABJRU5ErkJggg==',
  'base64',
);

/** 读取 CSS Custom Highlight API 里编辑器 #标签 当前着色的文本片段 */
async function tagHighlights(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const api = CSS as unknown as { highlights?: Map<string, Iterable<Range>> };
    const h = api.highlights?.get('rich-tag');
    return h ? [...h].map((r) => r.toString()) : [];
  });
}

test.describe('富文本编辑与 @memo 提及', () => {
  test('选中文字浮出工具条：加粗、下划线、删除线随笔记落库并在刷新后保留', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('普通重点普通');

    // 光标在末尾：向左移 2 格后 Shift+← 选中「重点」
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');

    const floatBar = page.locator('.rich-float-toolbar');
    await expect(floatBar).toBeVisible();
    await floatBar.getByRole('button', { name: '加粗' }).click();
    await expect(composer.locator('b, strong')).toContainText('重点');

    // 重新选中同一段文字（先把光标收到选区末尾）→ 下划线
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(floatBar).toBeVisible();
    await floatBar.getByRole('button', { name: '下划线' }).click();
    await expect(composer.locator('u')).toContainText('重点');

    await composer.press(SEND_KEY);
    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body strong')).toContainText('重点');
    await expect(item.locator('.memo-body u')).toContainText('重点');
    await expect(item).not.toContainText('**');

    await page.waitForTimeout(300);
    await page.reload();
    await page.locator(COMPOSER).waitFor({ state: 'visible', timeout: 20_000 });
    await expect(page.locator('.memo-item').first().locator('.memo-body strong')).toContainText('重点');
    expect(errors).toEqual([]);
  });

  test('底部工具栏：有序列表与无序列表逐行输入并正确渲染', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.getByRole('button', { name: '有序列表' }).click();
    await page.keyboard.type('第一条');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第二条');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('- 甲');
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body ol li')).toHaveCount(2);
    await expect(item.locator('.memo-body ol li').nth(1)).toContainText('第二条');
    await expect(item.locator('.memo-body ul li')).toHaveCount(1);
    await expect(item.locator('.memo-body ul li')).toContainText('甲');
    expect(errors).toEqual([]);
  });

  test('@memo 提及：输入 @ 选择已有笔记 → 插入胶囊 → 发送后点击跳转', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '这是被引用的旧笔记，关于 睡眠 的记录');
    await page.waitForTimeout(200);

    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('参见 @');
    const listbox = page.getByRole('listbox', { name: '提及一条笔记' });
    await expect(listbox).toBeVisible();
    await expect(listbox).toContainText('这是被引用的旧笔记');
    await listbox.getByRole('option').first().click();
    await expect(composer.locator('.rich-mention')).toContainText('这是被引用的旧笔记');
    await page.keyboard.type(' 补充一句');
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.rich-mention')).toBeVisible();
    await expect(item).toContainText('补充一句');
    const mentionId = await item.locator('.rich-mention').getAttribute('data-mention-id');
    expect(mentionId).toBeTruthy();
    await item.locator('.rich-mention').click();
    await expect.poll(() => page.evaluate(() => location.hash)).toContain(`#/note/${mentionId}`);
    expect(errors).toEqual([]);
  });

  test('@memo 按关键词过滤，#标签 补全在富文本编辑器内仍可用', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '读书笔记：笔记写作法 #读书 ');
    await sendNote(page, '今天去东湖骑车 #生活 ');
    await page.waitForTimeout(200);

    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('@东湖');
    const mentionList = page.getByRole('listbox', { name: '提及一条笔记' });
    await expect(mentionList).toBeVisible();
    await expect(mentionList).toContainText('东湖');
    await expect(mentionList).not.toContainText('笔记写作法');
    await page.keyboard.press('Escape');

    await composer.fill('整理 #读');
    const tagList = page.getByRole('listbox', { name: '标签补全' });
    await expect(tagList).toBeVisible();
    await tagList.getByRole('option').first().click();
    await composer.press(SEND_KEY);
    await expect(page.locator('.memo-item').first().locator('.memo-tags')).toContainText('#读书');
    expect(errors).toEqual([]);
  });

  test('笔记编辑：富文本原样回填，可继续加粗并保存', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      try {
        localStorage.setItem('note.draft.main', '**已有加粗** 普通文字 ');
      } catch {
        /* ignore */
      }
    });
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await expect(composer.locator('strong')).toContainText('已有加粗');
    await composer.click();
    await composer.press(SEND_KEY);
    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body strong')).toContainText('已有加粗');

    await item.locator('.memo-body').dblclick();
    const editor = page.locator('[aria-label="编辑笔记"][contenteditable]');
    await expect(editor).toBeVisible();
    await expect(editor.locator('strong')).toContainText('已有加粗');

    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' 新增 **字面星号**');
    await editor.press(SEND_KEY);
    await expect(item.locator('.memo-body')).toContainText('**字面星号**');
    await expect(item.locator('.memo-body strong')).toContainText('已有加粗');
    expect(errors).toEqual([]);
  });

  test('Enter 换行、⌘B 加粗快捷键与 Aa 格式面板', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    // Aa 面板：点击底部「格式」展开常驻格式栏
    await page.getByRole('button', { name: '格式', exact: true }).click();
    await expect(page.locator('.composer-format-bar')).toBeVisible();
    await composer.click();
    await page.keyboard.type('第一行');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第二行重点');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    const boldKey = process.platform === 'darwin' ? 'Meta+b' : 'Control+b';
    await page.keyboard.press(boldKey);
    await expect(composer.locator('b, strong')).toContainText('重点');
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body strong')).toContainText('重点');
    await expect(item.locator('.memo-body')).toContainText('第一行');
    await expect(item.locator('.memo-body')).toContainText('第二行重点');
    await expect(item.locator('.memo-body br')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('编辑器内 #标签 实时着色：输入台与笔记编辑态都走 CSS Highlight，发送清空后释放', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.fill('读书 #读书/认知 与 #生活 ');
    await expect.poll(() => tagHighlights(page)).toEqual(['#读书/认知', '#生活']);
    await composer.press('Escape');
    await composer.press(SEND_KEY);
    await expect(page.locator('.memo-item').first().locator('.memo-tags')).toContainText('#读书/认知');
    await expect.poll(() => tagHighlights(page)).toEqual([]);

    const item = page.locator('.memo-item').first();
    await item.locator('.memo-body').dblclick();
    await expect(page.locator(EDITOR)).toBeVisible();
    await expect.poll(() => tagHighlights(page)).toEqual(['#读书/认知', '#生活']);
    await page.locator(EDITOR).press('Escape');
    await expect.poll(() => tagHighlights(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('多行编辑器：换行后行首的 #666 与上一行标签分别着色（编辑态回填同样成立）', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('#清晰思考/概率');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
    await page.keyboard.type('#666 正文');
    await page.keyboard.press('Escape');
    await expect.poll(() => tagHighlights(page)).toEqual(['#清晰思考/概率', '#666']);
    await composer.press(SEND_KEY);
    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-tags')).toContainText('#666');
    await item.locator('.memo-body').dblclick();
    const editor = page.locator(EDITOR);
    await expect(editor).toBeVisible();
    await expect.poll(() => tagHighlights(page)).toEqual(['#清晰思考/概率', '#666']);
    await editor.press('Escape');
    await expect.poll(() => tagHighlights(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('--- 分割线：Aa 面板插入 → 正文渲染分隔线 → 编辑态字面往返', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('第一段');
    await page.getByRole('button', { name: '格式', exact: true }).click();
    await expect(page.locator('.composer-format-bar')).toBeVisible();
    await page.locator('.composer-format-bar').getByRole('button', { name: '分割线' }).click();
    await page.keyboard.type('第二段');
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body .rich-divider')).toHaveCount(1);
    await expect(item.locator('.memo-body')).not.toContainText('---');
    await expect(item.locator('.memo-body')).toContainText('第一段');
    await expect(item.locator('.memo-body')).toContainText('第二段');

    await item.locator('.memo-body').dblclick();
    const editor = page.locator(EDITOR);
    await expect(editor.locator('[data-divider]')).toHaveText('---');
    await editor.press('End');
    await page.keyboard.type('补一句');
    await editor.press(SEND_KEY);
    await expect(item.locator('.memo-body .rich-divider')).toHaveCount(1);
    await expect(item.locator('.memo-body')).toContainText('第二段补一句');
    expect(errors).toEqual([]);
  });

  test('笔记编辑态统一工具栏：Aa 格式栏、#标签 补全、@提及 补全且排除当前笔记', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '另一条被引用的笔记 关于 睡眠');
    await sendNote(page, '正在编辑的笔记 #读书 ');
    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body')).toContainText('正在编辑的笔记');
    await item.locator('.memo-body').dblclick();
    const editor = page.locator(EDITOR);
    const bar = item.locator('.memo-edit-bar');
    for (const name of ['# 标签', '图片', '格式', '无序列表', '有序列表', '@ 提及笔记']) {
      await expect(bar.getByRole('button', { name, exact: true })).toBeVisible();
    }
    await bar.getByRole('button', { name: '格式', exact: true }).click();
    await expect(item.locator('.rich-format-bar')).toBeVisible();
    await expect(item.locator('.rich-format-bar').getByRole('button', { name: '分割线' })).toBeVisible();

    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' #读');
    const tagList = page.getByRole('listbox', { name: '标签补全' });
    await expect(tagList).toBeVisible();
    await tagList.getByRole('option', { name: /#读书/ }).click();
    await expect(editor).toContainText('#读书');

    await page.keyboard.type(' @');
    const mentionList = page.getByRole('listbox', { name: '提及一条笔记' });
    await expect(mentionList).toBeVisible();
    await expect(mentionList).toContainText('另一条被引用的笔记');
    await expect(mentionList).not.toContainText('正在编辑的笔记');
    await mentionList.getByRole('option').first().click();
    await expect(editor.locator('.rich-mention')).toContainText('另一条被引用的笔记');
    await editor.press(SEND_KEY);
    await expect(item.locator('.memo-body .rich-mention')).toContainText('另一条被引用的笔记');
    expect(errors).toEqual([]);
  });

  test('笔记编辑态图片：已有缩略图可移除、可新增，保存写回附件，取消不改库', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('带图的笔记');
    await page.locator('.composer input[type="file"]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG_1PX });
    await expect(page.locator('.composer img')).toBeVisible();
    await page.locator('.composer-send').click();
    const item = page.locator('.memo-item').first();
    await expect(item.locator('.attachment-thumb')).toHaveCount(1);

    await item.locator('.memo-body').dblclick();
    const attachments = item.locator('[aria-label="待发送图片"]');
    await expect(attachments.locator('img')).toHaveCount(1);
    await item.locator('input[type="file"]').setInputFiles({ name: 'dot2.png', mimeType: 'image/png', buffer: PNG_1PX });
    await expect(attachments.locator('img')).toHaveCount(2);
    await attachments.getByRole('button', { name: '移除图片' }).first().click();
    await expect(attachments.locator('img')).toHaveCount(1);
    await item.locator('.memo-edit-bar').getByRole('button', { name: '取消' }).click();
    await expect(item.locator('.attachment-thumb')).toHaveCount(1);

    await item.locator('.memo-body').dblclick();
    await expect(item.locator('[aria-label="待发送图片"] img')).toHaveCount(1);
    await item.locator('input[type="file"]').setInputFiles({ name: 'dot3.png', mimeType: 'image/png', buffer: PNG_1PX });
    await expect(item.locator('[aria-label="待发送图片"] img')).toHaveCount(2);
    await page.locator(EDITOR).press(SEND_KEY);
    await expect(item.locator('.attachment-thumb')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('从卡片复制含列表内容粘贴到输入台：保留无序 / 有序列表结构', async ({ page, context }) => {
    const errors = trackErrors(page);
    const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await waitReady(page);
    const composer = page.locator(COMPOSER);

    // 先把带列表的笔记落库（用剪贴板富文本写入，等价于一则真实含列表的卡片）
    await composer.click();
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.setData(
        'text/html',
        '<div><p>几句判断：</p><ul><li>Cloud 会更普及</li><li>Agent 更个人化</li></ul><ol><li>第一条</li><li>第二条</li></ol></div>',
      );
      dt.setData('text/plain', '几句判断：\n• Cloud 会更普及\n• Agent 更个人化\n1. 第一条\n2. 第二条');
      document
        .querySelector('[aria-label="笔记内容"]')
        ?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await expect(composer.locator('ul li')).toHaveCount(2);
    await expect(composer.locator('ol li')).toHaveCount(2);
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body ul li')).toHaveCount(2);
    await expect(item.locator('.memo-body ol li')).toHaveCount(2);

    // 选中下方卡片正文复制，再粘贴回顶部输入台
    await page.evaluate(() => {
      const body = document.querySelector('.memo-item .memo-body');
      if (!body) throw new Error('missing memo body');
      const range = document.createRange();
      range.selectNodeContents(body);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    await page.keyboard.press(`${mod}+c`);
    await expect(composer).toBeVisible();
    await composer.click();
    await page.keyboard.press(`${mod}+v`);

    await expect(composer.locator('ul li')).toHaveCount(2);
    await expect(composer.locator('ol li')).toHaveCount(2);
    await expect(composer.locator('ul li').first()).toContainText('Cloud 会更普及');
    await expect(composer.locator('ol li').nth(1)).toContainText('第二条');

    await composer.press(SEND_KEY);
    const second = page.locator('.memo-item').first();
    await expect(second.locator('.memo-body ul li')).toHaveCount(2);
    await expect(second.locator('.memo-body ol li')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('输入台与编辑态正文共用阅读字体偏好（字体族 / 字号 / 行高一致）', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      localStorage.setItem('note.font.prefs', JSON.stringify({ family: 'serif', size: 17, leading: 'default' }));
    });
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('- 列表项\n1. 有序项');
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await item.locator('.memo-body').dblclick();
    const editor = page.locator(EDITOR);
    await expect(editor).toBeVisible();

    const styles = await page.evaluate(() => {
      const c = document.querySelector('[aria-label="笔记内容"][contenteditable]');
      const e = document.querySelector('[aria-label="编辑笔记"][contenteditable]');
      if (!c || !e) throw new Error('missing rich editors');
      const pick = (el: Element) => {
        const s = getComputedStyle(el);
        return {
          fontFamily: s.fontFamily,
          fontSize: s.fontSize,
          lineHeight: s.lineHeight,
          letterSpacing: s.letterSpacing,
        };
      };
      return { composer: pick(c), editor: pick(e) };
    });

    expect(styles.composer).toEqual(styles.editor);
    expect(styles.composer.fontSize).toBe('17px');
    await expect(editor.locator('ul li')).toHaveCount(1);
    await expect(editor.locator('ol li')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});
