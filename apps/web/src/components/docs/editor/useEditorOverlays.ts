/** 编辑器浮层开合状态（M90-01 拆出）：斜杠菜单、块柄与样式菜单任一打开即上报，供文档快捷键避让。 */
import { useRef, type RefObject } from 'react';

export interface EditorOverlaysHandle {
  slashOverlayRef: RefObject<(open: boolean) => void>;
  blockOverlayRef: RefObject<(open: boolean) => void>;
  styleOverlayRef: RefObject<(open: boolean) => void>;
  styleMenuCloseRef: RefObject<(() => void) | null>;
  styleMenuOpenRef: RefObject<boolean>;
}

export function useEditorOverlays(onChange: ((open: boolean) => void) | undefined): EditorOverlaysHandle {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const stateRef = useRef({ slash: false, block: false, style: false });
  const emit = () => {
    const s = stateRef.current;
    onChangeRef.current?.(s.slash || s.block || s.style);
  };
  const slashOverlayRef = useRef((open: boolean) => {
    stateRef.current.slash = open;
    emit();
  });
  const blockOverlayRef = useRef((open: boolean) => {
    stateRef.current.block = open;
    emit();
  });
  const styleMenuCloseRef = useRef<(() => void) | null>(null);
  const styleMenuOpenRef = useRef(false);
  const styleOverlayRef = useRef((open: boolean) => {
    styleMenuOpenRef.current = open;
    stateRef.current.style = open;
    emit();
  });
  return { slashOverlayRef, blockOverlayRef, styleOverlayRef, styleMenuCloseRef, styleMenuOpenRef };
}
