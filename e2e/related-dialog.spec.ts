import { expect, test, type Browser, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { SEND_KEY, sendNote, waitReady } from './helpers.ts';

const A = '#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。';
const B = '#读书 《卡片笔记写作法》的回顾：把新笔记和旧笔记连起来，愿意回头看才算数。';
const C = '#生活 周末去东湖骑车，风很好，顺手记一条。';

async function seedRelated(page: Page): Promise<void> {
  await waitReady(page);
  await sendNote(page, A);
  await sendNote(page, B);
  await sendNote(page, C);
}

async function openFor(page: Page, text: string): Promise<void> {
  const card = page.locator('.memo-item').filter({ hasText: text });
  await card.hover();
  await card.getByRole('button', { name: COPY.relatedButton }).click();
  await expect(page.getByRole('dialog', { name: COPY.relatedDialogTitle })).toBeVisible();
}

async function openMobile(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await seedRelated(page);
  return page;
}

test.describe('相关笔记双栏弹窗', () => {
  test('笔记星标打开双栏弹窗：左本笔记、右相关笔记，带相关度与共同标签，Esc 关闭归还焦点', async ({ page }) => {
    await seedRelated(page);
    const card = page.locator('.memo-item').filter({ hasText: '记下来只是开始' });
    await card.hover();
    const spark = card.getByRole('button', { name: COPY.relatedButton });
    await spark.click();
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    await expect(dialog).toBeVisible();

    const current = dialog.locator('.related-pane.is-current');
    const related = dialog.locator('.related-pane.is-related');
    await expect(current.getByRole('heading', { name: COPY.relatedPaneCurrent })).toBeVisible();
    await expect(related.getByRole('heading', { name: new RegExp(COPY.relatedPaneRelated) })).toBeVisible();
    await expect(current.locator('.memo-item')).toHaveCount(1);
    await expect(current.locator('.memo-item')).toContainText('记下来只是开始');
    await expect(related.locator('.memo-item')).toHaveCount(1);
    await expect(related.locator('.memo-item')).toContainText('把新笔记和旧笔记连起来');
    await expect(related.locator('.memo-match')).toContainText(/相关度 \d+%/);
    await expect(related.locator('.tag-inline.is-shared')).toHaveText('#读书');
    await expect(related.locator('.memo-clues').first()).toContainText('共同线索');
    await expect(related.locator('.memo-clues').first()).toContainText('卡片笔记写作法');

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(spark).toBeFocused();
  });

  test('本笔记与相关笔记都能像主页面一样直接编辑、置顶与菜单操作', async ({ page }) => {
    await seedRelated(page);
    await openFor(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const current = dialog.locator('.related-pane.is-current');
    const related = dialog.locator('.related-pane.is-related');

    // 左栏本笔记：双击正文进入编辑，⌘Enter 保存
    await current.locator('.memo-body').dblclick();
    const editor = dialog.locator('[aria-label="编辑笔记"][contenteditable]');
    await expect(editor).toBeVisible();
    await editor.fill('#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。补充：今天重读第三章。');
    await editor.press(SEND_KEY);
    await expect(current.locator('.memo-item')).toContainText('今天重读第三章');
    await expect(current.locator('.memo-edit-bar')).toHaveCount(0);

    // 右栏相关笔记：同样双击编辑并保存，右栏笔记立即更新
    await related.locator('.memo-body').first().dblclick();
    await editor.fill(
      '#读书 《卡片笔记写作法》的回顾：把新笔记和旧笔记连起来，愿意回头看才算数。补一句：链接比收藏重要。',
    );
    await editor.press(SEND_KEY);
    await expect(related.locator('.memo-item').first()).toContainText('链接比收藏重要');

    // 右栏笔记菜单：置顶后出现置顶标记
    const relatedCard = related.locator('.memo-item').first();
    await relatedCard.hover();
    await relatedCard.getByRole('button', { name: COPY.cardMenu }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: COPY.pin }).click();
    await expect(relatedCard.locator('.chip')).toContainText(COPY.pinnedBadge);

    // 关闭后主页面也已是最新内容与置顶状态
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    const mainCard = page.locator('.memo-item').filter({ hasText: '链接比收藏重要' });
    await expect(mainCard.locator('.chip')).toContainText(COPY.pinnedBadge);
    await expect(page.locator('.memo-item').filter({ hasText: '今天重读第三章' })).toHaveCount(1);
  });

  test('右栏星标切换当前笔记并显示返回；在时间线中查看会关闭弹窗并定位', async ({ page }) => {
    await seedRelated(page);
    await openFor(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const current = dialog.locator('.related-pane.is-current');
    const related = dialog.locator('.related-pane.is-related');

    const target = related.locator('.memo-item').filter({ hasText: '把新笔记和旧笔记连起来' });
    await target.hover();
    await target.getByRole('button', { name: COPY.relatedPromote }).click();
    await expect(current.locator('.memo-item')).toContainText('把新笔记和旧笔记连起来');
    const back = current.getByRole('button', { name: COPY.relatedBack });
    await expect(back).toBeVisible();
    await expect(current.getByRole('heading', { name: COPY.relatedPaneCurrent })).toBeFocused();

    await back.click();
    await expect(current.locator('.memo-item')).toContainText('记下来只是开始');
    await expect(back).toHaveCount(0);

    await current.getByRole('button', { name: COPY.relatedLocate }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.memo-item.is-located')).toContainText('记下来只是开始');
  });

  test('在弹窗里删除本笔记会关闭弹窗，撤销后笔记回到时间线', async ({ page }) => {
    await seedRelated(page);
    await openFor(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const currentCard = dialog.locator('.related-pane.is-current .memo-item');
    await currentCard.hover();
    await currentCard.getByRole('button', { name: COPY.cardMenu }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: COPY.deleteNote }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByRole('button', { name: COPY.undo }).click();
    await expect(page.locator('.memo-item').filter({ hasText: '记下来只是开始' })).toHaveCount(1);
  });

  test('点标签会关闭弹窗并进入标签页', async ({ page }) => {
    await seedRelated(page);
    await openFor(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    await dialog.locator('.related-pane.is-current .tag-inline').first().click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/tags\//);
  });

  test('编辑中按 Esc 只取消编辑，不会关掉弹窗；版本历史叠在弹窗之上且 Esc 只关上层', async ({ page }) => {
    await seedRelated(page);
    await openFor(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const current = dialog.locator('.related-pane.is-current');

    await current.locator('.memo-body').dblclick();
    const editor = dialog.locator('[aria-label="编辑笔记"][contenteditable]');
    await editor.fill('#读书 未保存的修改');
    await editor.press('Escape');
    await expect(editor).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(current.locator('.memo-item')).toContainText('记下来只是开始');
    await expect(current.locator('.memo-item')).not.toContainText('未保存的修改');

    const leftCard = current.locator('.memo-item');
    await leftCard.hover();
    await leftCard.getByRole('button', { name: COPY.cardMenu }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: COPY.historyTitle }).click();
    const history = page.getByRole('dialog', { name: COPY.historyTitle });
    await expect(history).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(history).toHaveCount(0);
    await expect(dialog).toBeVisible();
  });

  test('右栏底部笔记的菜单自动滚进可视区，不被滚动容器裁切', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, A);
    for (let i = 0; i < 7; i += 1) {
      await sendNote(page, `#读书 《卡片笔记写作法》的回顾 ${i}：把新笔记和旧笔记连起来，愿意回头看才算数。`);
    }
    await openFor(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const related = dialog.locator('.related-pane.is-related');
    await expect(related.locator('.memo-item')).toHaveCount(7);
    const last = related.locator('.memo-item').last();
    await last.scrollIntoViewIfNeeded();
    await last.hover();
    await last.getByRole('button', { name: COPY.cardMenu }).click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const m = document.querySelector('[role="menu"]')!.getBoundingClientRect();
          const p = document.querySelector('.related-pane.is-related .related-pane-scroll')!.getBoundingClientRect();
          return m.top >= p.top - 1 && m.bottom <= p.bottom + 1;
        }),
      )
      .toBe(true);
    await menu.getByRole('menuitem', { name: COPY.pin }).click();
    await expect(last.locator('.chip')).toContainText(COPY.pinnedBadge);
  });

  test('没有相关笔记时右栏给出带说明的空态', async ({ page }) => {
    await seedRelated(page);
    await openFor(page, '东湖骑车');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const current = dialog.locator('.related-pane.is-current');
    const related = dialog.locator('.related-pane.is-related');
    await expect(current.locator('.memo-item')).toContainText('东湖骑车');
    await expect(related.locator('.related-empty')).toContainText(COPY.relatedEmpty);
    await expect(related.locator('.related-empty')).toContainText(COPY.relatedEmptyHint);
    await expect(related.getByText(COPY.relatedSortHint)).toHaveCount(0);
  });

  test('很长的本笔记在弹窗内独立滚动，不撑破视口高度', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#读书 长笔记第一行：卡片笔记写作法强调回顾与连接。');
    await sendNote(page, `#读书 长笔记续写：${'回顾让笔记彼此相连，写下之后常常回看。'.repeat(60)}`);
    await openFor(page, '长笔记续写');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const panel = dialog.locator('.related-dialog');
    const box = await panel.boundingBox();
    expect(box!.height).toBeLessThanOrEqual(800 + 1);
    const scroll = dialog.locator('.related-pane.is-current .related-pane-scroll');
    const metrics = await scroll.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
    await scroll.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(dialog.getByRole('button', { name: COPY.close })).toBeInViewport();
  });

  test('390px：单栏页签切换本笔记/相关笔记，切换当前笔记后回到本笔记页', async ({ browser }) => {
    const page = await openMobile(browser);
    await openFor(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const current = dialog.locator('.related-pane.is-current');
    const related = dialog.locator('.related-pane.is-related');
    const tabCurrent = dialog.getByRole('button', { name: COPY.relatedPaneCurrent });
    const tabRelated = dialog.getByRole('button', { name: new RegExp(COPY.relatedPaneRelated) });

    await expect(tabCurrent).toHaveAttribute('aria-pressed', 'true');
    await expect(current).toBeVisible();
    await expect(related).toBeHidden();

    await tabRelated.click();
    await expect(tabRelated).toHaveAttribute('aria-pressed', 'true');
    await expect(related).toBeVisible();
    await expect(current).toBeHidden();

    const target = related.locator('.memo-item').filter({ hasText: '把新笔记和旧笔记连起来' });
    await target.getByRole('button', { name: COPY.relatedPromote }).click();
    await expect(tabCurrent).toHaveAttribute('aria-pressed', 'true');
    await expect(current).toBeVisible();
    await expect(current.locator('.memo-item')).toContainText('把新笔记和旧笔记连起来');
  });
});
test.describe('相关的讲次（M175-02）', () => {
  test('右栏相关笔记之后给出「相关的讲次」：命中工作记忆的卡指向认知负荷理论，点开进入讲次并关闭弹窗', async ({
    page,
  }) => {
    await waitReady(page);
    await sendNote(page, '#学习 专注与工作记忆：把注意力留给真正要建构的东西，少一些干扰。');
    await sendNote(page, '#学习 专注与工作记忆：笔记软件与文具越简洁，注意力越留得住。');

    const card = page.locator('.memo-item').filter({ hasText: '把注意力留给真正要建构' });
    await card.hover();
    await card.getByRole('button', { name: COPY.relatedButton }).click();
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    await expect(dialog).toBeVisible();

    const related = dialog.locator('.related-pane.is-related');
    const lessons = related.getByRole('group', { name: COPY.relatedLessonsLabel });
    await expect(lessons).toBeVisible();
    const link = lessons.getByRole('link', { name: '认知负荷理论' });
    await expect(link).toBeVisible();
    await expect(lessons.getByRole('link').first()).toHaveText('认知负荷理论');
    expect(await lessons.getByRole('link').count()).toBeLessThanOrEqual(2);

    await link.click();
    await expect(page).toHaveURL(/#\/learn\/load$/);
    await expect(dialog).toHaveCount(0);
  });
});
