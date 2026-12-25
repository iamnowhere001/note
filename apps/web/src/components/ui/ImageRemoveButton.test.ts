import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ImageRemoveButton } from './ImageRemoveButton.tsx';

describe('图片移除按钮', () => {
  it('默认输出类型、文案、共享类名与乘号', () => {
    const html = renderToStaticMarkup(createElement(ImageRemoveButton, { onClick: () => undefined }));
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="移除图片"');
    expect(html).toContain('composer-image-remove');
    expect(html).toContain('h-5 w-5');
    expect(html).toContain('>×</button>');
  });

  it('允许调用方覆盖无障碍文案', () => {
    const html = renderToStaticMarkup(
      createElement(ImageRemoveButton, { onClick: () => undefined, ariaLabel: '去掉这张图' }),
    );
    expect(html).toContain('aria-label="去掉这张图"');
    expect(html).not.toContain('aria-label="移除图片"');
  });
});
