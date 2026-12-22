/** 本地测量：登录 / push(3) / pull(50) / 附件 PUT 的 D1 语句数与 batch 次数（非真实账号 CPU；真实 CPU 见 docs/reports/M0.md 待填表） */
import { describe, expect, it } from 'vitest';
import { sha256Hex } from './util.ts';
import { OWNER_PASSWORD, makeHarness, newNoteMutation, PNG_BYTES, push, setupOwner } from './test/harness.ts';
import type { D1Database, D1PreparedStatement } from './types.ts';

interface Counters {
  statements: number;
  batches: number;
  batchStatements: number;
}

const RAW = Symbol('raw-statement');

class CountingStatement implements D1PreparedStatement {
  readonly [RAW]: D1PreparedStatement;
  private readonly counters: Counters;

  constructor(raw: D1PreparedStatement, counters: Counters) {
    this[RAW] = raw;
    this.counters = counters;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    return new CountingStatement(this[RAW].bind(...values), this.counters);
  }

  first<T = Record<string, unknown>>(col?: string): Promise<T | null> {
    return this[RAW].first<T>(col);
  }

  all<T = Record<string, unknown>>() {
    return this[RAW].all<T>();
  }

  run() {
    return this[RAW].run();
  }
}

function countingD1(base: D1Database, counters: Counters): D1Database {
  return {
    prepare(query: string): D1PreparedStatement {
      counters.statements += 1;
      return new CountingStatement(base.prepare(query), counters);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]) {
      counters.batches += 1;
      counters.batchStatements += statements.length;
      const raws = statements.map((s) => (s as CountingStatement)[RAW]);
      return base.batch<T>(raws);
    },
  } as D1Database;
}

describe('本地 D1 用量测量（可重复，非真实账号 CPU）', () => {
  it('输出登录 / push(3) / pull(50) / 附件 PUT 的语句数与 batch 次数', async () => {
    const h = await makeHarness();
    const owner = await setupOwner(h);
    const rawDb = h.env.DB;
    const counters: Counters = { statements: 0, batches: 0, batchStatements: 0 };
    const counting = countingD1(rawDb, counters);
    h.env.DB = counting;
    const measure = async <T>(label: string, fn: () => Promise<T>): Promise<T> => {
      counters.statements = 0;
      counters.batches = 0;
      counters.batchStatements = 0;
      const result = await fn();
      console.log(`MEASURE ${label}: statements=${counters.statements} batches=${counters.batches} batchStatements=${counters.batchStatements}`);
      return result;
    };

    const loginRes = await measure('login', () =>
      h.request('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'owner@example.com',
          password: OWNER_PASSWORD,
          device: { id: 'dev-measure-01', name: 'Measure', platform: 'web' },
          channel: 'web',
        }),
      }),
    );
    expect(loginRes.status).toBe(200);

    const three = [newNoteMutation(), newNoteMutation(), newNoteMutation()];
    const pushed = await measure('push(3)', () => push(h, owner.token, owner.deviceId, three));
    expect(pushed.status).toBe(200);

    // 再补 49 张（共 52 张）让 pull(50) 有足够数据；这段不计入测量
    for (let i = 0; i < 17; i += 1) {
      const res = await push(h, owner.token, owner.deviceId, [newNoteMutation(), newNoteMutation(), newNoteMutation()]);
      expect(res.status).toBe(200);
    }

    const pullRes = await measure('pull(50)', () => h.request('/api/v1/sync/pull?after=0&limit=50', { token: owner.token }));
    expect(pullRes.status).toBe(200);
    const pullBody = (await pullRes.json()) as { changes: unknown[] };
    expect(pullBody.changes.length).toBe(50);

    const sha = await sha256Hex(PNG_BYTES);
    const attachmentId = crypto.randomUUID();
    const putRes = await measure('file PUT', () =>
      h.request(`/api/v1/files/${attachmentId}?kind=orig`, {
        method: 'PUT',
        token: owner.token,
        headers: { 'content-type': 'image/png', 'x-content-sha256': sha },
        body: PNG_BYTES,
      }),
    );
    expect(putRes.status).toBe(200);
  });
});
