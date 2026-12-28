/** 段落 / 标题对齐（ADR-0063）：块尾隐藏 HTML 注释标记的严格解析与归一。 */
export type BlockAlign = 'left' | 'center' | 'right' | 'justify';

/** 需要写进 Markdown 的非默认对齐；左对齐为默认值，不写标记 */
export type StoredBlockAlign = Exclude<BlockAlign, 'left'>;

const STORED_ALIGNS: readonly StoredBlockAlign[] = ['center', 'right', 'justify'];
const ALIGN_MARKER_RE = /^<!--\s*align\s*:\s*(center|right|justify)\s*-->$/;
const ALIGN_STYLE_RE = /(?:^|;)\s*text-align\s*:\s*(center|right|justify)\b/i;

/** 任意输入 → 非默认对齐；左对齐 / 非法值返回 null */
export function normalizeStoredAlign(value: unknown): StoredBlockAlign | null {
  if (typeof value !== 'string') return null;
  const lower = value.trim().toLowerCase();
  return (STORED_ALIGNS as readonly string[]).includes(lower) ? (lower as StoredBlockAlign) : null;
}

/** 任意输入 → 工具条对齐态（默认左对齐） */
export function resolveBlockAlign(value: unknown): BlockAlign {
  return normalizeStoredAlign(value) ?? 'left';
}

/** 解析块尾对齐标记（严格白名单；非法 / left 返回 null 原样保留） */
export function parseAlignMarker(value: string): StoredBlockAlign | null {
  const m = ALIGN_MARKER_RE.exec(value.trim());
  return m ? (m[1] as StoredBlockAlign) : null;
}

/** 生成规范对齐标记（入参必须已归一） */
export function alignMarker(align: StoredBlockAlign): string {
  return `<!--align:${align}-->`;
}

/** 从 CSS style 文本提取 text-align（仅 center / right / justify） */
export function cssTextAlign(value: string | null | undefined): StoredBlockAlign | null {
  if (!value) return null;
  const m = ALIGN_STYLE_RE.exec(value);
  return m ? ((m[1] ?? '').toLowerCase() as StoredBlockAlign) : null;
}

/** 从 HTML `align` 属性提取对齐（仅 center / right / justify） */
export function alignAttribute(value: string | null | undefined): StoredBlockAlign | null {
  if (!value) return null;
  const lower = value.trim().toLowerCase();
  return lower === 'center' || lower === 'right' || lower === 'justify' ? lower : null;
}
