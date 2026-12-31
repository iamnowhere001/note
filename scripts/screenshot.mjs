#!/usr/bin/env node
/**
 * headless Chromium 截图核对（pnpm screenshot [场景…] [--out 目录]）。
 * 场景：home / tag / menu / search / settings / smart / network / transfer / storage / changelog / stats / weekly / learn / learn-map / learn-lesson / tool-page / diji / deep-growth / deep-decision / deep-learning / deep-money / deep-society / deep-leader / deep-evolution / deep-meta / random / walk / walk-summary / walk-drift / map / map-detail / trash / trash-menu / trash-clear / tagsort / dedupe。每个场景输出 3 张：
 * desktop-light（1440×900）、desktop-dark、mobile-light（390×844）。
 * 自启 Vite 开发服务器（独立端口 5391），结束自动关闭；控制台只打印汇总与失败项（≤ 10 行）。
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { selectScreenshotScenarios } from './screenshot-changed-lib.mjs';

const deepFocusMap = { 'deep-growth': ['growth', '017'], 'deep-decision': ['decision', '028'], 'deep-learning': ['learning', '038'], 'deep-money': ['money', '050'], 'deep-society': ['society', '064'], 'deep-leader': ['leader', '077'], 'deep-evolution': ['evolution', '084'], 'deep-meta': ['meta', '097'] };
const ALL = ['home', 'tag', 'menu', 'search', 'settings', 'smart', 'network', 'transfer', 'storage', 'changelog', 'stats', 'weekly', 'learn', 'learn-map', 'learn-lesson', 'tool-page', 'diji', 'deep-growth', 'deep-decision', 'deep-learning', 'deep-money', 'deep-society', 'deep-leader', 'deep-evolution', 'deep-meta', 'random', 'walk', 'walk-summary', 'walk-drift', 'map', 'map-detail', 'trash', 'trash-menu', 'trash-clear', 'tagsort', 'related', 'dedupe', 'review'];
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outDir = outIdx >= 0 ? args[outIdx + 1] : '.screenshots/latest';
const picked = outIdx >= 0
  ? args.filter((a, i) => !a.startsWith('--') && i !== outIdx && i !== outIdx + 1)
  : args.filter((a) => !a.startsWith('--'));

function gitLines(gitArgs) {
  try {
    return execFileSync('git', gitArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** --changed：按 git diff（相对 HEAD + 未跟踪新文件）自动选相关截图场景 */
function scenariosFromChanges() {
  const changed = [
    ...new Set([...gitLines(['diff', '--name-only', 'HEAD']), ...gitLines(['ls-files', '--others', '--exclude-standard'])]),
  ];
  const res = selectScreenshotScenarios({ changedPaths: changed, allScenarios: ALL });
  if (res.scenarios.length === 0) {
    const unmapped = res.unmapped.length > 0 ? `；未映射：${res.unmapped.slice(0, 5).join('、')}` : '';
    console.log(
      `SCREENSHOT_CHANGED：未匹配到截图场景（改动 ${changed.length} 个文件${unmapped}）；请手动指定 pnpm screenshot <场景>`,
    );
    process.exit(0);
  }
  const extra = [
    res.broad ? '共享样式改动，已给代表页，建议加跑主要场景' : '',
    res.unmapped.length > 0 ? `未映射：${res.unmapped.slice(0, 5).join('、')}` : '',
  ].filter(Boolean);
  console.log(
    `SCREENSHOT_CHANGED：按改动选 ${res.scenarios.length}/${ALL.length} 个场景（${res.scenarios.join('、')}）${extra.length ? `；${extra.join('；')}` : ''}`,
  );
  return res.scenarios;
}

const scenarios = picked.length ? picked : args.includes('--changed') ? scenariosFromChanges() : ALL;
const unknown = scenarios.filter((s) => !ALL.includes(s));
if (unknown.length > 0) {
  console.error(`SCREENSHOT_FAIL：未知场景 ${unknown.join(', ')}；可选：${ALL.join(' / ')}`);
  process.exit(1);
}

const root = process.cwd();
const port = 5391;
const base = `http://127.0.0.1:${port}/`;
const viteBin = join(root, 'apps/web/node_modules/vite/bin/vite.js');
// --bypass-lock：允许与本地已开的 dev server（5173）并存，使用独立端口与独立依赖缓存（NOTE_VITE_CACHE_DIR）互不干扰
const server = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'], {
  cwd: join(root, 'apps/web'),
  env: { ...process.env, NOTE_VITE_CACHE_DIR: 'node_modules/.vite-screenshot' },
  stdio: 'ignore',
});
let serverExited = false;
server.on('exit', () => { serverExited = true; });

async function waitServer() {
  for (let i = 0; i < 120; i += 1) {
    if (serverExited) throw new Error('vite 启动失败');
    try {
      const res = await fetch(base);
      if (res.ok) return;
    } catch {
      // 还没起来
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('vite 启动超时（30s）');
}

// 标签放在句中：和 README 截图里的叙述节奏一致（句尾 #标签 的补全浮层交互由 E2E 覆盖）
const SEED = [
  '#读书 今天读完了《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。',
  '#产品 想法：本地优先意味着点发送就落库，不等网络。',
  '#生活 周末去东湖骑车，风很好，顺手记一条。',
];

const PROFILES = [
  { name: 'desktop-light', viewport: { width: 1440, height: 900 }, theme: 'light' },
  { name: 'desktop-dark', viewport: { width: 1440, height: 900 }, theme: 'dark' },
  { name: 'mobile-light', viewport: { width: 390, height: 844 }, theme: 'light' },
];

const sendKey = process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter';

// 随机漫步需要内容相关的卡片才会出现「循迹」候选：在基础种子上补两张与 #产品 卡相关的旧卡片
async function seedWalkNotes(page) {
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForTimeout(220);
  const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
  const extra = [
    '#产品 随机漫步应该沿着内容线索走，每一步都说明两张卡片为什么相近，以及相关度是多少。',
    '#产品 随机漫步的线索来自共享标签与共同短语；循迹时按相关度走向下一张，随缘时纯随机。',
  ];
  for (const text of extra) {
    await composer.click();
    await composer.fill(text);
    await composer.press('Escape');
    await composer.press(sendKey);
    await page.waitForTimeout(160);
  }
}

// 认知地图需要多片标签高地与内容高地：在基础种子上补几条不同主题的卡片
async function seedMapNotes(page) {
  const already = await page.evaluate(() => sessionStorage.getItem('shot.map.seeded') === '1');
  if (already) return;
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForTimeout(220);
  const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
  const extra = [
    '#产品 认知地图要把卡片聚成一片片高地，标签是天然的骨架。',
    '#产品 本地推演地形，不联网也能看见自己的思考轮廓。',
    '#读书 《卡片笔记写作法》强调链接比收藏更重要，写下来还要连起来。',
    '#读书 读《思考，快与慢》：系统一快而直觉，系统二慢而费力。',
    '#生活 晚饭后沿着江滩走一走，脑子里的事慢慢松开。',
    '#投资 定投指数基金十年，最重要的不是择时而是拿得住。',
    '睡眠质量差的时候，白天注意力会明显下降，晚上更该少看屏幕。',
    '睡眠不足会让情绪变得急躁，先把作息稳住再谈效率。',
    '#产品 #读书 把产品设计写成可以复查的笔记，读书时也顺手记下能用的方法。',
    '#生活 #投资 周末散步时算一算长期定投的账，走得慢也要拿得住。',
  ];
  for (const text of extra) {
    await composer.click();
    await composer.fill(text);
    await composer.press('Escape');
    await composer.press(sendKey);
    await page.waitForTimeout(160);
  }
  await page.evaluate(() => sessionStorage.setItem('shot.map.seeded', '1'));
}

async function openWalkCover(page) {
  await page.evaluate(() => { sessionStorage.removeItem('note.walk.session'); });
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = '#/random'; });
  await page.waitForTimeout(320);
}

// 笔记去重场景：通过设置页导入一份含重复卡片的 JSON 备份（会覆盖当前本地数据，故放在所有场景最后）
async function seedDuplicates(page) {
  if (await page.evaluate(() => sessionStorage.getItem('shot.dedupe.seeded') === '1')) return;
  const base = new Date(2024, 5, 24, 21, 11, 0).getTime();
  const makeNote = (id, content, createdAt, extra = {}) => ({
    id,
    content,
    createdAt,
    clientCreatedAt: createdAt,
    updatedAt: createdAt,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 0,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
    ...extra,
  });
  const backup = {
    app: 'note',
    version: 1,
    notes: [
      makeNote('dup-a1', '#清晰思考/表演 我说所有的数据都让我看明白了你所有做的事情，但是我感受不到你背后传递的情感是什么。', base),
      makeNote('dup-a2', '#清晰思考/表演 我说所有的数据都让我看明白了你所有做的事情，但是我感受不到你背后传递的情感是什么。', base, { pinned: true }),
      makeNote('dup-a3', '#清晰思考/表演 我说所有的数据都让我看明白了你所有做的事情，但是我感受不到你背后传递的情感是什么。', base),
      makeNote('dup-b1', '先记下来，等过些天再回头看这张卡片。\n\n#产品 #读书', base + 86_400_000),
      makeNote('dup-b2', '先记下来，等过些天再回头看这张卡片。\n\n#产品 #读书', base + 86_400_000),
      makeNote('unique', '只出现一次的普通卡片。', base + 2 * 86_400_000),
    ],
    pending: {},
    setting: null,
  };
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  await page.waitForTimeout(200);
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.getByRole('button', { name: '导入导出' }).click();
  await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
    name: 'duplicates.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await dialog.getByRole('button', { name: '确认导入' }).click();
  await page.waitForTimeout(350);
  await page.evaluate(() => sessionStorage.setItem('shot.dedupe.seeded', '1'));
}

// 每日回顾场景：导入几张 20 天前的旧笔记，让回顾舞台有卡可选（会覆盖当前本地数据，故放在所有场景最后）
async function seedReviewNotes(page) {
  if (await page.evaluate(() => sessionStorage.getItem('shot.review.seeded') === '1')) return;
  const day = 86_400_000;
  const now = Date.now();
  const makeNote = (id, content, createdAt) => ({
    id,
    content,
    createdAt,
    clientCreatedAt: createdAt,
    updatedAt: createdAt,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 0,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
  });
  const backup = {
    app: 'note',
    version: 1,
    notes: [
      makeNote('rev-1', '#读书 读《卡片笔记写作法》的时候，我意识到收藏不等于理解，只有把旧卡片翻出来重写一遍，它才真正属于自己。\n\n#读书', now - 20 * day),
      makeNote('rev-2', '#产品 本地优先意味着点发送就落库，不等网络。等同步在后台慢慢追上就好。\n\n#产品', now - 26 * day),
      makeNote('rev-3', '#生活 周末去东湖骑车，风很好，顺手记一条。\n\n#生活', now - 31 * day),
      makeNote('rev-4', '#投资 定投指数基金十年，最重要的不是择时而是拿得住。', now - 40 * day),
    ],
    pending: {},
    setting: null,
  };
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  await page.waitForTimeout(200);
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.getByRole('button', { name: '导入导出' }).click();
  await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
    name: 'review.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await dialog.getByRole('button', { name: '确认导入' }).click();
  await page.waitForTimeout(350);
  await page.evaluate(() => sessionStorage.setItem('shot.review.seeded', '1'));
}

async function runScenario(page, scenario) {
  await page.keyboard.press('Escape');
  if (scenario === 'home') await page.evaluate(() => { location.hash = '#/'; });
  if (scenario === 'tag') await page.evaluate(() => { location.hash = `#/tags/${encodeURIComponent('生活')}`; });
  if (scenario === 'tagsort') {
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForTimeout(160);
    const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
    for (const text of ['#产品/设计 嵌套子标签用于看排序弹窗的层级。', '#产品/定价 另一枚子标签。']) {
      await composer.click();
      await composer.fill(text);
      await composer.press('Escape');
      await composer.press(sendKey);
      await page.waitForTimeout(140);
    }
    if ((page.viewportSize()?.width ?? 1440) < 768) {
      await page.getByRole('button', { name: '打开导航' }).first().click();
      await page.waitForTimeout(260);
    }
    await page.locator('button[aria-label="标签排序"]').click();
    await page.waitForTimeout(220);
    const caret = page.locator('.sort-caret[aria-expanded="false"]').first();
    if ((await caret.count()) > 0) await caret.click();
  }
  if (scenario === 'settings') await page.evaluate(() => { location.hash = '#/settings'; });
  if (scenario === 'smart') {
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.waitForTimeout(200);
    await page.getByRole('dialog', { name: '设置' }).getByRole('button', { name: '智能' }).click();
  }
  if (scenario === 'network') {
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.waitForTimeout(200);
    await page.getByRole('dialog', { name: '设置' }).getByRole('button', { name: '网络与隐私' }).click();
  }
  if (scenario === 'changelog') {
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.waitForTimeout(200);
    await page.getByRole('dialog', { name: '设置' }).getByRole('button', { name: '更新日志' }).click();
  }
  if (scenario === 'transfer' || scenario === 'storage') {
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.waitForTimeout(200);
    const label = scenario === 'transfer' ? '导入导出' : '缓存';
    await page.getByRole('dialog', { name: '设置' }).getByRole('button', { name: label }).click();
  }
  if (scenario === 'related') {
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForTimeout(200);
    if (!(await page.evaluate(() => sessionStorage.getItem('shot.related.seeded') === '1'))) {
      const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
      for (const text of [
        '#读书 《卡片笔记写作法》的回顾：把新笔记和旧笔记连起来，愿意回头看才算数。',
        '#读书 #产品 读《卡片笔记写作法》：链接比收藏重要，回顾让卡片彼此相遇。',
      ]) {
        await composer.click();
        await composer.fill(text);
        await composer.press('Escape');
        await composer.press(sendKey);
        await page.waitForTimeout(150);
      }
      await page.evaluate(() => sessionStorage.setItem('shot.related.seeded', '1'));
    }
    const target = page.locator('.memo-item').filter({ hasText: '记下来只是开始' });
    await target.scrollIntoViewIfNeeded();
    await target.hover();
    await target.getByRole('button', { name: '想起另一条' }).click();
    await page.waitForTimeout(320);
  }
  if (scenario === 'dedupe') {
    await seedDuplicates(page);
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.waitForTimeout(200);
    await page.getByRole('dialog', { name: '设置' }).getByRole('button', { name: '笔记去重' }).click();
  }
  if (scenario === 'review') {
    await seedReviewNotes(page);
    await page.evaluate(() => { location.hash = '#/review'; });
    await page.waitForTimeout(420);
  }
  if (scenario === 'stats') await page.evaluate(() => { location.hash = '#/stats'; });
  if (scenario === 'weekly') await page.evaluate(() => { location.hash = '#/weekly'; });
  if (scenario === 'learn') {
    await page.evaluate(() => { location.hash = '#/learn'; });
    await page.locator('.tools-overview').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(250);
  }
  if (scenario === 'learn-map') {
    await page.evaluate(() => { location.hash = '#/learn/jiujiang'; });
    await page.locator('.learn-home').waitFor({ state: 'visible', timeout: 15000 });
  }
  if (scenario === 'learn-lesson') await page.evaluate(() => { location.hash = '#/learn/icap'; });
  if (scenario === 'tool-page') {
    await page.evaluate(() => { location.hash = '#/learn/038'; });
    await page.locator('.tools-reader .docs-body').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(400);
  }
  if (scenario === 'diji') {
    await page.evaluate(() => { location.hash = '#/learn/diji'; });
    await page.locator('.fd-title').waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('.fd-slab-btn').first().click();
    await page.locator('#fd-stone-001 .fd-reading').waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(400);
  }
  const deepFocus = deepFocusMap[scenario];
  if (deepFocus) {
    const [sectionId, focus] = deepFocus;
    await page.evaluate((hash) => { location.hash = hash; }, `#/learn/deep/${sectionId}/${focus}`);
    await page.locator('#sa-card-' + focus + ' .fd-reading').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(400);
  }
  if (scenario === 'random') {
    await seedWalkNotes(page);
    await openWalkCover(page);
  }
  if (scenario === 'walk' || scenario === 'walk-summary' || scenario === 'walk-drift') {
    await seedWalkNotes(page);
    await openWalkCover(page);
    if (scenario === 'walk-drift') {
      await page.getByRole('button', { name: '随缘' }).first().click();
    }
    await page.getByRole('button', { name: '开始漫步' }).click();
    await page.waitForTimeout(380);
    const nextBtn = page.getByRole('button', { name: '下一条' });
    if ((await nextBtn.count()) > 0 && (await nextBtn.first().isEnabled())) {
      await nextBtn.first().click();
      await page.waitForTimeout(420);
    }
    if (scenario === 'walk-summary') {
      await page.getByRole('button', { name: '收步' }).click();
      await page.waitForTimeout(360);
    }
  }
  if (scenario === 'map' || scenario === 'map-detail') {
    await seedMapNotes(page);
    await page.evaluate(() => { location.hash = '#/map'; });
    await page.waitForTimeout(420);
    if (scenario === 'map-detail') {
      await page.locator('.map-node').first().click();
      await page.waitForTimeout(260);
    }
  }
  if (scenario === 'menu') {
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForTimeout(200);
    await page.locator('.memo-item').first().hover();
    await page.locator('.memo-item .memo-more').first().click();
  }
  if (scenario === 'trash' || scenario === 'trash-menu' || scenario === 'trash-clear') {
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForTimeout(220);
    // 把前两张种子卡片移到回收站（同一 profile 内只做一次，三个回收站场景共用）
    if (!(await page.evaluate(() => sessionStorage.getItem('shot.trash.seeded') === '1'))) {
      for (let i = 0; i < 2; i += 1) {
        await page.locator('.memo-item .memo-more').first().click();
        await page.getByRole('menu').getByRole('menuitem', { name: '删除' }).click();
        await page.waitForTimeout(200);
      }
      await page.evaluate(() => sessionStorage.setItem('shot.trash.seeded', '1'));
    }
    await page.evaluate(() => { location.hash = '#/trash'; });
    await page.waitForTimeout(360);
    if (scenario === 'trash-menu') await page.locator('.trash-view .memo-item .memo-more').first().click();
    if (scenario === 'trash-clear') await page.locator('.trash-clear-trigger').click();
  }
  if (scenario === 'search') {
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForTimeout(150);
    await page.keyboard.press('Meta+K');
  }
  // 懒加载视图（统计/每周/设置）挂载后还有 view-in 入场（260ms），等它走完再定格，避免截到半透明中间帧
  await page.waitForTimeout(650);
}

async function runProfile(browser, profile, failures) {
  const ctx = await browser.newContext({ viewport: profile.viewport, colorScheme: profile.theme });
  await ctx.addInitScript((theme) => {
    try { localStorage.setItem('note.theme', theme); } catch { /* 忽略 */ }
  }, profile.theme);
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  try {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
    await composer.waitFor({ state: 'visible', timeout: 15000 });
    for (const text of SEED) {
      await composer.fill(text);
      await composer.press('Escape');
      await page.waitForTimeout(60);
      await composer.press(sendKey);
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(250);
    for (const scenario of scenarios) {
      try {
        await runScenario(page, scenario);
        await page.screenshot({ path: join(outDir, `${scenario}-${profile.name}.png`), fullPage: ['learn-lesson', 'diji', ...Object.keys(deepFocusMap)].includes(scenario) });
      } catch (e) {
        failures.push(`${scenario}/${profile.name}: ${String(e).split('\n')[0].slice(0, 140)}`);
      }
    }
  } catch (e) {
    failures.push(`${profile.name}: 启动或写入失败 ${String(e).split('\n')[0].slice(0, 140)}`);
  }
  if (errors.length > 0) failures.push(`${profile.name}: 页面报错 ${[...new Set(errors)].slice(0, 2).join(' | ')}`);
  await ctx.close();
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  await waitServer();
  const browser = await chromium.launch();
  const failures = [];
  try {
    for (const profile of PROFILES) await runProfile(browser, profile, failures);
  } finally {
    await browser.close();
  }
  if (failures.length > 0) {
    console.error(`SCREENSHOT_FAIL（${failures.length} 项）：\n${failures.slice(0, 8).join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log(`SCREENSHOT_OK ${scenarios.length * PROFILES.length} 张 → ${outDir}（场景：${scenarios.join('/')}）`);
  }
}

main()
  .catch((e) => {
    console.error(`SCREENSHOT_FAIL：${String(e).split('\n')[0]}`);
    process.exitCode = 1;
  })
  .finally(() => {
    server.kill('SIGTERM');
  });