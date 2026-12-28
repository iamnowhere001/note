import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COPY } from '../../design/copy.ts';
import { SyncStatusButton } from './SyncStatusButton.tsx';

const noop = () => undefined;
const render = (props: { statusText: string; statusError?: boolean; syncing?: boolean }) =>
  renderToStaticMarkup(createElement(SyncStatusButton, { statusError: false, syncing: false, onOpenSyncSettings: noop, ...props }));

describe('侧栏同步状态图标', () => {
  it('仅本机显示带斜线的云图标，气泡提示状态与「点击进入同步设置」入口，并保留读屏状态文本', () => {
    const html = render({ statusText: COPY.localOnly });
    expect(html).toContain('side-tip-host');
    expect(html).toContain('aria-label="仅本机 · 点击进入同步设置"');
    expect(html).toContain('<span class="side-tip" aria-hidden="true">仅本机 · 点击进入同步设置</span>');
    expect(html).toContain('<path d="M4.5 4.5l15 15"');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('text-[var(--accent)]');
  });

  it('已同步用云图标 + 强调色；同步出错用警示色；同步中轻呼吸', () => {
    const done = render({ statusText: COPY.syncDone });
    expect(done).toContain('text-[var(--accent)]');
    expect(done).not.toContain('M4.5 4.5l15 15');
    expect(render({ statusText: COPY.syncOldClient, statusError: true })).toContain('text-[var(--danger)]');
    expect(render({ statusText: COPY.syncSyncing, syncing: true })).toContain('animate-pulse');
  });

  it('状态文案为空时不渲染入口', () => {
    expect(render({ statusText: '' })).toBe('');
  });
});