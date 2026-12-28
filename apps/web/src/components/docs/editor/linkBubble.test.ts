import { describe, expect, it } from 'vitest';
import { LINK_BUBBLE_HALF, positionLinkBubble } from './linkBubble.ts';

describe('链接浮条定位（M153-01）', () => {
  const viewport = { width: 1440, height: 900 };

  it('浮条居中在链接首行上方，夹在视口内', () => {
    const pos = positionLinkBubble({ left: 300, right: 500, top: 200, bottom: 224 }, viewport);
    expect(pos).toEqual({ x: 400, y: 200 });
  });

  it('窄屏 390 下把浮条中心夹进视口，不溢出', () => {
    const pos = positionLinkBubble({ left: 4, right: 120, top: 300, bottom: 324 }, { width: 390, height: 844 });
    expect(pos).not.toBeNull();
    expect(pos!.x).toBeGreaterThanOrEqual(Math.min(LINK_BUBBLE_HALF, 390 / 2));
    expect(pos!.x + LINK_BUBBLE_HALF).toBeLessThanOrEqual(390);
    const nearTop = positionLinkBubble({ left: 20, right: 60, top: 40, bottom: 60 }, { width: 390, height: 844 });
    expect(nearTop!.y).toBeGreaterThan(60);
  });

  it('链接滚出视口（上方被顶栏遮挡或下方出屏）时返回 null', () => {
    expect(positionLinkBubble({ left: 100, right: 200, top: 10, bottom: 30 }, viewport)).toBeNull();
    expect(positionLinkBubble({ left: 100, right: 200, top: 900, bottom: 924 }, viewport)).toBeNull();
  });
});