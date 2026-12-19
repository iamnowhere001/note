#!/usr/bin/env node
/**
 * 仓库红线守卫（pnpm verify:guards）。
 * 每条失败都给出「现象 + 依据 + 下一步怎么做」，便于 Agent 自我纠错。
 * 规则见根 AGENTS.md 与 docs/product/invariants.md。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', '.wrangler', '.git', 'coverage']);
const CODE_EXT = new Set(['.ts', '.tsx', '.mjs', '.js']);
const MAX_LINES = 600;
const LINE_LIMIT_EXEMPT = /\.(test|spec)\./;
const failures = [];

function fail(code, file, detail, fix) {
  failures.push(`${code}: ${file} — ${detail}；修复：${fix}`);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}

const roots = ['packages', 'apps', 'scripts'].map((d) => join(ROOT, d));
const files = roots.flatMap((r) => walk(r));
const rel = (f) => relative(ROOT, f);

for (const file of files) {
  const ext = file.slice(file.lastIndexOf('.'));
  if (!CODE_EXT.has(ext)) continue;
  const name = rel(file);
  const src = readFileSync(file, 'utf8');
  const isGuardSelf = name.startsWith('scripts/verify/');
  const lines = src.split('\n');
  if (!LINE_LIMIT_EXEMPT.test(name) && lines.length > MAX_LINES) {
    fail('FILE_TOO_LONG', name, `${lines.length} 行 > ${MAX_LINES} 行`, `按职责拆分为多个小模块（单文件 ≤ ${MAX_LINES} 行）`);
  }

  // 禁止 any / @ts-ignore / 跳过测试
  const code = stripComments(src);
  if (!isGuardSelf && /(:\s*any\b|\bas\s+any\b|<any>|\bany\[\])/.test(code)) {
    fail('NO_ANY', name, '出现 any 类型', '用 unknown + 类型收窄，或从 Zod schema 推导类型');
  }
  if (!isGuardSelf && /@ts-ignore|@ts-expect-error/.test(src)) {
    fail('NO_TS_IGNORE', name, '出现 @ts-ignore / @ts-expect-error', '修正类型或补正确的类型声明');
  }
  if (/\b(describe|it|test)\.(skip|only)\s*\(/.test(src)) {
    fail('NO_SKIPPED_TEST', name, '出现 skip/only', '删除跳过；未完成用例写 fixme 并附 issue 号');
  }

  // 密钥材质不得入库
  if (/sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(src)) {
    fail('SECRET_LEAK', name, '疑似真实密钥/私钥', '删除并轮换密钥；测试用固定假值');
  }

  if (ext === '.ts' || ext === '.tsx') {
    const isTest = /\.(test|spec)\./.test(name) || name.includes('/test/');
    // 纯核心与同步包不得依赖 DOM / 框架 / 云 SDK
    if (!isTest && (name.startsWith('packages/core/') || name.startsWith('packages/sync/'))) {
      const forbidden = /from\s+['"](react|react-dom|hono|@tauri-apps\/[^'"]+|cloudflare:[^'"]+|node:[^'"]+|@note\/db|@note\/worker)['"]/;
      if (forbidden.test(src)) {
        fail('DEP_DIRECTION', name, 'core/sync 引入了 DOM、框架、云 SDK、node: 或下游包', '依赖方向固定为 core ← db ← sync ← apps，纯 TS 用注入的接口');
      }
    }
  }
}

// 服务端表结构红线：不得出现服务端 FTS / 标签表 / 多租户字段
const serverSchemaFile = join(ROOT, 'packages/db/src/server.ts');
const serverSchema = stripComments(readFileSync(serverSchemaFile, 'utf8'));
if (/\b(fts5?|search_text|note_tags|user_id)\b/i.test(serverSchema)) {
  fail(
    'SERVER_DERIVED_DATA',
    'packages/db/src/server.ts',
    '服务端 schema 出现 FTS / 标签表 / user_id 字段',
    '搜索与标签只在客户端；服务端表结构见 v3.0 §6.1，改表先写 ADR 与迁移测试',
  );
}

// 体验守卫 E3：组件里不得写裸十六进制颜色（颜色只能来自 tokens.ts 生成的 CSS 变量）
for (const file of files) {
  const name = rel(file);
  if (!(name.startsWith('apps/web/src/components/') || name.startsWith('apps/web/src/views/')) || !/\.tsx$/.test(name)) continue;
  const src = readFileSync(file, 'utf8');
  const hex = src.match(/#[0-9a-fA-F]{3,8}\b/g);
  if (hex) {
    fail('RAW_COLOR', name, `出现裸色值 ${[...new Set(hex)].slice(0, 3).join(', ')}`, '改用 var(--accent) / var(--ink) 等 tokens 变量（见 apps/web/src/tokens.ts）');
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  console.error(`\nGUARDS_FAILED: 共 ${failures.length} 条红线违规，按上面的「修复」逐条处理。`);
  process.exit(1);
}
console.log(`GUARDS_OK: 检查了 ${files.length} 个文件（行数 ≤ ${MAX_LINES}，测试文件豁免、无 any/ts-ignore/skip、无密钥、依赖方向、服务端无派生表、无裸色值）。`);
