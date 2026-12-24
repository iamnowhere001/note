import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function openNewDoc(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(title);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await expect(page.getByRole('heading', { name: DOCS_COPY.docsUnnamed })).toBeVisible();
}

test.describe('文档图片粘贴上传与附件归属（M68-03）', () => {
  test('工具栏选图插入 attachment: 图片并本地回显，保存刷新后仍在', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '图片文档');
    await expect(page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true })).toBeVisible();
    await expect(async () => {
      await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
      await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-mode', 'wysiwyg', { timeout: 1500 });
    }).toPass({ timeout: 15000 });
    await page.locator('.ProseMirror').click();
    await page.keyboard.type('图片上文');

    await page
      .locator('.docs-file-input')
      .setInputFiles({ name: '截图.png', mimeType: 'image/png', buffer: PNG_1X1 });
    const img = page.locator('.ProseMirror img.docs-image-el');
    await expect(img).toBeVisible();
    await expect(img).toHaveAttribute('alt', '截图');
    await page.waitForTimeout(700);

    // 源码模式可见 attachment: 引用
    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    await expect(page.locator('.cm-content')).toContainText('attachment:');
    await expect(page.locator('.cm-content')).toContainText('![截图]');
    await page.getByRole('button', { name: DOCS_COPY.docsWysiwygMode, exact: true }).click();
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);

    await page.reload();
    await expect(page.locator('.docs-paper img.docs-image-el')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('无法解码的图片显示失败占位可重试；超过 5MB 的图片提示并跳过', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '图片限额');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    await page.locator('.ProseMirror').click();

    await page
      .locator('.docs-file-input')
      .setInputFiles({ name: '坏图.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    const retryBtn = page.getByRole('button', { name: DOCS_COPY.docsImageUploadFailed });
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();
    await expect(retryBtn).toBeVisible();

    const big = Buffer.alloc(5 * 1024 * 1024 + 1, 1);
    await page.locator('.docs-file-input').setInputFiles({ name: '大图.png', mimeType: 'image/png', buffer: big });
    await expect(page.locator('.docs-editor-notice')).toContainText('超过 5MB');
    await expect(page.locator('.ProseMirror img.docs-image-el')).toHaveCount(0);
  });
});
