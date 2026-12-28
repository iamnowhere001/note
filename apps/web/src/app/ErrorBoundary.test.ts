import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COPY } from '../design/copy.ts';
import { ErrorBoundary } from './ErrorBoundary.tsx';

describe('全局渲染错误兜底（ErrorBoundary）', () => {
  it('未出错时原样渲染子节点', () => {
    const boundary = new ErrorBoundary({ children: createElement('span', null, '正常内容') });
    expect(renderToStaticMarkup(boundary.render() as ReactElement)).toBe('<span>正常内容</span>');
  });

  it('出错后显示说明与「刷新页面」按钮（role=alert）', () => {
    const boundary = new ErrorBoundary({ children: createElement('span', null, '不应出现') });
    boundary.state = ErrorBoundary.getDerivedStateFromError();
    const html = renderToStaticMarkup(boundary.render() as ReactElement);
    expect(html).toContain('role="alert"');
    expect(html).toContain(COPY.appCrashTitle);
    expect(html).toContain(COPY.appCrashDesc);
    expect(html).toContain(COPY.appCrashReload);
    expect(html).not.toContain('不应出现');
  });
});
