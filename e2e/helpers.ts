import type { Page } from '@playwright/test';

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