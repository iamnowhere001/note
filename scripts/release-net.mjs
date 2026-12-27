/**
 * 发布脚本的网络韧性工具（release-flow / release / release-remote / selfhost / selfhost-publish 共用）：
 *   1) 代理自动探测：环境变量 HTTPS_PROXY/HTTP_PROXY/ALL_PROXY 优先；否则 macOS 读 `scutil --proxy` 系统代理
 *   2) applyProxyEnv：把代理注入当前进程 env（子进程 git / gh / wrangler / curl 自动继承），本地地址写入 NO_PROXY
 *   3) runRetry：spawnSync + 超时 + 瞬时网络失败线性退避重试（404 / 参数错误等逻辑失败不重试）
 * 背景：本机系统代理已开，但 Node 子进程默认不读系统代理，直连 GitHub / Cloudflare 会超时（curl 28/52/408）。
 */
import { spawnSync } from 'node:child_process';

const PROXY_KEYS = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

/** 解析 macOS `scutil --proxy` 输出；未启用或缺少 host/port 返回 null */
export function parseScutilProxy(text) {
  const get = (key) => {
    const m = new RegExp(`^\\s*${key}\\s*:\\s*(.+?)\\s*$`, 'm').exec(String(text ?? ''));
    return m ? m[1].trim() : '';
  };
  const enabled = get('HTTPEnable') === '1' || get('HTTPSEnable') === '1';
  const host = get('HTTPSProxy') || get('HTTPProxy');
  const port = get('HTTPSPort') || get('HTTPPort');
  if (!enabled || !host || !port) return null;
  return `http://${host}:${port}`;
}

/** 解析可用代理：环境变量优先，其次 macOS 系统代理；返回 { url, source } 或 null */
export function resolveProxyEnv(env = process.env, { platform = process.platform, scutil } = {}) {
  for (const key of PROXY_KEYS) {
    const value = String(env[key] ?? '').trim().replace(/\/+$/, '');
    if (value) return { url: value, source: key };
  }
  if (platform === 'darwin') {
    const res = scutil ? scutil() : spawnSync('scutil', ['--proxy'], { encoding: 'utf8', timeout: 3000 });
    if (res && res.status === 0) {
      const url = parseScutilProxy(res.stdout);
      if (url) return { url, source: 'macOS 系统代理' };
    }
  }
  return null;
}

/** 把代理写入环境变量（已有值不覆盖），补齐 NO_PROXY 本地地址与 NODE_USE_ENV_PROXY */
export function applyProxyEnv(env = process.env, opts = {}) {
  const found = resolveProxyEnv(env, opts);
  if (!found) return null;
  for (const key of ['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY']) if (!env[key]) env[key] = found.url;
  for (const key of ['https_proxy', 'http_proxy', 'all_proxy']) if (!env[key]) env[key] = found.url;
  // Node ≥ 24 的内置 fetch / undici（wrangler 等）需显式开启才读取代理环境变量
  if (!env.NODE_USE_ENV_PROXY) env.NODE_USE_ENV_PROXY = '1';
  const existing = String(env.NO_PROXY ?? env.no_proxy ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const merged = [...new Set([...existing, ...LOCAL_HOSTS])].join(',');
  env.NO_PROXY = merged;
  env.no_proxy = merged;
  return found;
}

/** 判断失败输出是否属于可重试的瞬时网络错误（不误伤 404 / 逻辑错误） */
export function isTransientNetworkError(text) {
  return /(curl:\s*\((?:7|18|28|35|52|56)\)|HTTP 408|HTTP 5\d\d|Empty reply from server|Connection timed out|Failed to connect|remote end hung up|unexpected disconnect|Could not resolve host|Temporary failure in name resolution|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|network timeout|This operation was aborted|fetch failed|operation timed out|request timed out)/i.test(
    String(text ?? ''),
  );
}

/**
 * spawnSync + 超时 + 瞬时网络失败重试。
 * opts: { cwd, env, timeoutMs=60000, attempts=3, delayMs=2000, sleep, spawn, onRetry }
 * 返回 { status, stdout, stderr, error, timedOut, attempts }
 */
export function runRetry(bin, args, opts = {}) {
  const {
    cwd,
    env = process.env,
    timeoutMs = 60000,
    attempts = 3,
    delayMs = 2000,
    sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms),
    spawn = spawnSync,
    onRetry,
  } = opts;
  let last = { status: 1, stdout: '', stderr: '', error: '未执行', timedOut: false, attempts: 0 };
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const res = spawn(bin, args, {
      cwd,
      env,
      encoding: 'utf8',
      timeout: timeoutMs,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const error = res.error ? String(res.error.message ?? res.error) : '';
    const timedOut = Boolean(res.error && (res.error.code === 'ETIMEDOUT' || /ETIMEDOUT|timed? ?out/i.test(error)));
    last = {
      status: res.status ?? 1,
      stdout: res.stdout ?? '',
      stderr: res.stderr ?? '',
      error,
      timedOut,
      attempts: attempt,
    };
    if (last.status === 0) return last;
    const detail = `${last.stderr}\n${last.stdout}\n${error}`;
    if (!(timedOut || isTransientNetworkError(detail)) || attempt >= attempts) return last;
    if (onRetry) onRetry({ attempt, bin, args, detail: detail.trim().slice(0, 200), nextDelayMs: delayMs * attempt });
    sleep(delayMs * attempt);
  }
  return last;
}