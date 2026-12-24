/**
 * 文档域出站辅助（M66-02 / ADR-0050 §6.4）：
 * 重量口径 = 标题 + 正文 UTF-16 码元；单批预算 DOC_LIMITS.pushTextWeight；超过一半预算视为大文档单独成批。
 */
import { DOC_LIMITS } from '@note/core';
import { applyDocResult, applyKbResult } from './apply-docs.ts';
import type { ApplyContext, PushOutcome } from './apply.ts';
import { ensureDocPending, ensureKbPending, toDocMutation, type DocPendingMutation, type DocsStore, type LocalDoc, type LocalKb } from './docs-store.ts';

export interface DocOutboxItem {
  mutation: import('@note/core').MutationInput;
  apply(ctx: ApplyContext, r: import('@note/core').PushResult): PushOutcome;
}

export function docWeight(doc: Pick<LocalDoc, 'title' | 'content'>): number {
  return doc.title.length + doc.content.length;
}

/** 大文档：重量超过单批预算一半，不与其它文档/卡片/设置拼批 */
export function isLargeDoc(doc: Pick<LocalDoc, 'title' | 'content'>): boolean {
  return docWeight(doc) > DOC_LIMITS.pushTextWeight / 2;
}

export function docPendingItem(p: DocPendingMutation): DocOutboxItem {
  return {
    mutation: toDocMutation(p),
    apply: (ctx, r) => (p.entityType === 'kb' ? applyKbResult(ctx, p, r) : applyDocResult(ctx, p, r)),
  };
}

export function dirtyKbItem(docs: DocsStore, kb: LocalKb, now: number, newId: () => string): DocOutboxItem {
  return docPendingItem(ensureKbPending(docs, kb, now, newId));
}

export function dirtyDocItem(docs: DocsStore, doc: LocalDoc, now: number, newId: () => string): DocOutboxItem {
  return docPendingItem(ensureDocPending(docs, doc, now, newId));
}
