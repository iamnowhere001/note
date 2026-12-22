/** Worker 侧最小运行时接口：与 Cloudflare D1 / R2 结构兼容，测试用 node:sqlite / 内存实现。 */

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: { changes: number; last_row_id: number; [k: string]: unknown };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(col?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

export interface R2ObjectBodyLike {
  arrayBuffer(): Promise<ArrayBuffer>;
  size?: number;
  httpMetadata?: { contentType?: string };
}

export interface R2BucketLike {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string }; sha256?: string },
  ): Promise<unknown>;
  get(key: string): Promise<R2ObjectBodyLike | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: { prefix?: string; limit?: number; cursor?: string }): Promise<{
    objects: Array<{ key: string; size?: number }>;
    truncated?: boolean;
    cursor?: string;
  }>;
}

export interface Env {
  DB: D1Database;
  /** 可选：绑定了 R2 时用 R2；未绑定（免费层不绑卡的一键部署）时用 D1 分块存储（blobs.ts） */
  FILES?: R2BucketLike;
  SETUP_TOKEN?: string;
  /** 部署版本元数据（wrangler version_metadata 绑定）；不再用于 60 分钟设置窗口 */
  CF_VERSION_METADATA?: { id?: string; timestamp?: string };
  /** 配对链接有效期（秒），默认 600（10 分钟），夹紧 300–3600 */
  PAIR_TTL_SECONDS?: string;
  /** 额外允许的跨域来源（逗号分隔）；Tauri 来源默认允许 */
  ALLOWED_ORIGINS?: string;
  /** 测试注入时钟 */
  now?: () => number;
}

export const PROTOCOL = 3;

/** 服务端版本号：与根 package.json / Tauri 配置保持一致（api.test.ts 有断言） */
export const APP_VERSION = '0.1.3';
export const MIN_PROTOCOL = 3;
export const LIMITS = { push: 20, pull: 50 } as const;
export const MAX_PUSH = 50;
/** 个人 API Token（M7-03 / ADR-0012） */
export const CAPTURE_PER_MIN = 30;
export const MAX_API_TOKENS = 10;
export const RECENT_DEFAULT = 10;
export const RECENT_MAX = 30;
/** Passkey / WebAuthn（M7-04 / ADR-0013） */
export const MAX_PASSKEYS = 10;
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const TRASH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ORPHAN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MUTATION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const REVISION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
/** changes 索引保留窗与最少保留条数（裁剪时取大） */
export const CHANGES_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const CHANGES_KEEP_MIN = 2000;
/** 一次性配对链接（M35-01）：默认 10 分钟有效期，每设备每分钟最多生成 1 个 */
export const PAIR_TTL_DEFAULT_MS = 10 * 60 * 1000;
export const PAIR_TTL_MIN_MS = 5 * 60 * 1000;
export const PAIR_TTL_MAX_MS = 60 * 60 * 1000;
export const PAIR_START_PER_MIN = 1;
/** 免鉴权 claim 限流：每 IP 每分钟最多尝试次数 */
export const PAIR_CLAIM_PER_MIN = 20;

export function nowOf(env: Env): number {
  return env.now ? env.now() : Date.now();
}
