/** 设置页服务器健康检测：60 秒内存缓存即时显示 + 后台复核，并测量往返延迟 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchHealth } from '../api/api.ts';

export interface ServerHealth {
  status: 'checking' | 'ok' | 'fail';
  protocol?: number;
  version?: string;
  runtime?: string;
  region?: string;
  latencyMs?: number;
  message?: string;
}

interface CachedHealth extends ServerHealth {
  at: number;
}

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, CachedHealth>();

function readCache(baseUrl: string): ServerHealth | null {
  const hit = baseUrl ? cache.get(baseUrl) : undefined;
  if (!hit) return null;
  return {
    status: hit.status,
    ...(hit.protocol !== undefined ? { protocol: hit.protocol } : {}),
    ...(hit.version !== undefined ? { version: hit.version } : {}),
    ...(hit.runtime !== undefined ? { runtime: hit.runtime } : {}),
    ...(hit.region !== undefined ? { region: hit.region } : {}),
    ...(hit.latencyMs !== undefined ? { latencyMs: hit.latencyMs } : {}),
    ...(hit.message !== undefined ? { message: hit.message } : {}),
  };
}

export function useServerHealth(baseUrl: string) {
  const [health, setHealth] = useState<ServerHealth>(() => readCache(baseUrl) ?? { status: 'checking' });
  const [checking, setChecking] = useState(false);
  const seqRef = useRef(0);

  const check = useCallback(async () => {
    if (!baseUrl) return;
    const seq = ++seqRef.current;
    setChecking(true);
    const started = performance.now();
    const res = await fetchHealth(baseUrl);
    if (seq !== seqRef.current) return;
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    let next: ServerHealth;
    if (res.ok && res.compatible && res.info) {
      next = {
        status: 'ok',
        protocol: res.info.protocol,
        latencyMs,
        ...(res.info.version ? { version: res.info.version } : {}),
        ...(res.info.runtime ? { runtime: res.info.runtime } : {}),
        ...(res.info.region ? { region: res.info.region } : {}),
      };
    } else if (res.ok && res.info) {
      // 服务器可达但协议版本不一致：保留服务端版本，状态按异常提示
      next = {
        status: 'fail',
        protocol: res.info.protocol,
        latencyMs,
        ...(res.info.version ? { version: res.info.version } : {}),
        ...(res.message ? { message: res.message } : {}),
      };
    } else {
      next = { status: 'fail', latencyMs, ...(res.message ? { message: res.message } : {}) };
    }
    cache.set(baseUrl, { ...next, at: Date.now() });
    setHealth(next);
    setChecking(false);
  }, [baseUrl]);

  useEffect(() => {
    seqRef.current += 1;
    setHealth(readCache(baseUrl) ?? { status: 'checking' });
    setChecking(false);
    if (!baseUrl) return;
    const hit = cache.get(baseUrl);
    if (hit && hit.status === 'ok' && Date.now() - hit.at < CACHE_TTL_MS) return;
    void check();
    return () => {
      seqRef.current += 1;
    };
  }, [baseUrl, check]);

  return { health, checking, recheck: check };
}
