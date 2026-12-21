#!/usr/bin/env node
/**
 * desktop:dev 的 Web 开发服务器入口（Tauri 的 beforeDevCommand 调用）。
 *
 * 背景：Vite 8 自带 command-lock，同一项目已有 dev server 时再次启动会直接报错退出。
 * 上一次 desktop:dev 退出后若残留了 Vite 子进程，下一次 desktop:dev 就会失败。
 * 这里先探测 5173 端口：
 *   - 已是本项目的 Vite 开发服务器 → 直接复用，保持进程存活交给 Tauri 托管；
 *   - 端口被其他进程占用 → 给出明确提示并失败；
 *   - 端口空闲 → 正常启动 `pnpm --filter @note/web dev`。
 */
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.NOTE_WEB_PORT ?? '5173';
const PROBE_TARGETS = [`http://localhost:${port}/`, `http://127.0.0.1:${port}/`];
const DEV_ENTRY_MARK = '/src/main.tsx';

/** @returns {Promise<'note-dev' | 'occupied' | null>} */
async function probe(target) {
  try {
    const res = await fetch(target, { signal: AbortSignal.timeout(800) });
    if (!res.ok) return 'occupied';
    const body = await res.text();
    return body.includes(DEV_ENTRY_MARK) ? 'note-dev' : 'occupied';
  } catch {
    return null;
  }
}

function keepAlive() {
  const stop = () => process.exit(0);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  setInterval(() => {}, 1 << 30);
}

let reused = false;
for (const target of PROBE_TARGETS) {
  const state = await probe(target);
  if (state === 'note-dev') {
    console.log(`[desktop:dev] ${port} 已在运行 Note 的 Vite 开发服务器，直接复用（不再重复启动）。`);
    reused = true;
    keepAlive();
    break;
  }
  if (state === 'occupied') {
    console.error(
      `[desktop:dev] 端口 ${port} 被其他进程占用（${target} 返回的不是 Note 开发服务器），请先关闭占用进程后重试。`,
    );
    process.exit(1);
  }
}

if (!reused) {
  const args = ['--filter', '@note/web', 'dev'];
  if (port !== '5173') args.push('--port', port);
  const child = spawn('pnpm', args, {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  for (const sig of /** @type {const} */ (['SIGINT', 'SIGTERM'])) {
    process.on(sig, () => child.kill(sig));
  }
  child.on('exit', (code, signal) => {
    process.exit(code ?? (signal ? 1 : 0));
  });
}