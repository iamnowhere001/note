/**
 * 批注存储共享内核：单卡批注与周记批注共用的读写校验、模型名清洗、同槽位清理、
 * 按时间淘汰与首次发送提示标记。纯逻辑，无 React / 网络依赖。
 */
export interface AnnotationLine {
  text: string;
  model?: string;
  at: number;
}

export interface AnnotationStorage {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
  removeItem?(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export interface AnnotationEntryInput {
  text: string;
  model?: string;
  at?: number;
}

export interface WriteAnnotationOptions {
  key: string;
  /** 全局容量统计与清点范围（如单卡 `note.annot.v2.` / 周记 `note.annot.week.v1.`） */
  namespacePrefix: string;
  /** 同一槽位的旧版本前缀：写入时立即作废旧版本 */
  ownPrefixes: readonly string[];
  /** 该命名空间允许保留的总条数（含本次写入） */
  max: number;
}

export type EntryTextValidator = (value: unknown) => string | null;

const MODEL_MAX = 40;

export function defaultAnnotationStorage(): AnnotationStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 模型名清洗：去首尾空白、按 40 字截断；空串视为未提供 */
export function normalizeModelName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.slice(0, MODEL_MAX) : null;
}

/** 按校验器构建待写入条目；正文非法返回 null，模型名清洗，时间戳非法时回退当前时间 */
export function buildAnnotationLine(
  entry: AnnotationEntryInput,
  validateText: EntryTextValidator,
  now = Date.now(),
): AnnotationLine | null {
  const text = validateText(entry.text);
  if (text === null) return null;
  const model = normalizeModelName(entry.model);
  const at = typeof entry.at === 'number' && Number.isFinite(entry.at) ? entry.at : now;
  return model ? { text, model, at } : { text, at };
}

/** 读取并校验缓存条目；坏 JSON、非法正文或存储异常一律返回 null */
export function readAnnotationEntry(
  storage: AnnotationStorage | null,
  key: string,
  validateText: EntryTextValidator,
): AnnotationLine | null {
  try {
    const raw = storage?.getItem(key) ?? null;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    const text = validateText(obj.text);
    if (text === null) return null;
    const at = typeof obj.at === 'number' && Number.isFinite(obj.at) ? obj.at : 0;
    const model = normalizeModelName(obj.model);
    return model ? { text, model, at } : { text, at };
  } catch {
    return null;
  }
}

/** 列出以 prefix 开头的存储键；不支持枚举或枚举异常时返回空数组 */
export function eachStorageKeys(storage: AnnotationStorage | null, prefix: string): string[] {
  if (!storage || typeof storage.key !== 'function' || typeof storage.length !== 'number') return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
  } catch {
    return [];
  }
  return keys;
}

function entryTimestamp(storage: AnnotationStorage, key: string): number {
  try {
    const raw = storage.getItem(key);
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return 0;
    const at = (parsed as Record<string, unknown>).at;
    return typeof at === 'number' && Number.isFinite(at) ? at : 0;
  } catch {
    return 0;
  }
}

/** 尽力删除键：无 removeItem 或删除异常返回 false */
export function removeStorageKey(storage: AnnotationStorage | null, key: string): boolean {
  if (!storage || typeof storage.removeItem !== 'function') return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** 写入缓存：同槽位旧版本立即清理；命名空间超限时按 at 淘汰最旧（保留当前键）；写失败仍返回本次条目 */
export function writeAnnotationEntry(
  storage: AnnotationStorage | null,
  options: WriteAnnotationOptions,
  line: AnnotationLine | null,
): AnnotationLine | null {
  if (!line) return null;
  if (!storage || typeof storage.setItem !== 'function') return line;
  const { key, namespacePrefix, ownPrefixes, max } = options;
  const existing = eachStorageKeys(storage, namespacePrefix);
  for (const other of existing) {
    if (other !== key && ownPrefixes.some((p) => other.startsWith(p))) removeStorageKey(storage, other);
  }
  const others = existing.filter((k) => k !== key && !ownPrefixes.some((p) => k.startsWith(p)));
  if (others.length >= max) {
    const sorted = others.map((k) => ({ key: k, at: entryTimestamp(storage, k) })).sort((a, b) => a.at - b.at);
    const overflow = sorted.length - (max - 1);
    for (let i = 0; i < overflow; i += 1) removeStorageKey(storage, sorted[i]!.key);
  }
  try {
    storage.setItem(key, JSON.stringify(line));
  } catch {
    // 写入失败不影响本次展示，只是不落缓存
  }
  return line;
}

/** 删除一条存在的缓存；不存在或存储异常返回 false */
export function removeAnnotationEntry(storage: AnnotationStorage | null, key: string): boolean {
  if (!storage) return false;
  try {
    if (storage.getItem(key) === null) return false;
  } catch {
    return false;
  }
  return removeStorageKey(storage, key);
}

/** 首次发送预览是否已确认过（每台设备只拦一次） */
export function readAnnotationNotice(storage: AnnotationStorage | null, key: string): boolean {
  try {
    return storage?.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function markAnnotationNotice(storage: AnnotationStorage | null, key: string): void {
  try {
    storage?.setItem?.(key, '1');
  } catch {
    // 写不进去就下次再提示一次，不影响功能
  }
}

const WRAPPING_QUOTES: ReadonlyArray<[string, string]> = [
  ['「', '」'],
  ['“', '”'],
  ['"', '"'],
  ["'", "'"],
];

/** 去掉一行批注的列表符号 / 编号 / 「批注：」前缀与最外层成对引号 */
export function cleanAnnotationLine(line: string, numbered = false): string {
  let out = line.trim().replace(/^[-*•]\s*/, '');
  if (numbered) out = out.replace(/^\d+[.、)]\s*/, '');
  out = out.replace(/^批注\s*[：:]\s*/, '').trim();
  if (out.length === 0) return '';
  for (const [open, close] of WRAPPING_QUOTES) {
    if (out.length > open.length + close.length && out.startsWith(open) && out.endsWith(close)) {
      out = out.slice(open.length, out.length - close.length).trim();
      break;
    }
  }
  return out;
}

/** 拼合多行后去掉整体最外层成对引号（周记多行批注用） */
export function stripWrappingQuotes(text: string): string {
  let out = text;
  for (const [open, close] of WRAPPING_QUOTES) {
    if (out.length > open.length + close.length && out.startsWith(open) && out.endsWith(close)) {
      out = out.slice(open.length, out.length - close.length).trim();
      break;
    }
  }
  return out;
}
