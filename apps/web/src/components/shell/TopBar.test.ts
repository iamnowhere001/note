import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { COPY } from '../../design/copy.ts';
import { TopBar } from './TopBar.tsx';

const base = {
  statusText: '',
  syncError: null as string | null,
  showError: false,
  onOpenSidebar: () => undefined,
  onHome: () => undefined,
  onSearch: () => undefined,
};

describe('顶栏同步错误横幅', () => {
  it('错误横幅带下一步动作按钮（重新登录 / 重试）且可访问', () => {
    const onErrorAction = vi.fn();
    const html = renderToStaticMarkup(
      createElement(TopBar, {
        ...base,
        syncError: COPY.syncAuthExpired,
        showError: true,
        errorActionLabel: COPY.syncRelogin,
        onErrorAction,
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain(COPY.syncAuthExpired);
    expect(html).toContain(`>${COPY.syncRelogin}</button>`);
  });

  it('showError 为 false 时不渲染横幅（未登录且未失效不打扰）', () => {
    const html = renderToStaticMarkup(
      createElement(TopBar, {
        ...base,
        syncError: COPY.syncAuthExpired,
        showError: false,
        errorActionLabel: COPY.syncRelogin,
        onErrorAction: () => undefined,
      }),
    );
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain(COPY.syncAuthExpired);
  });
});
