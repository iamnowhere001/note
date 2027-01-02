import { describe, expect, it } from 'vitest';
import { placeMenu } from './menuPlacement.ts';

describe('卡片菜单视口定位（placeMenu）', () => {
  const base = { anchorTop: 300, anchorBottom: 344, menuHeight: 280, viewTop: 48, viewBottom: 772 };

  it('下方空间足够时保持向下展开且不限高', () => {
    expect(placeMenu(base)).toEqual({ side: 'down', maxHeight: 280, capped: false });
  });

  it('下方不足但上方足够时向上翻转', () => {
    const res = placeMenu({ ...base, anchorTop: 600, anchorBottom: 644 });
    expect(res).toEqual({ side: 'up', maxHeight: 280, capped: false });
  });

  it('上下都不足时选空间更大的一侧并限高', () => {
    const res = placeMenu({
      ...base,
      anchorTop: 380,
      anchorBottom: 424,
      menuHeight: 400,
      viewTop: 40,
      viewBottom: 500,
    });
    // upSpace = 380 - 4 - (40 + 8) = 328；downSpace = 500 - 8 - (424 + 4) = 64
    expect(res).toEqual({ side: 'up', maxHeight: 328, capped: true });
  });

  it('上下都不足且下方略大时留在下方限高', () => {
    const res = placeMenu({
      ...base,
      anchorTop: 200,
      anchorBottom: 240,
      menuHeight: 400,
      viewTop: 40,
      viewBottom: 460,
    });
    // upSpace = 200 - 4 - 48 = 148；downSpace = 460 - 8 - 244 = 208
    expect(res).toEqual({ side: 'down', maxHeight: 208, capped: true });
  });

  it('触发区贴边时可用高度不为负', () => {
    const res = placeMenu({ ...base, anchorTop: 0, anchorBottom: 40, menuHeight: 280, viewTop: 0, viewBottom: 50 });
    expect(res.side).toBe('down');
    expect(res.maxHeight).toBe(0);
    expect(res.capped).toBe(true);
  });
});
