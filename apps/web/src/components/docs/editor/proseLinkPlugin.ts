/** 编辑态引用与内链装饰（M88-04）：按 link mark 的 note:/doc: scheme 加胶囊/内链样式与缺失弱态，源文本不改；⌘/Ctrl+点击跳转。 */
import type { LocalNote } from '@note/sync';
import { Plugin, PluginKey, type EditorState } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import type { Mark, Node as ProseNode } from '@milkdown/kit/prose/model';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { classifyLink } from '../../../domain/docs/markdown.ts';

export interface LinkContext {
  getNote(id: string): LocalNote | null;
  noteState(id: string): 'ok' | 'missing';
  resolveDocHref(id: string, slug: string | null): string | null;
  resolveDocTitle(id: string): string | null;
  onOpenNote?: (id: string) => void;
  onOpenDoc?: (id: string, slug: string | null) => void;
  embedRefresh: Set<() => void>;
}

function linkMarkAt(doc: ProseNode, pos: number): Mark | null {
  const candidates = [pos, Math.max(0, pos - 1), Math.min(doc.content.size, pos + 1)];
  for (const p of candidates) {
    const $p = doc.resolve(p);
    const marks = [...$p.marks(), ...($p.nodeAfter?.marks ?? []), ...($p.nodeBefore?.marks ?? [])];
    const mark = marks.find((m) => m.type.name === 'link');
    if (mark) return mark;
  }
  return null;
}

function buildDecorations(state: EditorState, ctx: LinkContext): DecorationSet {
  const decos: Decoration[] = [];
  let lastMissingEnd = -1;
  let lastMissingHref = '';
  state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    const mark = node.marks.find((m) => m.type.name === 'link');
    if (!mark) return;
    const href = String(mark.attrs.href ?? '');
    const info = classifyLink(href);
    const from = pos;
    const to = pos + node.nodeSize;
    if (info.kind === 'note') {
      const missing = ctx.noteState(info.href) === 'missing';
      decos.push(
        Decoration.inline(from, to, {
          class: `docs-note-ref${missing ? ' is-missing' : ''}`,
          ...(missing ? { title: DOCS_COPY.noteRefDeleted } : {}),
        }),
      );
      if (missing) {
        if (!(lastMissingEnd === from && lastMissingHref === href)) {
          decos.push(
            Decoration.widget(
              to,
              () => {
                const hint = document.createElement('span');
                hint.className = 'docs-note-ref-hint';
                hint.textContent = `（${DOCS_COPY.noteRefDeleted}）`;
                return hint;
              },
              { side: 1 },
            ),
          );
        }
        lastMissingEnd = to;
        lastMissingHref = href;
      }
      return;
    }
    if (info.kind === 'doc') {
      const broken = ctx.resolveDocHref(info.href, info.slug) === null;
      const title = broken ? DOCS_COPY.docLinkBroken : ctx.resolveDocTitle(info.href) ?? undefined;
      decos.push(
        Decoration.inline(from, to, {
          class: `docs-doc-link${broken ? ' is-broken' : ''}`,
          ...(title ? { title } : {}),
        }),
      );
    }
  });
  return DecorationSet.create(state.doc, decos);
}

export function createProseLinkPlugin(ctx: LinkContext): Plugin {
  return new Plugin({
    key: new PluginKey('docsLinks'),
    props: {
      decorations(state) {
        return buildDecorations(state, ctx);
      },
      handleClick(view, pos, event) {
        if (!event.metaKey && !event.ctrlKey) return false;
        const mark = linkMarkAt(view.state.doc, pos);
        if (!mark) return false;
        const info = classifyLink(String(mark.attrs.href ?? ''));
        if (info.kind === 'doc') {
          if (ctx.resolveDocHref(info.href, info.slug) === null) return false;
          if (!ctx.onOpenDoc) return false;
          ctx.onOpenDoc(info.href, info.slug);
          return true;
        }
        if (info.kind === 'note') {
          if (ctx.noteState(info.href) !== 'ok' || !ctx.onOpenNote) return false;
          ctx.onOpenNote(info.href);
          return true;
        }
        return false;
      },
    },
  });
}
