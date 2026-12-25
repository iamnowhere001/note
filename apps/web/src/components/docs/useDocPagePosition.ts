/** 文档页位置副作用（M88-02 从 DocPage 拆出）：继续阅读位置恢复/写回与标题锚点滚动高亮。 */
import { useEffect, useRef } from 'react';
import type { LocalDoc, LocalKb } from '@note/sync';
import { docsDocHash } from '../../app/router.ts';
import { readDocsLastRead, writeDocsLastRead } from '../../domain/docs/prefs.ts';
import { pickHeadingTarget } from '../../domain/docs/outline.ts';
import type { WebNoteStore } from '../../store/web-store.ts';
import type { ParsedDoc } from './parse.ts';

interface Args {
  store: WebNoteStore;
  kb: LocalKb;
  doc: LocalDoc;
  heading: string | null;
  parsed: ParsedDoc;
  editing?: boolean;
}

export function useDocPagePosition({ store, kb, doc, heading, parsed, editing = false }: Args): void {
  const editingRef = useRef(editing);
  editingRef.current = editing;
  // 继续阅读（P1-3）：打开即记最近阅读（仅 local_meta）；同一文档且内容未变时恢复阅读位置，已变或有锚点则回顶部
  const openedReadRef = useRef({ kbId: kb.id, docId: doc.id, updatedAt: doc.updatedAt });
  const scrollTopRef = useRef(0);
  useEffect(() => {
    const opened = openedReadRef.current;
    const last = readDocsLastRead(store);
    const same = last !== null && last.kbId === opened.kbId && last.docId === opened.docId && last.updatedAt === opened.updatedAt;
    const restore = same && !heading && typeof last.scrollTop === 'number' && last.scrollTop > 0 ? last.scrollTop : 0;
    scrollTopRef.current = restore;
    writeDocsLastRead(store, { ...opened, scrollTop: restore });
    const initialY = window.scrollY;
    const frame = window.requestAnimationFrame(() => {
      // 挂载后用户已抢先滚动（或页面已自行定位）时尊重用户，不再把位置拉回旧值
      if (Math.abs(window.scrollY - initialY) > 1) return;
      window.scrollTo({ top: restore });
    });
    // 卸载时新页面 DOM 已替换、滚动会被浏览器钳到新页面的最大滚动位置，所以滚动中只记在 ref；
    // 路由已离开本文档后的钳位滚动事件一律忽略，卸载时再把最后一次有效位置落盘
    const docHash = docsDocHash(opened.kbId, opened.docId);
    const onScroll = () => {
      if (editingRef.current) return;
      const h = location.hash || '#/';
      if (h !== docHash && !h.startsWith(`${docHash}/`)) return;
      scrollTopRef.current = Math.max(0, Math.round(window.scrollY));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      writeDocsLastRead(store, { ...opened, scrollTop: scrollTopRef.current });
    };
    // 只在文档打开时执行一次：编辑自动保存会更新 doc.updatedAt，不能触发重跑
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const anchorTimer = useRef<number | null>(null);
  useEffect(() => {
    if (!heading) return;
    const targetId = pickHeadingTarget(parsed.toc, heading);
    if (!targetId) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const el = document.getElementById(targetId);
      if (!el) return;
      const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
      el.classList.add('is-anchor-target');
      if (anchorTimer.current !== null) window.clearTimeout(anchorTimer.current);
      anchorTimer.current = window.setTimeout(() => el.classList.remove('is-anchor-target'), 1600);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      if (anchorTimer.current !== null) {
        window.clearTimeout(anchorTimer.current);
        anchorTimer.current = null;
      }
    };
  }, [parsed, heading, doc.id]);
}
