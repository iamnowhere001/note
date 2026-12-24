/** 附件元数据登记表（localStorage，同步可读，供同步引擎判断附件是否就绪） */
export interface AttachmentRecord {
  id: string;
  mime: string;
  bytes: number;
  sha256: string;
  thumbMime: string;
  thumbBytes: number;
  thumbSha256: string;
  width: number;
  height: number;
  createdAt: number;
  uploadedOrig: boolean;
  uploadedThumb: boolean;
  noteId: string | null;
  docId?: string | null;
}

const KEY = 'note.attachments.v1';
const memory = new Map<string, AttachmentRecord>();

function readMap(): Record<string, AttachmentRecord> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Record<string, AttachmentRecord>;
  } catch {
    // ignore
  }
  return Object.fromEntries(memory);
}

function writeMap(map: Record<string, AttachmentRecord>): void {
  memory.clear();
  for (const [id, rec] of Object.entries(map)) memory.set(id, rec);
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // 存储满时仍保留内存副本；附件状态可由服务端重拉恢复
  }
}

export function getAttachmentRecord(id: string): AttachmentRecord | null {
  return readMap()[id] ?? null;
}

export function listAttachmentRecords(): AttachmentRecord[] {
  return Object.values(readMap());
}

export function saveAttachmentRecord(rec: AttachmentRecord): void {
  const map = readMap();
  map[rec.id] = rec;
  writeMap(map);
}

export function markAttachmentUploaded(id: string, kind: 'orig' | 'thumb'): void {
  const map = readMap();
  const rec = map[id];
  if (!rec) return;
  if (kind === 'orig') rec.uploadedOrig = true;
  else rec.uploadedThumb = true;
  writeMap(map);
}

export function listPendingAttachments(): AttachmentRecord[] {
  return listAttachmentRecords().filter((r) => !r.uploadedOrig || !r.uploadedThumb);
}

/** 文档归属记账（M68-03）：仅记录最近一次绑定归属供服务端 GC/解绑参考；附件可被多实体引用 */
export function linkAttachmentsToDoc(ids: string[], docId: string): void {
  if (ids.length === 0) return;
  const map = readMap();
  let changed = false;
  for (const id of ids) {
    const rec = map[id];
    if (rec && (rec.docId ?? null) === null) {
      rec.docId = docId;
      changed = true;
    }
  }
  if (changed) writeMap(map);
}

export function linkAttachmentsToNote(ids: string[], noteId: string): void {
  if (ids.length === 0) return;
  const map = readMap();
  let changed = false;
  for (const id of ids) {
    const rec = map[id];
    if (rec && rec.noteId === null) {
      rec.noteId = noteId;
      changed = true;
    }
  }
  if (changed) writeMap(map);
}

/** 没有本地记录的 id 视为远端已有附件（就绪）；有记录则必须 orig/thumb 都已上传 */
export function isAttachmentReady(ids: string[]): boolean {
  if (ids.length === 0) return true;
  const map = readMap();
  for (const id of ids) {
    const rec = map[id];
    if (rec && (!rec.uploadedOrig || !rec.uploadedThumb)) return false;
  }
  return true;
}

export function attachmentMetaOf(id: string): { mime: string; bytes: number; sha256: string; thumbSha256: string | null } | null {
  const rec = getAttachmentRecord(id);
  if (!rec) return null;
  return { mime: rec.mime, bytes: rec.bytes, sha256: rec.sha256, thumbSha256: rec.uploadedThumb ? rec.thumbSha256 : null };
}

const SHA_KEY = 'note.attachmentShas.v1';
const shaMemory = new Map<string, string>();

function readShas(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SHA_KEY);
    if (raw) return JSON.parse(raw) as Record<string, string>;
  } catch {
    // ignore
  }
  return Object.fromEntries(shaMemory);
}

export function getKnownAttachmentSha(id: string, kind: 'orig' | 'thumb'): string {
  const rec = getAttachmentRecord(id);
  if (rec) return kind === 'orig' ? rec.sha256 : rec.thumbSha256;
  return readShas()[`${id}:${kind}`] ?? '';
}

/** 远端拉取的附件下载后记住 SHA，供按内容寻址缓存命中 */
export function rememberAttachmentSha(id: string, kind: 'orig' | 'thumb', sha: string): void {
  if (!sha) return;
  const map = readShas();
  map[`${id}:${kind}`] = sha;
  shaMemory.clear();
  for (const [k, v] of Object.entries(map)) shaMemory.set(k, v);
  try {
    localStorage.setItem(SHA_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}
