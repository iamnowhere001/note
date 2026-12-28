/**
 * 每周逻辑备份（v3.0 §7 / ADR-0004）：客户端把当前状态按实体去重导出为 JSONL，逐片 gzip（≤ 4MB）。
 * 备份格式只含当前快照（不重放 changes 历史）；恢复方向由 scripts/backup-restore.mjs 读取同一格式。
 */
import type { DocsStore, NoteStore } from '@note/sync';
import { sha256Hex } from './hash.ts';
import { activeDocsAttachmentIds, collectDocsBundle } from './docs-bundle.ts';
import { BACKUP_EVERY_MS, backupDateOf, shouldRunWeeklyBackup } from './backup-schedule.ts';
import { buildDocBackupLines, docAttachmentOwners, type BackupDocLine, type BackupKbLine } from './backup-docs.ts';

export { BACKUP_EVERY_MS, backupDateOf, shouldRunWeeklyBackup };

export const BACKUP_VERSION = 1;
export const MAX_PART_BYTES = 4 * 1024 * 1024;
const TARGET_CHUNK_BYTES = 512 * 1024;

export interface BackupAttachmentMeta {
  id: string;
  mime: string;
  bytes: number;
  sha256: string;
  thumbSha256: string | null;
  noteId: string | null;
  /** 文档附件归属（ADR-0061；旧备份缺省为 null） */
  docId?: string | null;
}

export interface BackupMetaLine {
  type: 'meta';
  version: number;
  exportedAt: string;
  cursor: number;
}

export interface BackupNoteLine {
  type: 'note';
  id: string;
  content: string;
  createdAt: number;
  clientCreatedAt: number;
  updatedAt: number;
  pinned: boolean;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  rev: number;
}

export interface BackupRevisionLine {
  type: 'revision';
  noteId: string;
  rev: number;
  content: string;
  pinned: boolean;
  deletedAt: number | null;
  attachmentIds: string[];
  updatedAt: number;
  deviceId: string;
}

export interface BackupSettingLine {
  type: 'setting';
  value: Record<string, unknown>;
  rev: number;
  updatedAt: number;
}

export interface BackupAttachmentLine extends BackupAttachmentMeta {
  type: 'attachment';
}

export interface BackupChangeLine {
  type: 'change';
  seq: number;
  entityType: 'note' | 'setting';
  entityId: string;
  op: 'upsert' | 'delete';
  rev: number;
  /** 旧版备份里可能带 payload；协议 v3 的 changes 只存索引，不再写入 */
  payload?: unknown;
  createdAt: number;
}

export type BackupLine =
  | BackupMetaLine
  | BackupNoteLine
  | BackupRevisionLine
  | BackupSettingLine
  | BackupAttachmentLine
  | BackupChangeLine
  | BackupKbLine
  | BackupDocLine;

export interface BackupCounts {
  notes: number;
  words: number;
  attachments: number;
  lastSeq: number;
  knowledgeBases: number;
  docs: number;
}

export interface BackupManifest {
  parts: Array<{ n: number; sha256: string; bytes: number }>;
  counts: BackupCounts;
}

export interface BackupPart {
  n: number;
  sha256: string;
  bytes: number;
  data: Uint8Array;
}

export interface ParsedBackup {
  meta: BackupMetaLine;
  notes: BackupNoteLine[];
  revisions: BackupRevisionLine[];
  settings: BackupSettingLine[];
  attachments: BackupAttachmentLine[];
  changes: BackupChangeLine[];
  kbs: BackupKbLine[];
  docs: BackupDocLine[];
}

export type AttachmentMetaResolver = (id: string) => Omit<BackupAttachmentMeta, 'id' | 'noteId'> | null;

async function gzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function wordCountOf(content: string): number {
  return [...content.replace(/\s+/gu, '')].length;
}

/** 从本地 store 构建备份行（按实体最新快照去重，不重放历史） */
export function buildBackupLines(
  store: NoteStore & Partial<Pick<DocsStore, 'listKbs' | 'listDocs'>>,
  opts: { exportedAt: string; attachmentMeta?: AttachmentMetaResolver },
): BackupLine[] {
  const notes = store.listNotes().sort((a, b) => a.id.localeCompare(b.id));
  const bundle = collectDocsBundle(store);
  const docLines = buildDocBackupLines(bundle);
  const setting = store.getSetting();
  const meta = store.getMeta();
  const lines: BackupLine[] = [{ type: 'meta', version: BACKUP_VERSION, exportedAt: opts.exportedAt, cursor: meta.cursor }];

  const attachmentNote = new Map<string, string>();
  for (const n of notes) for (const id of n.attachmentIds) if (!attachmentNote.has(id)) attachmentNote.set(id, n.id);
  const attachmentDoc = docAttachmentOwners(bundle);

  for (const n of notes) {
    const rev = n.serverRev > 0 ? n.serverRev : 1;
    lines.push({
      type: 'note',
      id: n.id,
      content: n.content,
      createdAt: n.createdAt,
      clientCreatedAt: n.clientCreatedAt,
      updatedAt: n.updatedAt,
      pinned: n.pinned,
      deletedAt: n.deletedAt,
      conflictOf: n.conflictOf,
      attachmentIds: [...n.attachmentIds],
      rev,
    });
    if (n.serverRev > 0) {
      lines.push({
        type: 'revision',
        noteId: n.id,
        rev,
        content: n.content,
        pinned: n.pinned,
        deletedAt: n.deletedAt,
        attachmentIds: [...n.attachmentIds],
        updatedAt: n.updatedAt,
        deviceId: 'backup',
      });
    }
  }

  const attachmentIds = new Set<string>([...attachmentNote.keys(), ...activeDocsAttachmentIds(bundle)]);
  for (const id of attachmentIds) {
    const info = opts.attachmentMeta?.(id) ?? null;
    lines.push({
      type: 'attachment',
      id,
      mime: info?.mime ?? 'application/octet-stream',
      bytes: info?.bytes ?? 0,
      sha256: info?.sha256 ?? '',
      thumbSha256: info?.thumbSha256 ?? null,
      noteId: attachmentNote.get(id) ?? null,
      docId: attachmentDoc.get(id) ?? null,
    });
  }

  for (const line of [...docLines.kbs, ...docLines.docs]) lines.push(line);

  if (setting) {
    lines.push({
      type: 'setting',
      value: setting.value,
      rev: setting.serverRev > 0 ? setting.serverRev : 1,
      updatedAt: Date.now(),
    });
  }

  let seq = 0;
  for (const n of notes) {
    seq += 1;
    const rev = n.serverRev > 0 ? n.serverRev : 1;
    lines.push({
      type: 'change',
      seq,
      entityType: 'note',
      entityId: n.id,
      op: n.deletedAt !== null ? 'delete' : 'upsert',
      rev,
      createdAt: n.updatedAt,
    });
  }
  if (setting) {
    seq += 1;
    const rev = setting.serverRev > 0 ? setting.serverRev : 1;
    lines.push({
      type: 'change',
      seq,
      entityType: 'setting',
      entityId: 'settings',
      op: 'upsert',
      rev,
      createdAt: Date.now(),
    });
  }
  return lines;
}

export function computeBackupCounts(
  parsed: Pick<ParsedBackup, 'notes' | 'attachments' | 'changes' | 'kbs' | 'docs'>,
): BackupCounts {
  let words = 0;
  for (const n of parsed.notes) if (n.deletedAt === null) words += wordCountOf(n.content);
  const lastSeq = parsed.changes.reduce((max, c) => Math.max(max, c.seq), 0);
  return {
    notes: parsed.notes.length,
    words,
    attachments: parsed.attachments.length,
    lastSeq,
    knowledgeBases: parsed.kbs.length,
    docs: parsed.docs.length,
  };
}

function splitChunks(lines: string[]): string[][] {
  const enc = new TextEncoder();
  const chunks: string[][] = [];
  let cur: string[] = [];
  let bytes = 0;
  for (const line of lines) {
    const size = enc.encode(line).length + 1;
    if (cur.length > 0 && bytes + size > TARGET_CHUNK_BYTES) {
      chunks.push(cur);
      cur = [];
      bytes = 0;
    }
    cur.push(line);
    bytes += size;
  }
  if (cur.length > 0) chunks.push(cur);
  return chunks;
}

async function compressChunk(lines: string[]): Promise<Uint8Array> {
  const text = `${lines.join('\n')}\n`;
  return gzipBytes(new TextEncoder().encode(text));
}

async function emitParts(lines: string[], out: Uint8Array[]): Promise<void> {
  const data = await compressChunk(lines);
  if (data.length <= MAX_PART_BYTES || lines.length <= 1) {
    if (data.length > MAX_PART_BYTES) throw new Error('单条备份记录压缩后超过 4MB 上限');
    out.push(data);
    return;
  }
  const mid = Math.ceil(lines.length / 2);
  await emitParts(lines.slice(0, mid), out);
  await emitParts(lines.slice(mid), out);
}

export async function buildBackupParts(
  store: NoteStore & Partial<Pick<DocsStore, 'listKbs' | 'listDocs'>>,
  opts: { exportedAt?: string; attachmentMeta?: AttachmentMetaResolver } = {},
): Promise<{ parts: BackupPart[]; manifest: BackupManifest; lines: BackupLine[] }> {
  const exportedAt = opts.exportedAt ?? new Date().toISOString();
  const lines = buildBackupLines(store, { exportedAt, ...(opts.attachmentMeta ? { attachmentMeta: opts.attachmentMeta } : {}) });
  const textLines = lines.map((l) => JSON.stringify(l));
  const rawParts: Uint8Array[] = [];
  for (const chunk of splitChunks(textLines)) await emitParts(chunk, rawParts);
  const parts: BackupPart[] = [];
  for (let i = 0; i < rawParts.length; i += 1) {
    const data = rawParts[i]!;
    parts.push({ n: i + 1, sha256: await sha256Hex(data), bytes: data.length, data });
  }
  const parsed = parseLines(textLines);
  const counts = computeBackupCounts(parsed);
  return {
    parts,
    manifest: { parts: parts.map((p) => ({ n: p.n, sha256: p.sha256, bytes: p.bytes })), counts },
    lines,
  };
}

function parseLines(textLines: string[]): ParsedBackup {
  let meta: BackupMetaLine | null = null;
  const notes: BackupNoteLine[] = [];
  const revisions: BackupRevisionLine[] = [];
  const settings: BackupSettingLine[] = [];
  const attachments: BackupAttachmentLine[] = [];
  const changes: BackupChangeLine[] = [];
  const kbs: BackupKbLine[] = [];
  const docs: BackupDocLine[] = [];
  for (const raw of textLines) {
    if (raw.trim().length === 0) continue;
    const line = JSON.parse(raw) as BackupLine;
    if (line.type === 'meta') meta = line;
    else if (line.type === 'note') notes.push(line);
    else if (line.type === 'revision') revisions.push(line);
    else if (line.type === 'setting') settings.push(line);
    else if (line.type === 'attachment') attachments.push(line);
    else if (line.type === 'change') changes.push(line);
    else if (line.type === 'kb') kbs.push(line);
    else if (line.type === 'doc') docs.push(line);
  }
  if (!meta) throw new Error('备份缺少 meta 行');
  if (meta.version !== BACKUP_VERSION) throw new Error(`不支持的备份版本：${meta.version}`);
  return { meta, notes, revisions, settings, attachments, changes, kbs, docs };
}

/** 解压并校验分片；manifest 可选，提供时核对每片哈希与字节数 */
export async function parseBackupParts(parts: Uint8Array[], manifest?: BackupManifest): Promise<ParsedBackup> {
  if (parts.length === 0) throw new Error('备份没有分片');
  if (manifest) {
    if (manifest.parts.length !== parts.length) throw new Error('分片数量与 manifest 不一致');
    for (let i = 0; i < parts.length; i += 1) {
      const data = parts[i]!;
      const declared = manifest.parts[i]!;
      if (data.length !== declared.bytes) throw new Error(`分片 ${i + 1} 字节数与 manifest 不一致`);
      if ((await sha256Hex(data)) !== declared.sha256.toLowerCase()) throw new Error(`分片 ${i + 1} 校验和不一致`);
    }
  }
  const lines: string[] = [];
  const dec = new TextDecoder();
  for (const data of parts) {
    const raw = await gunzipBytes(data);
    lines.push(...dec.decode(raw).split('\n').filter((l) => l.trim().length > 0));
  }
  return parseLines(lines);
}

export function verifyBackupCounts(parsed: ParsedBackup, manifest: BackupManifest): { ok: boolean; counts: BackupCounts; mismatches: string[] } {
  const counts = computeBackupCounts(parsed);
  const mismatches: string[] = [];
  for (const key of ['notes', 'words', 'attachments', 'lastSeq', 'knowledgeBases', 'docs'] as const) {
    const declared = manifest.counts[key];
    // 旧备份（ADR-0061 之前）没有文档计数字段：缺省不判失败
    if (declared === undefined) continue;
    if (counts[key] !== declared) mismatches.push(`${key}: 实际 ${counts[key]} ≠ manifest ${declared}`);
  }
  return { ok: mismatches.length === 0, counts, mismatches };
}
