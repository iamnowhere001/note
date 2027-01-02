/**
 * 卡片「…」菜单定位纯函数（M193-01）：默认向下展开；空间不足时向上翻转，上下都不足时选空间大的一侧并限高滚动。
 * 坐标均为视口坐标；Android 专属启用由调用方（useMenuViewportPlacement）判断，桌面与 PWA 保持默认向下。
 */

export interface MenuPlacementInput {
  /** 菜单触发区（按钮容器）的上沿 */
  anchorTop: number;
  /** 菜单触发区（按钮容器）的下沿 */
  anchorBottom: number;
  /** 菜单自然高度（未限高时的完整高度） */
  menuHeight: number;
  /** 可视区域上沿（滚动容器或视口） */
  viewTop: number;
  /** 可视区域下沿（滚动容器或视口） */
  viewBottom: number;
  /** 菜单与触发区的间距，默认 4 */
  gap?: number;
  /** 与可视边缘保留的安全边距，默认 8 */
  padding?: number;
}

export interface MenuPlacement {
  side: 'down' | 'up';
  /** 可用高度上限；未限高时等于菜单自然高度 */
  maxHeight: number;
  /** true 表示空间不足，需要按 maxHeight 限高滚动 */
  capped: boolean;
}

export function placeMenu(input: MenuPlacementInput): MenuPlacement {
  const gap = input.gap ?? 4;
  const padding = input.padding ?? 8;
  const needed = Math.max(0, input.menuHeight);
  const downSpace = Math.max(0, input.viewBottom - padding - (input.anchorBottom + gap));
  const upSpace = Math.max(0, input.anchorTop - gap - (input.viewTop + padding));
  if (needed <= downSpace) return { side: 'down', maxHeight: needed, capped: false };
  if (needed <= upSpace) return { side: 'up', maxHeight: needed, capped: false };
  const side = upSpace > downSpace ? 'up' : 'down';
  const space = side === 'up' ? upSpace : downSpace;
  const maxHeight = Math.max(0, Math.min(needed, space));
  return { side, maxHeight, capped: maxHeight < needed };
}
