import { describe, expect, it } from 'vitest';
import { DocsAutoSaver, type AutosaveTimers } from './autosave.ts';

function manualTimers() {
  let seq = 0;
  const pending = new Map<number, () => void>();
  const timers: AutosaveTimers = {
    setTimeout: (fn) => {
      seq += 1;
      pending.set(seq, fn);
      return seq;
    },
    clearTimeout: (handle) => {
      pending.delete(handle as number);
    },
  };
  return {
    timers,
    tick: () => {
      const list = [...pending.values()];
      pending.clear();
      for (const fn of list) fn();
    },
    get size() {
      return pending.size;
    },
  };
}

describe('自动保存调度（M68-02）', () => {
  it('未编辑不排期也不写盘', () => {
    const saved: string[] = [];
    const t = manualTimers();
    const saver = new DocsAutoSaver<string>((v) => { saved.push(v); }, Object.is, 'base', { timers: t.timers });
    expect(saver.dirty).toBe(false);
    expect(saver.flush()).toBe(false);
    expect(saved).toEqual([]);
    expect(t.size).toBe(0);
  });

  it('400ms 防抖：连续编辑只落库最后一次；与基线相同不写', () => {
    const saved: string[] = [];
    const t = manualTimers();
    const saver = new DocsAutoSaver<string>((v) => { saved.push(v); }, Object.is, 'base', { timers: t.timers });
    saver.schedule('a');
    saver.schedule('b');
    expect(t.size).toBe(1);
    t.tick();
    expect(saved).toEqual(['b']);
    saver.schedule('b');
    expect(t.size).toBe(0);
    expect(saved).toEqual(['b']);
  });

  it('flush 立即落库并取消定时器；重复相同内容不再写', () => {
    const saved: string[] = [];
    const t = manualTimers();
    const saver = new DocsAutoSaver<string>((v) => { saved.push(v); }, Object.is, 'base', { timers: t.timers });
    saver.schedule('x');
    expect(saver.flush()).toBe(true);
    expect(t.size).toBe(0);
    expect(saved).toEqual(['x']);
    saver.schedule('x');
    expect(t.size).toBe(0);
    expect(saved).toEqual(['x']);
  });

  it('改回已保存内容会丢弃未落库排期：后续 flush 不写旧稿', () => {
    const saved: string[] = [];
    const t = manualTimers();
    const saver = new DocsAutoSaver<string>((v) => { saved.push(v); }, Object.is, 'base', { timers: t.timers });
    saver.schedule('draft');
    expect(saver.dirty).toBe(true);
    saver.schedule('base');
    expect(saver.dirty).toBe(false);
    expect(t.size).toBe(0);
    expect(saver.flush()).toBe(false);
    t.tick();
    expect(saved).toEqual([]);
  });

  it('cancel 丢弃未落库编辑', () => {
    const saved: string[] = [];
    const t = manualTimers();
    const saver = new DocsAutoSaver<string>((v) => { saved.push(v); }, Object.is, null, { timers: t.timers });
    saver.schedule('draft');
    saver.cancel();
    t.tick();
    expect(saved).toEqual([]);
    expect(saver.dirty).toBe(false);
  });

  it('保存返回 false 时不推进基线、保留待保存内容并可在下次 flush 重试成功', () => {
    let fail = true;
    const saved: string[] = [];
    const t = manualTimers();
    const saver = new DocsAutoSaver<string>(
      (v) => {
        if (fail) return false;
        saved.push(v);
        return true;
      },
      Object.is,
      'base',
      { timers: t.timers },
    );
    saver.schedule('x');
    expect(saver.flush()).toBe(false);
    expect(saved).toEqual([]);
    expect(saver.dirty).toBe(true);
    fail = false;
    expect(saver.flush()).toBe(true);
    expect(saved).toEqual(['x']);
    expect(saver.dirty).toBe(false);
  });

  it('保存抛错按失败处理且不丢失待保存内容', () => {
    let shouldThrow = true;
    const saved: string[] = [];
    const t = manualTimers();
    const saver = new DocsAutoSaver<string>(
      (v) => {
        if (shouldThrow) throw new Error('quota');
        saved.push(v);
      },
      Object.is,
      'base',
      { timers: t.timers },
    );
    saver.schedule('y');
    expect(saver.flush()).toBe(false);
    expect(saver.dirty).toBe(true);
    shouldThrow = false;
    expect(saver.flush()).toBe(true);
    expect(saved).toEqual(['y']);
  });
});
