/** Android 底部输入坞（M185-04）：56px 纸底细描边胶囊，整条可点只做一件事——打开输入面板 */
import { useEffect, useRef } from 'react';
import { COPY } from '../../design/copy.ts';
import { IconEdit } from '../icons/Icon.tsx';

interface Props {
  /** 草稿摘要（含「继续写：」前缀）；空串显示默认占位 */
  preview: string;
  onOpen: () => void;
}

export function MobileComposerDock({ preview, onOpen }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // 实测高度写回 --compose-dock-h，.feed-scroll 底部留白跟随（字体放大 / 安全区变化也能自适应）
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => {
      const height = Math.round(el.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--compose-dock-h', `${height}px`);
    };
    apply();
    if (typeof ResizeObserver === 'undefined') {
      return () => document.documentElement.style.removeProperty('--compose-dock-h');
    }
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--compose-dock-h');
    };
  }, []);

  const hasDraft = preview.length > 0;
  return (
    <div ref={ref} className="mobile-dock-wrap">
      <button type="button" className="mobile-dock" aria-label={COPY.mobileDockLabel} onClick={onOpen}>
        <span className="mobile-dock-icon" aria-hidden="true">
          <IconEdit size={18} />
        </span>
        <span className={`mobile-dock-text${hasDraft ? ' has-draft' : ''}`}>
          {hasDraft ? preview : COPY.mobileDockPlaceholder}
        </span>
        <span className="mobile-dock-action" aria-hidden="true">
          {COPY.mobileDockAction}
        </span>
      </button>
    </div>
  );
}
