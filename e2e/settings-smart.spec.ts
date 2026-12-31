import { expect, test, type Page } from '@playwright/test';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function openSmartTab(page: Page) {
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.locator('.settings-rail').getByRole('button', { name: '智能', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: '智能', level: 1 })).toBeVisible();
  return dialog;
}

function demoGroup(dialog: ReturnType<Page['getByRole']>, page: Page) {
  return dialog.locator('.settings-group').filter({
    has: page.getByRole('heading', { name: '本机试一试', exact: true }),
  });
}

test.describe('设置：智能独立分类与本机智能打磨（ADR-0055）', () => {
  test('通用不再包含智能；本机能力开关即时生效、示例切换与重新开启、无重复状态胶囊', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    const pane = dialog.locator('#settings-pane');

    await expect(dialog.getByRole('heading', { name: '通用', level: 1 })).toBeVisible();
    await expect(pane).not.toContainText('想起另一条');
    await expect(pane.getByRole('switch', { name: '想起另一条' })).toHaveCount(0);
    await expect(pane.getByRole('switch', { name: '沿途一问' })).toHaveCount(0);

    const rail = dialog.locator('.settings-rail');
    await expect(rail.getByRole('button')).toHaveText([
      '通用',
      '智能',
      '快捷键',
      '同步',
      '网络与隐私',
      '导入导出',
      '笔记去重',
      '存储与缓存',
      '回收站',
      '更新日志',
      '关于',
    ]);
    await rail.getByRole('button', { name: '智能', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: '智能', level: 1 })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: '本机能力', exact: true })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: '本机打底，大模型按需增强' })).toHaveCount(0);

    const sw = pane.getByRole('switch', { name: '想起另一条' });
    const walkSw = pane.getByRole('switch', { name: '沿途一问' });
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await expect(walkSw).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.locator('.smart-state')).toHaveCount(0);

    // 示例走真实本机联想，并标出共同词线索
    const demo = demoGroup(dialog, page);
    await expect(demo.locator('.smart-demo-list').getByRole('listitem')).toHaveCount(2);
    await expect(demo).toContainText('读《卡片笔记写作法》');
    await expect(demo.locator('.smart-clue').first()).not.toHaveText('');
    await demo.getByRole('button', { name: '产品', exact: true }).click();
    await expect(demo).toContainText('想法：本地优先意味着点发送就落库');
    await expect(demo.locator('.smart-demo-list').getByRole('listitem')).toHaveCount(1);
    await demo.getByRole('button', { name: '生活', exact: true }).click();
    await expect(demo).toContainText('东湖绿道');
    await expect(demo.locator('.smart-demo-list').getByRole('listitem')).toHaveCount(2);

    // 关闭：结果区换成紧凑关闭态与「重新开启」，偏好写入本机
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await expect(demo.locator('.smart-demo-list')).toHaveCount(0);
    await expect(demo).toContainText('「想起另一条」已关闭');
    expect(await page.evaluate(() => localStorage.getItem('note.smart.related'))).toBe('off');

    // 就地「重新开启」立即恢复并写回偏好
    await demo.getByRole('button', { name: '重新开启' }).click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await expect(demo.locator('.smart-demo-list')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('note.smart.related'))).toBe('on');
    expect(errors).toEqual([]);
  });

  test('「写一句」与「我的笔记」只读试算：用真实笔记池找相近、排除自己与无关卡、不新增笔记', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '东湖绿道骑了一圈，傍晚的风比早上更舒服。');
    await sendNote(page, '今天做番茄炒蛋，先炒鸡蛋再下锅番茄，顺序不能乱。');
    await sendNote(page, '周末去东湖绿道骑车，风很舒服。');

    const dialog = await openSmartTab(page);
    const demo = demoGroup(dialog, page);

    // 我的笔记：target 是最近一条（东湖骑车），候选池只命中另一条东湖笔记，不串到番茄炒蛋
    await demo.getByRole('button', { name: '我的笔记', exact: true }).click();
    await expect(demo.locator('.smart-demo-target')).toContainText('周末去东湖绿道骑车');
    const listItems = demo.locator('.smart-demo-list').getByRole('listitem');
    await expect(listItems).toHaveCount(1);
    await expect(listItems.first()).toContainText('傍晚的风比早上更舒服');
    await expect(listItems.first().locator('.smart-clue').filter({ hasText: '东湖绿道' })).not.toHaveCount(0);

    // 写一句：输入自定义句子即算，不写进笔记
    await demo.getByRole('button', { name: '写一句', exact: true }).click();
    const input = demo.getByRole('textbox', { name: /输入一句话/ });
    await input.fill('周末去东湖绿道骑车吹风，傍晚的风很舒服');
    await expect(listItems).toHaveCount(2);
    await expect(demo).toContainText('东湖绿道骑了一圈');

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.memo-item')).toHaveCount(3);
    expect(errors).toEqual([]);
  });

  test('390px 移动端：开关与三模式试算可用，设置面板无横向溢出', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await waitReady(page);
    const dialog = await openSmartTab(page);
    const demo = demoGroup(dialog, page);
    expect(await paneWidthOk(dialog)).toBe(true);

    await demo.getByRole('button', { name: '写一句', exact: true }).click();
    await demo.getByRole('textbox', { name: /输入一句话/ }).fill('重读旧笔记，读懂一本书');
    await expect(demo.locator('.smart-demo-list').getByRole('listitem')).toHaveCount(1);
    await expect(demo.locator('.smart-demo-list')).toContainText('重读旧笔记时');
    expect(await paneWidthOk(dialog)).toBe(true);
  });
});

async function paneWidthOk(dialog: ReturnType<Page['getByRole']>): Promise<boolean> {
  const pane = dialog.locator('#settings-pane');
  const m = await pane.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  return m.scroll <= m.client + 1;
}
