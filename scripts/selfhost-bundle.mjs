#!/usr/bin/env node
/**
 * 生成「Deploy to Cloudflare」按钮可直接使用的独立部署目录 deploy/：
 *   - deploy/worker.js（wrangler dry-run 打包产物，不含 sourcemap）
 *   - deploy/web/（apps/web/dist 构建产物）
 *   - deploy/migrations/（D1 迁移）
 *   - deploy/wrangler.toml、deploy/package.json、deploy/.dev.vars.example、deploy/README.md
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

const wranglerToml = `# 由 pnpm selfhost:bundle 生成；供 Deploy to Cloudflare 使用（Cloudflare 会自动创建并替换 D1 / R2 的资源 ID）
name = "note"
main = "worker.js"
compatibility_date = "2026-12-19"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = "./web"
not_found_handling = "single-page-application"
run_worker_first = ["/api/*"]

[[d1_databases]]
binding = "DB"
database_name = "note-db"
database_id = "00000000-0000-0000-0000-000000000000"
migrations_dir = "migrations"

[[r2_buckets]]
binding = "FILES"
bucket_name = "note-files"

[vars]
ALLOWED_ORIGINS = ""
`;
writeFileSync(join(DEPLOY, 'wrangler.toml'), wranglerToml);

const pkg = {
  name: 'note-selfhost',
  private: true,
  description: 'note 自部署包（由仓库根目录 pnpm selfhost:bundle 生成）',
  scripts: {
    deploy: 'wrangler d1 migrations apply DB --remote && wrangler deploy',
  },
  devDependencies: { wrangler: wranglerVersion },
  cloudflare: {
    bindings: {
      SETUP_TOKEN: {
        description: '首次初始化管理员账号用的令牌，填一串随机字符（例如 openssl rand -hex 24 的输出）。',
      },
    },
  },
};
writeFileSync(join(DEPLOY, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
writeFileSync(
  join(DEPLOY, '.dev.vars.example'),
  '# Deploy to Cloudflare 会提示你填写 SETUP_TOKEN；也可以在本机部署时使用这个模板\nSETUP_TOKEN=请替换为 openssl rand -hex 24 生成的随机令牌\n',
);
writeFileSync(join(DEPLOY, '.gitignore'), 'node_modules/\n.wrangler/\n');

const deployReadme = `# note 自部署包（Deploy to Cloudflare）

这个目录由仓库根目录的 \`pnpm selfhost:bundle\` 生成，并同步到独立仓库 https://github.com/iamnowhere001/note-deploy ，供 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy) 一键部署使用：

- \`worker.js\`：打包后的 Worker（Hono API + 静态资源入口）；
- \`web/\`：构建好的 Web 客户端；
- \`migrations/\`：D1 迁移；
- \`wrangler.toml\`：D1（\`note-db\`）与 R2（\`note-files\`）绑定配置（资源 ID 由 Cloudflare 部署流程自动创建并替换）；
- \`.dev.vars.example\`：提示部署时填写 \`SETUP_TOKEN\`（首次初始化管理员账号的令牌）。

部署完成后打开分配的 Workers 地址 → 设置 → 同步 → 填写服务器地址 → 测试并继续 → 输入 \`SETUP_TOKEN\` 创建管理员账号。

不想用 Deploy 按钮？在仓库根目录运行 \`pnpm selfhost\` 即可（登录、建资源、迁移、部署一步到位）。
`;
writeFileSync(join(DEPLOY, 'README.md'), deployReadme);

const fileCount = readdirSync(DEPLOY, { recursive: true }).length;
console.log(`完成：deploy/ 已生成（${fileCount} 个条目）。`);
console.log('一键部署地址：https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note-deploy');