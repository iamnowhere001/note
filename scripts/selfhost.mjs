#!/usr/bin/env node
/**
 * BYOC 自部署脚本（部署到你自己的 Cloudflare 免费账号）：
 *   pnpm selfhost           首次部署（幂等，可重复运行）
 *   pnpm selfhost:upgrade   升级（记录回滚点 → 迁移 → 重新部署）
 *   pnpm selfhost:doctor    自检（登录/配置/资源/迁移/密钥/健康检查）
 * 加 --dry-run 只打印计划，不联网、不写文件。
 * upgrade 可加 --reuse-dist 复用 apps/web/dist 已有构建产物（校验版本与 package.json 一致）。
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULTS,
  findD1IdByName,
  formatDoctorTable,
  generateSetupToken,
  isAlreadyExistsError,
  isRealDatabaseId,
  mergeEnv,
  migrationsPendingCount,
  parseBookmark,
  parseD1ListOutput,
  parseDeployUrl,
  parseEnvFile,
  parseProcedureVersion,
  parseSelfhostConfig,
  renderEnvFile,
  renderSelfhostConfig,
  summarizeDoctor,
} from './selfhost-lib.mjs';
import { applyProxyEnv, isTransientNetworkError } from './release-net.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const proxyInfo = applyProxyEnv();
const WORKER_DIR = join(ROOT, 'apps/worker');
const WEB_DIR = join(ROOT, 'apps/web');
const CONFIG_REL = 'wrangler.selfhost.toml';
const CONFIG_PATH = join(WORKER_DIR, CONFIG_REL);
const ENV_PATH = join(ROOT, '.env.selfhost');
const WRANGLER = [
  join(WORKER_DIR, 'node_modules/.bin/wrangler'),
  join(ROOT, 'node_modules/.bin/wrangler'),
].find((p) => existsSync(p)) ?? 'wrangler';

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const reuseDist = argv.includes('--reuse-dist');
const command = argv.find((a) => !a.startsWith('-')) ?? 'up';

function log(msg) {
  process.stdout.write(`${msg}\n`);
}

function fail(msg) {
  process.stderr.write(`\n✗ ${msg}\n`);
  process.exit(1);
}

function readEnv() {
  return existsSync(ENV_PATH) ? parseEnvFile(readFileSync(ENV_PATH, 'utf8')) : {};
}

function writeEnv(updates) {
  if (dryRun) return mergeEnv(readEnv(), updates);
  const merged = mergeEnv(readEnv(), updates);
  writeFileSync(ENV_PATH, renderEnvFile(merged), { mode: 0o600 });
  try {
    chmodSync(ENV_PATH, 0o600);
  } catch {
    // 忽略不支持 chmod 的环境
  }
  return merged;
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function run(bin, args, opts = {}) {
  const pretty = [bin, ...args].join(' ');
  if (dryRun) {
    log(`  [dry-run] $ ${pretty}${opts.cwd && opts.cwd !== ROOT ? `  (cwd: ${opts.cwd.replace(ROOT + '/', '')})` : ''}`);
    return { status: 0, stdout: '', stderr: '' };
  }
  const attempts = opts.attempts ?? 1;
  const timeoutMs = opts.timeoutMs ?? (opts.inherit ? 0 : 180000);
  let out = { status: 1, stdout: '', stderr: '' };
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const res = spawnSync(bin, args, {
      cwd: opts.cwd ?? ROOT,
      encoding: 'utf8',
      input: opts.input,
      stdio: opts.inherit ? ['inherit', 'inherit', 'inherit'] : ['pipe', 'pipe', 'pipe'],
      env: process.env,
      ...(timeoutMs ? { timeout: timeoutMs } : {}),
    });
    const errText = res.error ? String(res.error.message ?? res.error) : '';
    out = {
      status: res.status ?? 1,
      stdout: res.stdout ?? '',
      stderr: `${res.stderr ?? ''}${errText ? `\n${errText}` : ''}`.trim(),
    };
    if (out.status === 0 || attempt >= attempts) return out;
    if (!res.error && !isTransientNetworkError(`${out.stderr}\n${out.stdout}`)) return out;
    log(`  ⚠ ${bin} ${args[0] ?? ''} 网络抖动（第 ${attempt} 次失败），${attempt * 2}s 后重试…`);
    sleepSync(attempt * 2000);
  }
  return out;
}

function wrangler(args, opts = {}) {
  return run(WRANGLER, args, opts);
}

function ensureLoggedIn() {
  log('① 检查 Cloudflare 登录…');
  if (dryRun) {
    log('  [dry-run] $ wrangler whoami（未登录时会打开浏览器执行 wrangler login）');
    return;
  }
  const who = wrangler(['whoami'], { attempts: 2, timeoutMs: 30000 });
  const whoText = `${who.stdout}\n${who.stderr}`;
  // wrangler 4 未登录时 whoami 仍可能退出码 0，只打印 not authenticated；必须看输出而不是只看状态码
  if (who.status === 0 && !/not authenticated|not logged in|please run [`'"]?wrangler login/i.test(whoText)) {
    log('  已登录 Cloudflare。');
    return;
  }
  if (!process.stdin.isTTY) {
    fail('Cloudflare 未登录且当前不是交互终端，无法打开浏览器授权。请先在终端运行 `pnpm --filter @note/worker exec wrangler login` 后重试。');
  }
  log('  尚未登录，马上打开浏览器让你授权 Cloudflare（首次约 1 分钟）…');
  const login = wrangler(['login'], { inherit: true });
  if (login.status !== 0) fail('Cloudflare 登录失败。请在终端手动运行 `pnpm --filter @note/worker exec wrangler login` 后重试。');
  if (wrangler(['whoami'], { attempts: 2, timeoutMs: 30000 }).status !== 0) fail('登录后仍无法确认身份，请手动运行 wrangler whoami 检查。');
}

function ensureD1(existingConfig) {
  log('② 准备 D1 数据库…');
  if (existingConfig && isRealDatabaseId(existingConfig.databaseId)) {
    log(`  已有配置：${existingConfig.databaseName}（${existingConfig.databaseId}），跳过创建。`);
    return existingConfig.databaseId;
  }
  const dbName = existingConfig?.databaseName ?? DEFAULTS.databaseName;
  if (dryRun) {
    log(`  [dry-run] $ wrangler d1 create ${dbName}（已存在则改用 d1 list --json 查 id）`);
    return '00000000-0000-0000-0000-000000000000';
  }
  const created = wrangler(['d1', 'create', dbName], { attempts: 2, timeoutMs: 60000 });
  let id = parseD1ListOutput(created.stdout).find((r) => r.name === dbName)?.id ?? null;
  if (created.status !== 0 && !isAlreadyExistsError(`${created.stdout}\n${created.stderr}`)) {
    fail(`创建 D1 失败：${(created.stderr || created.stdout).trim().slice(0, 400)}`);
  }
  if (!id) {
    const list = wrangler(['d1', 'list', '--json'], { attempts: 2, timeoutMs: 30000 });
    if (list.status !== 0) fail(`查询 D1 列表失败：${(list.stderr || list.stdout).trim().slice(0, 400)}`);
    id = findD1IdByName(list.stdout, dbName);
  }
  if (!id || !isRealDatabaseId(id)) fail(`没有找到 D1 数据库 ${dbName} 的 id，请到 Cloudflare 控制台确认后重试。`);
  log(`  D1 就绪：${dbName}（${id}）`);
  return id;
}

function ensureConfig(databaseId) {
  const existing = existsSync(CONFIG_PATH) ? readFileSync(CONFIG_PATH, 'utf8') : '';
  const parsed = existing ? parseSelfhostConfig(existing) : null;
  if (parsed && isRealDatabaseId(parsed.databaseId) && parsed.databaseId === databaseId) {
    log(`③ 部署配置已存在：apps/worker/${CONFIG_REL}（保持不变）`);
    return parsed;
  }
  const next = { workerName: parsed?.workerName ?? DEFAULTS.workerName, databaseName: parsed?.databaseName ?? DEFAULTS.databaseName, databaseId };
  if (!dryRun) writeFileSync(CONFIG_PATH, renderSelfhostConfig(next));
  log(`③ 写入部署配置：apps/worker/${CONFIG_REL}`);
  return next;
}

function healthUrl(workerUrl) {
  return `${workerUrl.replace(/\/+$/, '')}/api/v1/health`;
}

function healthProxy() {
  return process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || '';
}

async function fetchHealth(workerUrl, { attempts = 2 } = {}) {
  let last = { ok: false, error: '未请求', protocol: 1 };
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    last = await fetchHealthOnce(workerUrl);
    if (last.ok) return last;
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  return last;
}

async function fetchHealthOnce(workerUrl) {
  const protocol = existsSync(join(ROOT, 'apps/worker/src/types.ts'))
    ? parseProcedureVersion(readFileSync(join(ROOT, 'apps/worker/src/types.ts'), 'utf8')) ?? 1
    : 1;
  // Node fetch 不读取 HTTPS_PROXY；国内网络直连 *.workers.dev 常超时，设了代理就改用 curl
  const proxy = healthProxy();
  if (proxy) {
    const res = spawnSync(
      'curl',
      ['-sS', '-m', '15', '--proxy', proxy, '-H', `x-note-protocol: ${protocol}`, '-w', '\n%{http_code}', healthUrl(workerUrl)],
      { encoding: 'utf8' },
    );
    const out = res.stdout ?? '';
    const idx = out.lastIndexOf('\n');
    const code = idx >= 0 ? Number(out.slice(idx + 1).trim()) : 0;
    try {
      const info = idx >= 0 && out.slice(0, idx) ? JSON.parse(out.slice(0, idx)) : null;
      if (code >= 200 && code < 300 && info) return { ok: true, info, protocol };
    } catch {
      // 落到下面的错误分支
    }
    const detail = (res.stderr ?? '').trim().slice(0, 160) || `HTTP ${code || '失败'}`;
    return { ok: false, error: `代理 ${proxy}：${detail}`, protocol };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(healthUrl(workerUrl), { headers: { 'x-note-protocol': String(protocol) }, signal: ctrl.signal });
    const body = await res.json().catch(() => null);
    return { ok: res.ok && !!body, info: body, protocol };
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err), protocol };
  } finally {
    clearTimeout(timer);
  }
}

async function cmdUp() {
  const existingEnv = readEnv();
  const existingConfig = existsSync(CONFIG_PATH) ? parseSelfhostConfig(readFileSync(CONFIG_PATH, 'utf8')) : null;
  log(`note 自部署计划${dryRun ? '（dry-run：只打印，不联网、不写文件）' : ''}`);
  ensureLoggedIn();
  const databaseId = ensureD1(existingConfig);
  const cfg = ensureConfig(databaseId);

  log('④ 准备首次初始化令牌 SETUP_TOKEN…');
  const token = existingEnv.SETUP_TOKEN || generateSetupToken();
  if (existingEnv.SETUP_TOKEN) log('  沿用 .env.selfhost 里已有的 SETUP_TOKEN（不覆盖）。');
  else log(dryRun ? '  将生成新的随机 SETUP_TOKEN（dry-run 不写入；正式运行只写入本机 .env.selfhost，权限 600）。' : '  已生成新的随机 SETUP_TOKEN（只写入本机 .env.selfhost，权限 600）。');
  writeEnv({ SETUP_TOKEN: token, D1_DATABASE_ID: databaseId });

  log('⑤ 写入 Worker 密钥 SETUP_TOKEN…');
  const secret = wrangler(['secret', 'put', 'SETUP_TOKEN', '--config', CONFIG_REL], {
    cwd: WORKER_DIR,
    input: `${token}\n`,
    attempts: 2,
    timeoutMs: 60000,
  });
  if (secret.status !== 0) {
    log(`  ⚠ 写入密钥失败（可在 Cloudflare 控制台手动添加 SETUP_TOKEN）：${(secret.stderr || secret.stdout).trim().slice(0, 300)}`);
  }

  log('⑥ 应用 D1 迁移…');
  const mig = wrangler(['d1', 'migrations', 'apply', cfg.databaseName, '--remote', '--config', CONFIG_REL], {
    cwd: WORKER_DIR,
    attempts: 2,
    timeoutMs: 180000,
  });
  if (mig.status !== 0) fail(`D1 迁移失败：${(mig.stderr || mig.stdout).trim().slice(0, 500)}`);

  log('⑦ 构建 Web 静态资源…');
  const build = run('pnpm', ['--filter', '@note/web', 'build']);
  if (build.status !== 0) fail(`Web 构建失败：${(build.stderr || build.stdout).trim().slice(0, 500)}`);

  log('⑧ 部署 Worker（含静态资源）…');
  const deploy = wrangler(['deploy', '--config', CONFIG_REL], { cwd: WORKER_DIR, attempts: 2, timeoutMs: 300000 });
  if (deploy.status !== 0) fail(`部署失败：${(deploy.stderr || deploy.stdout).trim().slice(0, 500)}`);
  const url = parseDeployUrl(`${deploy.stdout}\n${deploy.stderr}`) ?? existingEnv.WORKER_URL ?? '';
  if (url) writeEnv({ WORKER_URL: url });

  log('\n完成 ✅');
  log(`  服务器地址：${url || '（未解析到 workers.dev 地址，请到 Cloudflare 控制台查看）'}`);
  log(`  初始化令牌：保存在 .env.selfhost（SETUP_TOKEN）`);
  log('  下一步：打开上面的地址（未初始化会进入 /setup）→ 填邮箱和密码创建第一个账号（若已写入 SETUP_TOKEN 机要，需在可选初始化口令里填入 .env.selfhost 里的 SETUP_TOKEN）。');
  log('  随时运行 `pnpm selfhost:doctor` 自检。');
}

async function cmdUpgrade() {
  log(`note 自部署升级计划${dryRun ? '（dry-run：只打印，不联网、不写文件）' : ''}`);
  if (!existsSync(CONFIG_PATH)) fail('还没有部署配置：请先运行 `pnpm selfhost`。');
  const cfg = parseSelfhostConfig(readFileSync(CONFIG_PATH, 'utf8'));
  if (!isRealDatabaseId(cfg.databaseId)) fail('部署配置里的 D1 database_id 还是占位值：请先运行 `pnpm selfhost` 完成首次部署。');
  const env = readEnv();
  ensureLoggedIn();

  log('① 记录 D1 Time Travel 回滚点…');
  let bookmark = null;
  if (dryRun) {
    log(`  [dry-run] $ wrangler d1 time-travel info ${cfg.databaseName} --config ${CONFIG_REL}`);
  } else {
    const info = wrangler(['d1', 'time-travel', 'info', cfg.databaseName, '--config', CONFIG_REL], {
      cwd: WORKER_DIR,
      attempts: 2,
      timeoutMs: 30000,
    });
    bookmark = info.status === 0 ? parseBookmark(`${info.stdout}\n${info.stderr}`) : null;
    if (bookmark) log(`  回滚点 bookmark：${bookmark}`);
    else log('  ⚠ 未取到 bookmark（新库或接口变更）；继续升级，但失败时只能靠本机备份恢复。');
  }
  const rollbackHint = () =>
    bookmark
      ? `  wrangler d1 time-travel restore ${cfg.databaseName} --bookmark ${bookmark} --config ${CONFIG_REL}  （在 apps/worker 下运行；会回到升级前，升级后新写入会丢失）`
      : '  未记录到 bookmark；请使用备份文件恢复（设置 → 数据 → 导出）。';

  log('② 只跑新增迁移（不修改历史迁移）…');
  const mig = wrangler(['d1', 'migrations', 'apply', cfg.databaseName, '--remote', '--config', CONFIG_REL], {
    cwd: WORKER_DIR,
    attempts: 2,
    timeoutMs: 180000,
  });
  if (mig.status !== 0) {
    log(`\n✗ 迁移失败：${(mig.stderr || mig.stdout).trim().slice(0, 400)}`);
    log(`回滚命令：\n${rollbackHint()}`);
    process.exit(1);
  }

  log('③ 构建 Web 并重新部署…');
  if (reuseDist) {
    const versionFile = join(WEB_DIR, 'dist', 'version.json');
    if (!existsSync(join(WEB_DIR, 'dist', 'index.html')) || !existsSync(versionFile)) {
      fail('--reuse-dist 需要已有的 apps/web/dist，请先运行 pnpm build（或去掉 --reuse-dist）');
    }
    const rootVersion = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
    const distVersion = JSON.parse(readFileSync(versionFile, 'utf8')).version;
    if (distVersion !== rootVersion) {
      fail(`apps/web/dist 版本 ${distVersion} 与 package.json ${rootVersion} 不一致，请先 pnpm build 再升级`);
    }
    log(`  复用已构建的 Web 静态资源（v${distVersion}）。`);
  } else {
    const build = run('pnpm', ['--filter', '@note/web', 'build']);
    if (build.status !== 0) fail(`Web 构建失败（尚未部署，线上不受影响）：${(build.stderr || build.stdout).trim().slice(0, 400)}`);
  }
  const deploy = wrangler(['deploy', '--config', CONFIG_REL], { cwd: WORKER_DIR, attempts: 2, timeoutMs: 300000 });
  if (deploy.status !== 0) {
    log(`\n✗ 部署失败：${(deploy.stderr || deploy.stdout).trim().slice(0, 400)}`);
    log(`回滚命令：\n${rollbackHint()}`);
    process.exit(1);
  }
  const url = parseDeployUrl(`${deploy.stdout}\n${deploy.stderr}`) ?? env.WORKER_URL ?? '';
  if (url) writeEnv({ WORKER_URL: url });
  if (url && !dryRun) {
    const health = await fetchHealth(url);
    if (health.ok) log(`  健康检查通过：protocol=${health.info.protocol} version=${health.info.version ?? '未知'} needsSetup=${health.info.needsSetup}`);
    else log(`  ⚠ 健康检查未通过：${health.error ?? '非 200 响应'}`);
  }
  log('\n升级完成 ✅');
}

function fileModeWarn(path) {
  try {
    const mode = statSync(path).mode & 0o777;
    return (mode & 0o077) === 0 ? null : `文件权限过宽（${mode.toString(8)}），建议 chmod 600 ${path.replace(ROOT + '/', '')}`;
  } catch {
    return null;
  }
}

async function cmdDoctor() {
  log(`note 自部署自检${dryRun ? '（dry-run：跳过联网检查）' : ''}`);
  const checks = [];
  const push = (name, status, detail) => checks.push({ name, status, detail });

  const major = Number(process.versions.node.split('.')[0]);
  push('Node 版本', major >= 24 ? 'pass' : 'warn', `v${process.versions.node}${major >= 24 ? '' : '（仓库要求 ≥ 24，当前仍可运行脚本）'}`);

  const wranglerOk = wrangler(['--version']).status === 0 || dryRun;
  push('Wrangler', wranglerOk ? 'pass' : 'fail', wranglerOk ? '可用（apps/worker 依赖）' : '找不到 wrangler，请先 pnpm install');

  const cfgOk = existsSync(CONFIG_PATH);
  const cfg = cfgOk ? parseSelfhostConfig(readFileSync(CONFIG_PATH, 'utf8')) : null;
  if (!cfgOk) push('部署配置', 'fail', '缺少 apps/worker/wrangler.selfhost.toml，请先运行 pnpm selfhost');
  else if (!isRealDatabaseId(cfg.databaseId)) push('部署配置', 'fail', 'database_id 仍是占位值，请先运行 pnpm selfhost');
  else push('部署配置', 'pass', `${cfg.workerName} · D1 ${cfg.databaseName}（附件与备份分块存 D1，无需 R2 / 信用卡）`);

  const env = readEnv();
  if (!env.SETUP_TOKEN) push('本机环境文件', 'fail', '缺少 .env.selfhost 里的 SETUP_TOKEN，请重新运行 pnpm selfhost 或手动补上');
  else {
    const warn = fileModeWarn(ENV_PATH);
    push('本机环境文件', warn ? 'warn' : 'pass', warn ?? `.env.selfhost 存在（SETUP_TOKEN 已保存）`);
  }

  if (dryRun) {
    log(formatDoctorTable(checks));
    const drySummary = summarizeDoctor(checks);
    log(`\n结果：${drySummary.counts.pass} 通过 / ${drySummary.counts.warn} 警告 / ${drySummary.counts.fail} 失败（dry-run：已跳过登录、资源、迁移、密钥与健康检查）`);
    if (drySummary.exitCode !== 0) process.exit(drySummary.exitCode);
    return;
  }

  const who = wrangler(['whoami'], { attempts: 2, timeoutMs: 30000 });
  push('Cloudflare 登录', who.status === 0 ? 'pass' : 'fail', who.status === 0 ? '已登录' : '未登录或令牌失效，运行 pnpm selfhost 重新登录');

  if (cfg && isRealDatabaseId(cfg.databaseId)) {
    const list = wrangler(['d1', 'list', '--json'], { attempts: 2, timeoutMs: 30000 });
    const found = list.status === 0 && findD1IdByName(list.stdout, cfg.databaseName) === cfg.databaseId;
    push('D1 数据库', found ? 'pass' : 'fail', found ? `${cfg.databaseName} 与配置一致` : 'Cloudflare 上找不到配置里的 D1（或 id 不一致）');

    const migList = wrangler(['d1', 'migrations', 'list', cfg.databaseName, '--remote', '--config', CONFIG_REL], {
      cwd: WORKER_DIR,
      attempts: 2,
      timeoutMs: 60000,
    });
    if (migList.status !== 0) push('D1 迁移', 'warn', '无法读取远程迁移列表（可先跑 pnpm selfhost:upgrade）');
    else {
      const pending = migrationsPendingCount(`${migList.stdout}\n${migList.stderr}`);
      push('D1 迁移', pending === 0 ? 'pass' : 'warn', pending === 0 ? '没有待应用的迁移' : `有 ${pending} 条待应用迁移，运行 pnpm selfhost:upgrade`);
    }

    const secrets = wrangler(['secret', 'list', '--config', CONFIG_REL], {
      cwd: WORKER_DIR,
      attempts: 2,
      timeoutMs: 30000,
    });
    const secretOk = secrets.status === 0 && secrets.stdout.includes('SETUP_TOKEN');
    push('Worker 密钥', secretOk ? 'pass' : 'warn', secretOk ? 'SETUP_TOKEN 已配置' : '未能确认 SETUP_TOKEN（可到 Cloudflare 控制台 Worker → 设置 → 变量和机密 查看）');
  }

  const workerUrl = env.WORKER_URL;
  if (!workerUrl) push('健康检查', 'warn', '.env.selfhost 里没有 WORKER_URL（首次部署后会自动写入；也可以手动补上）');
  else {
    const health = await fetchHealth(workerUrl);
    if (!health.ok) push('健康检查', 'fail', `${healthUrl(workerUrl)} 不可达：${health.error ?? '非 200 响应'}`);
    else if (health.info.protocol !== health.protocol) push('健康检查', 'fail', `协议不一致：服务器 ${health.info.protocol}，客户端 ${health.protocol}`);
    else if (health.info.needsSetup) push('健康检查', 'warn', `服务器在线（protocol=${health.info.protocol}），但尚未初始化：打开站点完成首次设置`);
    else {
      const repoVersion = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
      const serverVersion = health.info.version;
      if (!serverVersion) push('健康检查', 'warn', `在线 · protocol=${health.info.protocol} · 服务器未返回 version（旧版 Worker？）· 仓库 v${repoVersion}`);
      else if (serverVersion !== repoVersion) {
        push('健康检查', 'fail', `服务端版本 ${serverVersion} 与仓库 ${repoVersion} 不一致：升级可能未生效，重跑 pnpm selfhost:upgrade`);
      } else push('健康检查', 'pass', `在线 · protocol=${health.info.protocol} · v${serverVersion}（与仓库一致）`);
    }
  }

  log(formatDoctorTable(checks));
  const summary = summarizeDoctor(checks);
  log(`\n结果：${summary.counts.pass} 通过 / ${summary.counts.warn} 警告 / ${summary.counts.fail} 失败`);
  if (summary.exitCode !== 0) process.exit(summary.exitCode);
}

if (command === 'up' || command === 'upgrade' || command === 'doctor') {
  if (proxyInfo && !dryRun) log(`网络代理：${proxyInfo.source} → ${proxyInfo.url}（wrangler / 健康检查自动使用）`);
  const fn = command === 'up' ? cmdUp : command === 'upgrade' ? cmdUpgrade : cmdDoctor;
  fn().catch((err) => fail(err instanceof Error ? err.message : String(err)));
} else {
  fail(`未知子命令：${command}（可用：pnpm selfhost / selfhost:upgrade / selfhost:doctor，可加 --dry-run）`);
}