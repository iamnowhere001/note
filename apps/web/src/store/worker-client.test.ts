import { describe, expect, it } from 'vitest';
import type { WorkerRequest, WorkerResponse } from './sqlite-protocol.ts';
import { SqliteWorkerClient, type SqliteWorkerPort } from './worker-client.ts';

function fakePort(): { port: SqliteWorkerPort; posted: WorkerRequest[]; terminated: () => boolean } {
  let terminated = false;
  const posted: WorkerRequest[] = [];
  const port: SqliteWorkerPort = {
    onmessage: null,
    onerror: null,
    postMessage(message) {
      posted.push(message);
    },
    terminate() {
      terminated = true;
    },
  };
  return { port, posted, terminated: () => terminated };
}

function respond(port: SqliteWorkerPort, response: WorkerResponse): void {
  port.onmessage?.({ data: response } as MessageEvent<WorkerResponse>);
}

describe('SqliteWorkerClient 生命周期', () => {
  it('关闭时拒绝所有在途请求，调用方不会永久等待', async () => {
    const { port, terminated } = fakePort();
    const client = new SqliteWorkerClient(port);
    const pending = client.init(4, null);

    client.close();

    await expect(pending).rejects.toThrow('本地库已关闭');
    expect(terminated()).toBe(true);
  });

  it('关闭后不再向 Worker 发送新请求', async () => {
    const { port, posted } = fakePort();
    const client = new SqliteWorkerClient(port);
    client.close();

    await expect(client.search('卡片')).rejects.toThrow('本地库已关闭');
    expect(posted.filter((req) => req.type !== 'close')).toHaveLength(0);
  });

  it('Worker 异常时拒绝在途请求', async () => {
    const { port } = fakePort();
    const client = new SqliteWorkerClient(port);
    const pending = client.search('卡片');

    port.onerror?.({} as ErrorEvent);

    await expect(pending).rejects.toThrow('本地库 Worker 异常');
  });

  it('响应按请求 id 结算，写操作成功不触发存储不足通知', async () => {
    const { port, posted } = fakePort();
    const client = new SqliteWorkerClient(port);
    const storageEvents: boolean[] = [];
    client.onStorageEvent = (full) => storageEvents.push(full);
    const pending = client.search('卡片');
    const req = posted[0];
    expect(req?.type).toBe('search');

    respond(port, { id: req?.id ?? 0, type: 'search', ok: true, hits: [] } as WorkerResponse);

    await expect(pending).resolves.toEqual([]);
    expect(storageEvents).toEqual([]);
  });
});

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

describe('SqliteWorkerClient 写入合批', () => {
  it('同一事件循环内多条写入合并成一次 batch 请求并保持顺序', async () => {
    const { port, posted } = fakePort();
    const client = new SqliteWorkerClient(port);
    const events: boolean[] = [];
    client.onStorageEvent = (full) => events.push(full);

    client.sendOp({ type: 'deleteNote', id: 'a' });
    client.sendOp({ type: 'deleteNote', id: 'b' });
    client.sendOp({ type: 'deleteNote', id: 'c' });
    expect(posted).toHaveLength(0);

    await flushMicrotasks();
    expect(posted).toHaveLength(1);
    const req = posted[0];
    expect(req?.type).toBe('batch');
    if (req?.type === 'batch') expect(req.ops.map((op) => (op.type === 'deleteNote' ? op.id : op.type))).toEqual(['a', 'b', 'c']);

    respond(port, { id: req?.id ?? 0, ok: true, results: [{ ok: true }, { ok: true }, { ok: true }] });
    await flushMicrotasks();
    expect(events.every((full) => full === false)).toBe(true);
  });

  it('未冲刷的写入会先于随后的搜索发出，不会越过写入读旧数据', async () => {
    const { port, posted } = fakePort();
    const client = new SqliteWorkerClient(port);
    client.sendOp({ type: 'deleteNote', id: 'a' });
    const pending = client.search('卡片');
    expect(posted.map((req) => req.type)).toEqual(['batch', 'search']);
    const searchReq = posted[1];
    respond(port, { id: searchReq?.id ?? 0, ok: true, hits: [] });
    await expect(pending).resolves.toEqual([]);
  });

  it('批量结果逐条上报存储不足与恢复，整批失败也通知订阅者', async () => {
    const { port, posted } = fakePort();
    const client = new SqliteWorkerClient(port);
    const events: boolean[] = [];
    client.onStorageEvent = (full) => events.push(full);

    client.sendOp({ type: 'deleteNote', id: 'a' });
    client.sendOp({ type: 'deleteNote', id: 'b' });
    client.sendOp({ type: 'deleteNote', id: 'c' });
    await flushMicrotasks();
    const first = posted[0];
    respond(port, {
      id: first?.id ?? 0,
      ok: true,
      results: [
        { ok: true },
        { ok: false, storageFull: true, message: 'full' },
        { ok: true },
      ],
    });
    await flushMicrotasks();
    expect(events).toEqual([false, true, false]);

    client.sendOp({ type: 'deleteNote', id: 'd' });
    await flushMicrotasks();
    const second = posted[1];
    respond(port, { id: second?.id ?? 0, ok: false, storageFull: true, message: 'full' });
    await flushMicrotasks();
    expect(events).toEqual([false, true, false, true]);
  });

  it('关闭前先送出同 tick 尚未冲刷的写入，再发 close', async () => {
    const { port, posted, terminated } = fakePort();
    const client = new SqliteWorkerClient(port);
    client.sendOp({ type: 'deleteNote', id: 'a' });
    client.close();
    expect(posted.map((req) => req.type)).toEqual(['batch', 'close']);
    expect(terminated()).toBe(true);

    const { port: port2, posted: posted2 } = fakePort();
    const client2 = new SqliteWorkerClient(port2);
    client2.close();
    client2.sendOp({ type: 'deleteNote', id: 'b' });
    await flushMicrotasks();
    expect(posted2.map((req) => req.type)).toEqual(['close']);
  });
});
