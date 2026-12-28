/**
 * 桌面端更新提示的内联样式表（新增样式前先确认能否复用已有 token；
 * 内联样式避免进入首屏 CSS 预算，见 UpdateIndicator.tsx 顶部说明）。
 */
import type { CSSProperties } from 'react';

export const POP_WIDTH = 336;
export const POP_GAP = 8;
export const VIEWPORT_MARGIN = 8;

export const srOnly: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

// 侧栏更新图标：24px 圆徽（与同步 / 设置图标同一行），阶段只换底色与内部图形
export const badgeStyle: CSSProperties = {
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 24,
  height: 24,
  borderRadius: 999,
  flex: 'none',
};

export const badgeSoftStyle: CSSProperties = {
  background: 'var(--accent-soft)',
  color: 'var(--accent)',
};

/** 就绪（可重启）：绿底白箭头，最醒目的一次性动作入口 */
export const badgeReadyStyle: CSSProperties = {
  background: 'var(--icon-tone-green)',
  color: 'var(--icon-glyph)',
};

export const badgeErrorStyle: CSSProperties = {
  background: 'var(--surface)',
  color: 'var(--danger)',
  boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--danger) 55%, transparent)',
};

/** 下载中：外圈进度环（percent 为 null 时是不确定态弧段） */
export const badgeRingStyle = (percent: number | null): CSSProperties => ({
  position: 'absolute',
  inset: 0,
  borderRadius: 999,
  background:
    percent === null
      ? 'conic-gradient(var(--accent) 0 28%, var(--line) 28% 100%)'
      : `conic-gradient(var(--accent) ${Math.max(0, Math.min(100, percent))}%, var(--line) 0)`,
});

export const badgeCoreStyle: CSSProperties = {
  position: 'relative',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 18,
  height: 18,
  borderRadius: 999,
  background: 'var(--panel)',
  color: 'var(--accent)',
};

export const popStyle: CSSProperties = {
  position: 'fixed',
  zIndex: 45,
  padding: '14px 16px',
  overflowY: 'auto',
  border: '1px solid var(--line-hair)',
  borderRadius: 14,
  background: 'var(--surface)',
  color: 'var(--ink)',
  boxShadow: 'var(--shadow-overlay)',
  fontSize: 13,
  lineHeight: 1.6,
  outline: 'none',
};

export const popHeadStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: 8,
};

export const popTitleStyle: CSSProperties = { fontSize: 13.5, fontWeight: 600, lineHeight: 1.5 };

export const popCloseStyle: CSSProperties = {
  flex: 'none',
  width: 26,
  height: 26,
  minWidth: 26,
  minHeight: 26,
  margin: '-3px -5px -3px 0',
  borderRadius: 8,
};

export const popDescStyle: CSSProperties = {
  margin: '4px 0 0',
  fontSize: 12,
  lineHeight: 1.65,
  color: 'var(--ink-muted)',
};

export const popHintStyle: CSSProperties = {
  margin: '8px 0 0',
  fontSize: 11.5,
  lineHeight: 1.6,
  color: 'var(--ink-muted)',
};

export const popLabelStyle: CSSProperties = {
  marginTop: 10,
  fontSize: 11.5,
  letterSpacing: '0.04em',
  color: 'var(--ink-muted)',
};

export const popNotesStyle: CSSProperties = {
  margin: '6px 0 0',
  padding: '8px 10px 8px 24px',
  maxHeight: 132,
  overflowY: 'auto',
  borderRadius: 10,
  background: 'var(--surface-2)',
  listStyleType: 'disc',
  fontSize: 12,
  lineHeight: 1.65,
  color: 'var(--ink-muted-strong)',
};

export const popActionsStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 8,
  marginTop: 12,
};

export const popBtnStyle: CSSProperties = { minHeight: 32, padding: '0 12px', borderRadius: 9, fontSize: 12.5 };

export const trackStyle: CSSProperties = {
  height: 4,
  marginTop: 10,
  overflow: 'hidden',
  borderRadius: 999,
  background: 'var(--line-soft)',
};

export function trackFillStyle(percent: number | null): CSSProperties {
  return {
    display: 'block',
    height: '100%',
    borderRadius: 999,
    background: 'var(--accent)',
    width: percent === null ? '35%' : `${percent}%`,
    opacity: percent === null ? 0.35 : 1,
    transition: 'width 160ms var(--ease)',
  };
}