/** 菜单子菜单纯定位：桌面端默认贴主菜单右侧，空间不足翻到左侧；顶部跟随触发项并钳制在视口内。 */
export interface SubmenuPlacementInput {
  /** 主菜单左缘（视口坐标）；尚未定位时用触发按钮右缘回退 */
  parentLeft: number | null;
  anchorRight: number;
  menuWidth: number;
  subWidth: number;
  viewportWidth: number;
  triggerTop: number;
  /** 视口边缘留白（默认 8） */
  edge?: number;
  /** 主菜单与子菜单水平间距（默认 6） */
  gap?: number;
  /** 子菜单相对触发项顶部的偏移（默认 -6） */
  offsetY?: number;
}

export interface MenuPoint {
  left: number;
  top: number;
}

export function placeSubmenu(input: SubmenuPlacementInput): MenuPoint {
  const edge = input.edge ?? 8;
  const gap = input.gap ?? 6;
  const offsetY = input.offsetY ?? -6;
  const parentLeft = input.parentLeft ?? Math.max(edge, input.anchorRight - input.menuWidth);
  const rightLeft = parentLeft + input.menuWidth + gap;
  const left =
    rightLeft + input.subWidth <= input.viewportWidth - edge
      ? rightLeft
      : Math.max(edge, parentLeft - input.subWidth - gap);
  return { left, top: Math.max(edge, input.triggerTop + offsetY) };
}

/** 窄屏阈值：窗口宽度小于阈值时子菜单改为内联展开 */
export function submenuCompact(viewportWidth: number, threshold = 560): boolean {
  return viewportWidth < threshold;
}
