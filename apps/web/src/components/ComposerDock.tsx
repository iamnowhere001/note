import { useEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
}

/** 顶部输入台停靠容器：滚动贴顶时仅切换 is-stuck 状态类，不铺设背景底色，输入台直接浮在纸面上 */
export function ComposerDock({ children, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const check = () => {
      raf = 0;
      const top = Number.parseFloat(getComputedStyle(el).top) || 0;
      setStuck(window.scrollY > 0.5 && el.getBoundingClientRect().top <= top + 0.5);
    };
    const onScroll = () => {
      if (raf === 0) raf = window.requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf !== 0) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div ref={ref} className={`composer-dock${stuck ? ' is-stuck' : ''}${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  );
}
