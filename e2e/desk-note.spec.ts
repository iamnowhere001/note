import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { makeNote, trackErrors, waitReady } from './helpers.ts';

const DAY = 86_400_000;
const EVENTS_KEY = 'note.recall.events';

const ID = {
  onThisDay: '55555555-5555-4555-8555-000000000001',
  monthAgo: '55555555-5555-4555-8555-000000000002',
  old10: '55555555-5555-4555-8555-000000000003',
  old15: '55555555-5555-4555-8555-000000000004',
  fresh: '55555555-5555-4555-8555-000000000005',
  single: '55555555-5555-4555-8555-000000000006',
};

const BODY = {
  onThisDay: '去年今天写下的那张卡，记的是一年前的今天。',
  monthAgo: '三十天前的那张产品卡，先写下来再说。',
  old10: '十天前的读书卡，写着写着就有了节奏。',
  old15: '十五天前的生活卡，周末去东湖骑车。',
  single: '四十天前的旧卡，当时以为问题在工具其实在节奏。',
} as const;

/** 本地时间：去年同月同日中午 */
function lastYearToday(): number {
  const now = new Date();
  return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), 12).getTime();
}

/** 本地时间：30 天前的今天零点（整天数恒为 30） */
function monthAgoMidnight(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30).getTime();
}

async function seed(page: Page, notes: Array<{ id: string; content: string; createdAt: number }>) {
  await page.evaluate(
    (list) => {
      const store = (window as unknown as { __noteTest?: { store: { putNote: (n: unknown) => void } } }).__noteTest
        ?.store;
      for (const note of list) store?.putNote(note);
    },
    notes.map((n) => makeNote(n.id, n.content, n.createdAt)),
  );
  await waitReady(page);
}

async function readEvents(page: Page): Promise<Array<{ type: string; noteId?: string }>> {
  return page.evaluate((key) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as Array<{ type: string; noteId?: string }>) : [];
    } catch {
      return [];
    }
  }, EVENTS_KEY);
}

test.describe('首页桌边旧笺（M173-05）', () => {
  test('顺序：那年今日 > 30 天前 > 旧卡；换一张换下一张；读一读打开原卡并记 desk_open', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const now = Date.now();
    await seed(page, [
      { id: ID.fresh, content: '#今天 刚刚写下的新卡，还不算旧。', createdAt: now - 60_000 },
      { id: ID.old10, content: `#读书 ${BODY.old10}`, createdAt: now - 10 * DAY },
      { id: ID.monthAgo, content: `#产品 ${BODY.monthAgo}`, createdAt: monthAgoMidnight() },
      { id: ID.old15, content: `#生活 ${BODY.old15}`, createdAt: now - 15 * DAY },
      { id: ID.onThisDay, content: `#读书 ${BODY.onThisDay}`, createdAt: lastYearToday() },
    ]);

    const desk = page.locator('.desk-note');
    await expect(desk).toBeVisible();
    // 去年同月同日：周年时刻（中午）之前还差几小时满一年，天数向下取整是 364 天 → 「12 个月前」
    const fullYear = now - lastYearToday() >= 365 * DAY;
    await expect(desk.locator('.desk-note-age')).toHaveText(fullYear ? '1 年前' : '12 个月前');
    await expect(desk.locator('.desk-note-tag')).toHaveText('#读书');
    await expect(desk.locator('.desk-note-body')).toContainText(BODY.onThisDay);

    // 换一张 → 30 天前的今天
    await desk.getByRole('button', { name: '换一张' }).click();
    await expect(desk.locator('.desk-note-age')).toHaveText('30 天前');
    await expect(desk.locator('.desk-note-tag')).toHaveText('#产品');
    await expect(desk.locator('.desk-note-body')).toContainText(BODY.monthAgo);

    // 换一张 → 落到旧卡（10 天前或 15 天前，按本机哈希排的那一张）
    await desk.getByRole('button', { name: '换一张' }).click();
    const body = await desk.locator('.desk-note-body').innerText();
    const isOld10 = body.includes(BODY.old10);
    const isOld15 = body.includes(BODY.old15);
    expect(isOld10 || isOld15, `第三张应是旧卡之一，实际：${body}`).toBe(true);
    await expect(desk.locator('.desk-note-age')).toHaveText(isOld10 ? '10 天前' : '15 天前');
    const targetId = isOld10 ? ID.old10 : ID.old15;

    // 读一读：打开原卡并记 desk_open
    await desk.getByRole('button', { name: '读一读' }).click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/note/${targetId}`);
    const events = await readEvents(page);
    expect(events.filter((e) => e.type === 'desk_open')).toHaveLength(1);
    expect(events.find((e) => e.type === 'desk_open')?.noteId).toBe(targetId);
    expect(errors).toEqual([]);
  });

  test('写一句：展开输入框，回车落成带原卡 @提及 的新笔记，并记 desk_reply', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const now = Date.now();
    await seed(page, [{ id: ID.single, content: `#读书 ${BODY.single}`, createdAt: now - 40 * DAY }]);

    const desk = page.locator('.desk-note');
    await expect(desk).toBeVisible();
    await expect(desk.locator('.desk-note-age')).toHaveText('40 天前');
    // 只有一张旧卡时不给「换一张」
    await expect(desk.getByRole('button', { name: '换一张' })).toHaveCount(0);

    await desk.getByRole('button', { name: '写一句' }).click();
    const input = desk.locator('.desk-note-input');
    await expect(input).toBeVisible();
    await expect(input).toBeFocused();
    await page.keyboard.type('现在回头看，节奏比工具更要紧。');
    await page.keyboard.press('Enter');

    await expect(desk.locator('.desk-note-done')).toHaveText('已记下，留在你的时间线里了。');
    await expect(desk.locator('.desk-note-input')).toHaveCount(0);
    const fresh = page.locator('.memo-item').filter({ hasText: '现在回头看，节奏比工具更要紧。' });
    await expect(fresh.first()).toBeVisible();
    await expect(fresh.first()).toContainText('四十天前的旧卡');

    const events = await readEvents(page);
    expect(events.filter((e) => e.type === 'desk_reply')).toHaveLength(1);
    expect(events.find((e) => e.type === 'desk_reply')?.noteId).toBe(ID.single);
    expect(events.some((e) => e.type === 'desk_open')).toBe(false);
    expect(errors).toEqual([]);
  });

  test('收起今日只收今天；设置关掉后不出现；空库与只有新笔记时不露旧笺', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    // 空库：没有旧笺
    await expect(page.locator('.desk-note')).toHaveCount(0);

    const now = Date.now();
    await seed(page, [{ id: ID.fresh, content: '#今天 只有今天的新卡，不露旧笺。', createdAt: now - 60_000 }]);
    await expect(page.locator('.desk-note')).toHaveCount(0);

    await page.evaluate(
      (note) => {
        const store = (window as unknown as { __noteTest?: { store: { putNote: (n: unknown) => void } } }).__noteTest
          ?.store;
        store?.putNote(note);
      },
      makeNote(ID.single, `#读书 ${BODY.single}`, now - 40 * DAY),
    );
    await waitReady(page);
    const desk = page.locator('.desk-note');
    await expect(desk).toBeVisible();

    // 分类筛选（有图片）时不露旧笺；回到全部笔记再出现
    await page.locator('#nav-category-list').getByRole('button', { name: '有图片' }).click();
    await expect(desk).toHaveCount(0);
    await page.getByRole('button', { name: '回到全部笔记' }).click();
    await expect(desk).toBeVisible();

    // 日期筛选与多选态也不露旧笺
    await page.evaluate(() => {
      const d = new Date();
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      location.hash = `#/date/${ymd}`;
    });
    await expect(desk).toHaveCount(0);
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await expect(desk).toBeVisible();
    await page.getByRole('button', { name: COPY.homePageMenu }).click();
    await page.getByRole('menuitem', { name: COPY.tagPageMultiSelect }).click();
    await expect(desk).toHaveCount(0);
    await page.locator('.tag-select-done').click();
    await expect(desk).toBeVisible();

    // 收起今日：立即消失，刷新后今天仍不出现
    await desk.getByRole('button', { name: '收起今日' }).click();
    await expect(desk).toHaveCount(0);
    const today = await page.evaluate(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    expect(await page.evaluate(() => localStorage.getItem('note.desk.hidden'))).toBe(today);
    await waitReady(page);
    await expect(page.locator('.desk-note')).toHaveCount(0);

    // 设置 › 通用 › 每日回顾里的「桌边旧笺」开关：默认开，关掉后旧笺不出现，打开后再出现
    // 「收起」只按当天日期生效：清掉收起记录（模拟第二天）后旧笺回来
    await page.evaluate(() => {
      localStorage.removeItem('note.desk.hidden');
    });
    await waitReady(page);
    await expect(page.locator('.desk-note')).toBeVisible();

    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    const toggle = dialog.getByRole('switch', { name: '桌边旧笺' });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(await page.evaluate(() => localStorage.getItem('note.desk.enabled'))).toBe('off');
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await expect(page.locator('.desk-note')).toHaveCount(0);

    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await dialog.getByRole('switch', { name: '桌边旧笺' }).click();
    expect(await page.evaluate(() => localStorage.getItem('note.desk.enabled'))).toBe('on');
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await expect(page.locator('.desk-note')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('首页去重：桌边旧笺与「那年今日」入口（S）', () => {
  test('旧笺已经显示那年今日的卡时，首页不再重复放「那年今日」按钮；收起今日后入口回来并能进那年今日页', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const now = Date.now();
    await seed(page, [
      { id: ID.fresh, content: '#今天 刚刚写下的新卡，还不算旧。', createdAt: now - 60_000 },
      { id: ID.onThisDay, content: `#读书 ${BODY.onThisDay}`, createdAt: lastYearToday() },
    ]);
    const desk = page.locator('.desk-note');
    await expect(desk).toBeVisible();
    await expect(desk.locator('.desk-note-body')).toContainText(BODY.onThisDay);
    // 同屏只留桌边旧笺一处入口
    await expect(page.getByRole('button', { name: /那年今日/ })).toHaveCount(0);

    // 收起今日 → 旧笺让位，入口按钮回来；点它进入那年今日页
    await desk.getByRole('button', { name: '收起今日' }).click();
    await expect(desk).toHaveCount(0);
    const entry = page.getByRole('button', { name: /那年今日/ });
    await expect(entry).toHaveCount(1);
    await entry.click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/onthisday');
    expect(errors).toEqual([]);
  });

  test('桌边旧笺关掉后，首页的「那年今日」入口照常显示', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('note.desk.enabled', 'off');
      } catch {
        /* ignore */
      }
    });
    await waitReady(page);
    const now = Date.now();
    await seed(page, [
      { id: ID.fresh, content: '#今天 刚刚写下的新卡，还不算旧。', createdAt: now - 60_000 },
      { id: ID.onThisDay, content: `#读书 ${BODY.onThisDay}`, createdAt: lastYearToday() },
    ]);
    await expect(page.locator('.desk-note')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /那年今日/ })).toHaveCount(1);
  });
});
