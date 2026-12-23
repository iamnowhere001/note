/**
 * 备份导入增强：解析 JSON / ZIP（含 deflate）、核对 manifest 校验与计数、生成预览与合并计划，
 * 并在导入时把 ZIP 内的图片恢复为本机原图/缩略图。全部在客户端完成，不改协议与服务端。
 */
import { uniqueTags } from '@note/core';
import type { LocalNote } from '@note/sync';
import { sniffImageMime } from './attachment-format.ts';
import { putLocalBlob } from './attachment-blobs.ts';
import { sha256Hex } from './hash.ts';
import { parseBackupJson, type StoreSnapshot } from './snapshot.ts';
import { isZipBytes, readZipAsync } from './zip.ts';

export type BackupContainer = 'zip' | 'json';
export type BackupIntegrity = 'ok' | 'mismatch' | 'none';
export type BackupImportMode = 'replace' | 'merge';

export interface BackupNotePreview {
  createdAt: number;
  content: string;
  pinned: boolean;
  attachmentCount: number;
}

export interface BackupInspection {
  container: BackupContainer;
  exportedAt: number | null;
  schemaVersion: number | null;
  integrity: BackupIntegrity;
  /** manifest 计数与文件内容是否一致；无 manifest 时为 null */
  countsMatch: boolean | null;
  notes: { total: number; active: number; trashed: number };
  chars: number;
  tags: number;
  attachments: { referenced: number; bundled: number; missing: number };
  oldestAt: number | null;
  newestAt: number | null;
  /** 最近 3 张未删除卡片，用于导入前确认选对了文件 */
  preview: BackupNotePreview[];
}

export interface BackupMergePlan {
  add: LocalNote[];
  skippedExisting: number;
  skippedDuplicate: number;
  skippedTrashed: number;
}

export interface BackupMergeSummary {
  add: number;
  skippedExisting: number;
  skippedDuplicate: number;
  skippedTrashed: number;
}

export interface BackupImportPreview {
  inspection: BackupInspection;
  merge: BackupMergeSummary;
}

export interface ParsedBackupBundle {
  snapshot: StoreSnapshot;
  container: BackupContainer;
  inspection: BackupInspection;
  /** 归档内可识别的图片附件（键为附件 id） */
  attachments: Map<string, Uint8Array>;
}

export interface BackupImportStoreResult {
  mode: BackupImportMode;
  notes: number;
  restoredImages: number;
  missingImages: number;
  skipped: number;
}

export interface AttachmentSaver {
  putBlob: (id: string, kind: 'orig' | 'thumb', blob: Blob) => Promise<void>;
  getBlob?: (id: string, kind: 'orig' | 'thumb') => Promise<Blob | null>;
}

interface ImportStoreLike {
  importSnapshot: (snapshot: StoreSnapshot) => { notes: number };
  listNotes: () => LocalNote[];
}

interface ImportEngineLike {
  createNote: (input: {
    content?: string;
    pinned?: boolean;
    attachmentIds?: string[];
    createdAt?: number;
    unlockAt?: number | null;
  }) => LocalNote;
}

interface ManifestCountsLike {
  notes: number;
  active: number;
  deleted: number;
  chars: number;
  attachments: number;
}

interface ManifestLike {
  app: string;
  schemaVersion: number;
  exportedAt?: string;
  counts: ManifestCountsLike;
  sha256: Record<string, string>;
}

const decoder = new TextDecoder();
const encoder = new TextEncoder();
const PREVIEW_LIMIT = 3;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as unknown;
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function parseTimestamp(raw: unknown): number | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

function parseManifest(text: string): ManifestLike | null {
  const raw = parseJsonObject(text);
  if (!raw) return null;
  if (raw.app !== 'note' || typeof raw.schemaVersion !== 'number') return null;
  if (!isRecord(raw.counts) || !isRecord(raw.sha256)) return null;
  const counts = raw.counts;
  for (const key of ['notes', 'active', 'deleted', 'chars', 'attachments'] as const) {
    if (typeof counts[key] !== 'number' || !Number.isFinite(counts[key])) return null;
  }
  const sha: Record<string, string> = {};
  for (const [path, hash] of Object.entries(raw.sha256)) {
    if (typeof hash === 'string') sha[path] = hash;
  }
  return {
    app: 'note',
    schemaVersion: raw.schemaVersion,
    ...(typeof raw.exportedAt === 'string' ? { exportedAt: raw.exportedAt } : {}),
    counts: {
      notes: counts.notes as number,
      active: counts.active as number,
      deleted: counts.deleted as number,
      chars: counts.chars as number,
      attachments: counts.attachments as number,
    },
    sha256: sha,
  };
}

function mergeKey(createdAt: number, content: string): string {
  return `${createdAt}\u0000${content.replace(/\r\n?/g, '\n').trim()}`;
}

function summarizeSnapshot(snapshot: StoreSnapshot): {
  counts: { total: number; active: number; trashed: number; chars: number; tags: number; attachmentRefs: number };
  oldestAt: number | null;
  newestAt: number | null;
  preview: BackupNotePreview[];
  referencedIds: Set<string>;
} {
  const notes = Object.values(snapshot.notes);
  const referencedIds = new Set<string>();
  const tagNames = new Set<string>();
  let active = 0;
  let chars = 0;
  let oldestAt: number | null = null;
  let newestAt: number | null = null;
  const activeNotes: LocalNote[] = [];
  for (const note of notes) {
    if (note.deletedAt !== null) continue;
    active += 1;
    activeNotes.push(note);
    chars += [...note.content.replace(/\s+/gu, '')].length;
    for (const tag of uniqueTags(note.content)) tagNames.add(tag.name);
    for (const id of note.attachmentIds) referencedIds.add(id);
    if (oldestAt === null || note.createdAt < oldestAt) oldestAt = note.createdAt;
    if (newestAt === null || note.createdAt > newestAt) newestAt = note.createdAt;
  }
  activeNotes.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    counts: {
      total: notes.length,
      active,
      trashed: notes.length - active,
      chars,
      tags: tagNames.size,
      attachmentRefs: referencedIds.size,
    },
    oldestAt,
    newestAt,
    referencedIds,
    preview: activeNotes.slice(0, PREVIEW_LIMIT).map((n) => ({
      createdAt: n.createdAt,
      content: n.content,
      pinned: n.pinned,
      attachmentCount: n.attachmentIds.length,
    })),
  };
}

/** 读取并校验备份文件，返回快照、预览信息与归档内可恢复的图片字节 */
export async function readBackupBundle(data: string | Uint8Array): Promise<ParsedBackupBundle> {
  let container: BackupContainer = 'json';
  let notesText: string;
  let notesBytes: Uint8Array | null = null;
  let manifestText: string | null = null;
  let manifestBroken = false;
  const attachments = new Map<string, Uint8Array>();

  if (typeof data !== 'string' && isZipBytes(data)) {
    container = 'zip';
    const files = await readZipAsync(data);
    const notesEntry = files.find((f) => f.path === 'notes.json');
    if (!notesEntry) throw new Error('压缩包里找不到 notes.json');
    notesText = decoder.decode(notesEntry.data);
    notesBytes = notesEntry.data;
    const manifestEntry = files.find((f) => f.path === 'manifest.json');
    if (manifestEntry) manifestText = decoder.decode(manifestEntry.data);
    for (const f of files) {
      if (!f.path.startsWith('attachments/')) continue;
      const id = f.path.slice('attachments/'.length);
      if (!id || id.includes('/') || attachments.has(id)) continue;
      if (!sniffImageMime(f.data)) continue;
      attachments.set(id, f.data);
    }
  } else {
    notesText = typeof data === 'string' ? data : decoder.decode(data);
  }

  const snapshot = parseBackupJson(notesText);
  const rawNotes = parseJsonObject(notesText);
  const stats = summarizeSnapshot(snapshot);

  let manifest: ManifestLike | null = null;
  if (manifestText !== null) {
    manifest = parseManifest(manifestText);
    if (!manifest) manifestBroken = true;
  }

  const rawSchema = rawNotes && typeof rawNotes.schemaVersion === 'number' ? rawNotes.schemaVersion : null;
  const schemaVersion = manifest?.schemaVersion ?? rawSchema;
  const exportedAt = parseTimestamp(manifest?.exportedAt) ?? parseTimestamp(rawNotes?.exportedAt);

  let bundled = 0;
  for (const id of stats.referencedIds) if (attachments.has(id)) bundled += 1;
  const referenced = stats.referencedIds.size;
  const missing = Math.max(0, referenced - bundled);

  let countsMatch: boolean | null = null;
  let integrity: BackupIntegrity = 'none';
  if (manifest) {
    const expectedCounts: ManifestCountsLike = {
      notes: stats.counts.total,
      active: stats.counts.active,
      deleted: stats.counts.trashed,
      chars: stats.counts.chars,
      attachments: stats.counts.attachmentRefs,
    };
    countsMatch =
      expectedCounts.notes === manifest.counts.notes &&
      expectedCounts.active === manifest.counts.active &&
      expectedCounts.deleted === manifest.counts.deleted &&
      expectedCounts.chars === manifest.counts.chars &&
      expectedCounts.attachments === manifest.counts.attachments;
    const declared = manifest.sha256['notes.json']?.toLowerCase() ?? null;
    const actual = notesBytes ? await sha256Hex(notesBytes) : await sha256Hex(encoder.encode(notesText));
    integrity = declared !== null && declared === actual && countsMatch ? 'ok' : 'mismatch';
  } else if (manifestBroken) {
    integrity = 'mismatch';
  }

  const inspection: BackupInspection = {
    container,
    exportedAt,
    schemaVersion,
    integrity,
    countsMatch,
    notes: { total: stats.counts.total, active: stats.counts.active, trashed: stats.counts.trashed },
    chars: stats.counts.chars,
    tags: stats.counts.tags,
    attachments: { referenced, bundled, missing },
    oldestAt: stats.oldestAt,
    newestAt: stats.newestAt,
    preview: stats.preview,
  };
  return { snapshot, container, inspection, attachments };
}

export async function inspectBackup(data: string | Uint8Array): Promise<BackupInspection> {
  const bundle = await readBackupBundle(data);
  return bundle.inspection;
}

/** 合并导入计划：只取备份中未删除、本机按 id 与「创建时间 + 内容」都不存在的卡片 */
export function planBackupMerge(
  snapshot: StoreSnapshot,
  existing: Array<Pick<LocalNote, 'id' | 'createdAt' | 'content'>>,
): BackupMergePlan {
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const note of existing) {
    ids.add(note.id);
    keys.add(mergeKey(note.createdAt, note.content));
  }
  const notes = Object.values(snapshot.notes).sort(
    (a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const add: LocalNote[] = [];
  let skippedExisting = 0;
  let skippedDuplicate = 0;
  let skippedTrashed = 0;
  for (const note of notes) {
    if (note.deletedAt !== null) {
      skippedTrashed += 1;
      continue;
    }
    if (ids.has(note.id)) {
      skippedExisting += 1;
      continue;
    }
    const key = mergeKey(note.createdAt, note.content);
    if (keys.has(key)) {
      skippedDuplicate += 1;
      continue;
    }
    keys.add(key);
    add.push(note);
  }
  return { add, skippedExisting, skippedDuplicate, skippedTrashed };
}

/** 设置页选好文件后的预览入口：一次解析得到内容概要与本机合并计划 */
export async function inspectBackupForImport(
  data: string | Uint8Array,
  existing: Array<Pick<LocalNote, 'id' | 'createdAt' | 'content'>>,
): Promise<BackupImportPreview> {
  const bundle = await readBackupBundle(data);
  const plan = planBackupMerge(bundle.snapshot, existing);
  return {
    inspection: bundle.inspection,
    merge: {
      add: plan.add.length,
      skippedExisting: plan.skippedExisting,
      skippedDuplicate: plan.skippedDuplicate,
      skippedTrashed: plan.skippedTrashed,
    },
  };
}

const defaultSaver: AttachmentSaver = {
  putBlob: putLocalBlob,
};

async function restoreAttachmentBlobs(
  attachments: Map<string, Uint8Array>,
  wanted: Set<string>,
  saver: AttachmentSaver,
): Promise<number> {
  let restored = 0;
  for (const [id, bytes] of attachments) {
    if (!wanted.has(id)) continue;
    const mime = sniffImageMime(bytes);
    if (!mime) continue;
    try {
      const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
      await saver.putBlob(id, 'orig', blob);
      await saver.putBlob(id, 'thumb', blob);
      restored += 1;
    } catch {
      // 单张图片写入失败不阻断卡片导入
    }
  }
  return restored;
}

export async function importBackupIntoStore(input: {
  data: string | Uint8Array;
  mode: BackupImportMode;
  store: ImportStoreLike;
  engine: ImportEngineLike;
  saver?: AttachmentSaver;
}): Promise<BackupImportStoreResult> {
  const bundle = await readBackupBundle(input.data);
  let notes: number;
  let skipped = 0;
  let targetIds: Set<string>;
  if (input.mode === 'merge') {
    const plan = planBackupMerge(bundle.snapshot, input.store.listNotes());
    for (const note of plan.add) {
      input.engine.createNote({
        content: note.content,
        createdAt: note.createdAt,
        pinned: note.pinned,
        attachmentIds: note.attachmentIds,
        unlockAt: note.unlockAt ?? null,
      });
    }
    notes = plan.add.length;
    skipped = plan.skippedExisting + plan.skippedDuplicate;
    targetIds = new Set<string>();
    for (const note of plan.add) for (const id of note.attachmentIds) targetIds.add(id);
  } else {
    const res = input.store.importSnapshot(bundle.snapshot);
    notes = res.notes;
    targetIds = new Set<string>();
    for (const note of Object.values(bundle.snapshot.notes)) {
      if (note.deletedAt !== null) continue;
      for (const id of note.attachmentIds) targetIds.add(id);
    }
  }
  let missingImages = 0;
  for (const id of targetIds) if (!bundle.attachments.has(id)) missingImages += 1;
  const restoredImages = await restoreAttachmentBlobs(bundle.attachments, targetIds, input.saver ?? defaultSaver);
  return { mode: input.mode, notes, restoredImages, missingImages, skipped };
}
