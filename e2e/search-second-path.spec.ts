import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY, SEARCH_OLD_COPY } from '../apps/web/src/design/copy.ts';
import { makeNote, trackErrors, waitReady } from './helpers.ts';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const DAY = 86_400_000;
const ID = {
  bookA: '77777777-7777-4777-8777-000000000001',
  bookB: '77777777-7777-4777-8777-000000000002',
  think: '77777777-7777-4777-8777-000000000003',
};

async function seriousViolations(page: Page) {
  await page.waitForTimeout(340);
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

async function openSearch(page: Page, text: string) {
  await page.keyboard.press(`${MOD}+k`);
  const input = page.getByRole('combobox', { name: '搜索' });
  await input.waitFor({ state: 'visible' });
  await input.fill(text);
}

async function seedOld(page: Page, id: string, content: string, daysAgo: number) {
  const note = makeNote(id, content, Date.now() - daysAgo * DAY);
  await page.evaluate((n) => {
    const store = (window as unknown as { __noteTest?: { store: { putNote: (x: unknown) => void } } }).__noteTest
      ?.store;
    store?.putNote(n);
  }, note);
}

async function storedNotes(page: Page): Promise<Array<{ id: string; content: string }>> {
  return page.evaluate(() => {
    const store = (
      window as unknown as { __noteTest?: { store: { listNotes: () => Array<{ id: string; content: string }> } } }
    )?.__noteTest?.store;
    return store ? store.listNotes().map((n) => ({ id: n.id, content: n.content })) : [];
  });
}

test.describe('搜索第二条路：翻一张旧笺与标签 / 主题出口（M173-03）', () => {
  test('零结果在标签约束内翻旧笺、换一张、写一句落新卡、读一读打开原卡；标签与主题 chips 可重搜', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await seedOld(page, ID.bookA, '#读书 卡片笔记写作法：记下来只是开始。', 12);
    await seedOld(page, ID.bookB, '#读书 旧笔记第二张：愿意回头看才算数。', 20);
    await seedOld(page, ID.think, '#思考 另一条思考。', 15);
    await waitReady(page);

    // 零结果：带标签约束 + 不存在的关键词 → 旧笺池只含 #读书 的两张
    await openSearch(page, '#读书 完全不存在xyz');
    const dialog = page.getByRole('dialog', { name: COPY.searchTitle });
    await expect(dialog.locator('.search-empty')).toBeVisible();
    await dialog.getByRole('button', { name: COPY.searchRecoverOld }).click();
    const old = dialog.locator('.search-old-note');
    await expect(old).toBeVisible();
    const firstText = (await old.locator('.search-old-body').innerText()).trim();
    expect(firstText).toMatch(/卡片笔记写作法|愿意回头看/);
    expect(firstText).not.toContain('另一条思考');
    expect(await seriousViolations(page)).toEqual([]);

    // 换一张：换成约束池里的另一张
    await old.getByRole('button', { name: SEARCH_OLD_COPY.shuffle }).click();
    await expect(old.locator('.search-old-body')).not.toHaveText(firstText);
    const secondText = (await old.locator('.search-old-body').innerText()).trim();
    expect(secondText).toMatch(/卡片笔记写作法|愿意回头看/);
    const targetId = secondText.includes('卡片笔记') ? ID.bookA : ID.bookB;

    // 写一句：落成带原卡 @提及 的新笔记，旧笺保留并给「已记下」
    await old.getByRole('button', { name: SEARCH_OLD_COPY.reply }).click();
    await old.locator('textarea').fill('这句话值得再想想');
    await old.locator('textarea').press('Enter');
    await expect(old.locator('.search-old-done')).toHaveText(SEARCH_OLD_COPY.replyDone);
    const notes = await storedNotes(page);
    const reply = notes.find((n) => n.content.includes('这句话值得再想想'));
    expect(reply?.content).toContain(`(note:${targetId})`);

    // 读一读：关闭搜索并打开原卡
    await old.getByRole('button', { name: SEARCH_OLD_COPY.read }).click();
    await expect(page.getByRole('dialog', { name: COPY.searchTitle })).toHaveCount(0);
    await expect.poll(() => new URL(page.url()).hash).toContain(`/note/${targetId}`);

    // 标签 chip：点 #思考 重搜并命中
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await page.waitForTimeout(150);
    await openSearch(page, '完全不存在xyz');
    const reopened = page.getByRole('dialog', { name: COPY.searchTitle });
    await expect(reopened.locator('.search-empty')).toBeVisible();
    await reopened.getByRole('group', { name: COPY.searchRecoverTags }).getByRole('button', { name: '#思考' }).click();
    await expect(page.getByRole('combobox', { name: '搜索' })).toHaveValue('#思考');
    await expect(reopened.locator('.result-item')).toHaveCount(1);
    await expect(reopened.locator('.result-item')).toContainText('另一条思考');

    // 存为主题：先收起标签补全浮层（它会盖住保存按钮），保存后进入主题页
    const searchInput = page.getByRole('combobox', { name: '搜索' });
    await searchInput.click();
    await searchInput.press('Escape');
    await reopened.getByRole('button', { name: COPY.topicSave }).click();
    await reopened.getByRole('textbox', { name: COPY.topicNameLabel }).fill('思考主题');
    await reopened.getByRole('button', { name: COPY.topicSaveConfirm }).click();
    await expect(page.getByRole('dialog', { name: COPY.searchTitle })).toHaveCount(0);
    await expect.poll(() => new URL(page.url()).hash).toContain('/topic/');

    await page.evaluate(() => {
      location.hash = '#/';
    });
    await page.waitForTimeout(150);
    await openSearch(page, '完全不存在xyz');
    const again = page.getByRole('dialog', { name: COPY.searchTitle });
    await expect(again.locator('.search-empty')).toBeVisible();
    await again
      .getByRole('group', { name: COPY.searchRecoverTopics })
      .getByRole('button', { name: '思考主题' })
      .click();
    await expect(page.getByRole('combobox', { name: '搜索' })).toHaveValue('#思考');
    await expect(again.locator('.result-item')).toHaveCount(1);

    // 搜索空态：清空查询后同样有标签 / 主题 chips，点标签 chip 直接重搜
    await page.getByRole('combobox', { name: '搜索' }).fill('');
    await expect(again.locator('.search-suggest')).toBeVisible();
    await again.getByRole('group', { name: COPY.searchRecoverTags }).getByRole('button', { name: '#读书' }).click();
    await expect(page.getByRole('combobox', { name: '搜索' })).toHaveValue('#读书');
    await expect(again.locator('.result-item')).toHaveCount(2);
    expect(errors).toEqual([]);
  });
});

test.describe('触屏上的搜索第二条路（M173-03）', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('翻一张旧笺、旧笺动作与 chips 命中区 ≥ 44px，浮层不横向溢出', async ({ page }) => {
    await waitReady(page);
    await seedOld(page, ID.bookA, '#读书 卡片笔记写作法：记下来只是开始。', 12);
    await seedOld(page, ID.think, '#思考 另一条思考。', 15);
    await waitReady(page);
    await openSearch(page, '完全不存在xyz');
    const dialog = page.getByRole('dialog', { name: COPY.searchTitle });
    await expect(dialog.locator('.search-empty')).toBeVisible();
    const pick = dialog.getByRole('button', { name: COPY.searchRecoverOld });
    await page.waitForTimeout(340);
    expect((await pick.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    const chip = dialog.getByRole('group', { name: COPY.searchRecoverTags }).getByRole('button').first();
    expect((await chip.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

    await pick.tap();
    const old = dialog.locator('.search-old-note');
    await expect(old).toBeVisible();
    const reply = old.getByRole('button', { name: SEARCH_OLD_COPY.reply });
    expect((await reply.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
