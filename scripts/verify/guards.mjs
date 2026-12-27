#!/usr/bin/env node
/**
 * 仓库红线守卫（pnpm verify:guards）。
 * 每条失败都给出「现象 + 依据 + 下一步怎么做」，便于 Agent 自我纠错。
 * 规则见根 AGENTS.md 与 docs/product/invariants.md。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import {
  checkStyleLines,
  countCssLines,
  countImportant,
  countRawPx,
  countRawSelects,
  findBareControls,
  ratchetViolations,
} from './style-budget-lib.mjs';

const ROOT = process.cwd();
const SKIP_DIRS = new Set(['node_modules', 'dist', '.astro', '.turbo', '.wrangler', '.git', 'coverage']);
const CODE_EXT = new Set(['.ts', '.tsx', '.mjs', '.js', '.rs']);
const MAX_LINES = 600;
const LINE_LIMIT_EXEMPT = /\.(test|spec)\./;
// Rust 集成测试目录（cargo 的 tests/ 约定）与 TS 的 *.test.ts 一样豁免行数上限
const isRustTestsDir = (name) => name.endsWith('.rs') && /\/tests?\//.test(name);
// 棘轮：apps/web 新文件 ≤ 400 行；已超 400 的存量文件登记在 allow 清单里，只许减不许增（收紧见治理方案 T1-6）
const WEB_SOFT_LIMIT = 400;
const WEB_LINE_ALLOW = JSON.parse(readFileSync(join(ROOT, 'scripts/verify/line-budget-allow.json'), 'utf8'));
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

// 源码控制字符红线：NUL 等控制字符会让 Git 把源码当二进制（diff/评审/搜索全部失效）
const TEXT_EXT = new Set([...CODE_EXT, '.css', '.md', '.json', '.sql', '.toml', '.yaml', '.yml', '.html']);
const CONTROL_CHAR = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
for (const file of files) {
  const ext = file.slice(file.lastIndexOf('.'));
  if (!TEXT_EXT.has(ext)) continue;
  if (file.includes('/fixtures/') || file.includes('/public/sqlite-wasm/')) continue;
  const src = readFileSync(file, 'utf8');
  if (CONTROL_CHAR.test(src)) {
    fail('BINARY_SOURCE', rel(file), '文本源码中出现控制字符（如 NUL）', '改用转义写法（如 \\u0000）或删除误粘贴的字节；否则 Git 会把该文件当二进制');
  }
}

for (const file of files) {
  const ext = file.slice(file.lastIndexOf('.'));
  if (!CODE_EXT.has(ext)) continue;
  const name = rel(file);
  const src = readFileSync(file, 'utf8');
  const isGuardSelf = name.startsWith('scripts/verify/');
  const isTestFile = /\.(test|spec)\./.test(name) || name.includes('/test/') || isRustTestsDir(name);
  const lines = src.split('\n');
  if (!LINE_LIMIT_EXEMPT.test(name) && !isRustTestsDir(name) && lines.length > MAX_LINES) {
    fail('FILE_TOO_LONG', name, `${lines.length} 行 > ${MAX_LINES} 行`, `按职责拆分为多个小模块（单文件 ≤ ${MAX_LINES} 行）`);
  }
  if (name.startsWith('apps/web/src/') && !isTestFile && lines.length > WEB_SOFT_LIMIT) {
    const allowed = WEB_LINE_ALLOW[name];
    if (allowed === undefined) {
      fail('NEW_FILE_TOO_LONG', name, `${lines.length} 行 > ${WEB_SOFT_LIMIT} 行（新文件上限）`, '拆成多个小模块；400 行以上不再接收新文件');
    } else if (lines.length > allowed) {
      fail('FILE_GREW_OVER_BUDGET', name, `${lines.length} 行 > 基线 ${allowed} 行（只许减不许增）`, '把新增职责拆到新模块，不要继续往大文件里加');
    }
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
  if (ext === '.rs' && /#\[ignore\b/.test(src)) {
    fail('NO_SKIPPED_TEST', name, '出现 #[ignore]（跳过 Rust 测试）', '删除跳过；未完成用例写 fixme 并附 issue 号');
  }
  // 调试残留：应用/包生产代码不得留下 console.log/debug/trace 或 debugger（Worker 的 console.error 诊断保留）
  if (!isGuardSelf && !isTestFile && !name.includes('/scripts/') && (name.startsWith('apps/') || name.startsWith('packages/'))) {
    if (/\bconsole\.(log|debug|trace)\s*\(/.test(code)) {
      fail('NO_CONSOLE', name, '生产代码出现 console.log/debug/trace', '删除调试输出；面向用户的反馈走 copy.ts 文案，服务端异常走 console.error');
    }
    if (/\bdebugger\b/.test(code)) {
      fail('NO_DEBUGGER', name, '出现 debugger 语句', '删除调试断点');
    }
    if (ext === '.rs' && /\bdbg!\s*\(/.test(code)) {
      fail('NO_CONSOLE', name, 'Rust 生产代码出现 dbg! 调试输出', '删除调试输出；面向用户的反馈走 copy.ts 文案，服务端异常走 console.error');
    }
    if (ext === '.rs' && !name.endsWith('build.rs') && /\b(println|eprintln|print|eprint)!\s*\(/.test(code)) {
      fail('NO_CONSOLE', name, 'Rust 生产代码出现 println!/eprintln! 调试输出', '删除调试输出（build.rs 的 cargo: 指令除外）');
    }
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

// Web 分层守卫：外层可依赖内层，内层不得反向依赖外层（规则见 docs/architecture/overview.md §2）
const WEB_SRC = join(ROOT, 'apps/web/src');
const WEB_LAYER_RULES = {
  design: { relative: new Set(['design']), packages: new Set(['@note/core']) },
  domain: { relative: new Set(['domain', 'design']), packages: new Set(['@note/core', '@note/sync']) },
  api: { relative: new Set(['api', 'domain', 'design']), packages: new Set(['@note/core', '@note/sync', 'hash-wasm']) },
  store: { relative: new Set(['store', 'api', 'domain', 'design']), packages: new Set(['@note/core', '@note/sync', '@note/local-db']) },
  hooks: { relative: new Set(['hooks', 'store', 'api', 'domain', 'design', 'app']), packages: new Set(['@note/core', '@note/sync', 'react']) },
};
const TAURI_BRIDGE = 'app/tauri.ts';
const PLATFORM_BRIDGE_LAYERS = new Set(['api', 'store']);
for (const file of files) {
  if (!file.startsWith(`${WEB_SRC}/`)) continue;
  const relToSrc = relative(WEB_SRC, file).split('\\').join('/');
  if (!/\.(ts|tsx)$/.test(relToSrc) || /\.(test|spec)\./.test(relToSrc)) continue;
  const layer = relToSrc.includes('/') ? relToSrc.split('/')[0] : 'root';
  const rule = WEB_LAYER_RULES[layer];
  if (!rule) continue;
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?:from|import\()\s*['"](\.[^'"]+)['"]/g)) {
    const target = relative(WEB_SRC, resolve(dirname(file), m[1])).split('\\').join('/');
    if (target.startsWith('..')) continue;
    if (target === 'types.ts') continue;
    if (target === TAURI_BRIDGE && PLATFORM_BRIDGE_LAYERS.has(layer)) continue;
    const targetLayer = target.includes('/') ? target.split('/')[0] : 'root';
    if (!rule.relative.has(targetLayer)) {
      fail(
        'WEB_LAYER',
        rel(file),
        `${layer} 层反向依赖 ${target}`,
        `${layer} 只允许同层或 ${[...rule.relative].join(' / ')}（平台桥 ${TAURI_BRIDGE} 仅 api/store 可用）；把副作用移到外层或下沉纯函数`,
      );
    }
  }
  for (const m of src.matchAll(/(?:from|import\()\s*['"]([^.'"][^'"]*)['"]/g)) {
    if (rule.packages.has(m[1])) continue;
    fail(
      'WEB_LAYER',
      rel(file),
      `${layer} 层不应引入 ${m[1]}`,
      `允许的包：${[...rule.packages].join(', ')}；UI/网络/存储依赖应放在外层`,
    );
  }
}

// 组件归位守卫：components/ 根目录只允许按域子目录，禁止再平铺组件文件（目录地图见 docs/architecture/overview.md §2）
const COMPONENTS_DIR = join(ROOT, 'apps/web/src/components');
if (existsSync(COMPONENTS_DIR)) {
  for (const entry of readdirSync(COMPONENTS_DIR)) {
    if (entry.startsWith('.')) continue;
    const full = join(COMPONENTS_DIR, entry);
    if (statSync(full).isDirectory()) continue;
    fail(
      'COMPONENT_FLAT',
      rel(full),
      '组件平铺在 components/ 根目录',
      '按域放入 components/settings|notes|shell|tags|review|icons|ui|stats|docs|rich|learn|map|walk|shortcuts/（见 docs/architecture/overview.md §2 组件目录地图）',
    );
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
    fail('RAW_COLOR', name, `出现裸色值 ${[...new Set(hex)].slice(0, 3).join(', ')}`, '改用 var(--accent) / var(--ink) 等 tokens 变量（见 apps/web/src/design/tokens.ts）');
  }
}

// 样式漂移守卫（棘轮，只许减不许增；规则见 docs/design/ui-checklist.md §5 与 design-system.md 原则 4 / 5）
const STYLE_ALLOW = JSON.parse(readFileSync(join(ROOT, 'scripts/verify/style-budget-allow.json'), 'utf8'));
const WEB_STYLES_DIR = join(ROOT, 'apps/web/src/styles');
const pxCounts = {};
const importantCounts = {};
const styleLineCounts = {};
for (const file of walk(WEB_STYLES_DIR)) {
  if (!file.endsWith('.css')) continue;
  const relStyle = relative(WEB_STYLES_DIR, file).split('\\').join('/');
  if (relStyle === 'tokens.css') continue; // 令牌定义本身就是 px 的来源
  const src = readFileSync(file, 'utf8');
  const px = countRawPx(src);
  if (px > 0) pxCounts[relStyle] = px;
  const important = countImportant(src);
  if (important > 0) importantCounts[relStyle] = important;
  const lineCount = countCssLines(src);
  if (lineCount > 0) styleLineCounts[relStyle] = lineCount;
}
// 样式单文件行数守卫（新文件 ≤ 900 行；存量超限文件走 styleLines 基线只许降不许涨）
for (const v of checkStyleLines(styleLineCounts, STYLE_ALLOW.styleLines ?? {})) {
  fail(
    'STYLE_SIZE',
    `apps/web/src/styles/${v.file}`,
    v.kind === 'ratchet'
      ? `${v.count} 行 > 基线 ${v.allowed} 行（存量超限样式只许降不许涨）`
      : `${v.count} 行 > 单文件 ${v.allowed} 行上限`,
    v.kind === 'ratchet'
      ? '拆文件或抽公共类，基线 scripts/verify/style-budget-allow.json 只许降'
      : '按界面区域拆成多个样式文件（新文件 ≤ 900 行）',
  );
}
for (const v of ratchetViolations(pxCounts, STYLE_ALLOW.rawPx ?? {})) {
  fail(
    'RAW_PX',
    `apps/web/src/styles/${v.file}`,
    `零散 px ${v.count} 处 > 基线 ${v.allowed}（0/1/2px 豁免）`,
    '改用 --space-* / --radius-* / --text-* / --control-* 令牌；棘轮只许减不许增（基线 scripts/verify/style-budget-allow.json）',
  );
}
for (const v of ratchetViolations(importantCounts, STYLE_ALLOW.important ?? {})) {
  fail(
    'IMPORTANT',
    `apps/web/src/styles/${v.file}`,
    `!important ${v.count} 处 > 基线 ${v.allowed}`,
    '去掉 !important，用更高的选择器特异性或调整样式层级；棘轮只许减不许增',
  );
}
const SELECT_FIELD_FILE = 'apps/web/src/components/ui/SelectField.tsx';
const selectCounts = {};
for (const file of files) {
  const name = rel(file);
  if (!name.startsWith('apps/web/src/') || !name.endsWith('.tsx') || /\.(test|spec)\./.test(name)) continue;
  const src = readFileSync(file, 'utf8');
  const bare = findBareControls(src);
  if (bare.length > 0) {
    fail(
      'BARE_CONTROL',
      name,
      `无 className 的原生控件 ${bare.map((b) => b.tag).join('、')}（${bare[0].snippet}）`,
      '按钮用 .btn / .btn-line / .icon-btn 等设计系统类，下拉用 SelectField（docs/design/design-system.md §3）',
    );
  }
  if (name === SELECT_FIELD_FILE) continue;
  const selects = countRawSelects(src);
  if (selects > 0) selectCounts[name] = selects;
}
for (const v of ratchetViolations(selectCounts, STYLE_ALLOW.rawSelect ?? {})) {
  fail(
    'RAW_SELECT',
    v.file,
    `手写原生 <select> ${v.count} 处 > 基线 ${v.allowed}`,
    '改用 components/ui/SelectField.tsx（自带 .select-wrap 与箭头；docs/design/design-system.md §3）',
  );
}

// 文档守卫 1：相对链接必须可达（断链 = 过时文档）。扫描 docs/**/*.md 与根/应用级约定文档。
const DOC_FILES = [
  'README.md',
  'AGENTS.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'CHANGELOG.md',
  ...walk(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')),
  ...['web', 'worker', 'desktop'].map((a) => `apps/${a}/AGENTS.md`),
  ...['core', 'db', 'local-db', 'sync'].map((p) => `packages/${p}/AGENTS.md`),
].map((p) => resolve(ROOT, p));
let docCount = 0;
for (const abs of DOC_FILES) {
  if (!existsSync(abs)) continue;
  const docRel = rel(abs);
  docCount += 1;
  const raw = readFileSync(abs, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  for (const m of raw.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const clean = decodeURIComponent(target.split('#')[0]);
    if (!clean) continue;
    if (!existsSync(resolve(dirname(abs), clean))) {
      fail('DOC_LINK', docRel, `相对链接失效 → ${target}`, '改成新路径或删除过时链接；新文档记得在 docs/README.md 登记');
    }
  }
}

// 文档守卫 2：规格索引行号必须指向对应章节标题（spec-index.md 与 v3.0 同步漂移即报错）
const specIndexPath = join(ROOT, 'docs/spec-index.md');
const specPath = join(ROOT, 'docs/spec/Note-产品与技术方案-v3.0.md');
if (existsSync(specIndexPath) && existsSync(specPath)) {
  const specLines = readFileSync(specPath, 'utf8').split('\n');
  for (const m of readFileSync(specIndexPath, 'utf8').matchAll(/§(\d+(?:\.\d+)?)(?:–(\d+(?:\.\d+)?))?[^（\n]*（(\d+)(?:–(\d+))?）/g)) {
    const [full, sec, , n1, n2] = m;
    const heading = new RegExp(`^#{2,3}\\s+${sec.replace('.', '\\.')}(?:[.\\s、]|$)`);
    const line1 = specLines[Number(n1) - 1] ?? '';
    if (!heading.test(line1)) {
      fail('SPEC_INDEX_STALE', 'docs/spec-index.md', `「${full}」的行号 ${n1} 不是 §${sec} 标题（实际：${line1.slice(0, 30) || '越界'}）`, '按 v3.0 当前标题行号更新 docs/spec-index.md');
    }
    if (n2 && !/^#{2,3}\s+/.test(specLines[Number(n2)] ?? '')) {
      fail('SPEC_INDEX_STALE', 'docs/spec-index.md', `「${full}」的区间结束行 ${n2} 之后不是新章节标题`, '把区间结束行号改为下一章节标题行的前一行');
    }
  }
}

// 文档守卫 3：孤儿文档禁止（docs/ 下每篇活文档必须能从 docs/README.md 通过相对链接到达；archive 只读归档豁免）
const DOCS_ROOT = resolve(ROOT, 'docs');
const DOC_ENTRY = resolve(DOCS_ROOT, 'README.md');
const docMarkdown = (abs) =>
  readFileSync(abs, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
const reachableDocs = new Set();
const visitDoc = (abs) => {
  if (reachableDocs.has(abs)) return;
  reachableDocs.add(abs);
  for (const m of docMarkdown(abs).matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const clean = decodeURIComponent(target.split('#')[0]);
    if (!clean) continue;
    const next = resolve(dirname(abs), clean);
    if (next.endsWith('.md') && existsSync(next)) visitDoc(next);
  }
};
if (existsSync(DOC_ENTRY)) {
  visitDoc(DOC_ENTRY);
  for (const abs of walk(DOCS_ROOT).filter((f) => f.endsWith('.md') && !f.includes('/archive/'))) {
    if (!reachableDocs.has(abs)) {
      fail('ORPHAN_DOC', rel(abs), '从 docs/README.md 无法通过相对链接到达', '在 docs/README.md 或上级索引文档补链接（孤儿文档禁止）');
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join('\n'));
  console.error(`\nGUARDS_FAILED: 共 ${failures.length} 条红线违规，按上面的「修复」逐条处理。`);
  process.exit(1);
}
console.log(`GUARDS_OK: 检查了 ${files.length} 个文件与 ${docCount} 份文档（行数 ≤ ${MAX_LINES}，TS/JS/Rust 测试豁免、无 any/ts-ignore/skip（Rust 含 #[ignore]）、无密钥、依赖方向与 Web 分层、组件根目录无平铺、服务端无派生表、无裸色值、样式棘轮无新增（零散 px / !important / 手写 select / 裸控件 / 单文件 ≤ 900 行或基线内）、无调试残留（含 Rust dbg!/println!）、源码无控制字符、文档无断链/孤儿、规格索引行号一致）。`);
