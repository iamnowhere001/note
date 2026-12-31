import { describe, expect, it } from 'vitest';
import { createScrollMemory } from './scrollMemory.ts';

describe('笔记流滚动位置记忆（M184-01）', () => {
  it('按 key 独立记忆并恢复', () => {
    const memory = createScrollMemory();
    memory.save('all', 2000);
    memory.save('tag:读书', 640);
    expect(memory.restore('all')).toBe(2000);
    expect(memory.restore('tag:读书')).toBe(640);
    expect(memory.restore('category:has-link')).toBe(0);
  });

  it('回到顶部（0）清除该 key 的记忆，负值按 0 处理', () => {
    const memory = createScrollMemory();
    memory.save('all', 800);
    memory.save('all', 0);
    expect(memory.restore('all')).toBe(0);
    memory.save('all', -120);
    expect(memory.restore('all')).toBe(0);
  });

  it('浮点滚动位置取整', () => {
    const memory = createScrollMemory();
    memory.save('all', 123.6);
    expect(memory.restore('all')).toBe(124);
  });
});
