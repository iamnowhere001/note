/** 文档大纲（M67-02 / M75-01）：滚动高亮当前标题、点击平滑滚动、一级序号与回到顶部、折叠状态由宿主写入本机偏好。 */
import { useEffect, useState, type MouseEvent } from 'react';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { pickActiveHeading, type OutlineEntry } from '../../domain/docs/outline.ts';
import { IconChevron } from '../Icon.tsx';

interface Props {
  toc: OutlineEntry[];
  open: boolean;
  onToggle: () => void;
  /** 标题锚点链接（用于可复制/中键打开的正确路由地址） */
  docHrefForSlug: (slug: string) => string;
}

const TOP_OFFSET = 120;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function DocsOutline({ toc, open, onToggle, docHrefForSlug }: Props) {
  const [active, setActive] = useState<string | null>(toc[0]?.id ?? null);
  const [showBackTop, setShowBackTop] = useState(false);

  useEffect(() => {
    setActive(toc[0]?.id ?? null);
    if (toc.length === 0) return;
    // 每次 toc 变化后解析一次标题元素；滚动帧只做测量，不再逐标题 getElementById
    const els = toc.map((entry) => document.getElementById(entry.id));
    let frame = 0;
    const update = () => {
      const tops = els.map((el) => (el ? el.getBoundingClientRect().top : null));
      const next = pickActiveHeading(toc, tops, TOP_OFFSET);
      setActive((prev) => (prev === next ? prev : next));
    };
    const onScroll = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [toc]);

  // 回到顶部（P1-2）：滚动超过一屏才出现
  useEffect(() => {
    const update = () => {
      const next = window.scrollY > window.innerHeight;
      setShowBackTop((prev) => (prev === next ? prev : next));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const jump = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    setActive(id);
  };

  const backToTop = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  // 序号只给大纲里最浅的一级（正文常用 ##，最小 depth 不一定是 1）
  const topDepth = toc.reduce((min, entry) => Math.min(min, entry.depth), Number.POSITIVE_INFINITY);

  return (
    <aside className="docs-outline" aria-label={DOCS_COPY.outlineTitle}>
      <div className="docs-outline-head">
        <span className="docs-outline-title">{DOCS_COPY.outlineTitle}</span>
        <button
          type="button"
          className="docs-outline-toggle"
          aria-expanded={open}
          aria-label={open ? DOCS_COPY.outlineCollapse : DOCS_COPY.outlineExpand}
          title={open ? DOCS_COPY.outlineCollapse : DOCS_COPY.outlineExpand}
          onClick={onToggle}
        >
          <IconChevron size={12} className={open ? 'is-open' : undefined} />
        </button>
      </div>
      {toc.length === 0 ? (
        <div className="docs-outline-empty">{DOCS_COPY.outlineEmpty}</div>
      ) : (
        open && (
          <>
            <nav aria-label={DOCS_COPY.outlineTitle}>
              <ul className="docs-outline-list">
                {toc.map((entry) => (
                  <li
                    key={entry.id}
                    className={active === entry.id ? 'docs-outline-item is-active' : 'docs-outline-item'}
                    data-depth={entry.depth}
                    data-outline-top={entry.depth === topDepth ? 'true' : undefined}
                  >
                    <a
                      href={docHrefForSlug(entry.id)}
                      aria-current={active === entry.id ? 'location' : undefined}
                      onClick={(e) => jump(e, entry.id)}
                    >
                      {entry.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            {showBackTop ? (
              <button type="button" className="docs-outline-backtop" onClick={backToTop}>
                <IconChevron size={11} className="docs-outline-backtop-icon" />
                {DOCS_COPY.docsOutlineBackTop}
              </button>
            ) : null}
          </>
        )
      )}
    </aside>
  );
}
