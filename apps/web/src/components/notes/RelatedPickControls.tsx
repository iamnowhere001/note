/** 相关笔记弹窗右栏的大模型挑选控件（M104-09）：头部入口 / 切换本机排序 + 内联预览与状态提示 */
import { COPY } from '../../design/copy.ts';
import { llmErrorText, llmProviderPreset } from '../../design/llmCopy.ts';
import { RELATED_PICK_COPY as RP } from '../../design/relatedAiCopy.ts';
import { buildRelatedPickPrompt, relatedPickSendSummary } from '../../domain/ai/relatedPick.ts';
import { IconSpark } from '../icons/Icon.tsx';
import type { RelatedPickState } from './useRelatedPick.ts';

interface HeaderProps {
  pick: RelatedPickState;
  ready: boolean;
  relatedCount: number;
}

export function RelatedPickHeader({ pick, ready, relatedCount }: HeaderProps) {
  if (relatedCount === 0) return null;
  if (!ready) return <span className="related-sort-hint">{COPY.relatedSortHint}</span>;
  if (pick.mode === 'ai') {
    const model = pick.value?.model ?? RP.modelUnknown;
    return (
      <div className="related-pick-head">
        <span className="related-pick-badge">
          <IconSpark size={11} />
          {RP.badge}
        </span>
        <span className="related-pick-model" title={model}>
          {model}
        </span>
        <button type="button" className="related-pick-btn" onClick={pick.backLocal}>
          {RP.backLocal}
        </button>
      </div>
    );
  }
  return (
    <div className="related-pick-head">
      <span className="related-sort-hint">{COPY.relatedSortHint}</span>
      <button type="button" className="related-pick-btn is-primary" onClick={pick.open} disabled={pick.phase === 'busy'}>
        <IconSpark size={11} />
        {pick.phase === 'busy' ? RP.busy : RP.trigger}
      </button>
    </div>
  );
}

/** 内联状态：首次预览 / 请求中 / 沉默 / 失败重试 / 会发出去的内容（插在右栏列表上方） */
export function RelatedPickNotice({ pick }: { pick: RelatedPickState }) {
  if (!pick.input) return null;
  if (pick.phase === 'idle' || pick.phase === 'ok') return null;
  const prompt = buildRelatedPickPrompt(pick.input);
  if (pick.phase === 'preview' && pick.notice) {
    const summary = relatedPickSendSummary(pick.input);
    const preset = llmProviderPreset(pick.notice.provider);
    return (
      <div className="related-pick-panel pop-in" role="group" aria-label={RP.trigger}>
        <p className="related-pick-panel-title">{RP.previewTitle(preset.label, pick.notice.model)}</p>
        <p className="related-pick-panel-body">{RP.previewBody(summary.candidates, summary.chars)}</p>
        <div className="related-pick-panel-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={pick.confirm}>
            {RP.previewSend}
          </button>
          <button type="button" className="btn btn-line btn-sm" onClick={pick.cancelPreview}>
            {RP.previewCancel}
          </button>
        </div>
      </div>
    );
  }
  if (pick.phase === 'busy') {
    return (
      <p className="related-pick-status" role="status">
        {RP.busy}
        <button type="button" className="btn btn-text btn-sm" onClick={pick.stop}>
          {COPY.llmStop}
        </button>
      </p>
    );
  }
  if (pick.phase === 'silence' || pick.phase === 'error' || pick.phase === 'stopped') {
    const message =
      pick.phase === 'stopped'
        ? COPY.llmStopped
        : pick.phase === 'silence'
          ? RP.silence
          : pick.error === 'invalid_output' || !pick.error
            ? RP.error
            : llmErrorText(pick.error);
    return (
      <div className="related-pick-panel is-error" role="status">
        <p className="related-pick-panel-body">{message}</p>
        <div className="related-pick-panel-actions">
          <button type="button" className="btn btn-line btn-sm" onClick={pick.retry}>
            {RP.retry}
          </button>
        </div>
        <details className="related-pick-sent">
          <summary>{RP.sentToggle}</summary>
          <pre className="related-pick-sent-body">{prompt.user}</pre>
        </details>
      </div>
    );
  }
  return null;
}
