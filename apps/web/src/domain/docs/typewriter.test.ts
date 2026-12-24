import { describe, expect, it } from 'vitest';
import { canCenterCaret, centersCaretOnKey, shouldJumpDirectly, typewriterTarget } from './typewriter.ts';

describe('打字机模式纯逻辑（M68-04）', () => {
  it('把光标行对齐视口中线并夹在滚动范围内（开头不留白）', () => {
    expect(typewriterTarget({ caretY: 2000, viewportHeight: 800, docHeight: 10000 })).toBe(1600);
    expect(typewriterTarget({ caretY: 100, viewportHeight: 800, docHeight: 10000 })).toBe(0);
    expect(typewriterTarget({ caretY: 9900, viewportHeight: 800, docHeight: 10000 })).toBe(9200);
  });

  it('距离超过一屏时直接跳转', () => {
    expect(shouldJumpDirectly(0, 1600, 800)).toBe(true);
    expect(shouldJumpDirectly(0, 400, 800)).toBe(false);
  });

  it('打字/回车/删除/方向键/撤销重做触发居中，修饰键与 Esc 不触发，IME 不触发', () => {
    expect(centersCaretOnKey({ key: 'a' })).toBe(true);
    expect(centersCaretOnKey({ key: 'Enter' })).toBe(true);
    expect(centersCaretOnKey({ key: 'Backspace' })).toBe(true);
    expect(centersCaretOnKey({ key: 'ArrowDown' })).toBe(true);
    expect(centersCaretOnKey({ key: 'z', metaKey: true })).toBe(true);
    expect(centersCaretOnKey({ key: 'Shift' })).toBe(false);
    expect(centersCaretOnKey({ key: 'Escape' })).toBe(false);
    expect(centersCaretOnKey({ key: 'Enter', isComposing: true })).toBe(false);
  });

  it('有选区或 IME 组字期间不居中', () => {
    expect(canCenterCaret({ empty: true, composing: false })).toBe(true);
    expect(canCenterCaret({ empty: false, composing: false })).toBe(false);
    expect(canCenterCaret({ empty: true, composing: true })).toBe(false);
  });
});
