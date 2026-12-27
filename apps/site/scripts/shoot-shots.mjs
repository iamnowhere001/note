#!/usr/bin/env node
/**
 * 拍官网生产素材：只连本机 Vite（127.0.0.1:5392），用固定演示数据从真实应用截图。
 * 输出：src/assets/shots/{hero,search,map,doc}.png 与 public/og.png。
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '../../..');
const outDir = join(root, 'apps/site/src/assets/shots');
const publicDir = join(root, 'apps/site/public');
const port = 5392;
const base = `http://127.0.0.1:${port}/`;
if (new URL(base).hostname !== '127.0.0.1') throw new Error('只允许拍摄本机开发服务');

const DAY = 86_400_000;
const NOTES = [
  ['demo-1', '#读书 今天读完了《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。', 8 * 60_000],
  ['demo-2', '#产品 想法：本地优先意味着点发送就落库，不等网络。', 15 * 60_000],
  ['demo-3', '#生活 周末去东湖骑车，风很好，顺手记一条。', 22 * 60_000],
  ['demo-4', '#产品 认知地图要把卡片聚成一片片高地，标签是天然的骨架。', DAY],
  ['demo-5', '#产品 本地推演地形，不联网也能看见自己的思考轮廓。', 2 * DAY],
  ['demo-6', '#读书 《卡片笔记写作法》强调链接比收藏更重要，写下来还要连起来。', 3 * DAY],
  ['demo-7', '#读书 读《思考，快与慢》：系统一快而直觉，系统二慢而费力。', 4 * DAY],
  ['demo-8', '#生活 晚饭后沿着江滩走一走，脑子里的事慢慢松开。', 5 * DAY],
  ['demo-9', '#投资 定投指数基金十年，最重要的不是择时而是拿得住。', 6 * DAY],
  ['demo-10', '睡眠质量差的时候，白天注意力会明显下降，晚上更该少看屏幕。', 7 * DAY],
  ['demo-11', '睡眠不足会让情绪变得急躁，先把作息稳住再谈效率。', 8 * DAY],
  ['demo-12', '#产品 #读书 把产品设计写成可以复查的笔记，读书时也顺手记下能用的方法。', 9 * DAY],
  ['demo-13', '#生活 #投资 周末散步时算一算长期定投的账，走得慢也要拿得住。', 10 * DAY],
];

const DOC_MARKDOWN = [
  '## 先记下来，再慢慢想清楚',
  '',
  '卡片是起点，不是终点。把散落在时间线里的句子重新排列，它们会显出一条自己的路。',
  '',
  '> 写作不是把脑子里的东西倒出来，而是借着纸，把想法想清楚。',
  '',
  '- 先写一张卡片，不急着分类',
  '- 把相关的卡片放到同一页',
  '- 留一句自己的判断，而不是只摘抄',
  '',
  '## 让卡片回到文章里',
  '',
  '[今天读完了《卡片笔记写作法》](note:demo-1)',
  '',
  '真正有用的笔记，不是收藏了多少，而是有多少次回头用过它。把卡片放回一页纸里，想法才会慢慢长成自己的判断。',
].join('\n');

function makeBackup() {
  const now = Date.now();
  const notes = NOTES.map(([id, content, ago]) => {
    const at = now - ago;
    return {
      id,
      content,
      createdAt: at,
      clientCreatedAt: at,
      updatedAt: at,
      pinned: false,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: [],
      serverRev: 0,
      dirty: false,
      localEditSeq: 1,
      neverSynced: false,
    };
  });
  return { app: 'note', version: 1, notes, pending: {}, setting: null };
}

async function waitServer() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const res = await fetch(base);
      if (res.ok) return;
    } catch {
      // 服务还没起来
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Vite 启动超时（30s）');
}

async function importBackup(page, backup) {
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.waitForTimeout(240);
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.getByRole('button', { name: '导入导出' }).click();
  await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
    name: 'site-demo.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await dialog.getByRole('button', { name: '确认导入' }).click();
  await page.waitForTimeout(700);
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
}

async function createKnowledgeBaseDoc(page) {
  await page.evaluate(() => { location.hash = '#/docs'; });
  await page.locator('.docs-overview').waitFor({ state: 'visible', timeout: 15_000 });
  await page.getByRole('button', { name: '新建知识库' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('名称').fill('案头');
  await dialog.getByRole('button', { name: '新建', exact: true }).click();
  await page.locator('.docs-kb-page').waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForTimeout(260);

  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: '新建文档' }).click();
  await page.waitForURL(/#\/docs\/[^/]+\/[^/]+$/);
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  await page.locator('[data-docs-editor]').waitFor({ state: 'visible' });
  await page.locator('.docs-editor-title').fill('把想法写成一页纸');
  await page.getByRole('button', { name: '源码', exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.insertText(DOC_MARKDOWN);
  await page.waitForTimeout(850);
  await page.keyboard.press('Meta+Enter');
  await page.locator('[data-docs-editor]').waitFor({ state: 'detached' });
  await page.waitForTimeout(450);

  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: '新建文档' }).click();
  await page.waitForURL(/#\/docs\/[^/]+\/[^/]+$/);
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  await page.locator('[data-docs-editor]').waitFor({ state: 'visible' });
  await page.locator('.docs-editor-title').fill('读书笔记：卡片笔记写作法');
  await page.waitForTimeout(450);
  await page.keyboard.press('Meta+Enter');
  await page.locator('[data-docs-editor]').waitFor({ state: 'detached' });
  await page.waitForTimeout(350);

  await page.locator('.docs-tree-row', { hasText: '把想法写成一页纸' }).first().click();
  await page.locator('.docs-paper').waitFor({ state: 'visible', timeout: 10_000 });
  await page.waitForTimeout(550);
}

async function renderOg(browser, heroPath) {
  const heroBase64 = readFileSync(heroPath).toString('base64');
  const logoBase64 = readFileSync(join(root, 'docs/design/logo/note-logo-horizontal.svg')).toString('base64');
  const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#FAF8F3;color:#241F19;
      font-family:'Songti SC','Noto Serif SC',Georgia,serif;overflow:hidden;position:relative}
    .grain{position:absolute;inset:0;background:
      radial-gradient(ellipse at 12% 0%,rgba(230,181,102,.14),transparent 46%),
      repeating-linear-gradient(0deg,rgba(36,31,25,.018) 0 1px,transparent 1px 4px)}
    .wrap{position:relative;height:100%;padding:66px 72px 58px;display:flex;justify-content:space-between}
    .copy{width:650px}.eyebrow{font:500 12px/1 'SF Mono',Menlo,monospace;letter-spacing:.2em;color:#756D61;margin-bottom:44px}
    h1{margin:0;font-size:66px;line-height:1.2;font-weight:600;letter-spacing:-.02em}
    p{margin:30px 0 0;font:400 19px/1.8 'PingFang SC',sans-serif;color:#655D53;max-width:560px}
    .brand{margin-top:52px;display:flex;align-items:center;gap:14px;font:400 14px/1 'PingFang SC',sans-serif;color:#756D61}
    .brand img{height:38px;width:auto;display:block}
    .shot{position:absolute;right:-36px;top:116px;width:500px;height:400px;border-radius:18px;overflow:hidden;
      background:#FDFCF9;border:1px solid rgba(36,31,25,.12);box-shadow:0 28px 64px rgba(36,31,25,.16)}
    .shot img{width:100%;height:100%;object-fit:cover;object-position:top center;display:block}
    .stamp{position:absolute;right:492px;top:72px;width:72px;height:86px;border-radius:10px;background:#FDFCF9;
      border:1px solid rgba(36,31,25,.12);box-shadow:0 12px 26px rgba(36,31,25,.14);text-align:center;
      font-family:'PingFang SC',sans-serif;padding-top:10px;transform:rotate(-3deg)}
    .stamp small{display:block;font-size:11px;color:#9C5E12;letter-spacing:.12em}.stamp b{display:block;font:700 34px/1.25 Georgia,serif}
    .stamp span{font-size:10px;color:#756D61}
  </style><body><div class="grain"></div><div class="wrap">
    <div class="copy"><div class="eyebrow">本地优先 · 你自己的云 · 可选 AI</div>
      <h1>一张安静的纸，<br>装得下你所有的想法。</h1>
      <p>note 是卡片笔记，也是知识库。数据先落在本机；多设备同步，放进你自己的 Cloudflare。</p>
      <div class="brand"><img src="data:image/svg+xml;base64,${logoBase64}" alt=""><span>本地优先的卡片笔记与知识库</span></div>
    </div>
    <div class="stamp"><small>12 月</small><b>27</b><span>今天</span></div>
    <div class="shot"><img src="data:image/png;base64,${heroBase64}" alt=""></div>
  </div></body></html>`;
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  const target = join(publicDir, 'og.png');
  await page.screenshot({ path: target });
  await page.close();
  return target;
}

const server = spawn(
  process.execPath,
  [join(root, 'apps/web/node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
  { cwd: join(root, 'apps/web'), env: { ...process.env, NOTE_VITE_CACHE_DIR: 'node_modules/.vite-site-shots' }, stdio: 'ignore' },
);

let browser;
try {
  mkdirSync(outDir, { recursive: true });
  await waitServer();
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', deviceScaleFactor: 2 });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('note.theme', 'light'); } catch { /* 忽略 */ }
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15_000);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[aria-label="笔记内容"][contenteditable]').waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined);

  await importBackup(page, makeBackup());
  await page.waitForTimeout(650);
  await page.locator('.memo-item').first().waitFor({ state: 'visible' });
  await page.screenshot({ path: join(outDir, 'hero.png'), clip: { x: 290, y: 10, width: 1040, height: 832 } });

  await page.keyboard.press('Meta+K');
  const search = page.locator('.search-input');
  await search.waitFor({ state: 'visible' });
  await search.fill('卡片');
  await page.locator('.result-item').first().waitFor({ state: 'visible' });
  await page.waitForTimeout(450);
  const dialog = page.getByRole('dialog').first();
  const box = await dialog.boundingBox();
  if (!box) throw new Error('搜索弹层没有尺寸');
  const clipW = Math.min(1440, Math.ceil((box.width + 64) / 10) * 10);
  const clipH = Math.round(clipW / 1.25);
  const clipX = Math.max(0, Math.min(1440 - clipW, box.x + box.width / 2 - clipW / 2));
  const clipY = Math.max(0, Math.min(900 - clipH, box.y + box.height / 2 - clipH / 2));
  await page.screenshot({ path: join(outDir, 'search.png'), clip: { x: clipX, y: clipY, width: clipW, height: clipH } });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  await page.evaluate(() => { location.hash = '#/map'; });
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(outDir, 'map.png'), clip: { x: 240, y: 152, width: 780, height: 624 } });

  await page.setViewportSize({ width: 1280, height: 1024 });
  await createKnowledgeBaseDoc(page);
  await page.screenshot({ path: join(outDir, 'doc.png'), clip: { x: 0, y: 20, width: 1220, height: 976 } });

  const heroPath = join(outDir, 'hero.png');
  await ctx.close();
  const ogPath = await renderOg(browser, heroPath);
  const files = ['hero.png', 'search.png', 'map.png', 'doc.png'].map((name) => join(outDir, name)).concat(ogPath);
  for (const file of files) console.info(`SHOT ${file.replace(root + '/', '')} ${Math.round(readFileSync(file).length / 1024)}KB`);
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}