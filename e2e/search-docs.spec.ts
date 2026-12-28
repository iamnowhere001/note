import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { sendNote, waitReady } from './helpers.ts';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

async function createKbAndDoc(page: Page, kbTitle: string, docTitle: string, body: string) {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const kbDialog = page.getByRole('dialog');
  await kbDialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(kbTitle);
  await kbDialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page.getByRole('heading', { name: kbTitle })).toBeVisible();
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await page.locator('.docs-editor-title').fill(docTitle);
  await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.insertText(body);
  await page.waitForTimeout(700);
  await page.keyboard.press('Meta+Enter');
  await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
}

test.describe('本地搜索：文档分组（ADR-0050）', () => {
  test('中文 1–2 字可命中标题与去 Markdown 正文，点击打开文档；带卡片筛选语法隐藏文档分组', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '卡片里的睡眠记录');
    await createKbAndDoc(page, '健康知识库', '昨夜睡眠复盘', '# 昨晚\n今天**深度睡眠**不错，睡了 8 小时');

    await page.keyboard.press(`${MOD}+k`);
    const input = page.getByRole('combobox', { name: '搜索' });
    await input.waitFor({ state: 'visible' });
    const dialog = page.getByRole('dialog', { name: COPY.searchTitle });

    await input.fill('睡眠');
    const docGroup = dialog.locator('.search-doc-group');
    await expect(docGroup).toBeVisible();
    await expect(docGroup).toContainText(COPY.searchDocsGroup);
    await expect(docGroup).toContainText('健康知识库');
    await expect(docGroup).toContainText('昨夜睡眠复盘');
    await expect(docGroup.locator('mark')).toContainText('睡眠');
    // 卡片结果仍保留
    await expect(dialog.locator('#search-result-list .result-item')).toContainText('卡片里的睡眠记录');

    // 单字「眠」同样可搜到文档（1–2 字走全表后过滤）
    await input.fill('眠');
    await expect(dialog.locator('.search-doc-group')).toContainText('昨夜睡眠复盘');

    // 带 #标签 等卡片筛选语法时隐藏文档分组
    await input.fill('#健康 睡眠');
    await expect(dialog.locator('.search-doc-group')).toHaveCount(0);

    await input.fill('睡眠');
    await expect(dialog.locator('.search-doc-group')).toBeVisible();
    await dialog.locator('#search-doc-list .result-item').first().click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
    await expect(page.getByRole('heading', { name: '昨夜睡眠复盘' })).toBeVisible();
    await expect(page.getByRole('article')).toContainText('深度睡眠');
  });
});
