/** 快捷记录小窗高度计算（纯函数）：与 Rust 侧 `clamp_capture_height` 的 260–460 上下限保持一致。 */
export const CAPTURE_MIN_HEIGHT = 260;
export const CAPTURE_MAX_HEIGHT = 460;

/**
 * 目标窗口高度 = 输入框以外的固定高度（标题 + 底栏 + 内边距，chrome）+ 文本内容高度，
 * 四舍五入后夹紧到 [260, 460]；非法数值按 0 处理。
 */
export function captureHeight(chromeHeight: number, contentHeight: number): number {
  const chrome = Number.isFinite(chromeHeight) ? chromeHeight : 0;
  const content = Number.isFinite(contentHeight) ? contentHeight : 0;
  const target = Math.round(chrome + content);
  return Math.max(CAPTURE_MIN_HEIGHT, Math.min(CAPTURE_MAX_HEIGHT, target));
}