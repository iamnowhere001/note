/**
 * MemoCard 的交互状态机：编辑进入/退出与滚动锚定、展开折叠溢出测量、菜单/批注/复制/彻底删除确认
 * 的状态与副作用集中在这里，让 MemoCard.tsx 只负责拼装 DOM。
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { useBackHandler } from '../../app/useBackHandler.ts';
import { runtimePlatform } from '../../app/runtime.ts';
import { BACK_PRIORITY } from '../../app/backStack.ts';
import { copyText as copyToClipboard } from '../../app/clipboard.ts';
import type { AnnotationInput } from '../../domain/ai/annotation.ts';
import { openRelatedDialog } from '../../domain/notes/relatedOpen.ts';
import { openTagSuggest } from '../../domain/tags/tagSuggestOpen.ts';
import { useLlmTaskReady } from '../../hooks/useLlm.ts';
import { trashStatus } from '../../domain/notes/trash.ts';
import { splitCardTags, type NoteView } from '../../domain/notes/view.ts';
import type { CopiedKind } from './MemoMenu.tsx';
import { observeNearViewport } from './nearViewport.ts';

interface Params {
  note: NoteView;
  now: number;
  readOnly: boolean;
  selecting: boolean;
  defaultExpanded: boolean;
  onEdit: (id: string, content: string, attachmentIds?: string[]) => void;
  onOpenRelated?: () => void;
  trashMode: boolean;
}

export function useMemoCardController({
  note,
  now,
  readOnly,
  selecting,
  defaultExpanded,
  onEdit,
  onOpenRelated,
  trashMode,
}: Params) {
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [menuOpen, setMenuOpen] = useState(false);
  const [annotOpen, setAnnotOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const tagSuggestOn = useLlmTaskReady('tag.suggest');
  const [copied, setCopied] = useState<CopiedKind>(null);
  // 正文超过 5 行才显示「展开」：折叠态按实际渲染测量是否溢出（不靠字数估算，换行/窄屏/字号都准）
  const [overflows, setOverflows] = useState(false);
  const bodyClampRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const itemRef = useRef<HTMLLIElement>(null);
  const copyTimer = useRef<number | null>(null);
  // 进入/退出编辑时记录笔记在视口里的位置，避免聚焦或高度变化把笔记滚出原来的位置
  const enterAnchor = useRef<number | null>(null);
  const exitAnchor = useRef<number | null>(null);
  const restoreFocusOnExit = useRef(false);

  const keepPosition = useCallback((top: number | null) => {
    const li = itemRef.current;
    if (top === null || !li) return;
    const delta = li.getBoundingClientRect().top - top;
    if (Math.abs(delta) > 1) window.scrollBy(0, delta);
  }, []);

  useLayoutEffect(() => {
    if (editing) {
      const anchor = enterAnchor.current;
      enterAnchor.current = null;
      keepPosition(anchor);
      // 编辑器自动增高/浏览器滚动锚定可能带来二次位移，下一帧再校准一次
      if (anchor !== null) window.requestAnimationFrame(() => keepPosition(anchor));
    } else if (restoreFocusOnExit.current) {
      restoreFocusOnExit.current = false;
      const anchor = exitAnchor.current;
      exitAnchor.current = null;
      keepPosition(anchor);
      const focusBack = () => moreRef.current?.focus({ preventScroll: true });
      if (anchor !== null) {
        window.requestAnimationFrame(() => {
          keepPosition(anchor);
          focusBack();
        });
      } else {
        focusBack();
      }
    }
  }, [editing, keepPosition]);

  useEffect(() => {
    // 破坏性确认默认把焦点放在「取消」，避免连按回车误删
    if (confirmDelete) confirmCancelRef.current?.focus({ preventScroll: true });
  }, [confirmDelete]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [menuOpen]);

  // 正文改了（保存编辑/同步更新）：批注按正文哈希失效，收起旧的展开态
  useEffect(() => {
    setAnnotOpen(false);
  }, [note.content]);

  // 弹窗滚动容器里笔记菜单可能被裁切：打开后立刻把菜单滚进可视区（配合 related.css 的展开留白）
  useLayoutEffect(() => {
    if (!menuOpen) return;
    const wrap = wrapRef.current;
    const host = wrap?.closest<HTMLElement>('.related-pane-scroll');
    if (!wrap || !host) return;
    const menu = wrap.querySelector<HTMLElement>('[role="menu"]');
    if (!menu) return;
    const hostRect = host.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    if (menuRect.bottom > hostRect.bottom - 8) host.scrollTop += menuRect.bottom - (hostRect.bottom - 8);
  }, [menuOpen]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const focusMenuButton = useCallback(() => {
    window.requestAnimationFrame(() => moreRef.current?.focus({ preventScroll: true }));
  }, []);

  const startEdit = () => {
    if (readOnly) return;
    enterAnchor.current = itemRef.current?.getBoundingClientRect().top ?? null;
    setMenuOpen(false);
    setAnnotOpen(false);
    setCopied(null);
    setEditing(true);
  };
  const leaveEdit = () => {
    exitAnchor.current = itemRef.current?.getBoundingClientRect().top ?? null;
    restoreFocusOnExit.current = true;
    setEditing(false);
  };
  const saveEdit = (content: string, attachmentIds: string[]) => {
    const idsChanged =
      attachmentIds.length !== note.attachmentIds.length || attachmentIds.some((id, i) => id !== note.attachmentIds[i]);
    if (content.length > 0 && (content !== note.content || idsChanged)) onEdit(note.id, content, attachmentIds);
    leaveEdit();
  };
  const cancelEdit = () => leaveEdit();
  // Android 返回键：编辑态先退出编辑（保留原文，不保存）
  useBackHandler(`edit:${note.id}`, BACK_PRIORITY.edit, editing && !readOnly, cancelEdit);

  // 双击整张笔记任意非交互区域进入编辑（按钮/标签/菜单/输入控件除外）
  const handleDoubleClick = (e: ReactMouseEvent<HTMLLIElement>) => {
    if (editing || readOnly || selecting) return;
    const target = e.target instanceof Element ? e.target : null;
    if (
      target?.closest(
        'button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="option"], .annot',
      )
    )
      return;
    startEdit();
  };

  const { body, tags } = useMemo(() => {
    const split = splitCardTags(note.content);
    return { body: split.body, tags: split.tags };
  }, [note.content]);

  // 联想入口：默认打开全局「相关笔记」弹窗；弹窗右栏传入 onOpenRelated 时改为切换当前笔记
  const handleRelated = () => {
    setMenuOpen(false);
    setCopied(null);
    if (onOpenRelated) onOpenRelated();
    else openRelatedDialog(note.id);
  };

  // 从「…」菜单打开笔记批注：关闭菜单、在笔记底部展开（同一缓存跨入口共享）
  const openAnnot = () => {
    setMenuOpen(false);
    setCopied(null);
    setAnnotOpen(true);
  };

  // 从「…」菜单打开标签建议：入口只在功能就绪且正文非空时出现（开关关完全不渲染）
  const openSuggestTags =
    tagSuggestOn && body.trim().length > 0
      ? () => {
          setMenuOpen(false);
          setCopied(null);
          openTagSuggest(note.id);
        }
      : undefined;

  const annotInput = useMemo<AnnotationInput>(
    () => ({
      noteId: note.id,
      content: note.content,
      ageDays: Math.max(0, Math.floor((now - note.createdAt) / 86_400_000)),
    }),
    [note.id, note.content, note.createdAt, now],
  );

  const trash = trashMode ? trashStatus(note.deletedAt, now) : null;
  const collapsed = !editing && !expanded;

  // 折叠态正文实测是否超过 5 行：宽度/字号变化后重新判断；展开后保留 overflows 以便显示「收起」
  useLayoutEffect(() => {
    const el = bodyClampRef.current;
    if (!el || !collapsed) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    const observeResize = () => {
      const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
      ro?.observe(el);
      return ro;
    };
    // Android 壳配 content-visibility：离屏卡片不读 scrollHeight（读一次就会强制布局整张卡），靠近视口再测（M186-01）
    if (runtimePlatform() === 'android') {
      let ro: ResizeObserver | null = null;
      const cancel = observeNearViewport(el, () => {
        measure();
        ro = observeResize();
      });
      return () => {
        cancel();
        ro?.disconnect();
      };
    }
    measure();
    const ro = observeResize();
    return () => ro?.disconnect();
  }, [collapsed, body]);

  const copyText = async (text: string, kind: Exclude<CopiedKind, null>) => {
    if (!(await copyToClipboard(text))) {
      setCopied(null);
      return;
    }
    setCopied(kind);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(null), 1400);
  };

  return {
    editing,
    expanded,
    setExpanded,
    menuOpen,
    setMenuOpen,
    annotOpen,
    setAnnotOpen,
    confirmDelete,
    setConfirmDelete,
    copied,
    setCopied,
    overflows,
    body,
    tags,
    annotInput,
    trash,
    collapsed,
    bodyClampRef,
    moreRef,
    confirmCancelRef,
    wrapRef,
    itemRef,
    startEdit,
    saveEdit,
    cancelEdit,
    handleDoubleClick,
    handleRelated,
    openAnnot,
    openSuggestTags,
    copyText,
    focusMenuButton,
  };
}
