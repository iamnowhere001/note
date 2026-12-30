/**
 * 本地导出（ZIP：notes/YYYY-MM.md + notes.json + manifest.json）与导入（JSON / ZIP）。
 * 全程在客户端完成，不经过服务器，离线可用。
 */
import { uniqueTags } from '@note/core';
import type { LocalNote } from '@note/sync';
import { getCachedBlob, getLocalBlob } from './attachment-blobs.ts';
import { getKnownAttachmentSha } from './attachment-registry.ts';
import { activeDocsAttachmentIds, buildDocsBundleFiles, type DocsBundle } from './docs-bundle.ts';
import { parseBackupJson, type StoreSnapshot } from './snapshot.ts';
import { readZip, writeZip, type ZipFile } from './zip.ts';
import { sha256Hex } from './hash.ts';
import { PROGRESS_FILE, progressItemCount, type ProgressBundle } from './progressBundle.ts';

export { downloadBytes } from './download.ts';

export const EXPORT_SCHEMA_VERSION = 1;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function monthKeyOf(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function formatLocal(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

const enc = new TextEncoder();

/** 人类可读的 Markdown：按本地月份分文件，含时间、正文、标签、图片相对路径 */
export function renderMarkdownFiles(notes: LocalNote[]): ZipFile[] {
  const active = notes
    .filter((n) => n.deletedAt === null)
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const byMonth = new Map<string, LocalNote[]>();
  for (const note of active) {
    const key = monthKeyOf(note.createdAt);
    const list = byMonth.get(key);
    if (list) list.push(note);
    else byMonth.set(key, [note]);
  }
  const out: ZipFile[] = [];
  for (const [month, list] of [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const blocks: string[] = [`# ${month}\n`];
    for (const note of list) {
      blocks.push(`## ${formatLocal(note.createdAt)}\n\n${note.content}\n`);
      const tags = uniqueTags(note.content);
      if (tags.length > 0) blocks.push(`标签：${tags.map((t) => `#${t.name}`).join(' ')}\n`);
      if (note.attachmentIds.length > 0) {
        blocks.push(note.attachmentIds.map((id) => `![图片](attachments/${id})`).join('\n') + '\n');
      }
    }
    out.push({ path: `notes/${month}.md`, data: enc.encode(blocks.join('\n')) });
  }
  return out;
}

export interface ExportManifest {
  app: 'note';
  schemaVersion: number;
  exportedAt: string;
  counts: {
    notes: number;
    active: number;
    deleted: number;
    chars: number;
    attachments: number;
    knowledgeBases?: number;
    docs?: number;
    progress?: number;
  };
  files: string[];
  sha256: Record<string, string>;
}

export function exportCounts(notes: LocalNote[], docs?: DocsBundle | null): ExportManifest['counts'] {
  const active = notes.filter((n) => n.deletedAt === null);
  let chars = 0;
  const attachmentIds = new Set<string>();
  for (const n of active) {
    chars += [...n.content.replace(/\s+/gu, '')].length;
    for (const id of n.attachmentIds) attachmentIds.add(id);
  }
  for (const id of activeDocsAttachmentIds(docs)) attachmentIds.add(id);
  const base: ExportManifest['counts'] = {
    notes: notes.length,
    active: active.length,
    deleted: notes.length - active.length,
    chars,
    attachments: attachmentIds.size,
  };
  if (docs) {
    base.knowledgeBases = docs.kbs.length;
    base.docs = docs.docs.length;
  }
  return base;
}

export type AttachmentLoader = (id: string) => Promise<Uint8Array | null>;

async function loadLocalAttachment(id: string): Promise<Uint8Array | null> {
  const local = await getLocalBlob(id, 'orig').catch(() => null);
  if (local) return new Uint8Array(await local.arrayBuffer());
  const sha = getKnownAttachmentSha(id, 'orig');
  if (!sha) return null;
  const cached = await getCachedBlob(sha).catch(() => null);
  return cached ? new Uint8Array(await cached.arrayBuffer()) : null;
}

/** 构建导出文件列表（纯函数，除 SHA-256 外无副作用；M2 起包含本地/缓存可得的 attachments/） */
export async function buildExportFiles(
  snapshot: StoreSnapshot,
  now = Date.now(),
  loadAttachment: AttachmentLoader = loadLocalAttachment,
  docs?: DocsBundle | null,
  progress?: ProgressBundle | null,
): Promise<ZipFile[]> {
  const exportedAt = new Date(now).toISOString();
  const notes = Object.values(snapshot.notes).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const notesJsonText = JSON.stringify(
    {
      app: 'note',
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt,
      notes,
      pending: Object.values(snapshot.pending),
      setting: snapshot.setting,
      meta: snapshot.meta,
    },
    null,
    2,
  );
  const notesJson = enc.encode(notesJsonText);
  const progressJson = progress ? enc.encode(JSON.stringify(progress, null, 2)) : null;
  const mdFiles = renderMarkdownFiles(notes);
  const docsFiles = docs ? buildDocsBundleFiles(docs, exportedAt).files : [];
  const attachmentIds = new Set<string>();
  for (const n of notes) if (n.deletedAt === null) for (const id of n.attachmentIds) attachmentIds.add(id);
  for (const id of activeDocsAttachmentIds(docs)) attachmentIds.add(id);
  const attachmentFiles: ZipFile[] = [];
  const sha256: Record<string, string> = { 'notes.json': await sha256Hex(notesJson) };
  if (progressJson) sha256[PROGRESS_FILE] = await sha256Hex(progressJson);
  for (const f of docsFiles) sha256[f.path] = await sha256Hex(f.data);
  for (const id of attachmentIds) {
    const data = await loadAttachment(id).catch(() => null);
    if (!data) continue;
    const path = `attachments/${id}`;
    attachmentFiles.push({ path, data });
    sha256[path] = await sha256Hex(data);
  }
  const counts = exportCounts(notes, docs);
  if (progress) counts.progress = progressItemCount(progress);
  const manifest: ExportManifest = {
    app: 'note',
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt,
    counts,
    files: [
      'manifest.json',
      'notes.json',
      ...(progressJson ? [PROGRESS_FILE] : []),
      ...mdFiles.map((f) => f.path),
      ...docsFiles.map((f) => f.path),
      ...attachmentFiles.map((f) => f.path),
    ],
    sha256,
  };
  return [
    { path: 'manifest.json', data: enc.encode(JSON.stringify(manifest, null, 2)) },
    { path: 'notes.json', data: notesJson },
    ...(progressJson ? [{ path: PROGRESS_FILE, data: progressJson }] : []),
    ...mdFiles,
    ...docsFiles,
    ...attachmentFiles,
  ];
}

export async function exportZip(
  snapshot: StoreSnapshot,
  now = Date.now(),
  docs?: DocsBundle | null,
  progress?: ProgressBundle | null,
): Promise<Uint8Array> {
  const files = await buildExportFiles(snapshot, now, loadLocalAttachment, docs, progress);
  return writeZip(files, new Date(now));
}

/** 从 JSON 备份或导出 ZIP 中恢复快照；格式错误抛出中文错误 */
export function importBackup(data: string | Uint8Array): StoreSnapshot {
  if (typeof data === 'string') return parseBackupJson(data);
  const files = readZip(data);
  const entry = files.find((f) => f.path === 'notes.json');
  if (!entry) throw new Error('压缩包里找不到 notes.json');
  return parseBackupJson(new TextDecoder().decode(entry.data));
}

export function backupFileName(now = Date.now(), ext = 'zip'): string {
  const d = new Date(now);
  return `note-backup-${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}.${ext}`;
}
