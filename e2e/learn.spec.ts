import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function seriousViolations(page: import('@playwright/test').Page) {
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

test.describe('学习 · 九讲', () => {
  test('侧栏学习入口：三卷九讲地图、讲义桥接、写笔记回到时间线', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#学习 用 ICAP 框架复盘：摘抄只是主动层，建构要写自己的例子。');

    await page.getByRole('button', { name: COPY.navLearn, exact: true }).click();
    await expect(page).toHaveURL(/#\/learn$/);
    // 思维工具首页 → 学习教育板块里的「学习 · 九讲」子类目 → 九讲地图
    await expect(page.locator('.tools-group')).toHaveCount(11);
    await page.locator('.tools-group-head').filter({ has: page.locator('.tools-card-name', { hasText: '学习教育' }) }).click();
    await page.locator('.tools-subcat-map').click();
    await expect(page).toHaveURL(/#\/learn\/jiujiang$/);
    await expect(page.locator('.learn-chapter')).toHaveCount(3);
    await expect(page.locator('.learn-card')).toHaveCount(9);

    await page.locator('.learn-card', { hasText: 'ICAP 框架' }).click();
    await expect(page).toHaveURL(/#\/learn\/icap$/);
    await expect(page.locator('.learn-lesson-title')).toHaveText('ICAP 框架');

    // 桥接：命中的用户笔记与高亮词
    const bridgeItem = page.locator('.learn-bridge-item').first();
    await expect(bridgeItem).toContainText('摘抄只是主动层');
    await expect(bridgeItem.locator('.learn-mark').first()).toBeVisible();

    // 已读 / 已练进度
    const readToggle = page.locator('.learn-read-toggle');
    await readToggle.click();
    await expect(readToggle).toHaveAttribute('aria-pressed', 'true');
    const practiceToggle = page.locator('.learn-practice-toggle');
    await practiceToggle.click();
    await expect(practiceToggle).toHaveAttribute('aria-pressed', 'true');
    const progress = await page.evaluate(() => localStorage.getItem('note.learn.progress'));
    expect(progress).toContain('icap');

    // 写一条笔记：自动带 #学习 标签，回到时间线
    await page.locator('.learn-write-input').fill('用自己的话讲一遍，再找人讨论。');
    await page.locator('.learn-write button[type="submit"]').click();
    await expect(page.locator('.learn-write-status')).toContainText(COPY.learnWriteDone);
    await page.locator('.learn-write-status button').click();
    await expect(page).toHaveURL(/#\/$/);
    const card = page.locator('.memo-item', { hasText: '用自己的话讲一遍' });
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('#学习');
    expect(errors).toEqual([]);
  });

  test('学习体检：九题 → 三问画像与推荐三讲，刷新后保留结果', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/learn/check';
    });
    await expect(page.locator('.learn-check-intro')).toBeVisible();
    await page.getByRole('button', { name: COPY.learnCheckStart, exact: true }).click();

    for (let i = 0; i < 9; i += 1) {
      await expect(page.locator('.learn-check-progress')).toContainText(`${i + 1} / 9`);
      await page.locator('.learn-option').nth(i % 4).click();
      const next = page.locator('.learn-quiz-nav .btn-primary');
      await expect(next).toBeEnabled();
      await next.click();
    }

    await expect(page.locator('.learn-result-title')).toHaveText(COPY.learnCheckResultTitle);
    await expect(page.locator('.learn-result-insight')).not.toBeEmpty();
    await expect(page.locator('.learn-result-at')).toContainText('测于');
    await expect(page.locator('.learn-dim')).toHaveCount(3);
    await expect(page.locator('.learn-rec')).toHaveCount(3);
    await expect(page.locator('.learn-rec-meta').first()).toContainText('第 ');
    const saved = await page.evaluate(() => localStorage.getItem('note.learn.check'));
    const record = JSON.parse(saved ?? '{}') as { answers?: unknown[]; at?: number };
    expect(record.answers).toHaveLength(9);
    expect(record.at).toBeGreaterThan(0);

    await page.reload();
    await expect(page.locator('.learn-result-title')).toBeVisible();
    await expect(page.locator('.learn-result-at')).toContainText('测于');
    await page.getByRole('button', { name: COPY.learnCheckAgain }).click();
    await expect(page.locator('.learn-quiz-prompt')).toContainText('读完一段有难度的材料');
    // 再测一次先保留旧结果，中途离开仍可回到上次画像
    expect(await page.evaluate(() => localStorage.getItem('note.learn.check'))).toBe(saved);

    // 回到地图：体检入口显示上次画像摘要
    await page.evaluate(() => {
      location.hash = '#/learn/jiujiang';
    });
    await expect(page.locator('.learn-check-banner-text')).toContainText('上次画像：');
    await expect(page.locator('.learn-check-banner .btn')).toHaveText(COPY.learnCheckEntryHas);
    expect(errors).toEqual([]);
  });

  test('学习地图、讲义与体检没有 serious / critical 无障碍违规', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#学习 用 ICAP 框架复盘：摘抄只是主动层，建构要写自己的例子。');
    await page.evaluate(() => {
      location.hash = '#/learn/jiujiang';
    });
    await expect(page.locator('.learn-atlas')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.evaluate(() => {
      location.hash = '#/learn/autonomy';
    });
    await expect(page.locator('.learn-lesson-title')).toHaveText('自主支持');
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.evaluate(() => {
      location.hash = '#/learn/check';
    });
    await expect(page.locator('.learn-check-intro')).toBeVisible();
    await page.getByRole('button', { name: COPY.learnCheckStart, exact: true }).click();
    await page.locator('.learn-option').first().click();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    for (let i = 0; i < 9; i += 1) {
      if (i > 0) await page.locator('.learn-option').nth(i % 4).click();
      await page.locator('.learn-quiz-nav .btn-primary').click();
    }
    await expect(page.locator('.learn-result-title')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    // 深色主题下讲义页同样通过
    await page.evaluate(() => localStorage.setItem('note.theme', 'dark'));
    await page.evaluate(() => {
      location.hash = '#/learn/load';
    });
    await page.reload();
    await expect(page.locator('.learn-lesson-title')).toHaveText('认知负荷理论');
    await page.waitForTimeout(400);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
});
