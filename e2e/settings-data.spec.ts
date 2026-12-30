import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { readZip } from '../apps/web/src/domain/transfer/zip.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function createKbAndDoc(page: import('@playwright/test').Page, kbTitle: string, docTitle: string, body: string) {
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

test.describe('设置：导入导出与缓存两个页签', () => {
  test('导入导出：打包概况、导出结果、选中备份后行内确认导入', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '导入导出测试笔记一');
    await sendNote(page, '导入导出测试笔记二');
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.getByRole('button', { name: '导入导出' }).click();
    await expect(dialog.getByRole('heading', { name: '导入导出' })).toBeVisible();
    await expect(dialog).toContainText('将打包 2 条笔记、0 张图片');
    await expect(dialog).toContainText('尚未在这台设备导出过备份');
    // 本机进度默认随备份导出，也可取消勾选
    await expect(dialog.getByLabel(COPY.dataExportIncludeProgress)).toBeChecked();
    await expect(dialog).toContainText(COPY.dataPackProgress);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: '导出 ZIP' }).click(),
    ]);
    const zipPath = await download.path();
    expect(zipPath).toBeTruthy();
    const zipBytes = readFileSync(zipPath!);
    expect(readZip(new Uint8Array(zipBytes)).some((f) => f.path === 'progress.json')).toBe(true);
    await expect(dialog.getByRole('status').filter({ hasText: '已导出 note-backup-' })).toBeVisible();
    await expect(dialog).toContainText('上次导出：刚刚');

    // 选中刚导出的 ZIP：先出现预览校验与文件信息，焦点落在「确认导入」
    await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
      name: 'note-backup.zip',
      mimeType: 'application/zip',
      buffer: zipBytes,
    });
    const stage = dialog.getByRole('region', { name: '已选择的备份文件' });
    await expect(stage).toBeVisible();
    await expect(stage).toContainText('note-backup.zip');
    await expect(stage).toContainText('ZIP 备份');
    await expect(stage).toContainText('完整性校验通过');
    await expect(stage).toContainText('笔记 2 条');
    await expect(stage).toContainText('本机进度');
    await expect(stage).toContainText('备份包含本机进度');
    await expect(stage).toContainText('导入会覆盖这台设备上的本地数据');
    await expect(stage.getByRole('button', { name: '确认导入' })).toBeFocused();

    await stage.getByRole('button', { name: '确认导入' }).click();
    await expect(stage).toHaveCount(0);
    await expect(dialog.getByRole('status').filter({ hasText: '已导入 2 条笔记。' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('导入确认 Esc 只取消确认；缓存页展示占用并完成清理与清空确认', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '缓存页测试笔记');
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });

    // 导入预览按 Esc 只取消确认区，不关闭设置弹窗
    await dialog.getByRole('button', { name: '导入导出' }).click();
    await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
      name: '待确认.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ v: 1, notes: {}, pending: {}, setting: null, meta: {} })),
    });
    const stage = dialog.getByRole('region', { name: '已选择的备份文件' });
    await expect(stage).toBeVisible();
    await expect(stage.getByRole('button', { name: '确认导入' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(stage).toHaveCount(0);
    await expect(dialog).toBeVisible();

    // 无效文件直接提示错误，不进入确认区
    await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('not json'),
    });
    await expect(dialog.getByRole('alert')).toContainText('不是有效的 note 备份文件');
    await expect(stage).toHaveCount(0);

    // 切到存储与缓存页：占用进度、笔记数与图片缓存
    await dialog.getByRole('button', { name: '存储与缓存' }).click();
    await expect(dialog.getByRole('heading', { name: '存储与缓存' })).toBeVisible();
    await expect(dialog.getByRole('progressbar', { name: '本机存储占用比例' })).toBeVisible();
    await expect(dialog).toContainText('笔记 1 条');
    await expect(dialog).toContainText('图片缓存');

    // 清理图片缓存：行内给出结果
    await dialog.getByRole('button', { name: '清理图片缓存' }).click();
    await expect(dialog.getByRole('status').filter({ hasText: '没有可清理的图片缓存。' })).toBeVisible();

    // 清空本地数据：行内二次确认，本机模式提供「先导出备份」，Esc 可取消
    await dialog.getByRole('button', { name: '清空本地数据' }).click();
    await expect(dialog.getByText('确认清空全部笔记、知识库文档与附件？')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '先导出备份' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('button', { name: '清空本地数据' })).toBeVisible();
    await expect(dialog).toBeVisible();

    // 确认清空后给出结果并刷新笔记数
    await dialog.getByRole('button', { name: '清空本地数据' }).click();
    await dialog.getByRole('button', { name: '确认清空' }).click();
    await expect(dialog.getByRole('status').filter({ hasText: '已清空 1 条笔记与本地数据。' })).toBeVisible();
    await expect(dialog).toContainText('笔记 0 条');
    expect(errors).toEqual([]);
  });

  test('导入备份：JSON 预览、切换合并导入后只新增缺少笔记', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '本机已有笔记');
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.getByRole('button', { name: '导入导出' }).click();
    const backup = JSON.stringify({
      app: 'note',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      notes: [
        { id: 'merged-1', content: '合并新增笔记', createdAt: 1700000000000, attachmentIds: [] },
        {
          id: 'merged-trash',
          content: '回收站笔记',
          createdAt: 1700000001000,
          deletedAt: 1700000002000,
          attachmentIds: [],
        },
      ],
      pending: {},
      setting: null,
      meta: {},
    });
    await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
      name: 'merge-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(backup),
    });
    const stage = dialog.getByRole('region', { name: '已选择的备份文件' });
    await expect(stage).toBeVisible();
    await expect(stage).toContainText('JSON 备份不含校验和');
    await expect(stage).toContainText('笔记 1 条 · 回收站 1 条');
    await expect(stage).toContainText('这份备份不含本机进度');
    await stage.getByRole('radio', { name: /合并导入/ }).check();
    await expect(stage).toContainText('将新增 1 条笔记');
    await expect(stage).toContainText('忽略回收站 1 条');
    await stage.getByRole('button', { name: '确认导入' }).click();
    await expect(stage).toHaveCount(0);
    await expect(dialog.getByRole('status').filter({ hasText: '已合并导入 1 条笔记。' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
test.describe('导入导出：知识库与文档（ADR-0061）', () => {
  test('导出 ZIP 含知识库 / 文档，清空本地数据后导入还原', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '文档备份测试笔记');
    await createKbAndDoc(page, '备份知识库', '备份文档', '备份正文内容');
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.getByRole('button', { name: '导入导出' }).click();
    await expect(dialog).toContainText('知识库与文档');
    await expect(dialog).toContainText('将打包 1 条笔记');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: '导出 ZIP' }).click(),
    ]);
    const zipBytes = readFileSync((await download.path()) as string);
    const files = readZip(new Uint8Array(zipBytes));
    const paths = files.map((f) => f.path);
    expect(paths).toContain('knowledge-bases.json');
    expect(paths).toContain('docs.json');
    expect(paths).toContain('docs/备份知识库/备份文档.md');
    const dec = new TextDecoder();
    const manifest = JSON.parse(dec.decode(files.find((f) => f.path === 'manifest.json')!.data)) as {
      counts: Record<string, number>;
    };
    expect(manifest.counts).toMatchObject({ notes: 1, knowledgeBases: 1, docs: 1 });

    // 清空本机数据（含知识库与文档）
    await dialog.getByRole('button', { name: '存储与缓存' }).click();
    await dialog.getByRole('button', { name: '清空本地数据' }).click();
    await dialog.getByRole('button', { name: '确认清空' }).click();
    await expect(dialog.getByRole('status').filter({ hasText: '已清空 1 条笔记与本地数据。' })).toBeVisible();

    // 再导入刚导出的 ZIP：文档树与知识库恢复
    await dialog.getByRole('button', { name: '导入导出' }).click();
    await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
      name: 'note-backup-docs.zip',
      mimeType: 'application/zip',
      buffer: zipBytes,
    });
    const stage = dialog.getByRole('region', { name: '已选择的备份文件' });
    await expect(stage).toContainText('知识库 1 个 · 文档 1 篇');
    await stage.getByRole('button', { name: '确认导入' }).click();
    await expect(
      dialog.getByRole('status').filter({ hasText: '已导入 1 条笔记、1 个知识库与 1 篇文档。' }),
    ).toBeVisible();

    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      location.hash = '#/docs';
    });
    const kbLink = page.locator('.docs-kb-card-link', { hasText: '备份知识库' });
    await expect(kbLink).toBeVisible();
    await kbLink.click();
    await expect(page.getByRole('heading', { name: '备份知识库' })).toBeVisible();
    await expect(page.getByText('备份文档').first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});
