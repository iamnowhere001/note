/** 文档选区问 AI 的宿主（M104-06）：把阅读态浮条与旁注抽屉挂到 DocPage 上；DocPage 只留一次 hook 调用，保持 ≤400 行。 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { LocalNote } from '@note/sync';
import { useLlmTaskReady } from '../../../hooks/useLlm.ts';
import { DocAskLauncher } from './DocAskLauncher.tsx';

const DocAskDrawer = lazy(() => import('./DocAskDrawer.tsx').then((m) => ({ default: m.DocAskDrawer })));

export interface DocAskHost {
  /** doc.selection 是否就绪（总开关开 + 配置完整 + 该任务开关未关）；未就绪时一切入口不渲染 */
  ready: boolean;
  /** 带着选区快照打开旁注抽屉（编辑态由编辑器选区浮条调用） */
  open: (text: string) => void;
  /** launcherVisible：阅读态且历史 / 冲突面板未占用时显示选区浮条 */
  node: (launcherVisible: boolean) => ReactNode;
}

export function useDocAsk(docId: string, title: string, notes: readonly LocalNote[], onOpenNote: (id: string) => void): DocAskHost {
  const ready = useLlmTaskReady('doc.selection');
  const [ask, setAsk] = useState<{ text: string; seq: number } | null>(null);
  const open = useCallback((text: string) => setAsk({ text, seq: Date.now() }), []);
  const close = useCallback(() => setAsk(null), []);
  const candidates = useMemo(() => notes.filter((n) => !n.deletedAt).map((n) => ({ id: n.id, content: n.content, createdAt: n.createdAt })), [notes]);
  // 关闭总开关或该功能开关：收起已打开的旁注抽屉
  useEffect(() => {
    if (!ready) setAsk(null);
  }, [ready]);
  const node = (launcherVisible: boolean): ReactNode => {
    if (!ready) return null;
    return (
      <>
        {launcherVisible ? <DocAskLauncher onAsk={open} /> : null}
        {ask ? (
          <Suspense fallback={null}>
            <DocAskDrawer key={`${docId}:${ask.seq}`} docId={docId} title={title} selection={ask.text} candidates={candidates} onClose={close} onOpenNote={onOpenNote} />
          </Suspense>
        ) : null}
      </>
    );
  };
  return { ready, open, node };
}