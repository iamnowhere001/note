import { describe, expect, it } from 'vitest';
import { initialPoolEntries, supportsOpfsSahpool } from './bootstrap.ts';

describe('Web 本地库启动辅助', () => {
  it('按 storage.estimate 剩余配额给出 sahpool 文件槽位数（4–8）', () => {
    expect(initialPoolEntries(undefined)).toBe(4);
    expect(initialPoolEntries({ quota: 100 * 1024 * 1024, usage: 0 })).toBe(6);
    expect(initialPoolEntries({ quota: 1024 * 1024 * 1024, usage: 100 * 1024 * 1024 })).toBe(8);
    expect(initialPoolEntries({ quota: 10 * 1024 * 1024, usage: 0 })).toBe(4);
  });

  it('Node 环境没有 OPFS/Web Locks 时明确判定不支持', () => {
    expect(supportsOpfsSahpool()).toBe(false);
  });
});
