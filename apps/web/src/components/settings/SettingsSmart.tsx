/** 设置 · 智能：本机能力、「本机试一试」、大模型增强配置、大模型试一试校样台、功能开关与缓存用量（ADR-0055 / M104-03 / M104-04） */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import {
  readRelatedEnabled,
  readWalkGuideEnabled,
  subscribeSmartPrefs,
  writeRelatedEnabled,
  writeWalkGuideEnabled,
} from '../../domain/prefs/smartPrefs.ts';
import type { NoteView } from '../../domain/notes/view.ts';
import { SettingsGroup, SettingsRow, Switch } from './SettingsPrimitives.tsx';
import { SettingsAiStatus } from './SettingsAiStatus.tsx';
import { SettingsLlm } from './SettingsLlm.tsx';
import { SettingsLlmPlayground } from './SettingsLlmPlayground.tsx';
import { SettingsLlmFeatures } from './SettingsLlmFeatures.tsx';
import { SettingsLlmCacheUsage } from './SettingsLlmCacheUsage.tsx';
import { SettingsSmartDemo } from './SettingsSmartDemo.tsx';
import smartSettingsCss from '../../styles/smartSettings.css?inline';

interface Props {
  notes?: readonly NoteView[];
  now?: number;
}

export function SettingsSmart({ notes = [], now = Date.now() }: Props) {
  // 智能页样式只在本页签挂载时注入：不占首屏 CSS 预算（与 related.css 同一做法）
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.smartSettingsCss = '';
    style.textContent = smartSettingsCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const llmRef = useRef<HTMLDivElement>(null);
  const locateLlmConfig = useCallback(() => {
    const box = llmRef.current;
    if (!box) return;
    const smooth =
      typeof window.matchMedia === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }, []);

  const [related, setRelated] = useState(readRelatedEnabled);
  const [walkGuide, setWalkGuide] = useState(readWalkGuideEnabled);
  useEffect(
    () =>
      subscribeSmartPrefs(() => {
        setRelated(readRelatedEnabled());
        setWalkGuide(readWalkGuideEnabled());
      }),
    [],
  );

  return (
    <>
      <SettingsAiStatus onLocateConfig={locateLlmConfig} />

      <SettingsGroup label={COPY.smartCapGroup} footnote={COPY.smartLocalFootnote}>
        <SettingsRow title={COPY.smartRelatedLabel} desc={COPY.smartRelatedDesc}>
          <Switch checked={related} label={COPY.smartRelatedLabel} onChange={(next) => writeRelatedEnabled(next)} />
        </SettingsRow>
        <SettingsRow title={COPY.smartWalkLabel} desc={COPY.smartWalkDesc}>
          <Switch checked={walkGuide} label={COPY.smartWalkLabel} onChange={(next) => writeWalkGuideEnabled(next)} />
        </SettingsRow>
        <SettingsRow title={COPY.smartMapLabel} desc={COPY.smartMapDesc}>
          <span className="pill">{COPY.smartMapBadge}</span>
        </SettingsRow>
      </SettingsGroup>

      <SettingsSmartDemo relatedEnabled={related} notes={notes} now={now} />

      <div id="settings-ai-config" ref={llmRef} className="ai-config-anchor">
        <SettingsLlm />
      </div>

      <SettingsLlmPlayground notes={notes} now={now} />

      <SettingsLlmFeatures />

      <SettingsLlmCacheUsage />
    </>
  );
}
