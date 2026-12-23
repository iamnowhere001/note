/** 认知地图画布视口数学（M59-01）：缩放 / 平移 / 双指 / 把选中点滚入视野，全部纯函数可单测。 */

export interface ViewTransform {
  scale: number;
  tx: number;
  ty: number;
}

export interface ViewPoint {
  x: number;
  y: number;
}

export const MAP_MIN_SCALE = 1;
export const MAP_MAX_SCALE = 2.4;
const SCALE_EPS = 0.0001;

export function identityMapView(): ViewTransform {
  return { scale: 1, tx: 0, ty: 0 };
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** 夹取缩放范围与平移边界（画面始终填满视口，不露出空白） */
export function clampMapView(next: ViewTransform, width: number, height: number): ViewTransform {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const scale = Math.min(MAP_MAX_SCALE, Math.max(MAP_MIN_SCALE, finiteOr(next.scale, 1)));
  const minTx = w - w * scale;
  const minTy = h - h * scale;
  const tx = Math.min(0, Math.max(minTx, finiteOr(next.tx, 0)));
  const ty = Math.min(0, Math.max(minTy, finiteOr(next.ty, 0)));
  return { scale, tx, ty };
}

/** 以视口内一点 (px, py) 为锚缩放：该点下的画面内容保持不动 */
export function zoomMapAt(
  view: ViewTransform,
  px: number,
  py: number,
  factor: number,
  width: number,
  height: number,
): ViewTransform {
  const nextScale = Math.min(MAP_MAX_SCALE, Math.max(MAP_MIN_SCALE, view.scale * finiteOr(factor, 1)));
  if (Math.abs(nextScale - view.scale) < SCALE_EPS) return clampMapView(view, width, height);
  const sx = (px - view.tx) / view.scale;
  const sy = (py - view.ty) / view.scale;
  return clampMapView(
    { scale: nextScale, tx: px - sx * nextScale, ty: py - sy * nextScale },
    width,
    height,
  );
}

/** 以拖拽起点为基准的平移（放大后才有可平移空间） */
export function panMapBy(
  view: ViewTransform,
  dx: number,
  dy: number,
  width: number,
  height: number,
): ViewTransform {
  if (view.scale <= MAP_MIN_SCALE + SCALE_EPS) return clampMapView(view, width, height);
  return clampMapView(
    { scale: view.scale, tx: view.tx + finiteOr(dx, 0), ty: view.ty + finiteOr(dy, 0) },
    width,
    height,
  );
}

/** 双指手势：起点中点下的内容跟到当前中点，并按两指距离比例缩放 */
export function pinchMapAt(
  base: ViewTransform,
  startMid: ViewPoint,
  currentMid: ViewPoint,
  factor: number,
  width: number,
  height: number,
): ViewTransform {
  const nextScale = Math.min(MAP_MAX_SCALE, Math.max(MAP_MIN_SCALE, base.scale * finiteOr(factor, 1)));
  const cx = (startMid.x - base.tx) / base.scale;
  const cy = (startMid.y - base.ty) / base.scale;
  return clampMapView(
    { scale: nextScale, tx: currentMid.x - cx * nextScale, ty: currentMid.y - cy * nextScale },
    width,
    height,
  );
}

/**
 * 选中一片高地后，如果它已不在放大后的可视区内（留出 pad 边距），平移把它带回视野中心。
 * `point` 是未缩放场景里的画布局部坐标（px = 画布 CSS 像素）。
 */
export function revealMapPoint(
  view: ViewTransform,
  point: ViewPoint,
  width: number,
  height: number,
  pad = 56,
): ViewTransform {
  if (view.scale <= MAP_MIN_SCALE + SCALE_EPS) return clampMapView(view, width, height);
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const sx = point.x * view.scale + view.tx;
  const sy = point.y * view.scale + view.ty;
  const px = Math.min(Math.max(0, pad), w / 2);
  const py = Math.min(Math.max(0, pad), h / 2);
  if (sx >= px && sx <= w - px && sy >= py && sy <= h - py) return view;
  return clampMapView(
    { scale: view.scale, tx: w / 2 - point.x * view.scale, ty: h / 2 - point.y * view.scale },
    w,
    h,
  );
}
