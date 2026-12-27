#!/usr/bin/env node
/**
 * 官网三档视口截图与基础体检：启动本机 astro preview，用 Playwright 拍摄。
 * 输出：.screenshots/site/{desktop,tablet,mobile}-*.png，并在终端打印体检结果。
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '../../..');
const outDir = join(root, '.screenshots/site');
const port = 4399;
const base = `http://127.0.0.1:${port}/`;
if (new URL(base).hostname !== '127.0.0.1') throw new Error('只允许检查本机预览服务');

mkdirSync(outDir, { recursive: true });

const server = spawn(
  'pnpm',
  ['--filter', '@note/site', 'exec', 'astro', 'preview', '--host', '127.0.0.1', '--port', String(port)],
  { cwd: root, stdio: 'ignore' },
);

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(base);
      if (response.ok) return;
    } catch {
      // 服务尚未就绪
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error('astro preview 未在 15 秒内就绪');
}

const problems = [];
const a11yNotes = [];

async function scanA11y(page, label) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  for (const violation of results.violations) {
    const count = violation.nodes.length;
    const targets = violation.nodes
      .slice(0, 4)
      .map((node) => node.target.join(' '))
      .join('；');
    if (violation.impact === 'serious' || violation.impact === 'critical') {
      problems.push(`${label} axe ${violation.impact} ${violation.id}: ${violation.help}（${count} 处）: ${targets}`);
    } else {
      a11yNotes.push(`${label} axe ${violation.impact ?? 'n/a'} ${violation.id}: ${count} 处`);
    }
  }
}

async function blurActive(page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

async function run() {
  await waitForServer();
  const browser = await chromium.launch();

  const viewports = [
    { name: 'desktop', width: 1440, height: 900, dpr: 1 },
    { name: 'tablet', width: 768, height: 1024, dpr: 1 },
    { name: 'mobile', width: 390, height: 844, dpr: 2 },
  ];

  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.dpr,
      reducedMotion: 'no-preference',
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(`${vp.name} pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`${vp.name} console: ${message.text()}`);
    });
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    if (overflow.scrollWidth > overflow.clientWidth + 1) {
      problems.push(`${vp.name} 横向溢出: ${overflow.scrollWidth} > ${overflow.clientWidth}`);
    }

    const shot = async (name) => {
      await page.screenshot({ path: join(outDir, `${vp.name}-${name}.png`) });
    };

    const scrollTo = async (selector, offset = 64) => {
      await page.evaluate(
        ([sel, off]) => {
          const el = document.querySelector(sel);
          if (!el) return;
          window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - off, behavior: 'instant' });
        },
        [selector, offset],
      );
      await page.waitForTimeout(420);
    };

    await shot('hero');
    await scanA11y(page, `${vp.name}-top`);

    if (vp.name === 'mobile') {
      await page.locator('.mobile-nav summary').focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(250);
      const opened = await page.evaluate(() => {
        const details = document.querySelector('.mobile-nav');
        if (!(details instanceof HTMLDetailsElement)) return { open: false, focusInside: false };
        return { open: details.open, focusInside: details.contains(document.activeElement) };
      });
      if (!opened.open || !opened.focusInside) {
        problems.push(`mobile 键盘打开菜单失败: ${JSON.stringify(opened)}`);
      }
      await shot('menu');
      await scanA11y(page, 'mobile-menu-open');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(180);
      const closed = await page.evaluate(() => {
        const details = document.querySelector('.mobile-nav');
        if (!(details instanceof HTMLDetailsElement)) return { open: true, focusSummary: false };
        return { open: details.open, focusSummary: document.activeElement === details.querySelector('summary') };
      });
      if (closed.open || !closed.focusSummary) {
        problems.push(`mobile Esc 关闭菜单或焦点回退失败: ${JSON.stringify(closed)}`);
      }
      await blurActive(page);
      await page.waitForTimeout(150);
    }

    await scrollTo('#chapter-capture', 84);
    await shot('loop-capture');
    const captureState = await page.evaluate(() => ({
      activeIndex: document.querySelector('.index-link.is-active')?.textContent?.trim() ?? null,
      activePanel: document.querySelector('.loop-paper .paper-panel.is-active')?.getAttribute('data-panel') ?? null,
    }));
    if (vp.name === 'desktop' && captureState.activePanel !== 'chapter-capture') {
      problems.push(`desktop 首章纸面未激活: ${JSON.stringify(captureState)}`);
    }

    await scrollTo('#chapter-find', 84);
    await shot('loop-find');
    if (vp.name === 'desktop') {
      const findPanel = await page.evaluate(
        () => document.querySelector('.loop-paper .paper-panel.is-active')?.getAttribute('data-panel') ?? null,
      );
      if (findPanel !== 'chapter-find') problems.push(`desktop 第二章纸面未激活: ${findPanel}`);
    }

    await scrollTo('#chapter-look', 84);
    await shot('loop-look');

    await scrollTo('#trust', 64);
    await page.waitForTimeout(900);
    await shot('trust');

    await scrollTo('.trust-aside', 200);
    await page.waitForTimeout(300);
    await shot('trust-aside');

    await scrollTo('#start', 64);
    await shot('start');

    await scrollTo('#updates', 64);
    await shot('updates');

    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await page.waitForTimeout(300);
    await shot('footer');

    if (vp.name === 'mobile') {
      const inlineVisible = await page.evaluate(() => {
        const el = document.querySelector('.chapter-shot');
        if (!el) return false;
        return getComputedStyle(el).display !== 'none';
      });
      if (!inlineVisible) problems.push('mobile 章内截图未显示');
      const loopPaperVisible = await page.evaluate(() => {
        const el = document.querySelector('.loop-paper');
        return el ? getComputedStyle(el).display !== 'none' : false;
      });
      if (loopPaperVisible) problems.push('mobile .loop-paper 不应显示');
    }

    await context.close();
  }

  // 404 页面无障碍与 noindex 检查
  const notFoundContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const notFoundPage = await notFoundContext.newPage();
  notFoundPage.on('pageerror', (error) => problems.push(`404 pageerror: ${error.message}`));
  const notFoundResponse = await notFoundPage.goto(new URL('404.html', base).href, { waitUntil: 'networkidle' });
  if (!notFoundResponse || notFoundResponse.status() >= 500) problems.push('404.html 无法访问');
  const robotsMeta = await notFoundPage.locator('meta[name="robots"]').getAttribute('content');
  if (!robotsMeta || !robotsMeta.includes('noindex')) problems.push('404 页面缺少 noindex');
  await scanA11y(notFoundPage, '404');
  await notFoundContext.close();

  // 无 JS 回退：四张纸面与路线图必须静态可见
  const noJsContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const noJsPage = await noJsContext.newPage();
  await noJsPage.goto(base, { waitUntil: 'load' });
  const noJsState = await noJsPage.evaluate(() => {
    const panels = [...document.querySelectorAll('.loop-paper .paper-panel')];
    const route = document.querySelector('.route-draw');
    return {
      panelCount: panels.length,
      visiblePanels: panels.filter((panel) => {
        const style = getComputedStyle(panel);
        return style.visibility !== 'hidden' && style.opacity !== '0' && style.position !== 'absolute';
      }).length,
      routeDash: route ? getComputedStyle(route).strokeDashoffset : null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  if (noJsState.panelCount !== 4 || noJsState.visiblePanels !== 4) {
    problems.push(`无 JS 时纸面未全部静态展示: ${JSON.stringify(noJsState)}`);
  }
  if (noJsState.routeDash !== null && noJsState.routeDash !== '0px') {
    problems.push(`无 JS 时可选同步线被隐藏: ${noJsState.routeDash}`);
  }
  if (noJsState.overflow > 1) problems.push(`无 JS 时横向溢出: ${noJsState.overflow}`);
  await noJsContext.close();

  // prefers-reduced-motion：无入场动画、纸面瞬切、路线图完整
  const reducedContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const reducedPage = await reducedContext.newPage();
  await reducedPage.goto(base, { waitUntil: 'networkidle' });
  const reducedHero = await reducedPage.evaluate(() => {
    const line = document.querySelector('.hero-title .line');
    return line ? getComputedStyle(line).animationName : null;
  });
  if (reducedHero !== 'none') problems.push(`reduced-motion 下 Hero 标题仍有动画: ${reducedHero}`);
  await reducedPage.evaluate(() => {
    const el = document.querySelector('#chapter-look');
    if (el) window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 84, behavior: 'instant' });
  });
  await reducedPage.waitForTimeout(200);
  const reducedState = await reducedPage.evaluate(() => {
    const panel = document.querySelector('.loop-paper .paper-panel.is-active');
    const route = document.querySelector('.route-draw');
    return {
      activePanel: panel?.getAttribute('data-panel') ?? null,
      transition: panel ? getComputedStyle(panel).transitionDuration : null,
      routeDash: route ? getComputedStyle(route).strokeDashoffset : null,
    };
  });
  if (reducedState.activePanel !== 'chapter-look') {
    problems.push(`reduced-motion 下纸面切换异常: ${JSON.stringify(reducedState)}`);
  }
  if (reducedState.routeDash !== '0px') {
    problems.push(`reduced-motion 下路线图未完整显示: ${reducedState.routeDash}`);
  }
  await reducedContext.close();

  await browser.close();
}

try {
  await run();
  console.log(`截图已写入 ${outDir}`);
  if (a11yNotes.length > 0) {
    console.log('axe 提示（moderate/minor）:');
    for (const item of a11yNotes) console.log(`- ${item}`);
  }
  if (problems.length > 0) {
    console.log('体检问题:');
    for (const item of problems) console.log(`- ${item}`);
    process.exitCode = 1;
  } else {
    console.log('体检通过：无横向溢出、无控制台错误、axe 无 serious/critical、无 JS 与 reduced-motion 回退正常');
  }
} finally {
  server.kill('SIGTERM');
}