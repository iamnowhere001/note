import { describe, expect, it } from 'vitest';
import { filterSlashItems, placeSlashMenu } from './slashMenu.ts';

const ITEMS = [
  { kind: 'h1', label: '一级标题', keywords: ['h1', '标题'] },
  { kind: 'h2', label: '二级标题', keywords: ['h2', '标题'] },
  { kind: 'bullet', label: '无序列表', keywords: ['ul', 'list', '列表'] },
  { kind: 'code', label: '代码块', keywords: ['code', 'fence'] },
  { kind: 'table', label: '表格', keywords: ['table'] },
] as const;

describe('斜杠菜单过滤（M88-01）', () => {
  it('空查询与纯空白返回全部项', () => {
    expect(filterSlashItems(ITEMS, '').map((i) => i.kind)).toEqual(['h1', 'h2', 'bullet', 'code', 'table']);
    expect(filterSlashItems(ITEMS, '  ').length).toBe(5);
  });

  it('按中文标签过滤：前缀命中排在最前，含「列表」的条目排在表格之后', () => {
    expect(filterSlashItems(ITEMS, '标').map((i) => i.kind)).toEqual(['h1', 'h2']);
    expect(filterSlashItems(ITEMS, '代码').map((i) => i.kind)).toEqual(['code']);
    expect(filterSlashItems(ITEMS, '表').map((i) => i.kind)).toEqual(['table', 'bullet']);
  });

  it('按别名过滤（大小写不敏感）并支持英文', () => {
    expect(filterSlashItems(ITEMS, 'H2').map((i) => i.kind)).toEqual(['h2']);
    expect(filterSlashItems(ITEMS, 'TABLE').map((i) => i.kind)).toEqual(['table']);
    expect(filterSlashItems(ITEMS, 'list').map((i) => i.kind)).toEqual(['bullet']);
  });

  it('无匹配返回空数组', () => {
    expect(filterSlashItems(ITEMS, '不存在')).toEqual([]);
  });
});

describe('斜杠菜单定位（M88-01）', () => {
  const viewport = { width: 1440, height: 900 };

  it('空间充足时在光标下方展开，水平居中夹取', () => {
    expect(placeSlashMenu({ x: 200, top: 100, bottom: 120 }, { width: 168, height: 280 }, viewport)).toEqual({ x: 200, y: 120 });
  });

  it('下方放不下时翻到光标上方，不溢出视口底部', () => {
    const placed = placeSlashMenu({ x: 200, top: 760, bottom: 784 }, { width: 168, height: 280 }, viewport);
    expect(placed.y).toBe(480);
    expect(placed.y + 280).toBeLessThanOrEqual(900);
  });

  it('靠近右边缘时收入视口内，留出边距', () => {
    const placed = placeSlashMenu({ x: 1400, top: 100, bottom: 120 }, { width: 168, height: 280 }, viewport);
    expect(placed.x).toBe(1440 - 168 - 8);
  });

  it('上下都放不下时仍夹在视口内', () => {
    const placed = placeSlashMenu({ x: 10, top: 20, bottom: 40 }, { width: 168, height: 280 }, { width: 390, height: 240 });
    expect(placed.y).toBe(8);
    expect(placed.x).toBe(10);
  });
});