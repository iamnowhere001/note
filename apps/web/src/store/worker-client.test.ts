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
