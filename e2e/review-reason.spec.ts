import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { makeNote, trackErrors, waitReady } from './helpers.ts';

const DAY = 86_400_000;
const SEEN_KEY = 'note.review.seen';

const ID = {
  question: '33333333-3333-4333-8333-000000000001',
  old: '33333333-3333-4333-8333-000000000002',
  product: '33333333-3333-4333-8333-000000000003',
  solo: '33333333-3333-4333-8333-000000000004',
  fresh: '33333333-3333-4333-8333-000000000005',
};

const BODY = {
  question: '这本书里哪一句最让你意外？',
  old: '四十天前的旧卡',
  product: '三十天前的产品卡',
  solo: '三十天前的独行卡',
} as const;

/** 本地日期 YYYY-MM-DD（n 天前） */
async function localDay(page: Page, daysAgo: number): Promise<string> {
  return page.evaluate((n) => {
    const d = new Date(Date.now() - n * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, daysAgo);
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

async function readReason(page: Page): Promise<string | null> {
  const reason = page.locator('.review-card .review-reason');
  if ((await reason.count()) === 0) return null;
  return (await reason.innerText()).replace(/\s+/g, ' ').trim();
}

test.describe('回顾有据：卡片来由行与完成页关系小结（M173-04）', () => {
  test('来由取其一：未答的一问 > 看过满 7 天「N 天没见」> 和本周 #标签 相邻；都没有不给', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const now = Date.now();
    await seed(page, [
      { id: ID.question, content: '#读书 这本书里哪一句最让你意外？', createdAt: now - 10 * DAY },
      { id: ID.old, content: '#读书 四十天前的旧卡，当时以为问题在工具其实在节奏。', createdAt: now - 40 * DAY },
      { id: ID.product, content: '#产品 三十天前的产品卡，先写下来再说。', createdAt: now - 30 * DAY },
      { id: ID.solo, content: '#独行 三十天前的独行卡，没有别的线索。', createdAt: now - 30 * DAY },
      { id: ID.fresh, content: '#产品 本周刚写下的新卡。', createdAt: now - 2 * 3600_000 },
    ]);
    // 旧卡 20 天前看过一次（严格早于今天）
    const seenDay = await localDay(page, 20);
    await page.evaluate(([key, id, day]) => localStorage.setItem(key, JSON.stringify({ [id]: [day] })), [
      SEEN_KEY,
      ID.old,
      seenDay,
    ] as const);

    await page.evaluate(() => {
      location.hash = '#/review';
    });
    const reasons: Record<string, string | null> = {};
    for (let i = 0; i < 4; i += 1) {
      const card = page.locator('.review-card');
      const body = await card.locator('.review-body').innerText();
      const key = (Object.keys(BODY) as Array<keyof typeof BODY>).find((k) => body.includes(BODY[k]));
      expect(key, `第 ${i + 1} 张卡应是四张已知旧卡之一：${body}`).toBeTruthy();
      reasons[key!] = await readReason(page);
      await page.locator('.review-nav-next').click();
      await page.waitForTimeout(280);
    }
    expect(reasons).toEqual({
      question: `上次你在这里问过：这本书里哪一句最让你意外？`,
      old: '20 天没见',
      product: '和本周 #产品 相邻',
      solo: null,
    });
    await expect(page.locator('.review-done-title')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('完成页关系小结：写了一句回应、有重遇、有未答的一问，各显示一格数字', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const now = Date.now();
    await seed(page, [
      { id: ID.question, content: '#读书 这本书里哪一句最让你意外？', createdAt: now - 10 * DAY },
      { id: ID.old, content: '#读书 四十天前的旧卡，当时以为问题在工具其实在节奏。', createdAt: now - 40 * DAY },
      { id: ID.solo, content: '#独行 三十天前的独行卡，没有别的线索。', createdAt: now - 30 * DAY },
    ]);
    const seenDay = await localDay(page, 20);
    await page.evaluate(([key, id, day]) => localStorage.setItem(key, JSON.stringify({ [id]: [day] })), [
      SEEN_KEY,
      ID.old,
      seenDay,
    ] as const);

    await page.evaluate(() => {
      location.hash = '#/review';
    });
    for (let i = 0; i < 3; i += 1) {
      const body = await page.locator('.review-card .review-body').innerText();
      if (body.includes(BODY.old)) {
        // 在「四十天前的旧卡」上写一句回应（不是带问句的那张）
        await page.getByRole('button', { name: COPY.reviewReply, exact: true }).click();
        const input = page.locator('.review-reply-input');
        await expect(input).toBeFocused();
        await page.keyboard.type('现在回头看，节奏比工具更要紧。');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(300);
      } else {
        await page.locator('.review-nav-next').click();
        await page.waitForTimeout(280);
      }
    }
    await expect(page.locator('.review-done-title')).toBeVisible();
    const facts = page.locator('.review-done-facts .review-done-fact');
    await expect(facts).toHaveCount(3);
    await expect(facts.nth(0)).toContainText(COPY.reviewDoneReencounter);
    await expect(facts.nth(0).locator('dd')).toHaveText('1');
    await expect(facts.nth(1)).toContainText(COPY.reviewDoneReplied);
    await expect(facts.nth(1).locator('dd')).toHaveText('1');
    await expect(facts.nth(2)).toContainText(COPY.reviewDoneQuestions);
    await expect(facts.nth(2).locator('dd')).toHaveText('1');
    expect(errors).toEqual([]);
  });

  test('三项全零时不渲染关系小结，完成页回到原来的概要句 + 操作', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await seed(page, [
      { id: ID.solo, content: '#独行 三十天前的独行卡，没有别的线索。', createdAt: Date.now() - 30 * DAY },
    ]);
    await page.evaluate(() => {
      location.hash = '#/review';
    });
    await expect(page.locator('.review-card')).toContainText(BODY.solo);
    await page.locator('.review-nav-next').click();
    await expect(page.locator('.review-done-title')).toBeVisible();
    await expect(page.locator('.review-done-facts')).toHaveCount(0);
    await expect(page.locator('.review-done-actions')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
