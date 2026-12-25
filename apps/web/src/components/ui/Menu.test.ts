import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MenuItem, MenuSeparator, MenuSubTrigger, MenuSubmenuPanel, MenuTrigger } from './Menu.tsx';

describe('菜单原语：触发按钮', () => {
  it('输出 aria-haspopup/aria-expanded/aria-label 与展开状态', () => {
    const html = renderToStaticMarkup(
      createElement(MenuTrigger, {
        buttonRef: createRef<HTMLButtonElement>(),
        open: true,
        onClick: () => undefined,
        className: 'tag-more',
        label: '主题更多',
        children: '…',
      }),
    );
    expect(html).toContain('type="button"');
    expect(html).toContain('class="tag-more"');
    expect(html).toContain('aria-label="主题更多"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="true"');
    const closed = renderToStaticMarkup(
      createElement(MenuTrigger, {
        buttonRef: createRef<HTMLButtonElement>(),
        open: false,
        onClick: () => undefined,
        className: 'x',
        label: 'y',
        children: '…',
      }),
    );
    expect(closed).toContain('aria-expanded="false"');
  });
});

describe('菜单原语：菜单项与分隔线', () => {
  it('普通项输出 menuitem、基础类名、图标与文案', () => {
    const html = renderToStaticMarkup(
      createElement(MenuItem, {
        className: 'tag-menu-item',
        icon: createElement('i', { className: 'tag-menu-icon' }),
        onClick: () => undefined,
        children: '重命名',
      }),
    );
    expect(html).toContain('role="menuitem"');
    expect(html).not.toContain('aria-checked');
    expect(html).toContain('class="tag-menu-item"');
    expect(html).toContain('tag-menu-icon');
    expect(html).toContain('<span>重命名</span>');
  });

  it('单选/危险/禁用/次要文案/图标容器与尾部勾选按需输出', () => {
    const html = renderToStaticMarkup(
      createElement(
        MenuItem,
        {
          className: 'docs-menu-item',
          radio: true,
          checked: true,
          danger: true,
          disabled: true,
          meta: '3 篇',
          icon: createElement('i', {}),
          iconWrapClassName: 'docs-menu-icon',
          checkIcon: true,
          children: '文档',
        },
      ),
    );
    expect(html).toContain('role="menuitemradio"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('class="docs-menu-item is-danger is-checked"');
    expect(html).toContain('disabled');
    expect(html).toContain('class="docs-menu-icon" aria-hidden="true"');
    expect(html).toContain('docs-menu-meta');
    expect(html).toContain('tag-menu-check');

    const unchecked = renderToStaticMarkup(
      createElement(MenuItem, { className: 'tag-menu-item', radio: true, checked: false, checkIcon: true, children: '时间' }),
    );
    expect(unchecked).toContain('aria-checked="false"');
    expect(unchecked).not.toContain('is-checked');
    expect(unchecked).not.toContain('tag-menu-check');
  });

  it('分隔线默认与自定义类名', () => {
    expect(renderToStaticMarkup(createElement(MenuSeparator, {}))).toBe('<div class="tag-menu-sep" role="separator"></div>');
    const custom = renderToStaticMarkup(createElement(MenuSeparator, { className: 'memo-menu-sep' }));
    expect(custom).toContain('class="memo-menu-sep"');
    expect(custom).toContain('role="separator"');
  });
});

describe('菜单原语：子菜单', () => {
  it('子菜单触发项携带 data-subtrigger、aria-expanded 与危险态', () => {
    const html = renderToStaticMarkup(
      createElement(MenuSubTrigger, {
        id: 'delete',
        expanded: true,
        danger: true,
        onActivate: () => undefined,
        onHover: () => undefined,
        children: '删除',
      }),
    );
    expect(html).toContain('role="menuitem"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('data-subtrigger="delete"');
    expect(html).toContain('class="tag-menu-item tag-menu-trigger is-danger"');
    expect(html).toContain('tag-menu-chevron');
  });

  it('子菜单外壳：窄屏内联不带定位，桌面端浮出带坐标与宽度，无坐标时不渲染', () => {
    const inline = renderToStaticMarkup(
      createElement(
        MenuSubmenuPanel,
        {
          id: 'delete',
          ariaLabel: '删除',
          compact: true,
          pos: null,
          width: 168,
          floatingClassName: 'tag-menu tag-menu-submenu pop-in',
          children: '子项',
        },
      ),
    );
    expect(inline).toContain('data-submenu="delete"');
    expect(inline).toContain('aria-label="删除"');
    expect(inline).toContain('class="tag-menu tag-menu-sub-inline"');
    expect(inline).not.toContain('style=');
    expect(inline).toContain('子项');

    const floating = renderToStaticMarkup(
      createElement(
        MenuSubmenuPanel,
        {
          id: 'sort',
          ariaLabel: '排序方式',
          compact: false,
          pos: { left: 12, top: 34 },
          width: 208,
          floatingClassName: 'tag-menu tag-page-menu-sub',
          children: '子项',
        },
      ),
    );
    expect(floating).toContain('class="tag-menu tag-page-menu-sub"');
    expect(floating).toContain('left:12px');
    expect(floating).toContain('top:34px');
    expect(floating).toContain('width:208px');

    const hidden = renderToStaticMarkup(
      createElement(MenuSubmenuPanel, { id: 'sort', ariaLabel: '排序方式', compact: false, pos: null, width: 208, floatingClassName: 'x', children: '子项' }),
    );
    expect(hidden).toBe('');
  });
});