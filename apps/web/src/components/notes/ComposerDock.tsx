import { useEffect, useState, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  className?: string;
}

/** 顶部输入台停靠容器：固定在卡片滚动区上方；卡片区滚动后仅切换 is-stuck 状态类，不铺设背景底色 */
export function ComposerDock({ children, className }: Props) {
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>('.feed-scroll');
    if (!scroller) return;
    let raf = 0;
    const check = () => {
      raf = 0;
      setStuck(scroller.scrollTop > 0.5);
    };
    const onScroll = () => {
      if (raf === 0) raf = window.requestAnimationFrame(check);
    };
    check();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf !== 0) window.cancelAnimationFrame(raf);
      scroller.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div className={`composer-dock${stuck ? ' is-stuck' : ''}${className ? ` ${className}` : ''}`}>
      {children}
    </div>
  );
}
