/** Web 端本地库统一接口：localStorage（回退）与 sqlite-wasm + OPFS（主路径）都实现它。 */
import type { DocHistoryEntry, DocsStore, LocalDoc, LocalNote, NoteHistoryEntry, NoteStore } from '@note/sync';
import type { StoreSnapshot } from '../domain/transfer/snapshot.ts';

export interface SearchResult {
  note: LocalNote;
  score: number;
}

export interface DocSearchHit {
  doc: LocalDoc;
  score: number;
}

export type StorageKind = 'sqlite' | 'localStorage' | 'desktop';

export interface WebNoteStore extends NoteStore, DocsStore {
  readonly kind: StorageKind;
  /** 不兼容 OPFS 时回退 localStorage；主路径的本地镜像支持复用只读快照 */
  listNotesReadonly?(): LocalNote[];
  /** 笔记集合版本号：只有笔记增删改才递增（设置/元数据刷新时保持列表与派生结果复用） */
  noteRevision?(): number;
  /** 文档/知识库集合版本号（M66-03）：文档域增删改递增，偏好/待发变化不递增 */
  docRevision?(): number;
  /** 合并读取持久层本机文档历史（M66-03）；不传则只用内存缓存 */
  fetchDocHistory?(docId: string): Promise<DocHistoryEntry[]>;
  /** O(1) 判断本地是否已有笔记（空库判定无需克隆全量笔记） */
  hasNotes?(): boolean;
  /** 本地搜索（sqlite 走 Worker 内 FTS + 精确后过滤；localStorage 走纯函数暴力匹配） */
  searchNotes(query: string): Promise<SearchResult[]>;
  /** 文档本地搜索（ADR-0050）：sqlite 走 docs_fts + 后过滤，其余走内存暴力匹配 */
  searchDocs(query: string): Promise<DocSearchHit[]>;
  /** 本机版本历史（M6-07）：最近在前，最多 30 条 */
  listHistory(noteId: string): Promise<NoteHistoryEntry[]>;
  /** 内容改写前记录旧版本（设备本地；由引擎调用） */
  recordHistory(noteId: string, content: string, savedAt: number): void;
  exportSnapshot(): StoreSnapshot;
  importSnapshot(snapshot: StoreSnapshot): { notes: number };
  exportAll(): string;
  importAll(json: string): { notes: number };
  clearAll(): void;
  /** 清理本地图片缓存（配额不足时的引导动作）；返回清理条数 */
  clearImageCache(): number;
  /** 订阅「本地存储空间不足」状态变化；返回取消订阅函数 */
  subscribeStorage(listener: (full: boolean) => void): () => void;
  /** sahpool 扩容（仅 sqlite 实现）；返回新容量（文件槽位数） */
  addCapacity?(entries: number): Promise<number>;
  close(): void;
}
