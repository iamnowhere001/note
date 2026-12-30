import type { Page } from '@playwright/test';
import { RECALL_NAV_COPY } from '../apps/web/src/design/recallCopy.ts';

export const SEND_KEY = process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter';

export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  return errors;
}

/** 等本地库就绪（composer 可见且 html[data-note-store] 已写入） */
export async function waitReady(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('[aria-label="笔记内容"][contenteditable]').waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
}

/** 通过顶栏输入框写一条笔记（句中的 #标签 不会被当成补全） */
export async function sendNote(page: Page, text: string): Promise<void> {
  const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
  await composer.click();
  await composer.fill(text);
  await composer.press('Escape');
  await composer.press(SEND_KEY);
  await page.waitForTimeout(120);
}

export function emptySnapshot(notes: Array<Record<string, unknown>> = []) {
  const map: Record<string, unknown> = {};
  for (const n of notes) map[String(n.id)] = n;
  return {
    v: 1,
    notes: map,
    pending: {},
    setting: null,
    meta: {
      cursor: 0,
      pushLimit: 3,
      pullLimit: 50,
      pushStreak: 0,
      pullStreak: 0,
      lastSyncAt: null,
      lastMaintenanceAt: null,
      lastBackupAt: null,
    },
  };
}

export function makeNote(id: string, content: string, createdAt: number) {
  return {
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
  };
}

/** 笔记流卡片区是独立滚动容器（.feed-scroll），滚到底部并返回 scrollTop */
export async function scrollFeedTo(page: Page, top: 'top' | 'bottom' | number = 'bottom', smooth = false): Promise<number> {
  return page.evaluate(({ top, smooth }) => {
    const el = document.querySelector<HTMLElement>('.feed-scroll');
    if (!el) throw new Error('missing .feed-scroll');
    const y = top === 'top' ? 0 : top === 'bottom' ? el.scrollHeight : top;
    el.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' });
    return el.scrollTop;
  }, { top, smooth });
}

/** 读取笔记流卡片区当前 scrollTop */
export async function feedScrollTop(page: Page): Promise<number> {
  return page.evaluate(() => Math.round(document.querySelector<HTMLElement>('.feed-scroll')?.scrollTop ?? -1));
}

/** 回看台（ADR-0065）：侧栏「回看台」单入口 → 页顶时间镜头条的五枚纸签之一（今日 / 本周 / 漫步 / 地图 / 统计） */
export async function openRecallLens(page: Page, tab: string): Promise<void> {
  const lens = page.getByRole('navigation', { name: RECALL_NAV_COPY.lensLabel });
  if ((await lens.count()) === 0) {
    await page
      .getByRole('navigation', { name: '主导航' })
      .getByRole('button', { name: RECALL_NAV_COPY.navHub, exact: true })
      .click();
  }
  await lens.getByRole('link', { name: tab, exact: true }).click();
}
