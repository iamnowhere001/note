/** 设置 · 同步页（懒加载视图）附属文案：配对有效期、服务器形态、空间用量、设备分组与页内跳转。 */
import { formatStorageBytes } from './settingsCopy.ts';

/** 配对链接剩余有效期（M35-01：默认 10 分钟、只能用一次） */
export function pairRemainingLabel(expiresAt: number, now: number): string {
  const left = expiresAt - now;
  if (left <= 0) return '已过期，请重新生成';
  const minutes = Math.max(1, Math.ceil(left / 60_000));
  return `${minutes} 分钟内有效，只能用一次`;
}

/** 服务器形态一行：Worker · D1 · 区域（来自 /api/v1/health 的 runtime/region） */
export function serverStackLabel(runtime: string | undefined, region: string | undefined): string {
  const stack = runtime === 'worker+d1' ? 'Worker · D1' : runtime?.trim() || 'Worker · D1';
  return region ? `${stack} · ${region}` : stack;
}

/** 服务器空间：已用 X / 5 GB */
export function spaceUsedLabel(approxBytes: number, limitBytes: number): string {
  return `已用 ${formatStorageBytes(approxBytes)} / ${formatStorageBytes(limitBytes)}`;
}

/** 已登录设备分组标题 */
export function syncDevicesGroupLabel(count: number): string {
  return `登录的设备 ${count} 台`;
}

/** 服务端版本一行：版本 0.1.5 */
export function serverVersionLabel(version: string): string {
  return `版本 ${version}`;
}

/** 配对链接尚未过期时的提醒（跟在剩余有效期后面） */
export const PAIR_REGENERATE_NOTE = ' · 重新生成会让旧链接失效。';

/** 同步页内快速跳转的文案：标签与无障碍名称 */
export const SYNC_NAV_COPY = {
  navAria: '同步页内导航',
  top: '同步概览',
  devices: '设备',
  backup: '云端备份',
  account: '账号与安全',
} as const;

export function syncDeviceCountAria(count: number): string {
  return `${count} 台`;
}

export function syncJumpLabel(key: keyof typeof SYNC_NAV_COPY): string {
  return SYNC_NAV_COPY[key];
}

export function syncNavAriaLabel(): string {
  return SYNC_NAV_COPY.navAria;
}
