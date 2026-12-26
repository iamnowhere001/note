/** 文档行内格式白名单（ADR-0057）：下划线、字体颜色、背景颜色在 Markdown 里只用三种严格内联 HTML 表示。 */

export type InlineMarkType = 'underline' | 'textColor' | 'textBg';

export const INLINE_MARK_TYPES: readonly InlineMarkType[] = ['underline', 'textColor', 'textBg'];

/** 粘贴 `<mark>` 未带背景色时的默认高亮底色（与配色面板浅黄一致） */
export const DEFAULT_MARK_BG = '#fff3c4';

export interface InlineMarkSpec {
  type: InlineMarkType;
  /** 仅 textColor / textBg 有：归一后的 #rrggbb 小写 */
  color?: string;
}

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** 归一十六进制颜色（#rgb / #rrggbb）为 6 位小写；非法返回 null */
export function normalizeHexColor(input: string): string | null {
  const m = HEX_RE.exec(input.trim());
  if (!m) return null;
  let hex = (m[1] ?? '').toLowerCase();
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
  return `#${hex}`;
}

const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  gray: '#808080',
  grey: '#808080',
  pink: '#ffc0cb',
  brown: '#a52a2a',
  cyan: '#00ffff',
  magenta: '#ff00ff',
};

const RGB_RE =
  /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/;

/** CSS 颜色文本（hex / rgb() / rgba() / 基础命名色）→ #rrggbb；透明或无法识别返回 null */
export function cssColorToHex(value: string): string | null {
  const raw = value.trim().toLowerCase();
  if (raw.length === 0) return null;
  const hex = normalizeHexColor(raw);
  if (hex) return hex;
  const rgb = RGB_RE.exec(raw);
  if (rgb) {
    const channels = [rgb[1], rgb[2], rgb[3]].map((part) => Number(part));
    if (channels.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return null;
    const alpha = rgb[4];
    if (alpha !== undefined) {
      const parsed = alpha.endsWith('%') ? Number.parseFloat(alpha) / 100 : Number.parseFloat(alpha);
      if (!Number.isFinite(parsed) || parsed <= 0) return null;
    }
    return `#${channels.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
  }
  return NAMED_COLORS[raw] ?? null;
}

const U_OPEN = /^<u\s*>$/i;
const SPAN_OPEN = /^<span\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')\s*>$/i;
const HEX_VALUE = /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/;

/** 严格解析白名单开标签：无属性 `<u>` 或只含 color / background-color 单条 hex 声明的 `<span>` */
export function parseInlineMarkOpen(html: string): InlineMarkSpec | null {
  const raw = html.trim();
  if (U_OPEN.test(raw)) return { type: 'underline' };
  const m = SPAN_OPEN.exec(raw);
  if (!m) return null;
  const style = (m[1] ?? m[2] ?? '').trim();
  const decl = /^(color|background-color)\s*:\s*(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6})$/.exec(style);
  if (!decl || !HEX_VALUE.test(decl[2] ?? '')) return null;
  const color = normalizeHexColor(decl[2] ?? '');
  if (!color) return null;
  return { type: decl[1] === 'color' ? 'textColor' : 'textBg', color };
}

/** 白名单闭标签：返回标签名（u / span），其余返回 null */
export function parseInlineMarkClose(html: string): 'u' | 'span' | null {
  const raw = html.trim();
  if (/^<\/u\s*>$/i.test(raw)) return 'u';
  if (/^<\/span\s*>$/i.test(raw)) return 'span';
  return null;
}

/** 生成白名单开标签（color 必须已归一或可归一；非法时回落 null 由调用方跳过） */
export function inlineMarkOpenTag(type: InlineMarkType, color?: string): string | null {
  if (type === 'underline') return '<u>';
  const hex = color ? normalizeHexColor(color) : null;
  if (!hex) return null;
  return `<span style="${type === 'textColor' ? 'color' : 'background-color'}:${hex}">`;
}

export function inlineMarkCloseTag(type: InlineMarkType): string {
  return type === 'underline' ? '</u>' : '</span>';
}

const TAG_SCAN = /<\/?(?:u|span)\b[^>]*>/gi;

/** 去掉白名单内联标签（保留其余原始 HTML），供编辑器支持门判断；不能识别为白名单标签的标签原样保留 */
export function stripInlineMarkTags(source: string): string {
  return source.replace(TAG_SCAN, (tag) => (parseInlineMarkOpen(tag) || parseInlineMarkClose(tag) ? '' : tag));
}

/** 文本是否只由白名单内联标签构成之外无其它原始 HTML（用于 editorSupport 与测试） */
export function hasOtherRawHtml(source: string): boolean {
  return /<\/?[a-zA-Z][^>]*>/.test(stripInlineMarkTags(source));
}