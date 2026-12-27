/** 搜索浮层右上角关闭键：精细指针显示 Esc 键帽，触屏显示文字「关闭」 */
import { useState } from 'react';
import { COPY } from '../../design/copy.ts';

export function SearchCloseButton({ onClose }: { onClose: () => void }) {
  const [finePointer] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches,
  );
  return (
    <button
      type="button"
      onClick={onClose}
      className={`kbd search-esc mt-0.5 cursor-pointer${finePointer ? '' : ' search-esc-text'}`}
      title={COPY.close}
    >
      {finePointer ? 'Esc' : COPY.close}
    </button>
  );
}
