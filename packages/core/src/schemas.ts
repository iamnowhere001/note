/** 跨端共享的协议 schema（Zod 单一来源：Worker 校验、客户端类型都由它派生） */


export const PROTOCOL_VERSION = 3;
export const DEFAULT_PUSH_LIMIT = 20;
export const MAX_PUSH_LIMIT = 50;
export const DEFAULT_PULL_LIMIT = 50;
export const MAX_PULL_LIMIT = 100;
/** 协议能力声明：请求 entities 缺省等价于 ['note','setting']（旧客户端不声明 kb/doc） */
export const SYNC_ENTITY_TYPES = ['note', 'setting', 'kb', 'doc'] as const;
export type SyncEntityType = (typeof SYNC_ENTITY_TYPES)[number];
export const DEFAULT_SYNC_ENTITIES: readonly SyncEntityType[] = ['note', 'setting'];

/** —— 响应侧协议类型（与 Worker 返回对齐；客户端 / 引擎共用）—— */

export interface KbSnapshot {
  id: string;
  title: string;
  description: string;
  icon: string | null;
  sortOrder: number;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  rev: number;
}

export interface DocSnapshot {
  id: string;
  kbId: string;
  parentId: string | null;
  title: string;
  content: string;
  icon: string | null;
  sortOrder: number;
  pinned: boolean;
  createdAt: number;
  clientCreatedAt: number;
  updatedAt: number;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  rev: number;
}

export interface NoteSnapshot {
  id: string;
  content: string;
  createdAt: number;
  clientCreatedAt: number;
  updatedAt: number;
  pinned: boolean;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  /** 时间胶囊解锁时间；null = 普通卡片 */
  unlockAt?: number | null;
  rev: number;
}

export interface SettingState {
  value: Record<string, unknown>;
  rev: number;
}

export type PushStatus =
  | 'applied'
  | 'merged'
  | 'conflict'
  | 'duplicate'
  | 'gone'
  /** 引用的附件尚未上传（ADR-0037）：暂态，补齐后用同一 mutationId 重推 */
  | 'missing'
  | 'invalid'
  | 'retry';

export interface PushResult {
  mutationId?: string;
  status: PushStatus;
  note?: NoteSnapshot | null;
  kb?: KbSnapshot | null;
  doc?: DocSnapshot | null;
  conflictCopy?: NoteSnapshot | DocSnapshot;
  setting?: SettingState | null;
  /** status=missing 时列出服务端缺少的附件 id */
  missing?: string[];
  reason?: string;
}

export interface PushResponse {
  results: PushResult[];
  cursor: number;
  limits: { push: number; pull: number };
}

export interface PullChange {
  seq: number;
  entityType: SyncEntityType;
  entityId: string;
  op: string;
  rev: number;
  note?: NoteSnapshot;
  setting?: SettingState;
  kb?: KbSnapshot;
  doc?: DocSnapshot;
}

export interface PullResponse {
  changes: PullChange[];
  nextCursor: number;
  hasMore: boolean;
  minCursor: number;
  /** after 低于服务端保留下限：客户端应清空本地并改走快照（协议 v3） */
  reset?: boolean;
  limits: { push: number; pull: number };
}

/** 协议 v3 增量：单往返同步响应 = push 回执 + 一页 pull（ADR-0035） */
export interface SyncResponse {
  results: PushResult[];
  changes: PullChange[];
  nextCursor: number;
  hasMore: boolean;
  minCursor: number;
  /** after 低于服务端保留下限：客户端应清空本地并改走快照 */
  reset?: boolean;
  limits: { push: number; pull: number };
}

/** 协议 v3 快照分页响应（新设备 / cursor=0 / 重置后使用；按 id 游标翻页） */
export interface SnapshotResponse {
  notes: NoteSnapshot[];
  setting: SettingState | null;
  nextAfter: string | null;
  hasMore: boolean;
  /** 快照开始时的当前最大 seq：快照应用完毕后从这里继续增量拉取 */
  snapshotCursor: number;
  limits: { push: number; pull: number };
  /** 能力声明含 kb/doc 时返回：知识库与文档快照分页（含软删墓碑） */
  knowledgeBases?: KbSnapshot[];
  docs?: DocSnapshot[];
  kbNextAfter?: string | null;
  docsNextAfter?: string | null;
  hasMoreKb?: boolean;
  hasMoreDocs?: boolean;
}
