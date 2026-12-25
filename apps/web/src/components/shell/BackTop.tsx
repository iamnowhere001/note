import { useEffect, useState } from 'react';
import { scrollPageTop } from '../../app/scroll.ts';
import { COPY } from '../../design/copy.ts';
import { IconChevron } from '../icons/Icon.tsx';

/** 滚动超过约一屏后出现的「回到顶部」纸片圆钮；贴在内容列右缘，不随内容滚走 */
const SHOW_AFTER = 720;

export function BackTop() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      setShow(window.scrollY > SHOW_AFTER);
    };
    const onScroll = () => {
      if (raf === 0) raf = window.requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf !== 0) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  if (!show) return null;
  return (
    <div className="back-top-wrap">
      <button type="button" className="icon-btn back-top" aria-label={COPY.backTop} title={COPY.backTop} onClick={scrollPageTop}>
        <IconChevron size={16} />
      </button>
    </div>
  );
}