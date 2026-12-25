/** 文档代码块（M67-01）：语言标签 + lowlight 按语言动态高亮（失败退化纯文本）+ 复制（role="status" 2s 还原）。 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createLowlight, type LanguageFn } from 'lowlight';
import type { Root as HastRoot } from 'hast';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { hastToReact } from './hast.ts';

const lowlight = createLowlight();
const registered = new Set<string>();

type Loader = () => Promise<{ default: LanguageFn }>;

const LOADERS: Record<string, Loader> = {
  bash: () => import('highlight.js/lib/languages/bash'),
  c: () => import('highlight.js/lib/languages/c'),
  cpp: () => import('highlight.js/lib/languages/cpp'),
  csharp: () => import('highlight.js/lib/languages/csharp'),
  css: () => import('highlight.js/lib/languages/css'),
  diff: () => import('highlight.js/lib/languages/diff'),
  go: () => import('highlight.js/lib/languages/go'),
  java: () => import('highlight.js/lib/languages/java'),
  javascript: () => import('highlight.js/lib/languages/javascript'),
  json: () => import('highlight.js/lib/languages/json'),
  kotlin: () => import('highlight.js/lib/languages/kotlin'),
  markdown: () => import('highlight.js/lib/languages/markdown'),
  php: () => import('highlight.js/lib/languages/php'),
  python: () => import('highlight.js/lib/languages/python'),
  ruby: () => import('highlight.js/lib/languages/ruby'),
  rust: () => import('highlight.js/lib/languages/rust'),
  sql: () => import('highlight.js/lib/languages/sql'),
  swift: () => import('highlight.js/lib/languages/swift'),
  typescript: () => import('highlight.js/lib/languages/typescript'),
  xml: () => import('highlight.js/lib/languages/xml'),
  yaml: () => import('highlight.js/lib/languages/yaml'),
};

const ALIASES: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  html: 'xml',
  htm: 'xml',
  svg: 'xml',
  md: 'markdown',
  'c++': 'cpp',
  cs: 'csharp',
  rs: 'rust',
  rb: 'ruby',
  kt: 'kotlin',
};

export function resolveLanguage(lang: string): string | null {
  const key = lang.trim().toLowerCase();
  if (key.length === 0) return null;
  const name = ALIASES[key] ?? key;
  return name in LOADERS ? name : null;
}

const loading = new Map<string, Promise<void>>();

async function ensureLanguage(name: string): Promise<void> {
  if (!registered.has(name)) {
    let pending = loading.get(name);
    if (!pending) {
      const loader = LOADERS[name];
      if (!loader) throw new Error(`unknown language ${name}`);
      pending = loader().then((mod) => {
        lowlight.register(name, mod.default);
        registered.add(name);
      });
      loading.set(name, pending);
    }
    await pending;
  }
}

/** 高亮为 hast 根；未知语言或加载失败返回 null（调用方退化纯文本） */
export async function highlightCode(lang: string, code: string): Promise<HastRoot | null> {
  const name = resolveLanguage(lang);
  if (!name) return null;
  try {
    await ensureLanguage(name);
    const result = lowlight.highlight(name, code);
    return result as HastRoot;
  } catch {
    return null;
  }
}

export async function copyCodeText(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // 退到 execCommand
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand('copy');
  } finally {
    area.remove();
  }
}

interface Props {
  lang: string | null;
  code: string;
}

export function CodeBlock({ lang, code }: Props) {
  const [highlighted, setHighlighted] = useState<ReactNode[] | null>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  const language = (lang ?? '').trim();

  useEffect(() => {
    let stale = false;
    setHighlighted(null);
    if (language.length === 0) return;
    void highlightCode(language, code).then((tree) => {
      if (!stale && tree) setHighlighted(hastToReact(tree));
    });
    return () => {
      stale = true;
    };
  }, [language, code]);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const onCopy = useCallback(() => {
    void copyCodeText(code).then(
      () => {
        setCopied(true);
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 2000);
      },
      () => setCopied(false),
    );
  }, [code]);

  const alias = resolveLanguage(language);

  return (
    <figure className="docs-code" data-lang={language || undefined}>
      <figcaption className="docs-code-head">
        <span className="docs-code-lang">{language.length > 0 ? language : DOCS_COPY.codePlain}</span>
        <button type="button" className="docs-code-copy" aria-label={DOCS_COPY.codeCopyLabel} onClick={onCopy}>
          {DOCS_COPY.codeCopy}
        </button>
        <span role="status" className="docs-code-status">
          {copied ? DOCS_COPY.codeCopied : ''}
        </span>
      </figcaption>
      <pre className="docs-code-pre" tabIndex={0} data-language={alias ?? undefined}>
        <code className={alias ? `language-${alias}` : undefined}>
          {highlighted ?? code}
        </code>
      </pre>
    </figure>
  );
}