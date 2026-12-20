import { describe, expect, it } from 'vitest';
import { SyncEngine } from './engine.ts';
import { InMemoryStore } from './store.ts';
import { fakeTransport, newId } from './test-fixtures.ts';

describe('SyncEngine：版本历史与时间胶囊字段（M6-07 / M8-02）', () => {
  it('编辑正文时把旧正文记入本机历史；只改置顶/改期不记历史；创建胶囊保留 unlockAt', async () => {
    let now = 1_800_000_000_000;
    const store = new InMemoryStore();
    const { transport } = fakeTransport({});
    const engine = new SyncEngine({ store, transport, deviceId: 'dev-01', now: () => now, newId });

    const created = engine.createNote({ content: '第一版', unlockAt: 1_900_000_000_000 });
    expect(created.unlockAt).toBe(1_900_000_000_000);
    expect(store.listHistoryEntries(created.id)).toEqual([]);

    now += 60_000;
    engine.editNote(created.id, { pinned: true });
    expect(store.listHistoryEntries(created.id)).toEqual([]);

    now += 60_000;
    engine.editNote(created.id, { content: '第二版' });
    expect(store.getNote(created.id)?.content).toBe('第二版');
    const afterFirstEdit = store.listHistoryEntries(created.id);
    expect(afterFirstEdit.map((e) => e.content)).toEqual(['第一版']);
    expect(afterFirstEdit[0]!.savedAt).toBe(now);

    now += 60_000;
    engine.editNote(created.id, { content: '第二版' });
    expect(store.listHistoryEntries(created.id).map((e) => e.content)).toEqual(['第一版']);

    now += 60_000;
    engine.editNote(created.id, { content: '第三版' });
    expect(store.listHistoryEntries(created.id).map((e) => e.content)).toEqual(['第二版', '第一版']);
  });

  it('历史保留最近 30 条', async () => {
    const store = new InMemoryStore();
    const engine = new SyncEngine({ store, transport: fakeTransport({}).transport, deviceId: 'dev-01', now: () => 1_800_000_000_000, newId });
    const created = engine.createNote({ content: 'v0' });
    for (let i = 1; i <= 35; i += 1) engine.editNote(created.id, { content: `v${i}` });
    const entries = store.listHistoryEntries(created.id);
    expect(entries).toHaveLength(30);
    expect(entries[0]!.content).toBe('v34');
    expect(entries[entries.length - 1]!.content).toBe('v5');
  });
});
