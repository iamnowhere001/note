/** 所见即所得查找会话（M68-02 / M88-01）：维护命中与当前项；正文变化后重算，避免替换使用过期偏移。 */
import type { Editor } from '@milkdown/kit/core';
import { editorViewCtx } from '@milkdown/kit/core';
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { TextSelection } from '@milkdown/kit/prose/state';
import type { FindOptions } from '../../../domain/docs/findReplace.ts';
import { collectHits, selectHit, type Hit } from './proseSearch.ts';

export interface FindResult {
  total: number;
  index: number;
}

export class ProseFindSession {
  private hits: Hit[] = [];
  private index = -1;
  private query = '';
  private opts?: FindOptions;

  search(editor: Editor | null, query: string, opts?: FindOptions): FindResult {
    this.query = query;
    this.opts = opts;
    if (!editor) {
      this.hits = [];
      this.index = -1;
      return { total: 0, index: -1 };
    }
    const view = editor.action((ctx) => ctx.get(editorViewCtx));
    this.hits = collectHits(view.state.doc, query, opts);
    this.index = this.hits.length > 0 ? 0 : -1;
    selectHit(editor, this.hits[0]);
    return { total: this.hits.length, index: this.index };
  }

  next(editor: Editor | null, direction: 1 | -1): FindResult {
    const total = this.hits.length;
    if (total === 0) return { total: 0, index: -1 };
    this.index = (this.index + direction + total) % total;
    selectHit(editor, this.hits[this.index]);
    return { total, index: this.index };
  }

  replaceCurrent(editor: Editor | null, replacement: string): FindResult {
    if (!editor || this.query.length === 0) return { total: 0, index: -1 };
    const view = editor.action((ctx) => ctx.get(editorViewCtx));
    const hit = this.hits[this.index];
    if (hit) {
      const tr = view.state.tr;
      if (replacement.length === 0) tr.delete(hit.from, hit.to);
      else tr.replaceWith(hit.from, hit.to, view.state.schema.text(replacement));
      view.dispatch(tr);
    }
    const total = (this.hits = collectHits(view.state.doc, this.query, this.opts)).length;
    this.index = total > 0 ? Math.min(this.index, total - 1) : -1;
    selectHit(editor, this.hits[Math.max(this.index, 0)]);
    return { total, index: this.index };
  }

  replaceAll(editor: Editor | null, replacement: string): number {
    if (!editor || this.query.length === 0) return 0;
    const view = editor.action((ctx) => ctx.get(editorViewCtx));
    const hits = collectHits(view.state.doc, this.query, this.opts);
    if (hits.length === 0) return 0;
    const tr = view.state.tr;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i]!;
      if (replacement.length === 0) tr.delete(h.from, h.to);
      else tr.replaceWith(h.from, h.to, view.state.schema.text(replacement));
    }
    view.dispatch(tr);
    const endPos = Math.min(hits[0]?.from ?? view.state.selection.from, view.state.doc.content.size);
    view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(endPos), 1)));
    this.hits = [];
    this.index = -1;
    return hits.length;
  }

  /** 查找开启时正文变化：按新文档重算命中并夹取当前项；未设置查询返回 null */
  onDocChanged(doc: ProseNode): FindResult | null {
    if (this.query.length === 0) return null;
    this.hits = collectHits(doc, this.query, this.opts);
    const total = this.hits.length;
    this.index = total === 0 ? -1 : Math.min(Math.max(this.index, 0), total - 1);
    return { total, index: this.index };
  }
}