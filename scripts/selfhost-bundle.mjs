#!/usr/bin/env node
/**
 * 生成「Deploy to Cloudflare」按钮可直接使用的独立部署目录 deploy/：
 *   - deploy/worker.js（wrangler dry-run 打包产物，不含 sourcemap）
 *   - deploy/web/（apps/web/dist 构建产物）
 *   - deploy/migrations/（D1 迁移）
 *   - deploy/wrangler.toml、deploy/package.json、deploy/README.md（无 R2、无必填机密）
 * 改完 Web/Worker/迁移后运行 `pnpm selfhost:bundle` 重新生成并提交 deploy/。
 * 加 `--reuse-dist` 复用 apps/web/dist 已有构建产物（发版编排器已先构建过，避免重复 vite build）；
 * 复用前会校验 dist/version.json 与根 package.json 版本一致，防止打进旧前端。
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEPLOY = join(ROOT, 'deploy');
const WORKER_DIR = join(ROOT, 'apps/worker');
const WEB_DIST = join(ROOT, 'apps/web/dist');
const TMP_BUNDLE = join(ROOT, '.wrangler.selfhost/bundle');

function run(bin, args, cwd = ROOT) {
  const res = spawnSync(bin, args, { cwd, stdio: 'pipe', encoding: 'utf8' });
  if (res.status !== 0) {
    process.stderr.write(`${bin} ${args.join(' ')} 失败：\n${res.stderr || res.stdout}\n`);
    process.exit(1);
  }
  return res.stdout;
}

const workerPkg = JSON.parse(readFileSync(join(WORKER_DIR, 'package.json'), 'utf8'));
const wranglerVersion = workerPkg.devDependencies?.wrangler ?? '4.176.0';
const rootVersion = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const reuseDist = process.argv.includes('--reuse-dist');

if (reuseDist) {
  const versionFile = join(WEB_DIST, 'version.json');
  if (!existsSync(join(WEB_DIST, 'index.html')) || !existsSync(versionFile)) {
    process.stderr.write('✗ --reuse-dist 需要已有的 apps/web/dist，请先运行 pnpm build（或去掉 --reuse-dist）\n');
    process.exit(1);
  }
  const distVersion = JSON.parse(readFileSync(versionFile, 'utf8')).version;
  if (distVersion !== rootVersion) {
    process.stderr.write(`✗ apps/web/dist 版本 ${distVersion} 与 package.json ${rootVersion} 不一致，请先 pnpm build 再打包\n`);
    process.exit(1);
  }
  console.log(`① 复用已构建的 Web 静态资源（v${distVersion}）…`);
} else {
  console.log('① 构建 Web 静态资源…');
  run('pnpm', ['--filter', '@note/web', 'build']);
}

console.log('② 打包 Worker…');
rmSync(TMP_BUNDLE, { recursive: true, force: true });
mkdirSync(TMP_BUNDLE, { recursive: true });
run('pnpm', ['exec', 'wrangler', 'deploy', '--dry-run', '--outdir', TMP_BUNDLE], WORKER_DIR);
const bundleFile = join(TMP_BUNDLE, 'index.js');
if (!existsSync(bundleFile)) {
  process.stderr.write('没有找到 wrangler 打包产物 index.js\n');
  process.exit(1);
}

console.log('③ 组装 deploy/ …');
rmSync(DEPLOY, { recursive: true, force: true });
mkdirSync(DEPLOY, { recursive: true });
cpSync(bundleFile, join(DEPLOY, 'worker.js'));
cpSync(WEB_DIST, join(DEPLOY, 'web'), { recursive: true });
cpSync(join(WORKER_DIR, 'migrations'), join(DEPLOY, 'migrations'), { recursive: true });
rmSync(TMP_BUNDLE, { recursive: true, force: true });

const wranglerToml = `# 由 pnpm selfhost:bundle 生成；供 Deploy to Cloudflare 使用
# 只绑定 D1（数据库由部署流程自动创建）；附件与备份分块存 D1，不绑定 R2，不需要信用卡。
# 不要求填写任何机密：部署后打开站点，/setup 单页填邮箱与密码创建第一个账号（未设置 SETUP_TOKEN 时首个访问者可初始化）。
name = "note"
main = "worker.js"
compatibility_date = "2026-12-19"
compatibility_flags = ["nodejs_compat"]
workers_dev = true
preview_urls = false
placement = { mode = "smart" }

[assets]
directory = "./web"
not_found_handling = "single-page-application"
run_worker_first = ["/", "/api/*", "/setup", "/pair"]

[[d1_databases]]
binding = "DB"
database_name = "note-db"
migrations_dir = "migrations"

[version_metadata]
binding = "CF_VERSION_METADATA"

# 每 10 分钟触发一次维护（回收站清理、revision / changes 裁剪、过期回执与配对链接、孤儿附件）
[triggers]
crons = ["*/10 * * * *"]

[vars]
ALLOWED_ORIGINS = ""
`;
writeFileSync(join(DEPLOY, 'wrangler.toml'), wranglerToml);

const pkg = {
  name: 'note-selfhost',
  private: true,
  description: 'note 自部署包（由仓库根目录 pnpm selfhost:bundle 生成）',
  scripts: {
    deploy: 'wrangler deploy',
  },
  devDependencies: { wrangler: wranglerVersion },
  cloudflare: {
    label: 'note 同步服务器',
    products: ['Workers', 'D1'],
    categories: ['storage'],
    bindings: {
      DB: {
        description: '存放卡片、设备与附件的 D1 数据库；部署时自动创建，不需要填写任何参数或机密。',
      },
    },
  },
};
writeFileSync(join(DEPLOY, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
writeFileSync(join(DEPLOY, '.gitignore'), 'node_modules/\n.wrangler/\n');

const deployReadme = `# note 自部署包（Deploy to Cloudflare）

这个目录由仓库根目录的 \`pnpm selfhost:bundle\` 生成，并同步到独立仓库 https://github.com/iamnowhere001/note-deploy ，供 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy) 一键部署使用：

- \`worker.js\`：打包后的 Worker（Hono API + 静态资源入口 + 首次请求自动建表/迁移 + \`/setup\` 设置页）；
- \`web/\`：构建好的 Web 客户端；
- \`migrations/\`：D1 迁移（0001–0007，含 D1 分块存储、同步协议 v3、配对链接表与索引优化）；
- \`wrangler.toml\`：只绑定 D1（\`note-db\`，资源 ID 由 Cloudflare 部署流程自动创建并替换）与每 10 分钟一次的维护 Cron；不绑定 R2，**不需要绑定信用卡**，也不需要在部署页填写任何机密；
- \`package.json\`：声明 Workers + D1，部署页不会要求填参数。

## 部署步骤

1. 点 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy)，登录 Cloudflare，连接 GitHub 并点 **Deploy**（其余不用改）。
2. 部署完成（约 40 秒）后打开分配的地址 \`https://note.<你的子域>.workers.dev\`：未初始化会自动进入 \`/setup\`。
3. 在 \`/setup\` 单页填邮箱和密码（至少 12 位）创建第一个账号，完成后自动进入 note 并开启同步。
4. 其他设备：打开同一个地址，用邮箱和密码登录；或在已连接的设备上 设置 → 同步与设备 → 添加设备，生成一次性配对链接（10 分钟内有效、只能用一次）在新设备上粘贴或直接打开。
5. 若部署时设置过 \`SETUP_TOKEN\` 机密，在第 3 步的「初始化口令」里填它；忘了密码时在仓库根目录运行 \`pnpm recovery:owner\` 清空旧凭据后，回到 \`/setup\` 重新设置。

不想用 Deploy 按钮？在仓库根目录运行 \`pnpm selfhost\` 即可（登录、建 D1、迁移、部署一步到位，同样不需要 R2/信用卡）。
`;
writeFileSync(join(DEPLOY, 'README.md'), deployReadme);


const fileCount = readdirSync(DEPLOY, { recursive: true }).length;
console.log(`完成：deploy/ 已生成（${fileCount} 个条目）。`);
console.log('一键部署地址：https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy');