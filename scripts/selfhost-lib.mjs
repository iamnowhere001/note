/**
 * 自部署脚本的纯函数部分（无 IO，可单测）：配置渲染/解析、Wrangler 输出解析、幂等判定、env 读写、doctor 汇总。
 * 真实命令执行在 scripts/selfhost.mjs；`--dry-run` 只打印计划不触网。
 */
import { randomBytes } from 'node:crypto';

export const DEFAULTS = {
  workerName: 'note',
  databaseName: 'note-db',
  compatibilityDate: '2026-12-19',
  secretName: 'SETUP_TOKEN',
};

/** Wrangler 部署按钮/首次创建用的占位 ID；真实账号下由 selfhost 或 Deploy 流程替换 */
export const PLACEHOLDER_DB_ID = '00000000-0000-0000-0000-000000000000';

export function generateSetupToken(bytes = 24, random = randomBytes) {
  return random(bytes).toString('base64url');
}

export function renderSelfhostConfig(opts) {
  const o = { ...DEFAULTS, ...opts };
  const databaseId = o.databaseId || PLACEHOLDER_DB_ID;
  return `# 由 pnpm selfhost 生成的本机部署配置（已 gitignore，不要提交到仓库）
name = "${o.workerName}"
main = "src/index.ts"
compatibility_date = "${o.compatibilityDate}"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = "../web/dist"
not_found_handling = "single-page-application"
run_worker_first = ["/", "/api/*", "/setup", "/pair"]

[[d1_databases]]
binding = "DB"
database_name = "${o.databaseName}"
database_id = "${databaseId}"
migrations_dir = "migrations"

[version_metadata]
binding = "CF_VERSION_METADATA"

# 每 10 分钟触发一次维护（回收站清理、revision / changes 裁剪、过期回执与配对链接、孤儿附件）
[triggers]
crons = ["*/10 * * * *"]

[vars]
ALLOWED_ORIGINS = ""
`;
}

/** 极简 TOML 取值：只读本脚本自己渲染的键，不引入依赖 */
function tomlSectionValue(text, section, key) {
  let inSection = section === null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('[')) {
      const name = line.replace(/^\[+|\]+$/g, '').split('.')[0]?.trim() ?? '';
      inSection = section === null ? false : name === section;
      continue;
    }
    if (!inSection) continue;
    const m = new RegExp(`^${key}\\s*=\\s*"([^"]*)"`).exec(line);
    if (m) return m[1];
  }
  return null;
}

export function parseSelfhostConfig(text) {
  return {
    workerName: tomlSectionValue(text, null, 'name') ?? DEFAULTS.workerName,
    databaseId: tomlSectionValue(text, 'd1_databases', 'database_id'),
    databaseName: tomlSectionValue(text, 'd1_databases', 'database_name') ?? DEFAULTS.databaseName,
  };
}

export function isRealDatabaseId(id) {
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) && id !== PLACEHOLDER_DB_ID;
}

/** `wrangler d1 list --json` 输出（数组，或包了一层 result）→ [{ id, name }]；解析失败返回 [] */
export function parseD1ListOutput(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.result) ? parsed.result : [];
    return arr
      .map((row) => ({ id: String(row?.uuid ?? row?.id ?? ''), name: String(row?.name ?? '') }))
      .filter((row) => row.id && row.name);
  } catch {
    const out = [];
    const re = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s+([a-zA-Z0-9_-]+)/g;
    let m;
    while ((m = re.exec(trimmed))) out.push({ id: m[1], name: m[2] });
    return out;
  }
}

export function findD1IdByName(text, name) {
  return parseD1ListOutput(text).find((row) => row.name === name)?.id ?? null;
}

export function isAlreadyExistsError(message) {
  return /already exists|already been created|10004|duplicate|已存在/i.test(String(message ?? ''));
}

export function parseDeployUrl(output) {
  const m = /https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.workers\.dev/i.exec(String(output ?? ''));
  return m ? m[0].toLowerCase() : null;
}

export function parseBookmark(output) {
  const text = String(output ?? '');
  const jsonMatch = /"bookmark"\s*:\s*"([^"]+)"/.exec(text);
  if (jsonMatch) return jsonMatch[1];
  // 兼容 wrangler 4 文案：⚠️ The current bookmark is '0000032f-...'
  const textMatch = /bookmark(?:\s+is)?[:\s]+['"]?([A-Za-z0-9+/=_-]{8,})/i.exec(text);
  return textMatch ? textMatch[1] : null;
}

export function parseEnvFile(text) {
  const out = {};
  for (const line of String(text ?? '').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const idx = t.indexOf('=');
    if (idx <= 0) continue;
    out[t.slice(0, idx).trim()] = t.slice(idx + 1).trim();
  }
  return out;
}

export function mergeEnv(existing, updates) {
  return { ...existing, ...updates };
}

export function renderEnvFile(env) {
  const keys = Object.keys(env).sort();
  return `${keys.map((k) => `${k}=${env[k]}`).join('\n')}\n`;
}

/** doctor 各项的汇总：任一 fail → exitCode 1；counts 便于打印 */
export function summarizeDoctor(checks) {
  const counts = { pass: 0, warn: 0, fail: 0 };
  for (const c of checks) {
    if (c.status === 'fail') counts.fail += 1;
    else if (c.status === 'warn') counts.warn += 1;
    else counts.pass += 1;
  }
  const verdict = counts.fail > 0 ? 'fail' : counts.warn > 0 ? 'warn' : 'pass';
  return { verdict, counts, exitCode: counts.fail > 0 ? 1 : 0 };
}

export function parseProcedureVersion(sourceText) {
  const m = /export const PROTOCOL\s*=\s*(\d+)/.exec(String(sourceText ?? ''));
  return m ? Number(m[1]) : null;
}

export function migrationsPendingCount(output) {
  const text = String(output ?? '');
  if (/No migrations to apply/i.test(text)) return 0;
  const lines = text.split('\n').filter((l) => /^\s*[│|]?\s*[0-9]{4}_/.test(l) || /not yet applied|pending/i.test(l));
  return lines.length;
}

/** 终端表格：doctor 输出用 */
export function formatDoctorTable(checks) {
  return checks.map((c) => `  [${c.status.toUpperCase()}] ${c.name}：${c.detail}`).join('\n');
}