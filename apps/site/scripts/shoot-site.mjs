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
      await page.waitForTimeout(680);
    };

    await shot('hero');
    await scanA11y(page, `${vp.name}-top`);

    if (vp.name === 'desktop') {
      await page.mouse.move(0, 0);
      const heroBox = await page.locator('.hero-visual').boundingBox();
      if (!heroBox) {
        problems.push('desktop 未找到 .hero-visual，无法检查指针微倾');
      } else {
        await page.mouse.move(heroBox.x + heroBox.width * 0.16, heroBox.y + heroBox.height * 0.26);
        await page.mouse.move(heroBox.x + heroBox.width * 0.86, heroBox.y + heroBox.height * 0.74, { steps: 5 });
        await page.waitForTimeout(140);
        const tilt = await page.evaluate(() => {
          const visual = document.querySelector('.hero-visual');
          return {
            tilting: visual?.classList.contains('is-tilting') ?? false,
            tiltR: visual?.style.getPropertyValue('--tilt-r') ?? '',
            sheetTransform: visual ? getComputedStyle(visual.querySelector('.hero-sheet') ?? visual).transform : null,
            stampTransform: visual ? getComputedStyle(visual.querySelector('.hero-stamp') ?? visual).transform : null,
          };
        });
        if (!tilt.tilting || !tilt.tiltR || tilt.tiltR === '0.00deg') {
          problems.push(`desktop Hero 纸面指针微倾未生效: ${JSON.stringify(tilt)}`);
        }
        await page.mouse.move(4, 4);
        await page.waitForTimeout(160);
        const reset = await page.evaluate(() => {
          const visual = document.querySelector('.hero-visual');
          return {
            tilting: visual?.classList.contains('is-tilting') ?? false,
            tiltR: visual?.style.getPropertyValue('--tilt-r') ?? '',
          };
        });
        if (reset.tilting || reset.tiltR !== '') {
          problems.push(`desktop Hero 指针离开后未复位: ${JSON.stringify(reset)}`);
        }
      }
      await blurActive(page);
    }

    if (vp.name === 'mobile') {
      await page.locator('.mobile-nav summary').focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(250);
      const opened = await page.evaluate(() => {
        const details = document.querySelector('.mobile-nav');
        const panel = details?.querySelector('.mobile-panel');
        if (!(details instanceof HTMLDetailsElement)) {
          return { open: false, focusInside: false, panelAnimation: null };
        }
        return {
          open: details.open,
          focusInside: details.contains(document.activeElement),
          panelAnimation: panel ? getComputedStyle(panel).animationName : null,
        };
      });
      if (!opened.open || !opened.focusInside) {
        problems.push(`mobile 键盘打开菜单失败: ${JSON.stringify(opened)}`);
      }
      if (opened.panelAnimation === 'none' || opened.panelAnimation === null) {
        problems.push(`mobile 菜单面板缺少展开动效: ${JSON.stringify(opened)}`);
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
    const captureState = await page.evaluate(() => {
      const list = document.querySelector('.index-list');
      const copy = document.querySelector('#chapter-capture .chapter-copy');
      const shot = document.querySelector('#chapter-capture .chapter-shot');
      return {
        activeIndex: document.querySelector('.index-link.is-active')?.textContent?.trim() ?? null,
        activePanel: document.querySelector('.loop-paper .paper-panel.is-active')?.getAttribute('data-panel') ?? null,
        copyOpacity: copy ? getComputedStyle(copy).opacity : null,
        shotOpacity: shot ? getComputedStyle(shot).opacity : null,
        marker: list?.classList.contains('has-marker') ?? false,
        markerY: list?.style.getPropertyValue('--marker-y') ?? '',
      };
    });
    if (vp.name === 'desktop' && captureState.activePanel !== 'chapter-capture') {
      problems.push(`desktop 首章纸面未激活: ${JSON.stringify(captureState)}`);
    }
    if (captureState.copyOpacity !== '1') {
      problems.push(`${vp.name} 首章文案滚动揭示后仍隐藏: ${JSON.stringify(captureState)}`);
    }
    if (vp.name !== 'desktop' && captureState.shotOpacity !== '1') {
      problems.push(`${vp.name} 章内截图滚动揭示后仍隐藏: ${JSON.stringify(captureState)}`);
    }
    if (vp.name === 'desktop' && (!captureState.marker || !captureState.markerY)) {
      problems.push(`desktop 章节索引金线未就位: ${JSON.stringify(captureState)}`);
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

    await scrollTo('#thinking-tools', 64);
    await page.waitForTimeout(720);
    await shot('book');
    const bookState = await page.evaluate(() => {
      const copy = document.querySelector('.book-copy');
      const sheet = document.querySelector('.book-sheet');
      const rows = [...document.querySelectorAll('.book-toc-item')];
      return {
        copyOpacity: copy ? getComputedStyle(copy).opacity : null,
        sheetOpacity: sheet ? getComputedStyle(sheet).opacity : null,
        rows: rows.length,
        firstRow: rows[0]?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 28) ?? null,
        lessonSum: rows.reduce((sum, row) => {
          const count = Number.parseInt(row.querySelector('.book-toc-count')?.textContent ?? '', 10);
          return sum + (Number.isFinite(count) ? count : 0);
        }, 0),
        ctaRel: document.querySelector('.book-link')?.getAttribute('rel') ?? null,
        ctaHref: document.querySelector('.book-link')?.getAttribute('href') ?? null,
        currentNav: document.querySelector('.nav-primary .nav-link.is-current')?.textContent?.trim() ?? null,
      };
    });
    if (bookState.rows !== 9 || bookState.lessonSum !== 99) {
      problems.push(`${vp.name} 别册目录行数或讲数异常: ${JSON.stringify(bookState)}`);
    }
    if (bookState.copyOpacity !== '1' || bookState.sheetOpacity !== '1') {
      problems.push(`${vp.name} 别册滚动揭示后仍隐藏: ${JSON.stringify(bookState)}`);
    }
    if (bookState.ctaRel !== 'noopener noreferrer' || !bookState.ctaHref.endsWith('/#/learn')) {
      problems.push(`${vp.name} 别册在线入口属性异常: ${JSON.stringify(bookState)}`);
    }
    if (vp.name === 'desktop' && bookState.currentNav !== '思维工具') {
      problems.push(`desktop 滚动到别册时导航当前项错误: ${JSON.stringify(bookState)}`);
    }

    await scrollTo('#trust', 64);
    await page.waitForTimeout(1050);
    await shot('trust');
    const trustState = await page.evaluate(() => {
      const box = document.querySelector('.trust-diagram .route-box');
      const arrow = document.querySelector('.trust-diagram .route-arrow');
      const lead = document.querySelector('.trust-lead');
      return {
        boxOpacity: box ? getComputedStyle(box).opacity : null,
        arrowOpacity: arrow ? getComputedStyle(arrow).opacity : null,
        leadOpacity: lead ? getComputedStyle(lead).opacity : null,
        currentNav: document.querySelector('.nav-primary .nav-link.is-current')?.textContent?.trim() ?? null,
      };
    });
    if (trustState.boxOpacity !== '1' || trustState.arrowOpacity !== '1') {
      problems.push(`${vp.name} 路线图分层显现未完成: ${JSON.stringify(trustState)}`);
    }
    if (trustState.leadOpacity !== '1') {
      problems.push(`${vp.name} 守章文案滚动揭示后仍隐藏: ${JSON.stringify(trustState)}`);
    }
    if (vp.name === 'desktop' && trustState.currentNav !== '数据与部署') {
      problems.push(`desktop 滚动到守章时导航当前项错误: ${JSON.stringify(trustState)}`);
    }

    await scrollTo('.trust-aside', 200);
    await page.waitForTimeout(300);
    await shot('trust-aside');

    await scrollTo('#start', 64);
    await shot('start');
    if (vp.name === 'desktop') {
      const startCurrent = await page.evaluate(
        () => document.querySelector('.nav-primary .nav-link.is-current')?.textContent?.trim() ?? null,
      );
      if (startCurrent !== null) problems.push(`desktop 滚动到开始章时导航当前项未清除: ${startCurrent}`);
    }

    await scrollTo('#updates', 64);
    await page.waitForTimeout(80);
    await shot('updates');
    const updatesState = await page.evaluate(() => {
      const cols = [...document.querySelectorAll('.updates-col, .faq-col')];
      return {
        colOpacities: cols.map((col) => getComputedStyle(col).opacity),
        currentNav: document.querySelector('.nav-primary .nav-link.is-current')?.textContent?.trim() ?? null,
      };
    });
    if (updatesState.colOpacities.length !== 2 || updatesState.colOpacities.some((value) => value !== '1')) {
      problems.push(`${vp.name} 更新/FAQ 列滚动揭示后仍隐藏: ${JSON.stringify(updatesState)}`);
    }
    if (vp.name === 'desktop' && updatesState.currentNav !== '更新') {
      problems.push(`desktop 滚动到更新区时导航当前项错误: ${JSON.stringify(updatesState)}`);
    }
    if (vp.name === 'desktop') {
      const firstFaq = page.locator('.faq-item').first();
      await firstFaq.locator('summary').click();
      await page.waitForTimeout(320);
      const faqState = await page.evaluate(() => {
        const item = document.querySelector('.faq-item');
        const answer = item?.querySelector('.faq-answer');
        return {
          open: item instanceof HTMLDetailsElement ? item.open : false,
          opacity: answer ? getComputedStyle(answer).opacity : null,
          animation: answer ? getComputedStyle(answer).animationName : null,
        };
      });
      if (!faqState.open || faqState.opacity !== '1' || faqState.animation === 'none') {
        problems.push(`desktop FAQ 展开动效异常: ${JSON.stringify(faqState)}`);
      }
      await firstFaq.locator('summary').click();
      await blurActive(page);
    }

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
    const routeBox = document.querySelector('.trust-diagram .route-box');
    const routeArrow = document.querySelector('.trust-diagram .route-arrow');
    const stance = document.querySelector('.stance-title');
    const chapterCopy = document.querySelector('.chapter-copy');
    const bookCopy = document.querySelector('.book-copy');
    const bookSheet = document.querySelector('.book-sheet');
    return {
      panelCount: panels.length,
      visiblePanels: panels.filter((panel) => {
        const style = getComputedStyle(panel);
        return style.visibility !== 'hidden' && style.opacity !== '0' && style.position !== 'absolute';
      }).length,
      routeDash: route ? getComputedStyle(route).strokeDashoffset : null,
      routeBoxOpacity: routeBox ? getComputedStyle(routeBox).opacity : null,
      routeArrowOpacity: routeArrow ? getComputedStyle(routeArrow).opacity : null,
      stanceOpacity: stance ? getComputedStyle(stance).opacity : null,
      chapterCopyOpacity: chapterCopy ? getComputedStyle(chapterCopy).opacity : null,
      bookCopyOpacity: bookCopy ? getComputedStyle(bookCopy).opacity : null,
      bookSheetOpacity: bookSheet ? getComputedStyle(bookSheet).opacity : null,
      bookRows: document.querySelectorAll('.book-toc-item').length,
      revealReady: document.documentElement.classList.contains('reveal-ready'),
      revealCount: document.querySelectorAll('[data-reveal]').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  if (noJsState.panelCount !== 4 || noJsState.visiblePanels !== 4) {
    problems.push(`无 JS 时纸面未全部静态展示: ${JSON.stringify(noJsState)}`);
  }
  if (noJsState.routeDash !== null && noJsState.routeDash !== '0px') {
    problems.push(`无 JS 时可选同步线被隐藏: ${noJsState.routeDash}`);
  }
  if (
    noJsState.routeBoxOpacity !== '1' ||
    noJsState.routeArrowOpacity !== '1' ||
    noJsState.stanceOpacity !== '1' ||
    noJsState.chapterCopyOpacity !== '1' ||
    noJsState.bookCopyOpacity !== '1' ||
    noJsState.bookSheetOpacity !== '1' ||
    noJsState.bookRows !== 9 ||
    noJsState.revealReady ||
    noJsState.revealCount !== 0
  ) {
    problems.push(`无 JS 时新增动效不应隐藏内容: ${JSON.stringify(noJsState)}`);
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
    const stamp = document.querySelector('.hero-stamp');
    const stance = document.querySelector('.stance-title');
    const routeBox = document.querySelector('.trust-diagram .route-box');
    const routeArrow = document.querySelector('.trust-diagram .route-arrow');
    const bookCopy = document.querySelector('.book-copy');
    const bookSheet = document.querySelector('.book-sheet');
    return {
      line: line ? getComputedStyle(line).animationName : null,
      stamp: stamp ? getComputedStyle(stamp).animationName : null,
      stanceOpacity: stance ? getComputedStyle(stance).opacity : null,
      routeBoxOpacity: routeBox ? getComputedStyle(routeBox).opacity : null,
      routeArrowOpacity: routeArrow ? getComputedStyle(routeArrow).opacity : null,
      bookCopyOpacity: bookCopy ? getComputedStyle(bookCopy).opacity : null,
      bookSheetOpacity: bookSheet ? getComputedStyle(bookSheet).opacity : null,
      revealReady: document.documentElement.classList.contains('reveal-ready'),
    };
  });
  if (reducedHero.line !== 'none' || reducedHero.stamp !== 'none') {
    problems.push(`reduced-motion 下 Hero 仍有动画: ${JSON.stringify(reducedHero)}`);
  }
  if (
    reducedHero.stanceOpacity !== '1' ||
    reducedHero.routeBoxOpacity !== '1' ||
    reducedHero.routeArrowOpacity !== '1' ||
    reducedHero.bookCopyOpacity !== '1' ||
    reducedHero.bookSheetOpacity !== '1' ||
    reducedHero.revealReady
  ) {
    problems.push(`reduced-motion 下新增元素不应隐藏: ${JSON.stringify(reducedHero)}`);
  }
  await reducedPage.evaluate(() => {
    const el = document.querySelector('#chapter-look');
    if (el) window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 84, behavior: 'instant' });
  });
  await reducedPage.waitForTimeout(200);
  const reducedState = await reducedPage.evaluate(() => {
    const panel = document.querySelector('.loop-paper .paper-panel.is-active');
    const caption = panel?.querySelector('.paper-caption');
    const route = document.querySelector('.route-draw');
    return {
      activePanel: panel?.getAttribute('data-panel') ?? null,
      transition: panel ? getComputedStyle(panel).transitionDuration : null,
      captionOpacity: caption ? getComputedStyle(caption).opacity : null,
      routeDash: route ? getComputedStyle(route).strokeDashoffset : null,
    };
  });
  if (reducedState.activePanel !== 'chapter-look') {
    problems.push(`reduced-motion 下纸面切换异常: ${JSON.stringify(reducedState)}`);
  }
  if (reducedState.transition !== '0s' || reducedState.captionOpacity !== '1') {
    problems.push(`reduced-motion 下纸面/图注仍隐藏或过渡: ${JSON.stringify(reducedState)}`);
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