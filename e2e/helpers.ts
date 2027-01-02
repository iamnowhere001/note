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
  await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, {
    timeout: 20_000,
  });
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
export async function scrollFeedTo(
  page: Page,
  top: 'top' | 'bottom' | number = 'bottom',
  smooth = false,
): Promise<number> {
  return page.evaluate(
    ({ top, smooth }) => {
      const el = document.querySelector<HTMLElement>('.feed-scroll');
      if (!el) throw new Error('missing .feed-scroll');
      const y = top === 'top' ? 0 : top === 'bottom' ? el.scrollHeight : top;
      el.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' });
      return el.scrollTop;
    },
    { top, smooth },
  );
}

/** 读取笔记流卡片区当前 scrollTop */
export async function feedScrollTop(page: Page): Promise<number> {
  return page.evaluate(() => Math.round(document.querySelector<HTMLElement>('.feed-scroll')?.scrollTop ?? -1));
}

/** 用最小假 Tauri 壳模拟 macOS 客户端（store.kind === 'desktop'） */
export async function installMacDesktopMock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
    const snapshot = {
      notes: {},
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
    const invoke = (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'db_init') return Promise.resolve(snapshot);
      if (cmd === 'db_exec_batch') {
        const ops = Array.isArray(args?.ops) ? args.ops : [];
        return Promise.resolve(ops.map(() => ({ ok: true, storageFull: false, message: '', cleared: null })));
      }
      if (cmd === 'db_search' || cmd === 'db_history') return Promise.resolve([]);
      if (cmd === 'take_pending_note' || cmd === 'take_capture_prefill' || cmd === 'read_clipboard_text') {
        return Promise.resolve(null);
      }
      if (cmd === 'take_capture_items' || cmd === 'take_capture_texts' || cmd === 'get_capture_tags') {
        return Promise.resolve([]);
      }
      if (cmd === 'plugin:event|listen') return Promise.resolve(1);
      if (cmd === 'plugin:event|unlisten') return Promise.resolve();
      if (cmd === 'update_check') return Promise.resolve(null);
      return Promise.resolve(null);
    };
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke,
      transformCallback() {
        return 1;
      },
    };
  });
}
