/** 检查更新的版本来源（桌面端与移动端用，网页版不使用）：桌面端对比已连接服务器，移动端对比部署地址的 version.json */
import { fetchHealth } from './api.ts';

export interface LatestVersion {
  version: string | null;
  reason?: 'no-server' | 'offline';
}

export async function fetchLatestVersion(source: 'server' | 'deployed', serverUrl: string): Promise<LatestVersion> {
  if (source === 'server') {
    if (!serverUrl) return { version: null, reason: 'no-server' };
    const health = await fetchHealth(serverUrl);
    if (health.info?.version) return { version: health.info.version };
    return { version: null, reason: 'offline' };
  }
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) return { version: null, reason: 'offline' };
    const body = (await res.json().catch(() => null)) as { version?: unknown } | null;
    return typeof body?.version === 'string' ? { version: body.version } : { version: null, reason: 'offline' };
  } catch {
    return { version: null, reason: 'offline' };
  }
}