import { describe, expect, it } from 'vitest';
import { BLOCK_INSERT_ITEMS, SLASH_ITEMS } from './docsSlashItems.ts';

describe('块首插入菜单与斜杠菜单同源（M88-03）', () => {
  it('「+」插入项与斜杠菜单共享同一列表与顺序', () => {
    expect(BLOCK_INSERT_ITEMS).toBe(SLASH_ITEMS);
    expect(BLOCK_INSERT_ITEMS.map((item) => item.kind)).toEqual(SLASH_ITEMS.map((item) => item.kind));
  });
});
