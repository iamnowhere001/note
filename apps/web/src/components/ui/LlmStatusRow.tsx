/** AI 请求状态行（11 入口共用）：请求中「停止」、已停止等待 / 失败「重试」；停止只停止等待，网络请求交给后台跑完。 */
import type { ElementType, ReactNode } from 'react';
import { COPY } from '../../design/copy.ts';

interface RowProps {
  className: string;
  buttonClass?: string;
  buttonDisabled?: boolean;
  as?: 'p' | 'div';
}

export interface LlmBusyRowProps extends RowProps {
  /** 忙碌文案（为空时只显示停止按钮，如批注） */
  text?: string;
  /** 文案前的图标 / 转圈（如选区润色的小 spinner） */
  leading?: ReactNode;
  onStop: () => void;
}

export function LlmBusyRow({
  text,
  leading,
  onStop,
  className,
  buttonClass = 'btn btn-text btn-sm',
  buttonDisabled,
  as = 'p',
}: LlmBusyRowProps) {
  const Row = as as ElementType;
  return (
    <Row className={className} role="status">
      {leading}
      {text}
      <button type="button" className={buttonClass} disabled={buttonDisabled} onClick={onStop}>
        {COPY.llmStop}
      </button>
    </Row>
  );
}

export interface LlmRetryRowProps extends RowProps {
  text: string;
  /** 重试文案；为空（如未就绪）时不渲染重试按钮 */
  retryLabel: string | null;
  onRetry: () => void;
  /** 重试按钮形态：text = 文字链（默认），line = 描边按钮 */
  retryVariant?: 'text' | 'line';
}

export function LlmRetryRow({
  text,
  retryLabel,
  onRetry,
  className,
  buttonClass,
  buttonDisabled,
  as = 'p',
  retryVariant = 'text',
}: LlmRetryRowProps) {
  const Row = as as ElementType;
  const retryClass = buttonClass ?? (retryVariant === 'line' ? 'btn btn-line btn-sm' : 'btn btn-text btn-sm');
  return (
    <Row className={className} role="status" aria-live="polite">
      <span>{text}</span>
      {retryLabel ? (
        <button type="button" className={retryClass} disabled={buttonDisabled} onClick={onRetry}>
          {retryLabel}
        </button>
      ) : null}
    </Row>
  );
}
