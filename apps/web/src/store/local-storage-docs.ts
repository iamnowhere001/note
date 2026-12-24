/** localStorage 回退的文档域存储（M66-03）：与卡片数据分开存放，不进导出/备份。 */
import type { DocHistoryEntry, DocPendingMutation, LocalDoc, LocalKb } from '@note/sync';

interface DocsStorageState {
  v: 1;
  kbs: Record<string, LocalKb>;
  docs: Record<string, LocalDoc>;
  docPending: Record<string, DocPendingMutation>;
  localMeta: Record<string, string>;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function emptyDocs(): DocsStorageState {
  return { v: 1, kbs: {}, docs: {}, docPending: {}, localMeta: {} };
}

export class LocalDocsStore {
  private state: DocsStorageState;
  private history: Record<string, DocHistoryEntry[]> = {};
  private historySeq = 1;
  private rev = 0;
  private readonly docsKey: string;
  private readonly historyKey: string;
  private readonly storage: StorageLike | null;

  constructor(namespace: string, storage: StorageLike | null) {
    this.docsKey = `${namespace}.docs`;
    this.historyKey = `${namespace}.docsHistory`;
    this.storage = storage;
    this.state = this.load();
    this.history = this.loadHistory();
  }

  private load(): DocsStorageState {
    try {
      const raw = this.storage?.getItem(this.docsKey);
      if (!raw) return emptyDocs();
      const parsed = JSON.parse(raw) as Partial<DocsStorageState>;
      if (parsed.v !== 1) return emptyDocs();
      return {
        v: 1,
        kbs: parsed.kbs ?? {},
        docs: parsed.docs ?? {},
        docPending: parsed.docPending ?? {},
        localMeta: parsed.localMeta ?? {},
      };
    } catch {
      return emptyDocs();
    }
  }

  private loadHistory(): Record<string, DocHistoryEntry[]> {
    try {
      const raw = this.storage?.getItem(this.historyKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, DocHistoryEntry[]>;
      if (!parsed || typeof parsed !== 'object') return {};
      let maxId = 0;
      for (const list of Object.values(parsed)) {
        if (!Array.isArray(list)) continue;
        for (const e of list) if (typeof e.id === 'number' && e.id > maxId) maxId = e.id;
      }
      this.historySeq = maxId + 1;
      return parsed;
    } catch {
      return {};
    }
  }

  private save(): void {
    this.storage?.setItem(this.docsKey, JSON.stringify(this.state));
  }

  private saveHistory(): void {
    try {
      this.storage?.setItem(this.historyKey, JSON.stringify(this.history));
    } catch {
      // 历史是辅助数据，配额不足时不阻塞正文保存
    }
  }

  revision(): number {
    return this.rev;
  }

  getKb(id: string): LocalKb | null {
    const kb = this.state.kbs[id];
    return kb ? structuredClone(kb) : null;
  }

  listKbs(): LocalKb[] {
    return Object.values(this.state.kbs).map((x) => structuredClone(x));
  }

  putKb(kb: LocalKb): void {
    this.state.kbs[kb.id] = structuredClone(kb);
    this.rev += 1;
    this.save();
  }

  deleteKb(id: string): void {
    delete this.state.kbs[id];
    this.rev += 1;
    this.save();
  }

  listDirtyKbs(): LocalKb[] {
    return Object.values(this.state.kbs)
      .filter((k) => k.dirty)
      .sort((a, b) => a.localEditSeq - b.localEditSeq || a.updatedAt - b.updatedAt)
      .map((x) => structuredClone(x));
  }

  getDoc(id: string): LocalDoc | null {
    const doc = this.state.docs[id];
    return doc ? structuredClone(doc) : null;
  }

  listDocs(): LocalDoc[] {
    return Object.values(this.state.docs).map((x) => structuredClone(x));
  }

  putDoc(doc: LocalDoc): void {
    this.state.docs[doc.id] = structuredClone(doc);
    this.rev += 1;
    this.save();
  }

  deleteDoc(id: string): void {
    delete this.state.docs[id];
    delete this.history[id];
    this.rev += 1;
    this.save();
    this.saveHistory();
  }

  listDirtyDocs(): LocalDoc[] {
    return Object.values(this.state.docs)
      .filter((d) => d.dirty)
      .sort((a, b) => a.localEditSeq - b.localEditSeq || a.updatedAt - b.updatedAt)
      .map((x) => structuredClone(x));
  }

  getDocPending(entityId: string): DocPendingMutation | null {
    const pending = this.state.docPending[entityId];
    return pending ? structuredClone(pending) : null;
  }

  putDocPending(pending: DocPendingMutation): void {
    this.state.docPending[pending.entityId] = structuredClone(pending);
    this.save();
  }

  deleteDocPending(entityId: string): void {
    delete this.state.docPending[entityId];
    this.save();
  }

  listDocPending(): DocPendingMutation[] {
    return Object.values(this.state.docPending).map((x) => structuredClone(x));
  }

  getLocalMeta(key: string): string | null {
    return this.state.localMeta[key] ?? null;
  }

  putLocalMeta(key: string, value: string): void {
    this.state.localMeta[key] = value;
    this.save();
  }

  recordDocHistory(docId: string, title: string, content: string, savedAt: number, opts?: { forceNew?: boolean }): void {
    const list = this.history[docId] ?? [];
    const latest = list[0];
    if (latest && latest.content === content && latest.title === title) return;
    if (latest && opts?.forceNew !== true && savedAt - latest.savedAt >= 0 && savedAt - latest.savedAt < 60_000) {
      this.history[docId] = [{ ...latest, title, content, savedAt }, ...list.slice(1)];
    } else {
      this.history[docId] = [{ id: this.historySeq, docId, title, content, savedAt, name: null }, ...list].slice(0, 30);
      this.historySeq += 1;
    }
    this.saveHistory();
  }

  listDocHistory(docId: string): DocHistoryEntry[] {
    return (this.history[docId] ?? []).map((e) => ({ ...e }));
  }

  fetchDocHistory(docId: string): Promise<DocHistoryEntry[]> {
    return Promise.resolve(this.listDocHistory(docId));
  }

  renameDocHistory(id: number, name: string | null): void {
    for (const list of Object.values(this.history)) {
      for (const e of list) if (e.id === id) e.name = name;
    }
    this.saveHistory();
  }

  deleteDocHistory(id: number): void {
    for (const [docId, list] of Object.entries(this.history)) {
      this.history[docId] = list.filter((e) => e.id !== id);
    }
    this.saveHistory();
  }

  reset(): void {
    this.state = emptyDocs();
    this.history = {};
    this.rev += 1;
    this.save();
    this.saveHistory();
  }
}
