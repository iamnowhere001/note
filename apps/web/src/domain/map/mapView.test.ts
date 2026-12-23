import { describe, expect, it } from 'vitest';
import {
  clampMapView,
  identityMapView,
  MAP_MAX_SCALE,
  MAP_MIN_SCALE,
  panMapBy,
  pinchMapAt,
  revealMapPoint,
  zoomMapAt,
} from './mapView.ts';

describe('认知地图：视口缩放、平移与双指手势（M59-01）', () => {
  it('缩放夹在 1–2.4 倍，平移不露出画布空白', () => {
    expect(identityMapView()).toEqual({ scale: 1, tx: 0, ty: 0 });
    expect(clampMapView({ scale: 0.3, tx: 50, ty: -50 }, 400, 300)).toEqual({ scale: MAP_MIN_SCALE, tx: 0, ty: 0 });
    expect(clampMapView({ scale: 9, tx: -9999, ty: 50 }, 400, 300)).toEqual({
      scale: MAP_MAX_SCALE,
      tx: 400 - 400 * MAP_MAX_SCALE,
      ty: 0,
    });
    expect(clampMapView({ scale: 2, tx: 20, ty: 20 }, 400, 300)).toEqual({ scale: 2, tx: 0, ty: 0 });
    expect(clampMapView({ scale: 2, tx: -999, ty: -999 }, 400, 300)).toEqual({ scale: 2, tx: -400, ty: -300 });
  });

  it('以指针位置为锚缩放，锚点下的画面内容保持不动', () => {
    const view = zoomMapAt(identityMapView(), 300, 200, 1.5, 500, 400);
    expect(view.scale).toBeCloseTo(1.5);
    expect((300 - view.tx) / view.scale).toBeCloseTo(300);
    expect((200 - view.ty) / view.scale).toBeCloseTo(200);
    // 到达上限后再放大不改变视口
    const maxed = zoomMapAt({ scale: MAP_MAX_SCALE, tx: -10, ty: -10 }, 100, 100, 2, 500, 400);
    expect(maxed.scale).toBe(MAP_MAX_SCALE);
    // 回到 1 倍时平移归零
    expect(zoomMapAt(view, 0, 0, 0.01, 500, 400)).toEqual({ scale: 1, tx: 0, ty: 0 });
  });

  it('1 倍时拖拽不平移；放大后按起点基准平移并夹取边界', () => {
    const base = identityMapView();
    expect(panMapBy(base, 80, 40, 400, 300)).toEqual(base);
    const zoomed = { scale: 2, tx: -100, ty: -80 };
    expect(panMapBy(zoomed, 30, 20, 400, 300)).toEqual({ scale: 2, tx: -70, ty: -60 });
    expect(panMapBy(zoomed, 500, 500, 400, 300)).toEqual({ scale: 2, tx: 0, ty: 0 });
    expect(panMapBy(zoomed, -900, -900, 400, 300)).toEqual({ scale: 2, tx: -400, ty: -300 });
  });

  it('双指手势同时缩放并按中点位移平移', () => {
    const view = pinchMapAt(identityMapView(), { x: 100, y: 100 }, { x: 150, y: 120 }, 2, 400, 300);
    expect(view.scale).toBeCloseTo(2);
    expect(100 * view.scale + view.tx).toBeCloseTo(150);
    expect(100 * view.scale + view.ty).toBeCloseTo(120);
    // 缩放夹取上限
    const capped = pinchMapAt({ scale: 2, tx: -50, ty: -50 }, { x: 100, y: 100 }, { x: 120, y: 110 }, 5, 400, 300);
    expect(capped.scale).toBe(MAP_MAX_SCALE);
  });

  it('选中点已在视野内不移动；在视野外时平移带回中心', () => {
    const view = { scale: 2, tx: -50, ty: -50 };
    // 画布内 (70,70) → 屏幕 (90,90)，在 500×400 的 56px 内边距里
    expect(revealMapPoint(view, { x: 70, y: 70 }, 500, 400)).toBe(view);
    // 画布内 (300,250) → 屏幕 (550,450)，超出右下视野
    const moved = revealMapPoint(view, { x: 300, y: 250 }, 500, 400);
    expect(300 * moved.scale + moved.tx).toBeCloseTo(250);
    expect(250 * moved.scale + moved.ty).toBeCloseTo(200);
    // 1 倍时不做无意义的平移
    expect(revealMapPoint(identityMapView(), { x: 300, y: 250 }, 500, 400)).toEqual({ scale: 1, tx: 0, ty: 0 });
  });

  it('异常数值输入不产生 NaN 视口', () => {
    const safe = clampMapView({ scale: Number.NaN, tx: Number.NaN, ty: Number.POSITIVE_INFINITY }, 400, 300);
    expect(Number.isFinite(safe.scale)).toBe(true);
    expect(Number.isFinite(safe.tx)).toBe(true);
    expect(Number.isFinite(safe.ty)).toBe(true);
    const zoomed = zoomMapAt(identityMapView(), 100, 100, Number.NaN, 400, 300);
    expect(Number.isFinite(zoomed.scale)).toBe(true);
  });
});
