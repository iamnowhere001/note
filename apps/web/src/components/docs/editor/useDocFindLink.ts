/** 文档编辑器查找替换与链接浮层状态（M88-06 从 DocEditor 拆出）：统一键盘/按钮入口并聚焦编辑器。 */
import { useCallback, useEffect, useState, type RefObject } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { SourceEditorHandle } from './SourceEditor.tsx';
import type { WysiwygHandle } from './WysiwygEditor.tsx';
import { LINK_DIALOG_MARGIN } from '../../../domain/docs/linkEdit.ts';
import type { LinkTarget } from './linkTarget.ts';

interface Args {
  mode: 'wysiwyg' | 'source';
  wyRef: RefObject<WysiwygHandle | null>;
  srcRef: RefObject<SourceEditorHandle | null>;
}

const FALLBACK_TARGET: LinkTarget = {
  text: '',
  href: '',
  readOnlyText: false,
  anchor: { left: LINK_DIALOG_MARGIN, top: 96, bottom: 96 },
};

export function useDocFindLink({ mode, wyRef, srcRef }: Args) {
  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [total, setTotal] = useState(0);
  const [index, setIndex] = useState(-1);
  const [findMsg, setFindMsg] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkTarget, setLinkTarget] = useState<LinkTarget | null>(null);

  const openFind = useCallback(
    (withReplace: boolean) => {
      if (mode === 'source') {
        srcRef.current?.openFind();
        return;
      }
      setLinkOpen(false);
      setFindMsg('');
      setReplaceOpen(withReplace);
      setFindOpen(true);
    },
    [mode, srcRef],
  );

  const closeFind = useCallback(() => {
    setFindOpen(false);
    if (mode === 'wysiwyg') wyRef.current?.focus();
    else srcRef.current?.focus();
  }, [mode, srcRef, wyRef]);

  const openLink = useCallback(() => {
    setFindOpen(false);
    setLinkTarget(mode === 'wysiwyg' ? wyRef.current?.getLinkTarget() ?? FALLBACK_TARGET : FALLBACK_TARGET);
    setLinkOpen(true);
  }, [mode, wyRef]);

  const closeLink = useCallback((refocus = true) => {
    setLinkOpen(false);
    if (refocus) wyRef.current?.focus();
  }, [wyRef]);

  const applyLink = useCallback((value: { text: string; href: string }) => {
    wyRef.current?.applyLinkEdit(value);
    closeLink();
  }, [closeLink, wyRef]);

  const onFindUpdate = useCallback((res: { total: number; index: number }) => {
    setTotal(res.total);
    setIndex(res.index);
  }, []);

  const runSearch = useCallback((q: string) => {
    setFindMsg('');
    if (q.length === 0) {
      setTotal(0);
      setIndex(-1);
      return;
    }
    const res = wyRef.current?.search(q);
    setTotal(res?.total ?? 0);
    setIndex(res?.index ?? -1);
  }, [wyRef]);

  const onQueryChange = (value: string) => {
    setQuery(value);
    runSearch(value);
  };

  const onNext = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.next(1);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query, wyRef]);

  const onPrev = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.next(-1);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query, wyRef]);

  const onReplaceOne = useCallback(() => {
    if (query.length === 0) return;
    const res = wyRef.current?.replaceCurrent(replacement);
    if (res) {
      setTotal(res.total);
      setIndex(res.index);
    }
  }, [query, replacement, wyRef]);

  const onReplaceAll = useCallback(() => {
    if (query.length === 0) return;
    const n = wyRef.current?.replaceAll(replacement) ?? 0;
    setTotal(0);
    setIndex(-1);
    setFindMsg(DOCS_COPY.docsFindReplaced(n));
  }, [query, replacement, wyRef]);

  useEffect(() => {
    if (!findOpen || mode !== 'wysiwyg') return;
    if (query.length > 0) runSearch(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findOpen, mode]);

  return {
    findOpen,
    replaceOpen,
    query,
    replacement,
    total,
    index,
    findMsg,
    linkOpen,
    linkTarget,
    openFind,
    closeFind,
    openLink,
    closeLink,
    applyLink,
    onFindUpdate,
    onQueryChange,
    onNext,
    onPrev,
    onReplaceOne,
    onReplaceAll,
    setReplacement,
    setReplaceOpen,
    setFindOpen,
  };
}
