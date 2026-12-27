/**
 * 首启轻提示（A / H 轨道 · S2）：直接聚焦输入台之外只加一条可关闭的一行提示，不做多步向导、不弹层。
 * - 只在本机没有笔记、且尚未关闭提示时显示；点「知道了」或写下第一条后记入本机（localStorage），不随同步离开本机。
 * - 关闭后把焦点还给输入台，不打断「打开就写」。
 */
import { useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { FIRST_RUN_COPY, firstRunHintText } from '../../design/firstRunCopy.ts';
import { dismissFirstRunHint, firstRunHintDismissed } from '../../domain/prefs/firstRunHint.ts';
import { modifierKeyLabel } from '../../domain/prefs/shortcutPrefs.ts';

export function FirstRunHint() {
  const [shown, setShown] = useState(() => !firstRunHintDismissed());

  if (!shown) return null;
  const mod = modifierKeyLabel(typeof navigator === 'undefined' ? '' : navigator.platform);
  const close = () => {
    dismissFirstRunHint();
    setShown(false);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[aria-label="${COPY.composerInput}"][contenteditable]`)?.focus();
    });
  };

  return (
    <aside className="first-run-hint" aria-label={FIRST_RUN_COPY.hintLabel}>
      <p className="first-run-hint-text">{firstRunHintText(mod)}</p>
      <button type="button" className="btn btn-text btn-sm first-run-hint-dismiss" onClick={close}>
        {FIRST_RUN_COPY.dismiss}
      </button>
    </aside>
  );
}
