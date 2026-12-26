import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { kbExportFileName } from '../apps/web/src/domain/docs/export.ts';
import { readZip } from '../apps/web/src/domain/transfer/zip.ts';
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

async function createDoc(page: Page, title: string, body: string): Promise<void> {
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await page.locator('.docs-editor-title').fill(title);
  await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.insertText(body);
  await page.waitForTimeout(700);
  await page.keyboard.press('Meta+Enter');
  await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
}

async function openKbHome(page: Page): Promise<void> {
  await page.getByRole('link', { name: DOCS_COPY.docsKbNavHome, exact: true }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  await expect(page.locator('.docs-kb-home-head')).toBeVisible();
}

async function readDownload(download: { path(): Promise<string | null> }): Promise<Buffer> {
  const path = await download.path();
  expect(path).not.toBeNull();
  return readFileSync(path as string);
}

test.describe('文档与知识库 Markdown 导出（M102-01）', () => {
  test('文档页「…」菜单导出单篇 Markdown，编辑态未保存的内容也会写入文件', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '导出库');
    await createDoc(page, '《出埃及记》/笔记', '第一段正文');

    const toolbar = page.locator('.docs-toolbar');
    await toolbar.getByRole('button', { name: DOCS_COPY.docsMoreMenu, exact: true }).click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsMoreMenu });
    await expect(menu.getByRole('menuitem', { name: DOCS_COPY.docsExportDoc, exact: true })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      menu.getByRole('menuitem', { name: DOCS_COPY.docsExportDoc, exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('《出埃及记》-笔记.md');
    const text = new TextDecoder().decode(await readDownload(download));
    expect(text).toContain('# 《出埃及记》/笔记');
    expect(text).toContain('第一段正文');
    await expect(page.locator('.toast')).toContainText(DOCS_COPY.docsDocExported('《出埃及记》-笔记.md'));

    // 编辑中立刻导出：不等 400ms 防抖，应先 flush 再取最新内容
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.press('End');
    await page.keyboard.insertText('新增未保存内容');
    await toolbar.getByRole('button', { name: DOCS_COPY.docsMoreMenu, exact: true }).click();
    const [edited] = await Promise.all([
      page.waitForEvent('download'),
      page
        .getByRole('menu', { name: DOCS_COPY.docsMoreMenu })
        .getByRole('menuitem', { name: DOCS_COPY.docsExportDoc, exact: true })
        .click(),
    ]);
    const editedText = new TextDecoder().decode(await readDownload(edited));
    expect(editedText).toContain('新增未保存内容');
    expect(errors).toEqual([]);
  });

  test('知识库首页「…」菜单批量导出：默认全选、可取消部分文档，ZIP 内一篇一个 Markdown', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '批量库');
    await createDoc(page, '文档一', '甲的正文');
    await createDoc(page, '文档二', '乙的正文');
    await createDoc(page, '文档三', '丙的正文');
    await openKbHome(page);

    await page.getByRole('button', { name: DOCS_COPY.docsKbActions, exact: true }).click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsKbActions });
    await expect(menu.getByRole('menuitem', { name: DOCS_COPY.docsExportKb, exact: true })).toBeEnabled();
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsExportKb, exact: true }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: DOCS_COPY.docsKbExportTitle })).toBeVisible();
    await expect(dialog.getByText(DOCS_COPY.docsKbExportCount(3, 3))).toBeVisible();
    await expect(dialog.getByRole('checkbox')).toHaveCount(3);
    for (const name of ['文档一', '文档二', '文档三']) {
      await expect(dialog.getByRole('checkbox', { name })).toBeChecked();
    }

    // 取消「文档二」后导出计数与按钮同步，ZIP 只含选中文档
    await dialog.getByRole('checkbox', { name: '文档二' }).uncheck();
    await expect(dialog.getByText(DOCS_COPY.docsKbExportCount(2, 3))).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: DOCS_COPY.docsKbExportConfirm(2) }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(kbExportFileName('批量库'));
    const files = readZip(new Uint8Array(await readDownload(download)));
    const dec = new TextDecoder();
    expect(files.map((f) => f.path).sort()).toEqual(['文档一.md', '文档三.md']);
    const byName = new Map(files.map((f) => [f.path, dec.decode(f.data)]));
    expect(byName.get('文档一.md')).toBe('# 文档一\n\n甲的正文\n');
    expect(byName.get('文档三.md')).toBe('# 文档三\n\n丙的正文\n');
    await expect(page.locator('.toast')).toContainText(DOCS_COPY.docsKbExportDone(2));

    // 全不选时导出按钮禁用，可再全选恢复
    await page.getByRole('button', { name: DOCS_COPY.docsKbActions, exact: true }).click();
    await page
      .getByRole('menu', { name: DOCS_COPY.docsKbActions })
      .getByRole('menuitem', { name: DOCS_COPY.docsExportKb, exact: true })
      .click();
    const dialog2 = page.getByRole('dialog');
    await dialog2.getByRole('button', { name: DOCS_COPY.docsKbExportClearSelection }).click();
    await expect(dialog2.getByText(DOCS_COPY.docsKbExportCount(0, 3))).toBeVisible();
    await expect(dialog2.getByRole('button', { name: DOCS_COPY.docsKbExportConfirm(0) })).toBeDisabled();
    await dialog2.getByRole('button', { name: DOCS_COPY.docsKbExportSelectAll }).click();
    await expect(dialog2.getByText(DOCS_COPY.docsKbExportCount(3, 3))).toBeVisible();
    await dialog2.getByRole('button', { name: DOCS_COPY.docsCancel, exact: true }).click();
    await expect(dialog2).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('空知识库的「导出知识库」菜单项禁用', async ({ page }) => {
    await waitReady(page);
    await createKb(page, '空库');
    await page.getByRole('button', { name: DOCS_COPY.docsKbActions, exact: true }).click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsKbActions });
    await expect(menu.getByRole('menuitem', { name: DOCS_COPY.docsExportKb, exact: true })).toBeDisabled();
  });
});