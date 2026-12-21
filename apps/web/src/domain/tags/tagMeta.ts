/** 标签元数据（置顶 / 图标 / 同级自定义顺序）：存于同步 settings.value.tagMeta，见 ADR-0007、ADR-0020。纯函数，无 IO。 */
import { graphemeLength, tagNameKey } from '@note/core';

export interface TagMeta {
  pinned?: boolean;
  icon?: string;
  /** 同级自定义排序序号（非负整数，越小越靠前）；缺失时按默认排序排在同级末尾 */
  order?: number;
}

export type TagMetaMap = Record<string, TagMeta>;

export const TAG_META_SETTING_KEY = 'tagMeta';

/** 图标预设：与标签语义常见的书签/分类符号，避免引入图标依赖；数量补齐 7 列网格（含「无图标」共 21 格） */
export const TAG_ICON_PRESETS = [
  '📌', '⭐', '📚', '💡', '✍️', '🧠', '📥', '🎯', '🌱', '🔥', '🗂️', '❤️', '🧭',
  '✅', '💼', '💰', '📅', '🏠', '✈️', '🎓',
] as const;

const ICON_MAX_GRAPHEMES = 2;

/** 合法图标：1–2 个字素、不含空白、`#` 或控制字符；不合法返回 null */
export function normalizeTagIcon(input: string): string | null {
  const s = input.trim();
  if (s.length === 0) return null;
  if (graphemeLength(s) > ICON_MAX_GRAPHEMES) return null;
  if (/[\s#\u0000-\u001f\u007f]/u.test(s)) return null;
  return s;
}

function cleanEntry(raw: unknown): TagMeta | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const meta: TagMeta = {};
  if (rec.pinned === true) meta.pinned = true;
  if (typeof rec.icon === 'string') {
    const icon = normalizeTagIcon(rec.icon);
    if (icon) meta.icon = icon;
  }
  if (typeof rec.order === 'number' && Number.isInteger(rec.order) && rec.order >= 0) meta.order = rec.order;
  return meta.pinned || meta.icon || meta.order !== undefined ? meta : null;
}

/** 从 settings.value 读取标签元数据：键规范化为 tag key，损坏条目静默忽略 */
export function readTagMeta(value: Record<string, unknown> | null | undefined): TagMetaMap {
  const raw = value?.[TAG_META_SETTING_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: TagMetaMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = tagNameKey(k.trim());
    const entry = cleanEntry(v);
    if (!key || !entry) continue;
    out[key] = { ...out[key], ...entry };
  }
  return out;
}

/** 写回 settings.value（保留其它键）；没有任何元数据时删除 tagMeta 键 */
export function writeTagMeta(
  value: Record<string, unknown> | null | undefined,
  meta: TagMetaMap,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...(value ?? {}) };
  const entries: Record<string, TagMeta> = {};
  for (const [k, v] of Object.entries(meta)) {
    const key = tagNameKey(k);
    const entry = cleanEntry(v);
    if (key && entry) entries[key] = entry;
  }
  if (Object.keys(entries).length === 0) delete next[TAG_META_SETTING_KEY];
  else next[TAG_META_SETTING_KEY] = entries;
  return next;
}

export function setTagPinned(meta: TagMetaMap, key: string, pinned: boolean): TagMetaMap {
  const k = tagNameKey(key);
  const out: TagMetaMap = { ...meta };
  const cur = { ...(out[k] ?? {}) };
  if (pinned) cur.pinned = true;
  else delete cur.pinned;
  if (cur.pinned || cur.icon || cur.order !== undefined) out[k] = cur;
  else delete out[k];
  return out;
}

export function setTagIcon(meta: TagMetaMap, key: string, icon: string | null): TagMetaMap {
  const k = tagNameKey(key);
  const raw = (icon ?? '').trim();
  const normalized = raw.length === 0 ? null : normalizeTagIcon(raw);
  if (raw.length > 0 && normalized === null) return meta;
  const out: TagMetaMap = { ...meta };
  const cur = { ...(out[k] ?? {}) };
  if (normalized) cur.icon = normalized;
  else delete cur.icon;
  if (cur.pinned || cur.icon || cur.order !== undefined) out[k] = cur;
  else delete out[k];
  return out;
}

function withoutOrder(v: TagMeta): TagMeta {
  const next: TagMeta = {};
  if (v.pinned) next.pinned = true;
  if (v.icon) next.icon = v.icon;
  return next;
}

/** 按「同级分组内序号」重写全部 order：未出现在 order 里的标签清除自定义顺序 */
export function setTagOrders(meta: TagMetaMap, order: Record<string, number>): TagMetaMap {
  const out: TagMetaMap = {};
  for (const [k, v] of Object.entries(meta)) {
    const rest = withoutOrder(v);
    if (rest.pinned || rest.icon) out[tagNameKey(k)] = rest;
  }
  for (const [k, n] of Object.entries(order)) {
    if (!Number.isInteger(n) || n < 0) continue;
    const key = tagNameKey(k);
    out[key] = { ...(out[key] ?? {}), order: n };
  }
  return out;
}

/** 恢复默认排序：清除所有 order，保留置顶/图标，空条目剔除 */
export function clearTagOrder(meta: TagMetaMap): TagMetaMap {
  const out: TagMetaMap = {};
  for (const [k, v] of Object.entries(meta)) {
    const rest = withoutOrder(v);
    if (rest.pinned || rest.icon) out[tagNameKey(k)] = rest;
  }
  return out;
}

/**
 * 迁移元数据键：`subtree=false` 只迁精确键（改名，目标已有元数据则保留目标）；
 * `subtree=true` 按前缀迁移自身与 `from/*` 子孙（移动）。
 */
export function migrateTagMeta(meta: TagMetaMap, fromKey: string, toKey: string, subtree: boolean): TagMetaMap {
  const from = tagNameKey(fromKey);
  const to = tagNameKey(toKey);
  if (from === to) return meta;
  const out: TagMetaMap = { ...meta };
  const originalKeys = new Set(Object.keys(meta));
  const migrated: Array<{ from: string; to: string; value: TagMeta }> = [];
  for (const [k, v] of Object.entries(meta)) {
    if (k === from) migrated.push({ from: k, to, value: v });
    else if (subtree && k.startsWith(`${from}/`)) migrated.push({ from: k, to: `${to}${k.slice(from.length)}`, value: v });
  }
  for (const m of migrated) delete out[m.from];
  for (const m of migrated) {
    if (originalKeys.has(m.to) && m.to !== m.from) continue;
    if (m.to in out) continue;
    out[m.to] = m.value;
  }
  return out;
}

export function removeTagMeta(meta: TagMetaMap, key: string, includeChildren: boolean): TagMetaMap {
  const k = tagNameKey(key);
  const out: TagMetaMap = {};
  for (const [mk, v] of Object.entries(meta)) {
    if (mk === k) continue;
    if (includeChildren && mk.startsWith(`${k}/`)) continue;
    out[mk] = v;
  }
  return out;
}
