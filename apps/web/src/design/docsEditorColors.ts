/** 编辑器配色面板色板（M104-01 / ADR-0057）：色值为文档内容数据（写入 Markdown 白名单），不属于界面令牌。 */
import { DOCS_COPY } from './docsCopy.ts';

export interface ColorSwatch {
  id: string;
  /** 6 位小写十六进制 */
  hex: string;
  label: string;
}

/** 字体颜色（与飞书面板一致：灰 / 红 / 橙 / 黄 / 绿 / 蓝 / 紫；「默认」由面板第一格单独表示） */
export const TEXT_COLOR_SWATCHES: readonly ColorSwatch[] = [
  { id: 'gray', hex: '#6f6a63', label: DOCS_COPY.docsColorGray },
  { id: 'red', hex: '#c23a30', label: DOCS_COPY.docsColorRed },
  { id: 'orange', hex: '#b25a00', label: DOCS_COPY.docsColorOrange },
  { id: 'yellow', hex: '#947200', label: DOCS_COPY.docsColorYellow },
  { id: 'green', hex: '#2f7a3d', label: DOCS_COPY.docsColorGreen },
  { id: 'blue', hex: '#2a6bb5', label: DOCS_COPY.docsColorBlue },
  { id: 'purple', hex: '#6b4fa8', label: DOCS_COPY.docsColorPurple },
];

/** 背景颜色浅色行（与飞书面板一致：灰 / 红 / 橙 / 黄 / 绿 / 蓝 / 紫；「无」由面板第一格单独表示） */
export const BG_COLOR_SWATCHES_LIGHT: readonly ColorSwatch[] = [
  { id: 'gray', hex: '#efedea', label: DOCS_COPY.docsColorGray },
  { id: 'red', hex: '#fde5e2', label: DOCS_COPY.docsColorRed },
  { id: 'orange', hex: '#feecdc', label: DOCS_COPY.docsColorOrange },
  { id: 'yellow', hex: '#fff3c4', label: DOCS_COPY.docsColorYellow },
  { id: 'green', hex: '#e3f3e5', label: DOCS_COPY.docsColorGreen },
  { id: 'blue', hex: '#e4f0fb', label: DOCS_COPY.docsColorBlue },
  { id: 'purple', hex: '#efe8fb', label: DOCS_COPY.docsColorPurple },
];

/** 背景颜色深色行 */
export const BG_COLOR_SWATCHES_STRONG: readonly ColorSwatch[] = [
  { id: 'gray', hex: '#d5d1cc', label: DOCS_COPY.docsColorGray },
  { id: 'red', hex: '#f5a9a0', label: DOCS_COPY.docsColorRed },
  { id: 'orange', hex: '#f6c28b', label: DOCS_COPY.docsColorOrange },
  { id: 'yellow', hex: '#ffe27a', label: DOCS_COPY.docsColorYellow },
  { id: 'green', hex: '#a8d8ae', label: DOCS_COPY.docsColorGreen },
  { id: 'blue', hex: '#a8cdf0', label: DOCS_COPY.docsColorBlue },
  { id: 'purple', hex: '#c9b6ef', label: DOCS_COPY.docsColorPurple },
];

const ALL_SWATCHES: readonly ColorSwatch[] = [
  ...TEXT_COLOR_SWATCHES,
  ...BG_COLOR_SWATCHES_LIGHT,
  ...BG_COLOR_SWATCHES_STRONG,
];

/** 已知色名的可读名字（用于自定义色 / 我的配色的无障碍标签）；未知颜色回落为原十六进制 */
export function colorLabelOf(hex: string): string {
  const found = ALL_SWATCHES.find((s) => s.hex === hex);
  return found ? found.label : hex.toUpperCase();
}

/** 我的配色最多保留条数 */
export const MAX_MY_COLORS = 8;

/** 原生取色器无当前色时的初值（取各色板第一项） */
export const CUSTOM_TEXT_FALLBACK = '#c23a30';
export const CUSTOM_BG_FALLBACK = '#fff3c4';

/** 我的配色色块的可读名称（角色 + 色名，未知色回落十六进制） */
export function myColorLabel(hex: string, kindLabel: string): string {
  return `${colorLabelOf(hex)} · ${kindLabel}`;
}