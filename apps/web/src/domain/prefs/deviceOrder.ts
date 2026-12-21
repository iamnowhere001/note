/** 设备会话排序与平台归类（同步与设备设置页）：活跃优先、当前设备置顶、已撤销沉底 */
export interface DeviceOrderItem {
  id: string;
  platform: string;
  last_seen_at: number | null;
  created_at: number;
  revoked_at: number | null;
}

export type DeviceKind = 'desktop' | 'phone' | 'web';

export function deviceKindOf(platform: string): DeviceKind {
  if (platform === 'desktop') return 'desktop';
  if (platform === 'ios' || platform === 'android' || platform === 'mobile') return 'phone';
  return 'web';
}

function activeRank(d: DeviceOrderItem, currentId: string): number {
  if (!d.revoked_at && d.id === currentId) return 0;
  if (!d.revoked_at) return 1;
  return 2;
}

function seenAt(d: DeviceOrderItem): number {
  return d.last_seen_at ?? 0;
}

/** 返回新数组，不修改传入列表：当前活跃设备 → 其他活跃设备（最近活跃倒序）→ 已撤销设备 */
export function orderDevices<T extends DeviceOrderItem>(devices: readonly T[], currentId: string): T[] {
  return [...devices].sort((a, b) => {
    const ra = activeRank(a, currentId);
    const rb = activeRank(b, currentId);
    if (ra !== rb) return ra - rb;
    const sa = seenAt(a);
    const sb = seenAt(b);
    if (sa !== sb) return sb - sa;
    if (a.created_at !== b.created_at) return b.created_at - a.created_at;
    return 0;
  });
}
