/**
 * gh 凭据解析（release-flow.mjs / release.mjs 共用）：
 *   1) 已有 GH_TOKEN / GITHUB_TOKEN → 直接用
 *   2) `gh auth status` 已登录 → 用 gh 自己的配置
 *   3) macOS 钥匙串里保存的 GitHub token（service 名见 GH_KEYCHAIN_SERVICES）→ 注入 GH_TOKEN
 * 解析逻辑在 release-lib.mjs 的 resolveGhAuth（纯函数，单测覆盖）；这里只做真实命令调用。
 */
import { spawnSync } from 'node:child_process';
import { GH_KEYCHAIN_SERVICES, resolveGhAuth } from './release-lib.mjs';

function ghStatusOk() {
  const res = spawnSync('gh', ['auth', 'status'], { encoding: 'utf8', timeout: 10000 });
  return !res.error && res.status === 0;
}

function readKeychainToken(service) {
  const res = spawnSync('security', ['find-generic-password', '-s', service, '-w'], { encoding: 'utf8', timeout: 5000 });
  if (res.error || res.status !== 0) return null;
  return res.stdout;
}

/** 解析并（钥匙串命中时）把 GH_TOKEN 写入 env，子进程（gh / git）自动继承 */
export function ensureGhAuth(env = process.env) {
  const result = resolveGhAuth({
    env,
    platform: process.platform,
    ghStatusOk,
    keychainLookup: readKeychainToken,
  });
  if (result.ok && result.source === 'keychain') env.GH_TOKEN = result.env.GH_TOKEN;
  return result;
}

export function ghAuthHint() {
  return (
    '未找到可用的 GitHub 凭据：请设置 GH_TOKEN / GITHUB_TOKEN，或运行 gh auth login；' +
    `macOS 也可以用钥匙串保存 token（security add-generic-password -s "${GH_KEYCHAIN_SERVICES[0]}" -a <账号> -w <token>）。`
  );
}