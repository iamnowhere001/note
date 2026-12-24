/** 打字机模式纯逻辑（M68-04）：居中滚动目标、哪些按键触发居中、是否直接跳转。 */

export interface TypewriterTargetInput {
  /** 光标行的文档坐标（与 scrollY 同坐标系，取行中线） */
  caretY: number;
  viewportHeight: number;
  docHeight: number;
}

/** 把光标行对准视口中线的目标 scrollTop，夹在 [0, maxScroll]（开头不留白） */
export function typewriterTarget(input: TypewriterTargetInput): number {
  const max = Math.max(0, input.docHeight - input.viewportHeight);
  const raw = input.caretY - input.viewportHeight / 2;
  return Math.round(Math.min(max, Math.max(0, raw)));
}

/** 距离超过一屏时直接到位（不做长距离平滑动画） */
export function shouldJumpDirectly(current: number, target: number, viewportHeight: number): boolean {
  return Math.abs(target - current) > viewportHeight;
}

export interface CaretKeyLike {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
}

const NAV_KEYS = new Set([
  'Enter',
  'Backspace',
  'Delete',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Tab',
]);

/**
 * 键盘事件是否应触发打字机居中：打字、回车、删除、方向键、Home/End、⌘↑↓、撤销重做等；
 * 纯修饰键与 Esc 不触发；IME 组字期间不触发。
 */
export function centersCaretOnKey(e: CaretKeyLike): boolean {
  if (e.isComposing) return false;
  if (e.key === 'Escape' || e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return false;
  if (NAV_KEYS.has(e.key)) return true;
  if (e.key.length === 1) return true;
  return false;
}

/** 拖选/有选区/IME 组字/用户手滚后都不居中 */
export interface CenterGuard {
  empty: boolean;
  composing: boolean;
}

export function canCenterCaret(guard: CenterGuard): boolean {
  return guard.empty && !guard.composing;
}
