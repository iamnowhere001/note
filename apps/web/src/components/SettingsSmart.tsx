/** 设置 · 智能：本机智能能力总览、卡片联想开关与只读示例，以及可选的大模型增强入口 */
import { useEffect, useMemo, useState } from 'react';
import type { RelatedCandidate } from '@note/core';
import { COPY } from '../design/copy.ts';
import {
  SMART_DEMO_CARDS,
  SMART_DEMO_SAMPLES,
  smartSimilarityLabel,
  smartSimilarityWidth,
  type SmartDemoSampleId,
} from '../design/settingsCopy.ts';
import { findRelated } from '../domain/notes/related.ts';
import {
  readRelatedEnabled,
  readWalkGuideEnabled,
  subscribeSmartPrefs,
  writeRelatedEnabled,
  writeWalkGuideEnabled,
} from '../domain/prefs/smartPrefs.ts';
import { IconSparkles } from './Icon.tsx';
import { SettingsLlm } from './SettingsLlm.tsx';
import { Segmented, SettingsGroup, SettingsRow, Switch } from './SettingsPrimitives.tsx';

const DEMO_POOL: readonly RelatedCandidate[] = SMART_DEMO_CARDS.map(({ id, content, createdAt }) => ({
  id,
  content,
  createdAt,
}));
type DemoCard = (typeof SMART_DEMO_CARDS)[number];
const DEMO_CARD_BY_ID: ReadonlyMap<string, DemoCard> = new Map(SMART_DEMO_CARDS.map((card) => [card.id, card]));
const DEMO_SAMPLE_OPTIONS = SMART_DEMO_SAMPLES.map((sample) => ({ value: sample.id, label: sample.label }));

export function SettingsSmart() {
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
  const [sampleId, setSampleId] = useState<SmartDemoSampleId>(SMART_DEMO_SAMPLES[0].id);
  const sample = SMART_DEMO_SAMPLES.find((item) => item.id === sampleId) ?? SMART_DEMO_SAMPLES[0];
  // 关闭时不做任何向量计算与结果渲染，与卡片上的行为保持一致
  const hits = useMemo(
    () =>
      related
        ? findRelated({ id: 'demo-target', content: sample.text, createdAt: 0 }, DEMO_POOL).flatMap((hit) => {
            const card = DEMO_CARD_BY_ID.get(hit.id);
            return card ? [{ card, score: hit.score }] : [];
          })
        : [],
    [related, sample],
  );

  return (
    <>
      <section className="smart-hero" aria-labelledby="smart-hero-title">
        <div className="smart-hero-main">
          <span className="smart-hero-mark" aria-hidden="true">
            <IconSparkles size={18} />
          </span>
          <div className="min-w-0">
            <h2 id="smart-hero-title" className="smart-hero-title">
              {COPY.smartHeroTitle}
            </h2>
            <p className="smart-hero-desc">{COPY.smartHeroDesc}</p>
          </div>
        </div>
        <ul className="smart-facts">
          <li className="smart-fact">{COPY.smartFactLocal}</li>
          <li className="smart-fact">{COPY.smartFactPrivate}</li>
          <li className="smart-fact">{COPY.smartFactStable}</li>
        </ul>
      </section>

      <SettingsGroup label={COPY.smartCapGroup}>
        <div className="settings-card smart-cap-card">
          <SettingsRow
            title={
              <span className="smart-cap-title">
                {COPY.smartRelatedLabel}
                <span className={`smart-state${related ? ' is-on' : ''}`}>
                  {related ? COPY.smartStateOn : COPY.smartStateOff}
                </span>
              </span>
            }
            desc={COPY.smartRelatedDesc}
          >
            <Switch checked={related} label={COPY.smartRelatedLabel} onChange={(next) => writeRelatedEnabled(next)} />
          </SettingsRow>

          <SettingsRow
            title={
              <span className="smart-cap-title">
                {COPY.walkGuideSettingTitle}
                <span className={`walk-guide-state${walkGuide ? ' is-on' : ''}`}>
                  {walkGuide ? COPY.smartStateOn : COPY.smartStateOff}
                </span>
              </span>
            }
            desc={COPY.walkGuideSettingDesc}
          >
            <Switch checked={walkGuide} label={COPY.walkGuideSettingTitle} onChange={(next) => writeWalkGuideEnabled(next)} />
          </SettingsRow>

          <div className={`smart-demo${related ? '' : ' is-off'}`} role="group" aria-label={COPY.smartDemoTitle}>
            <div className="smart-demo-head">
              <h3 className="smart-demo-title">{COPY.smartDemoTitle}</h3>
              <p className="smart-demo-hint">{COPY.smartDemoHint}</p>
            </div>
            <Segmented
              value={sample.id}
              options={DEMO_SAMPLE_OPTIONS}
              onChange={(value) => setSampleId(value as SmartDemoSampleId)}
              ariaLabel={COPY.smartDemoPickerLabel}
            />
            <div className="smart-demo-target">
              <span className="smart-demo-kicker">{COPY.smartDemoTargetLabel}</span>
              <p className="smart-demo-text">{sample.text}</p>
            </div>
            <div className="smart-demo-result" aria-live="polite">
              {related ? (
                <>
                  <div className="smart-demo-result-head">
                    <span className="smart-demo-kicker">{COPY.smartDemoResultLabel}</span>
                    {hits.length > 0 && <span className="smart-demo-count tabular">{hits.length}</span>}
                  </div>
                  {hits.length === 0 ? (
                    <p className="smart-demo-empty">{COPY.smartDemoEmpty}</p>
                  ) : (
                    <ul className="smart-demo-list">
                      {hits.map(({ card, score }) => (
                        <li key={card.id} className="smart-demo-hit">
                          <span className="smart-demo-hit-main">
                            <span className="smart-demo-hit-text">{card.content}</span>
                            <span className="smart-demo-hit-meta">{card.when}</span>
                          </span>
                          <span className="smart-demo-score">
                            <span className="smart-demo-bar" aria-hidden="true">
                              <span className="smart-demo-bar-fill" style={{ width: `${smartSimilarityWidth(score)}%` }} />
                            </span>
                            <span className="tabular">{smartSimilarityLabel(score)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <p className="smart-demo-off">{COPY.smartDemoOff}</p>
              )}
            </div>
          </div>
        </div>
      </SettingsGroup>

      <SettingsLlm />

      <SettingsGroup label={COPY.smartHowGroup} footnote={COPY.smartNextNote}>
        <SettingsRow title={COPY.smartHowLocalTitle} desc={COPY.smartHowLocalDesc} />
        <SettingsRow title={COPY.smartHowHashTitle} desc={COPY.smartHowHashDesc} />
        <SettingsRow title={COPY.smartHowScopeTitle} desc={COPY.smartHowScopeDesc} />
      </SettingsGroup>
    </>
  );
}
