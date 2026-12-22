import { createApp } from '../app.ts';
import { uuidv7 } from '@note/core';
import type { Env } from '../types.ts';
import { FakeR2 } from './fake-r2.ts';
import { freshDb, type NodeD1 } from './node-d1.ts';

export interface Harness {
  env: Env;
  db: NodeD1;
  r2: FakeR2;
  app: ReturnType<typeof createApp>;
  readonly now: number;
  setNow(t: number): void;
  advance(ms: number): void;
  request(path: string, init?: RequestInit & { token?: string; raw?: boolean }): Promise<Response>;
}

export async function makeHarness(options: { files?: boolean } = {}): Promise<Harness> {
  const db = freshDb();
  const r2 = new FakeR2();
  let now = 1_766_100_000_000;
  const env: Env = {
    DB: db,
    ...(options.files === false ? {} : { FILES: r2 }),
    SETUP_TOKEN: 'setup-secret-token',
    now: () => now,
  };
  const app = createApp();
  const h: Harness = {
    env,
    db,
    r2,
    app,
    get now() {
      return now;
    },
    setNow(t) {
      now = t;
    },
    advance(ms) {
      now += ms;
    },
    async request(path, init = {}) {
      const headers = new Headers(init.headers);
      headers.set('x-note-protocol', '3');
      const method = (init.method ?? 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && !headers.has('origin')) {
        headers.set('origin', 'https://note.test');
      }
      if (init.token) headers.set('authorization', `Bearer ${init.token}`);
      if (init.body && typeof init.body === 'string' && !headers.has('content-type')) {
        headers.set('content-type', 'application/json');
      }
      const req = new Request(`https://note.test${path}`, { ...init, headers });
      return app.fetch(req, env);
    },
  };
  return h;
}

export const OWNER_PASSWORD = 'correct horse battery staple';
export const OWNER_PASSWORD_2 = 'another long passphrase 42';

export async function setupOwner(h: Harness, deviceId = 'dev-desktop-01', password = OWNER_PASSWORD): Promise<{ token: string; deviceId: string }> {
  const res = await h.request('/api/v1/auth/setup', {
    method: 'POST',
    body: JSON.stringify({
      setupToken: 'setup-secret-token',
      email: 'Owner@Example.com',
      password,
      device: { id: deviceId, name: 'Mac', platform: 'macos' },
      channel: 'desktop',
    }),
  });
  const body = (await res.json()) as { token: string; deviceId: string };
  return body;
}

export async function login(h: Harness, deviceId: string, password = OWNER_PASSWORD): Promise<{ token: string; deviceId: string }> {
  const res = await h.request('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'owner@example.com',
      password,
      device: { id: deviceId, name: `Device ${deviceId}`, platform: 'web' },
      channel: 'desktop',
    }),
  });
  return (await res.json()) as { token: string; deviceId: string };
}

export function notePayload(over: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    content: '第一张卡片 #灵感',
    createdAt: 1_766_000_000_000,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    ...over,
  };
}

export async function push(
  h: Harness,
  token: string,
  deviceId: string,
  mutations: Array<Record<string, unknown>>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await h.request('/api/v1/sync/push', {
    method: 'POST',
    token,
    body: JSON.stringify({ deviceId, mutations }),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

export function newNoteMutation(over: Partial<Record<string, unknown>> = {}, payload: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    mutationId: uuidv7(),
    type: 'note.put',
    noteId: uuidv7(),
    baseRev: 0,
    editSeq: 1,
    payload: notePayload(payload),
    clientAt: 1_766_100_000_000,
    ...over,
  };
}

export const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
  0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);
