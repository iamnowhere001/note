/** 文档 AI 宿主（M104-06 选区问 AI · M104-07 文档要点 + 文档问答）：把浮条 / 抽屉 / 文末问答挂到 DocPage 上；DocPage 只留一次 hook 调用，保持 ≤400 行。 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { LocalNote } from '@note/sync';
import { DOC_DIGEST_COPY } from '../../../design/docAiCopy.ts';
import { useLlmTaskReady } from '../../../hooks/useLlm.ts';
import { IconSparkles } from '../../icons/Icon.tsx';
import type { DocsMenuItem } from '../DocsMenu.tsx';
import { DocAskLauncher } from './DocAskLauncher.tsx';

const DocAskDrawer = lazy(() => import('./DocAskDrawer.tsx').then((m) => ({ default: m.DocAskDrawer })));
const DocDigestDrawer = lazy(() => import('./DocDigestDrawer.tsx').then((m) => ({ default: m.DocDigestDrawer })));
const DocQaPanel = lazy(() => import('./DocQaPanel.tsx').then((m) => ({ default: m.DocQaPanel })));

export interface DocAskHost {
  /** doc.selection 是否就绪（总开关开 + 配置完整 + 该任务开关未关）；未就绪时浮条与选区抽屉不渲染 */
  ready: boolean;
  /** 带着选区快照打开旁注抽屉（编辑态由编辑器选区浮条调用） */
  open: (text: string) => void;
  /** launcherVisible：阅读态且历史 / 冲突面板未占用时显示选区浮条与要点抽屉 */
  node: (launcherVisible: boolean) => ReactNode;
  /** 文档页「⋯」菜单里的「用 AI 提炼要点」；doc.digest 未就绪时为 null（入口完全不渲染） */
  digestItem: DocsMenuItem | null;
  /** 阅读页文末的「问问这篇文档」；doc.qa 未就绪时为 null */
  qaNode: ReactNode;
}

export function useDocAsk(
  docId: string,
  title: string,
  content: string,
  notes: readonly LocalNote[],
  onOpenNote: (id: string) => void,
  onInsertDigest?: (markdown: string) => void,
): DocAskHost {
  const ready = useLlmTaskReady('doc.selection');
  const digestReady = useLlmTaskReady('doc.digest');
  const qaReady = useLlmTaskReady('doc.qa');
  const [ask, setAsk] = useState<{ text: string; seq: number } | null>(null);
  const [digestSeq, setDigestSeq] = useState<number | null>(null);
  const open = useCallback((text: string) => setAsk({ text, seq: Date.now() }), []);
  const close = useCallback(() => setAsk(null), []);
  const openDigest = useCallback(() => setDigestSeq(Date.now()), []);
  const closeDigest = useCallback(() => setDigestSeq(null), []);
  const candidates = useMemo(() => notes.filter((n) => !n.deletedAt).map((n) => ({ id: n.id, content: n.content, createdAt: n.createdAt })), [notes]);
  // 关闭总开关或该功能开关：收起已打开的抽屉
  useEffect(() => {
    if (!ready) setAsk(null);
  }, [ready]);
  useEffect(() => {
    if (!digestReady) setDigestSeq(null);
  }, [digestReady]);
  const digestItem = useMemo<DocsMenuItem | null>(
    () =>
      digestReady
        ? { key: 'digest', label: DOC_DIGEST_COPY.menu, icon: <IconSparkles size={15} />, onSelect: openDigest }
        : null,
    [digestReady, openDigest],
  );
  const qaNode = qaReady ? (
    <Suspense fallback={null}>
      <DocQaPanel title={title} content={content} />
    </Suspense>
  ) : null;
  const node = (launcherVisible: boolean): ReactNode => {
    return (
      <>
        {ready && launcherVisible ? <DocAskLauncher onAsk={open} /> : null}
        {ready && ask ? (
          <Suspense fallback={null}>
            <DocAskDrawer key={`${docId}:${ask.seq}`} docId={docId} title={title} selection={ask.text} candidates={candidates} onClose={close} onOpenNote={onOpenNote} />
          </Suspense>
        ) : null}
        {digestReady && digestSeq !== null && launcherVisible ? (
          <Suspense fallback={null}>
            <DocDigestDrawer
              key={`${docId}:${digestSeq}`}
              docId={docId}
              title={title}
              content={content}
              onClose={closeDigest}
              onInsert={onInsertDigest ? (md) => { setDigestSeq(null); onInsertDigest(md); } : undefined}
            />
          </Suspense>
        ) : null}
      </>
    );
  };
  return { ready, open, node, digestItem, qaNode };
}