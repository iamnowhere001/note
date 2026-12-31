import { expect, test, type Page } from '@playwright/test';
import { INBOX_COPY, inboxCountLabel } from '../apps/web/src/design/copy.ts';
import { statsDailyQuestion } from '../apps/web/src/design/statsCopy.ts';
import { WEEKLY_PAGE_CACHE_PREFIX } from '../apps/web/src/domain/ai/weeklyPage.ts';
import { QUESTIONS_KEY, type RecallQuestion } from '../apps/web/src/domain/recall/questions.ts';
import { DAILY_ANSWERED_KEY } from '../apps/web/src/domain/recall/questionInbox.ts';
import { RECALL_EVENTS_KEY } from '../apps/web/src/domain/recall/events.ts';
import { makeNote, trackErrors, waitReady } from './helpers.ts';

const DAY = 86_400_000;
const ID = {
  memo: '66666666-6666-4666-8666-000000000001',
  plain: '66666666-6666-4666-8666-000000000002',
};
const MEMO_QUESTION = '这本书里哪一句最让你意外？';
const WEEKLY_QUESTION = '这一周为什么总是晚睡？';

async function seedLlm(page: Page, enabled: boolean): Promise<void> {
  await page.addInitScript(
    (flag) => {
      localStorage.setItem('note.llm.provider', 'deepseek');
      localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
      localStorage.setItem('note.llm.model', 'deepseek-flash');
      localStorage.setItem('note.llm.apiKey', 'test-key');
      localStorage.setItem('note.llm.enabled', flag);
    },
    enabled ? 'on' : 'off',
  );
}

async function seedNotes(page: Page, notes: Array<{ id: string; content: string; createdAt: number }>): Promise<void> {
  await waitReady(page);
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

async function seedWeeklyQuestion(page: Page, at: number): Promise<void> {
  await page.evaluate(
    ([key, question, time]) => {
      localStorage.setItem(
        key,
        JSON.stringify({ keywords: ['作息'], points: [], question, text: '', model: 'mock', at: time }),
      );
    },
    [`${WEEKLY_PAGE_CACHE_PREFIX}2026-12-21.e2e`, WEEKLY_QUESTION, at] as const,
  );
}

async function openReview(page: Page): Promise<void> {
  await page.evaluate(() => {
    location.hash = '#/review';
  });
  await expect(page.locator('.question-inbox')).toBeVisible();
}

async function readQuestions(page: Page): Promise<RecallQuestion[]> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as RecallQuestion[]) : [];
  }, QUESTIONS_KEY);
}

async function readEvents(
  page: Page,
): Promise<Array<{ type: string; noteId?: string; meta?: Record<string, unknown> }>> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Array<{ type: string; noteId?: string; meta?: Record<string, unknown> }>) : [];
  }, RECALL_EVENTS_KEY);
}

async function storedNotes(page: Page): Promise<Array<{ id: string; content: string }>> {
  return page.evaluate(() => {
    const store = (
      window as unknown as { __noteTest?: { store: { listNotes: () => Array<{ id: string; content: string }> } } }
    )?.__noteTest?.store;
    return store ? store.listNotes().map((n) => ({ id: n.id, content: n.content })) : [];
  });
}

test.describe('问句信箱：每日回顾页头下的未答问题栏（M173-06）', () => {
  test('卡里 / 周记 / 今日一问同池：今日一问排最前；点一句写回应，原卡带 @提及、台账写回已答、周记落纯文本', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await seedLlm(page, true);
    const now = Date.now();
    await seedNotes(page, [
      { id: ID.memo, content: `#读书 ${MEMO_QUESTION}`, createdAt: now - 10 * DAY },
      { id: ID.plain, content: '#读书 四十天前的旧卡，当时以为问题在工具其实在节奏。', createdAt: now - 40 * DAY },
    ]);
    await seedWeeklyQuestion(page, now - 20 * DAY);
    await openReview(page);

    const toggle = page.locator('.question-inbox .inbox-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.inbox-panel')).toHaveCount(0);
    await expect(page.locator('.question-inbox .inbox-count')).toHaveText(inboxCountLabel(3));

    // 展开：今日一问在前，其后按时间从新到旧
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const items = page.locator('.inbox-item');
    await expect(items).toHaveCount(3);
    await expect(items.locator('.inbox-source')).toHaveText([
      INBOX_COPY.sourceDaily,
      INBOX_COPY.sourceMemo,
      INBOX_COPY.sourceWeekly,
    ]);
    await expect(items.nth(0).locator('.inbox-text')).toHaveText(statsDailyQuestion(now));
    await expect(items.nth(1).locator('.inbox-text')).toHaveText(MEMO_QUESTION);
    await expect(items.nth(2).locator('.inbox-text')).toHaveText(WEEKLY_QUESTION);

    // 回应卡里的一问：条内展开回应框并聚焦，回车提交
    await items.nth(1).locator('.inbox-question').click();
    const input = page.locator('.question-inbox .inbox-input');
    await expect(input).toBeFocused();
    await input.fill('现在回头看，节奏比工具更要紧。');
    await page.keyboard.press('Enter');

    await expect(page.locator('.inbox-done')).toHaveText(INBOX_COPY.replied);
    await expect(page.locator('.inbox-item')).toHaveCount(2);
    await expect(page.locator('.question-inbox .inbox-count')).toHaveText(inboxCountLabel(2));
    await expect(page.locator('.question-inbox')).not.toContainText(MEMO_QUESTION);

    const ledger = await readQuestions(page);
    const memoRow = ledger.find((q) => q.text === MEMO_QUESTION);
    expect(memoRow?.answeredAt).toBeGreaterThan(0);
    expect(ledger.find((q) => q.text === WEEKLY_QUESTION)?.answeredAt).toBeNull();

    const afterMemo = await storedNotes(page);
    const memoReply = afterMemo.find((n) => n.content.includes('现在回头看，节奏比工具更要紧。'));
    expect(memoReply?.content).toContain(`(note:${ID.memo})`);
    const events = await readEvents(page);
    expect(events.find((e) => e.type === 'review_reply')?.noteId).toBe(ID.memo);

    // 回应周记的一问：没有原卡，落纯文本；台账 weekly 条写回已答
    const weeklyRow = page.locator('.inbox-item').filter({ hasText: WEEKLY_QUESTION });
    await weeklyRow.locator('.inbox-question').click();
    await expect(input).toBeFocused();
    await input.fill('这一周睡得太晚了。');
    await page.keyboard.press('Enter');
    await expect(page.locator('.inbox-item')).toHaveCount(1);
    await expect(page.locator('.question-inbox .inbox-count')).toHaveText(inboxCountLabel(1));

    const ledgerAfter = await readQuestions(page);
    expect(ledgerAfter.find((q) => q.text === WEEKLY_QUESTION)?.answeredAt).toBeGreaterThan(0);
    const afterWeekly = await storedNotes(page);
    const weeklyReply = afterWeekly.find((n) => n.content.includes('这一周睡得太晚了。'));
    expect(weeklyReply?.content).toBe('这一周睡得太晚了。');
    const allEvents = await readEvents(page);
    expect(allEvents.filter((e) => e.type === 'review_reply')).toHaveLength(2);
    expect(allEvents.filter((e) => e.type === 'review_reply')[1]?.meta?.source).toBe('weekly');
    expect(errors).toEqual([]);
  });

  test('今日一问「去输入台写」把问题预填进首页输入台；直接回应后当天不再出现（刷新后仍不出现）', async ({ page }) => {
    const errors = trackErrors(page);
    await seedLlm(page, false);
    await waitReady(page);
    const daily = statsDailyQuestion(Date.now());
    await openReview(page);

    const toggle = page.locator('.question-inbox .inbox-toggle');
    await expect(page.locator('.question-inbox .inbox-count')).toHaveText(inboxCountLabel(1));
    await toggle.click();
    await expect(page.locator('.inbox-item')).toHaveCount(1);
    await expect(page.locator('.inbox-item .inbox-source')).toHaveText(INBOX_COPY.sourceDaily);
    await page.locator('.inbox-question').click();
    await expect(page.locator('.question-inbox .inbox-input')).toBeFocused();

    await page.getByRole('button', { name: INBOX_COPY.prefill, exact: true }).click();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/');
    const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
    await expect(composer).toBeVisible();
    await expect(composer).toContainText(daily);

    // 回到回顾页直接回应今日一问
    await openReview(page);
    await page.locator('.question-inbox .inbox-toggle').click();
    await page.locator('.inbox-question').click();
    const input = page.locator('.question-inbox .inbox-input');
    await expect(input).toBeFocused();
    await input.fill('慢一点也算在走。');
    await page.keyboard.press('Enter');
    await expect(page.locator('.inbox-empty')).toHaveText(INBOX_COPY.empty);
    await expect(page.locator('.question-inbox .inbox-count')).toHaveCount(0);

    const today = await page.evaluate(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    expect(await page.evaluate((key) => localStorage.getItem(key), DAILY_ANSWERED_KEY)).toBe(today);
    const notes = await storedNotes(page);
    const reply = notes.find((n) => n.content.includes('慢一点也算在走。'));
    expect(reply?.content).toBe('慢一点也算在走。');
    const events = await readEvents(page);
    expect(events.find((e) => e.type === 'review_reply')?.meta?.source).toBe('daily');

    // 刷新后今天仍不出现今日一问
    await page.reload();
    await waitReady(page);
    await openReview(page);
    await expect(page.locator('.question-inbox .inbox-count')).toHaveCount(0);
    await page.locator('.question-inbox .inbox-toggle').click();
    await expect(page.locator('.inbox-empty')).toHaveText(INBOX_COPY.empty);
    await expect(page.locator('.inbox-item')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('大模型总开关关闭时只留卡里与今日一问，周记的一问不显示', async ({ page }) => {
    const errors = trackErrors(page);
    await seedLlm(page, false);
    const now = Date.now();
    await seedNotes(page, [{ id: ID.memo, content: `#读书 ${MEMO_QUESTION}`, createdAt: now - 10 * DAY }]);
    await seedWeeklyQuestion(page, now - 20 * DAY);
    await openReview(page);

    await expect(page.locator('.question-inbox .inbox-count')).toHaveText(inboxCountLabel(2));
    await page.locator('.question-inbox .inbox-toggle').click();
    await expect(page.locator('.inbox-item')).toHaveCount(2);
    await expect(page.locator('.inbox-item .inbox-source')).toHaveText([INBOX_COPY.sourceDaily, INBOX_COPY.sourceMemo]);
    await expect(page.locator('.inbox-source.is-weekly')).toHaveCount(0);
    await expect(page.locator('.question-inbox')).not.toContainText(WEEKLY_QUESTION);
    expect(errors).toEqual([]);
  });

  test('没有未答问题时收起行仍是一行入口，展开给安静空态；aria-controls 指向面板', async ({ page }) => {
    const errors = trackErrors(page);
    await seedLlm(page, false);
    await page.addInitScript(() => {
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.setItem('note.recall.dailyAnswered', today);
    });
    await waitReady(page);
    await openReview(page);

    const toggle = page.locator('.question-inbox .inbox-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toContainText(INBOX_COPY.title);
    await expect(page.locator('.question-inbox .inbox-count')).toHaveCount(0);
    await expect(page.locator('.inbox-panel')).toHaveCount(0);
    const panelId = await toggle.getAttribute('aria-controls');
    expect(panelId).toBeTruthy();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const panel = page.locator(`[id="${panelId}"]`);
    await expect(panel).toBeVisible();
    await expect(panel.locator('.inbox-empty')).toHaveText(INBOX_COPY.empty);
    await expect(panel.locator('.inbox-done')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
