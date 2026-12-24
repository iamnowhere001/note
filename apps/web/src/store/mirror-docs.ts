/**
 * 文档域懒挂载：首次进入知识库/文档功能时再装载，避免文档数据层进入首屏包。
 * 依赖 mirror-store 提供的 mem / transport / docSnapshot / emit 公开面。
 */
import { cloneDoc, cloneDocPending, cloneKb } from '@note/sync';
import type { DocHistoryEntry, DocPendingMutation, LocalDoc, LocalKb } from '@note/sync';
import type { MirrorNoteStore } from './mirror-store.ts';

export function attachMirrorDocs(store: MirrorNoteStore): void {
  const { mem, docSnapshot } = store;
  let docRev = 0;
  const recent = new Map<string, DocHistoryEntry[]>();
  const bump = (): void => {
    docRev += 1;
  };
  for (const kb of Object.values(docSnapshot.kbs ?? {})) mem.kbs.set(kb.id, cloneKb(kb));
  for (const doc of Object.values(docSnapshot.docs ?? {})) mem.docs.set(doc.id, cloneDoc(doc));
  for (const p of Object.values(docSnapshot.docPending ?? {})) mem.docPending.set(p.entityId, cloneDocPending(p));
  for (const [k, v] of Object.entries(docSnapshot.localMeta ?? {})) mem.localMeta.set(k, v);
  store.clearDocs = () => {
    bump();
    mem.resetDocsData();
    recent.clear();
  };
  const api = {
    docRevision: (): number => docRev,
    getKb: (id: string): LocalKb | null => mem.getKb(id),
    listKbs: (): LocalKb[] => mem.listKbs(),
    putKb: (kb: LocalKb): void => {
      bump();
      mem.putKb(kb);
      store.emit({ type: 'putKb', kb });
    },
    deleteKb: (id: string): void => {
      bump();
      mem.deleteKb(id);
      store.emit({ type: 'deleteKb', id });
    },
    listDirtyKbs: (): LocalKb[] => mem.listDirtyKbs(),
    getDoc: (id: string): LocalDoc | null => mem.getDoc(id),
    listDocs: (): LocalDoc[] => mem.listDocs(),
    putDoc: (doc: LocalDoc): void => {
      bump();
      mem.putDoc(doc);
      store.emit({ type: 'putDoc', doc });
    },
    deleteDoc: (id: string): void => {
      bump();
      mem.deleteDoc(id);
      recent.delete(id);
      store.emit({ type: 'deleteDoc', id });
    },
    listDirtyDocs: (): LocalDoc[] => mem.listDirtyDocs(),
    getDocPending: (id: string): DocPendingMutation | null => mem.getDocPending(id),
    putDocPending: (p: DocPendingMutation): void => {
      mem.putDocPending(p);
      store.emit({ type: 'putDocPending', pending: p });
    },
    deleteDocPending: (id: string): void => {
      mem.deleteDocPending(id);
      store.emit({ type: 'deleteDocPending', entityId: id });
    },
    listDocPending: (): DocPendingMutation[] => mem.listDocPending(),
    getLocalMeta: (key: string): string | null => mem.getLocalMeta(key),
    putLocalMeta: (key: string, value: string): void => {
      mem.putLocalMeta(key, value);
      store.emit({ type: 'putLocalMeta', key, value });
    },
    recordDocHistory: (docId: string, title: string, content: string, savedAt: number, opts?: { forceNew?: boolean }): void => {
      const prev = recent.get(docId) ?? [];
      const latest = prev[0];
      if (latest?.content === content && latest.title === title) return;
      let next: DocHistoryEntry[];
      if (latest && opts?.forceNew !== true && savedAt - latest.savedAt >= 0 && savedAt - latest.savedAt < 60_000) {
        next = [{ ...latest, title, content, savedAt }, ...prev.slice(1)];
      } else {
        const id = latest ? Math.min(0, ...prev.map((e) => e.id)) - 1 : -1;
        next = [{ id, docId, title, content, savedAt, name: null }, ...prev];
      }
      recent.set(docId, next.slice(0, 30));
      store.emit({ type: 'putDocHistory', docId, title, content, savedAt, ...(opts?.forceNew === true ? { forceNew: true } : {}) });
    },
    listDocHistory: (docId: string): DocHistoryEntry[] =>
      (recent.get(docId) ?? []).map((e) => ({ ...e })),
    fetchDocHistory: async (docId: string): Promise<DocHistoryEntry[]> => {
      const cached = recent.get(docId) ?? [];
      const persisted = store.transport?.docHistory ? await store.transport.docHistory(docId) : [];
      const merged: DocHistoryEntry[] = [...persisted];
      for (const e of cached) {
        if (!merged.some((p) => p.savedAt === e.savedAt && p.content === e.content)) merged.push(e);
      }
      merged.sort((a, b) => b.savedAt - a.savedAt || b.id - a.id);
      const trimmed = merged.slice(0, 30);
      recent.set(docId, trimmed);
      return trimmed.map((e) => ({ ...e }));
    },
    renameDocHistory: (id: number, name: string | null): void => {
      for (const list of recent.values()) for (const e of list) if (e.id === id) e.name = name;
      if (id > 0) store.emit({ type: 'renameDocHistory', id, name });
    },
    deleteDocHistory: (id: number): void => {
      for (const [docId, list] of recent) recent.set(docId, list.filter((e) => e.id !== id));
      if (id > 0) store.emit({ type: 'deleteDocHistory', id });
    },
    resetDocsData: (): void => {
      store.clearDocs?.();
      store.emit({ type: 'resetDocsData' });
    },
  };
  Object.assign(store, api);
}
