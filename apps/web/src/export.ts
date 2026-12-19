/**
 * 本地导出（ZIP：notes/YYYY-MM.md + notes.json + manifest.json）与导入（JSON / ZIP）。
 * 全程在客户端完成，不经过服务器，离线可用。
 */
import { uniqueTags } from '@note/core';
import type { LocalNote } from '@note/sync';
import { parseBackupJson, type StoreSnapshot } from './snapshot.ts';
import { readZip, writeZip, type ZipFile } from './zip.ts';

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
  const active = notes.filter((n) => n.deletedAt === null).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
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

async function sha256Hex(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as unknown as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface ExportManifest {
  app: 'note';
  schemaVersion: number;
  exportedAt: string;
  counts: { notes: number; active: number; deleted: number; chars: number; attachments: number };
  files: string[];
  sha256: Record<string, string>;
}

export function exportCounts(notes: LocalNote[]): ExportManifest['counts'] {
  const active = notes.filter((n) => n.deletedAt === null);
  let chars = 0;
  const attachmentIds = new Set<string>();
  for (const n of active) {
    chars += [...n.content.replace(/\s+/gu, '')].length;
    for (const id of n.attachmentIds) attachmentIds.add(id);
  }
  return {
    notes: notes.length,
    active: active.length,
    deleted: notes.length - active.length,
    chars,
    attachments: attachmentIds.size,
  };
}

/** 构建导出文件列表（纯函数，除 SHA-256 外无副作用） */
export async function buildExportFiles(snapshot: StoreSnapshot, now = Date.now()): Promise<ZipFile[]> {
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
  const mdFiles = renderMarkdownFiles(notes);
  const manifest: ExportManifest = {
    app: 'note',
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt,
    counts: exportCounts(notes),
    files: ['manifest.json', 'notes.json', ...mdFiles.map((f) => f.path)],
    sha256: { 'notes.json': await sha256Hex(notesJson) },
  };
  return [
    { path: 'manifest.json', data: enc.encode(JSON.stringify(manifest, null, 2)) },
    { path: 'notes.json', data: notesJson },
    ...mdFiles,
  ];
}

export async function exportZip(snapshot: StoreSnapshot, now = Date.now()): Promise<Uint8Array> {
  const files = await buildExportFiles(snapshot, now);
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

export function downloadBytes(bytes: Uint8Array, filename: string, mime: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function backupFileName(now = Date.now(), ext = 'zip'): string {
  const d = new Date(now);
  return `note-backup-${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}.${ext}`;
}
