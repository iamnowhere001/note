import { expect, test, type Page } from '@playwright/test';
import { composerDailyAria, COPY, statsDailyQuestion } from '../apps/web/src/design/copy.ts';
import { SEND_KEY, trackErrors, waitReady } from './helpers.ts';

const COMPOSER = '[aria-label="笔记内容"][contenteditable]';

async function storedNotes(page: Page): Promise<Array<{ content: string }>> {
  return page.evaluate(() => {
    const store = (window as unknown as { __noteTest?: { store: { listNotes: () => Array<{ content: string }> } } })
      .__noteTest?.store;
    return store ? store.listNotes().map((n) => ({ content: n.content })) : [];
  });
}

test.describe('输入台生活入口（M173-02）', () => {
  test('今日一问芯片：点击预填不写正文、不覆盖已有草稿；发出后芯片回归', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const question = statsDailyQuestion(Date.now());
    const composer = page.locator(COMPOSER);
    const chip = page.getByRole('button', { name: composerDailyAria(question) });
    await expect(chip).toBeVisible();
    await expect(chip).toContainText(COPY.composerDailyKicker);
    await expect(chip).toContainText(question);

    // 空草稿点击：问题落进输入台并聚焦，芯片不再可点（显示已填入）；不自动发出
    await chip.click();
    await expect(composer).toContainText(question);
    await expect(composer).toBeFocused();
    await expect(chip).toBeDisabled();
    await expect(chip).toContainText(COPY.composerDailyUsed);
    await expect(page.locator('.memo-item')).toHaveCount(0);

    // 已有草稿时追加问题，不覆盖原草稿
    await composer.fill('先记一句。');
    await composer.press('Escape');
    await expect(chip).toBeEnabled();
    await chip.click();
    await expect(composer).toContainText(question);
    await expect(composer).toContainText('先记一句。');
    await expect(composer).toBeFocused();
    await expect(chip).toBeDisabled();

    await page.keyboard.type('现在回头想，节奏比工具重要。');
    await composer.press(SEND_KEY);
    await expect.poll(async () => (await storedNotes(page)).length).toBe(1);
    const [note] = await storedNotes(page);
    expect(note?.content).toContain(question);
    expect(note?.content).toContain('现在回头想，节奏比工具重要。');
    await expect(page.locator('.memo-item').first()).toContainText(question);
    // 发出后草稿已清空，今日一问芯片重新可点
    await expect(chip).toBeEnabled();
    await expect(chip).toContainText(COPY.composerDailyFill);
    expect(errors).toEqual([]);
  });

  test('空态第二行「已有 flomo / 备份？去导入」直达设置 › 导入导出', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const link = page.getByRole('button', { name: COPY.emptyImportLink });
    await expect(link).toBeVisible();
    await link.click();
    const dialog = page.getByRole('dialog', { name: COPY.settingsTitle });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: COPY.settingsSecTransfer })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('不可用环境（浏览器）不渲染语音按钮', async ({ page }) => {
    await waitReady(page);
    await expect(page.locator('.composer')).toBeVisible();
    await expect(page.locator('.composer-voice')).toHaveCount(0);
    await expect(page.getByRole('button', { name: COPY.captureVoiceButton })).toHaveCount(0);
  });
});
