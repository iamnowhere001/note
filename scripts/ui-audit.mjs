#!/usr/bin/env node
/**
 * UI 体验机检（pnpm ui:audit <路由…>）：桌面浅色 1440×900 + 移动浅色 390×844 两视口。
 * 错误（非零退出）：axe serious/critical 违规、横向溢出；提示（仅打印）：命中区 < 44px、reduced-motion 仍在跑的动画。
 * 自启 Vite 开发服务器（独立端口 5393），结束自动关闭；不替代截图自评，也不进 pnpm verify。
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { parseCliArgs, summarizeAudit } from './ui-audit-lib.mjs';

const args = parseCliArgs(process.argv.slice(2));
if (args.unknown.length > 0) {
  console.error(
    `UI_AUDIT_FAIL：未知路由 ${args.unknown.join(', ')}（可用：home / search / settings / stats / weekly / review / trash / map / random / learn / tags，或原始 #/ 路径）`,
  );
  process.exit(1);
}
if (args.listOnly) {
  for (const r of args.routes) console.log(`${r.name} → ${r.route}`);
  process.exit(0);
}

const root = process.cwd();
const port = 5393;
const base = `http://127.0.0.1:${port}/`;
const viteBin = join(root, 'apps/web/node_modules/vite/bin/vite.js');
const server = spawn(
  process.execPath,
  [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
  {
    cwd: join(root, 'apps/web'),
    env: { ...process.env, NOTE_VITE_CACHE_DIR: 'node_modules/.vite-uiaudit' },
    stdio: 'ignore',
  },
);
let exited = false;
server.on('exit', () => {
  exited = true;
});
const stop = () => {
  if (!exited) server.kill('SIGTERM');
};
process.on('exit', stop);
process.on('SIGINT', () => {
  stop();
  process.exit(130);
});

async function waitServer() {
  for (let i = 0; i < 160; i += 1) {
    if (exited) throw new Error('vite 启动失败');
    try {
      const res = await fetch(base);
      if (res.ok) return;
    } catch {
      // 还没起来
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('vite 启动超时（40s）');
}

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];
const SEED = [
  '#读书 体验机检用笔记：读《卡片笔记写作法》记下一条。',
  '#产品 本地优先意味着点发送就落库，不等网络。',
  '#生活 周末去东湖骑车，顺手记一条。',
];
const SEND_KEY = process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter';

async function seedNotes(page) {
  const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
  for (const text of SEED) {
    await composer.click();
    await composer.fill(text);
    await composer.press('Escape');
    await composer.press(SEND_KEY);
    await page.waitForTimeout(120);
  }
}

async function auditPage(page, route, checkTargets) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, route);
  await page.waitForTimeout(450);
  const axeRaw = await new AxeBuilder({ page }).analyze();
  const axe = axeRaw.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
  const overflow = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  );
  const smallTargets = !checkTargets
    ? 0
    : await page.evaluate(() => {
        const sel = 'button, [role="button"], [role="tab"], [role="menuitem"], a[href], input, select, textarea';
        let n = 0;
        for (const el of document.querySelectorAll(sel)) {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') continue;
          if (el.getAttribute('aria-hidden') === 'true') continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.height < 44 || r.width < 44) n += 1;
        }
        return n;
      });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(80);
  const animations = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming?.().iterations !== Infinity).length,
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  return summarizeAudit({ axe, overflow, smallTargets, animations });
}

let failed = 0;
try {
  await waitServer();
  const browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      colorScheme: 'light',
    });
    const page = await context.newPage();
    await page.goto(base);
    await page.locator('[aria-label="笔记内容"][contenteditable]').waitFor({ state: 'visible', timeout: 20_000 });
    await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, {
      timeout: 20_000,
    });
    await seedNotes(page);
    for (const r of args.routes) {
      const res = await auditPage(page, r.route, vp.name === 'mobile');
      if (!res.ok) failed += 1;
      const mark = res.ok ? '✓' : '✗';
      const tail = res.warnings.length > 0 ? `；提示：${res.warnings.join('；')}` : '';
      console.log(
        `${mark} ${r.name} [${vp.width}×${vp.height}]：${res.ok ? '通过' : `失败：${res.errors.join('；')}`}${tail}`,
      );
    }
    await context.close();
  }
  await browser.close();
} catch (err) {
  console.error(`UI_AUDIT_FAIL：${err.message ?? err}`);
  stop();
  process.exit(1);
}
stop();
process.exit(failed > 0 ? 1 : 0);
