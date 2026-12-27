import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COPY } from '../../design/copy.ts';
import { LlmBusyRow, LlmRetryRow } from './LlmStatusRow.tsx';

const noop = () => undefined;

describe('AI 请求状态行', () => {
  it('忙碌行显示忙文案与停止按钮，role=status', () => {
    const html = renderToStaticMarkup(createElement(LlmBusyRow, { text: '正在想…', onStop: noop, className: 'row-x' }));
    expect(html).toContain('<p class="row-x" role="status">');
    expect(html).toContain('正在想…');
    expect(html).toContain(`>${COPY.llmStop}</button>`);
  });

  it('忙碌行可只显示停止按钮，并允许覆盖按钮类名与禁用态', () => {
    const html = renderToStaticMarkup(
      createElement(LlmBusyRow, { onStop: noop, className: 'row-y', buttonClass: 'btn annot-action', buttonDisabled: true }),
    );
    expect(html).not.toContain('<span>');
    expect(html).toContain('class="btn annot-action" disabled=""');
  });

  it('忙碌行可在文案前放图标 / 转圈，且用 div 承载', () => {
    const html = renderToStaticMarkup(
      createElement(LlmBusyRow, {
        as: 'div',
        text: '正在改写…',
        leading: createElement('span', { className: 'spin' }),
        onStop: noop,
        className: 'row-c',
      }),
    );
    expect(html).toContain('<div class="row-c" role="status"><span class="spin"></span>正在改写…');
  });

  it('重试行显示文字与重试按钮，aria-live=polite；描边形态可切换按钮类名', () => {
    const text = renderToStaticMarkup(
      createElement(LlmRetryRow, { text: COPY.llmStopped, retryLabel: '再试一次', onRetry: noop, className: 'row-z' }),
    );
    expect(text).toContain('aria-live="polite"');
    expect(text).toContain(`<span>${COPY.llmStopped}</span>`);
    expect(text).toContain('class="btn btn-text btn-sm"');
    expect(text).toContain('>再试一次</button>');

    const line = renderToStaticMarkup(
      createElement(LlmRetryRow, {
        text: '出错了',
        retryLabel: '重试',
        onRetry: noop,
        className: 'row-a',
        as: 'div',
        retryVariant: 'line',
      }),
    );
    expect(line).toContain('<div class="row-a" role="status" aria-live="polite">');
    expect(line).toContain('class="btn btn-line btn-sm"');
  });

  it('重试文案为空时不渲染按钮', () => {
    const html = renderToStaticMarkup(createElement(LlmRetryRow, { text: 'x', retryLabel: null, onRetry: noop, className: 'row-b' }));
    expect(html).not.toContain('<button');
  });
});
