/** lowlight hast → React 元素（M67-01）：只映射 span/文本，不注入 HTML。 */
import { createElement, type ReactNode } from 'react';
import type { Element, Root, RootContent } from 'hast';

const CLASS_MAP: Record<string, string> = {
  'hljs-keyword': 'hljs-keyword',
  'hljs-built_in': 'hljs-built-in',
  'hljs-type': 'hljs-type',
  'hljs-literal': 'hljs-literal',
  'hljs-number': 'hljs-number',
  'hljs-regexp': 'hljs-string',
  'hljs-string': 'hljs-string',
  'hljs-subst': 'hljs-meta',
  'hljs-symbol': 'hljs-string',
  'hljs-class': 'hljs-title',
  'hljs-function': 'hljs-title',
  'hljs-title': 'hljs-title',
  'hljs-params': 'hljs-attr',
  'hljs-comment': 'hljs-comment',
  'hljs-doctag': 'hljs-meta',
  'hljs-meta': 'hljs-meta',
  'hljs-meta-keyword': 'hljs-meta',
  'hljs-meta-string': 'hljs-string',
  'hljs-section': 'hljs-title',
  'hljs-tag': 'hljs-meta',
  'hljs-name': 'hljs-keyword',
  'hljs-builtin-name': 'hljs-built-in',
  'hljs-attr': 'hljs-attr',
  'hljs-attribute': 'hljs-attr',
  'hljs-variable': 'hljs-attr',
  'hljs-bullet': 'hljs-meta',
  'hljs-code': 'hljs-string',
  'hljs-emphasis': 'hljs-comment',
  'hljs-strong': 'hljs-title',
  'hljs-formula': 'hljs-string',
  'hljs-link': 'hljs-string',
  'hljs-quote': 'hljs-comment',
  'hljs-selector-tag': 'hljs-keyword',
  'hljs-selector-id': 'hljs-title',
  'hljs-selector-class': 'hljs-attr',
  'hljs-selector-attr': 'hljs-attr',
  'hljs-selector-pseudo': 'hljs-meta',
  'hljs-template-tag': 'hljs-meta',
  'hljs-template-variable': 'hljs-attr',
  'hljs-addition': 'hljs-string',
  'hljs-deletion': 'hljs-comment',
};

function classOf(el: Element): string | undefined {
  const names = Array.isArray(el.properties?.className)
    ? el.properties.className.filter((c): c is string => typeof c === 'string')
    : [];
  const mapped = names.map((n) => CLASS_MAP[n]).filter((n): n is string => Boolean(n));
  return mapped.length > 0 ? mapped.join(' ') : undefined;
}

function convert(node: RootContent, key: number): ReactNode {
  if (node.type === 'text') return node.value;
  if (node.type === 'element') {
    const children = node.children.map((c, i) => convert(c, i));
    return createElement('span', { key, className: classOf(node) }, ...children);
  }
  return null;
}

export function hastToReact(root: Root): ReactNode[] {
  return root.children.map((child, i) => convert(child, i));
}