import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

async function createKb(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(title);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

test.describe('知识库批量导入 Markdown（M73-01）', () => {
  test('左栏「+」菜单导入多个 Markdown：一个文件一篇文档、跳过非法文件并汇总', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '导入库');

    // 「+」菜单保留新建文档，并新增导入 Markdown 入口（多选文件）
    await page.locator('.docs-rail-new').click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsNewMenuLabel });
    await expect(menu.getByRole('menuitem', { name: DOCS_COPY.docsNewDoc })).toBeVisible();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      menu.getByRole('menuitem', { name: DOCS_COPY.docsImportMarkdown }).click(),
    ]);
    expect(chooser.isMultiple()).toBe(true);
    await chooser.setFiles([
      { name: '探索和生发.md', mimeType: 'text/markdown', buffer: Buffer.from('# 探索和生发\n\n第一段正文', 'utf8') },
      { name: '带属性.md', mimeType: 'text/markdown', buffer: Buffer.from('---\ntitle: 属性标题\n---\n正文二', 'utf8') },
      { name: '坏编码.md', mimeType: 'text/markdown', buffer: Buffer.from([0xc3, 0x28, 0xff]) },
      { name: '不是文档.txt', mimeType: 'text/plain', buffer: Buffer.from('忽略', 'utf8') },
    ]);

    const toast = page.locator('.toast');
    await expect(toast).toContainText(DOCS_COPY.docsImportDone(2));
    await expect(toast).toContainText(DOCS_COPY.docsImportSkipEncoding(1));
    await expect(toast).toContainText(DOCS_COPY.docsImportSkipType(1));

    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    await expect(tree.locator('[data-doc-row]')).toHaveCount(2);
    await expect(tree.getByText('探索和生发')).toBeVisible();
    await expect(tree.getByText('属性标题')).toBeVisible();

    // 打开导入的文档：H1 成为标题且正文不再重复 H1
    await tree.getByText('探索和生发').click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
    await expect(page.getByRole('heading', { name: '探索和生发' })).toBeVisible();
    await expect(page.getByText('第一段正文')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('「+」菜单的新建文档仍即时创建并进入未命名文档', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '新建库');

    await page.locator('.docs-rail-new').click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
    await expect(page.getByRole('heading', { name: DOCS_COPY.docsUnnamed })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
