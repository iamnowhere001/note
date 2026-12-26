/** 选区润色浮层状态（M104-08，ADR-0058）：选区浮条选动作 → 记下原选区与锚点 → 收起浮条并懒加载面板。
 *  只在 doc.polish 就绪时把入口交给选区工具条（总开关关 / 该功能关 / 配置不完整时完全不渲染）。 */
import { lazy, Suspense, useCallback, useRef, useState, type ReactNode } from 'react';
import type { EditorView } from '@milkdown/kit/prose/view';
import { TextSelection } from '@milkdown/kit/prose/state';
import { isPolishEligible, type PolishAction } from '../../../domain/docs/ai/polish.ts';
import { useLlmTaskReady } from '../../../hooks/useLlm.ts';

const DocPolishPanel = lazy(() => import('./DocPolishPanel.tsx').then((m) => ({ default: m.DocPolishPanel })));

export interface PolishRequest {
  seq: number;
  action: PolishAction;
  from: number;
  to: number;
  original: string;
  anchor: { left: number; right: number; bottom: number };
}

export interface PolishLayerHandle {
  ready: boolean;
  onPick?: (action: PolishAction) => void;
  node: ReactNode;
}

export function usePolishLayer(view: EditorView | null, title: string): PolishLayerHandle {
  const ready = useLlmTaskReady('doc.polish');
  const [request, setRequest] = useState<PolishRequest | null>(null);
  const seqRef = useRef(0);
  const close = useCallback(() => {
    seqRef.current += 1;
    setRequest(null);
    view?.focus();
  }, [view]);

  const onPick = useCallback(
    (action: PolishAction) => {
      if (!view) return;
      const { from, to } = view.state.selection;
      if (from >= to) return;
      const original = view.state.doc.textBetween(from, to, '\n').trim();
      if (!isPolishEligible(original)) return;
      let anchor = { left: 0, right: 0, bottom: 0 };
      try {
        const a = view.coordsAtPos(from);
        const b = view.coordsAtPos(to);
        anchor = { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) };
      } catch {
        return;
      }
      // 收起选区（浮条随之消失），保留 from/to 作为替换锚点
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, to)));
      seqRef.current += 1;
      setRequest({ seq: seqRef.current, action, from, to, original, anchor });
    },
    [view],
  );

  const node =
    ready && request ? (
      <Suspense fallback={null}>
        <DocPolishPanel key={request.seq} view={view} title={title} request={request} onClose={close} />
      </Suspense>
    ) : null;
  return { ready, onPick: ready ? onPick : undefined, node };
}