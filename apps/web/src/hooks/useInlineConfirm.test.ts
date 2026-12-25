import { describe, expect, it } from 'vitest';
import { nextConfirmId } from './useInlineConfirm.ts';

describe('行内二次确认状态转移', () => {
  it('request 进入指定项，可切换到另一项', () => {
    expect(nextConfirmId(null, { type: 'request', id: 'a' })).toBe('a');
    expect(nextConfirmId('a', { type: 'request', id: 'b' })).toBe('b');
  });

  it('cancel 仅命中当前确认项才退出，不命中时保留', () => {
    expect(nextConfirmId('a', { type: 'cancel', id: 'a' })).toBeNull();
    expect(nextConfirmId('a', { type: 'cancel', id: 'b' })).toBe('a');
    expect(nextConfirmId(null, { type: 'cancel', id: 'a' })).toBeNull();
  });

  it('close 任意状态都退出', () => {
    expect(nextConfirmId('a', { type: 'close' })).toBeNull();
    expect(nextConfirmId(null, { type: 'close' })).toBeNull();
  });
});