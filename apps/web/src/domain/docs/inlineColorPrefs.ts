/** 「我的配色」本机记忆（M104-01）：只存本机 localStorage，不进文档 / 同步 / 数据库。 */
import { MAX_MY_COLORS } from '../../design/docsEditorColors.ts';
import { normalizeHexColor } from './inlineMarks.ts';

export type MyColorKind = 'text' | 'bg';

export interface MyColorEntry {
  hex: string;
  kind: MyColorKind;
}

const STORAGE_KEY = 'note.docs.myColors';

function isEntry(item: unknown): item is MyColorEntry {
  if (typeof item !== 'object' || item === null) return false;
  const record = item as Record<string, unknown>;
  return (record.kind === 'text' || record.kind === 'bg') && typeof record.hex === 'string';
}

export function readMyColors(): MyColorEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: MyColorEntry[] = [];
    for (const item of parsed) {
      if (!isEntry(item)) continue;
      const hex = normalizeHexColor(item.hex);
      if (!hex) continue;
      if (out.some((e) => e.hex === hex && e.kind === item.kind)) continue;
      out.push({ hex, kind: item.kind });
    }
    return out.slice(0, MAX_MY_COLORS);
  } catch {
    return [];
  }
}

/** 记住一个自定义颜色（最新在前、按 角色+色值 去重、最多 8 个），返回更新后的列表 */
export function rememberMyColor(color: string, kind: MyColorKind): MyColorEntry[] {
  const hex = normalizeHexColor(color);
  const current = readMyColors();
  if (!hex) return current;
  const next = [{ hex, kind }, ...current.filter((e) => !(e.hex === hex && e.kind === kind))].slice(0, MAX_MY_COLORS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 本机偏好写失败不影响本次格式化
  }
  return next;
}