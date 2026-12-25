/** 设置 › 智能 ·「试一试」：示例 / 写一句 / 我的笔记三模式只读联想演示，展示共同标签与共同词线索（ADR-0055） */
import { useMemo, useState } from 'react';
import { annotTimeLabel } from '../../design/annotationCopy.ts';
import { COPY } from '../../design/copy.ts';
import {
  SMART_DEMO_CARDS,
  SMART_DEMO_SAMPLES,
  smartBodyExcerpt,
  smartMineMeta,
  smartHitCountLabel,
  smartSimilarityLabel,
  smartSimilarityWidth,
  type SmartDemoSampleId,
} from '../../design/smartCopy.ts';
import { findRelatedMatches, type RelatedMatch } from '../../domain/notes/related.ts';
import { splitCardTags, type NoteView } from '../../domain/notes/view.ts';
import { writeRelatedEnabled } from '../../domain/prefs/smartPrefs.ts';
import { Segmented, SettingsGroup } from './SettingsPrimitives.tsx';

export type SmartDemoMode = 'sample' | 'custom' | 'mine';

interface DemoHit {
  id: string;
  content: string;
  when?: string;
  percent: number;
  tags: string[];
  clues: string[];
}

const SAMPLE_POOL = SMART_DEMO_CARDS.map(({ id, content, createdAt }) => ({ id, content, createdAt }));
const SAMPLE_BY_ID = new Map<string, (typeof SMART_DEMO_CARDS)[number]>(SMART_DEMO_CARDS.map((card) => [card.id, card]));
const SAMPLE_OPTIONS = SMART_DEMO_SAMPLES.map((sample) => ({ value: sample.id, label: sample.label }));
const MODE_OPTIONS: Array<{ value: SmartDemoMode; label: string }> = [
  { value: 'sample', label: COPY.smartDemoModeSample },
  { value: 'custom', label: COPY.smartDemoModeCustom },
  { value: 'mine', label: COPY.smartDemoModeMine },
];

/** 从匹配结果还原可读标签名（sharedTags 存的是小写 key，展示用原文标签写法） */
function tagLabelsFor(content: string, keys: readonly string[]): string[] {
  const byKey = new Map(splitCardTags(content).tags.map((t) => [t.key, t.name]));
  return keys.map((k) => byKey.get(k) ?? k);
}

function toDemoHit(match: RelatedMatch, content: string, when?: string): DemoHit {
  return {
    id: match.id,
    content,
    when,
    percent: match.percent,
    tags: tagLabelsFor(content, match.sharedTags).slice(0, 2),
    clues: match.clues.slice(0, 2),
  };
}

interface Props {
  relatedEnabled: boolean;
  notes: readonly NoteView[];
  now: number;
}

export function SettingsSmartDemo({ relatedEnabled, notes, now }: Props) {
  const [mode, setMode] = useState<SmartDemoMode>('sample');
  const [sampleId, setSampleId] = useState<SmartDemoSampleId>(SMART_DEMO_SAMPLES[0].id);
  const [customText, setCustomText] = useState('');

  const sample = SMART_DEMO_SAMPLES.find((item) => item.id === sampleId) ?? SMART_DEMO_SAMPLES[0];

  // 「我的笔记」候选与真实联想弹窗同源：全部已写下且未删除的笔记（回收站与未解锁时间胶囊不参与）
  const openNotes = useMemo(
    () =>
      notes
        .filter((n) => n.deletedAt === null && (n.unlockAt == null || n.unlockAt <= now))
        .sort((a, b) => b.createdAt - a.createdAt),
    [notes, now],
  );
  const mineTarget = openNotes[0] ?? null;
  const mineCandidates = useMemo(() => openNotes.slice(1), [openNotes]);

  const targetText = useMemo(() => {
    if (mode === 'sample') return sample.text;
    if (mode === 'custom') return customText.slice(0, 500).trim();
    return mineTarget?.content ?? '';
  }, [mode, sample.text, customText, mineTarget]);

  const hits = useMemo<DemoHit[]>(() => {
    if (!relatedEnabled || targetText.trim().length === 0) return [];
    if (mode === 'sample' || mode === 'custom') {
      const pool = mode === 'sample' ? targetText : customText.slice(0, 500).trim();
      return findRelatedMatches({ id: 'smart-demo-target', content: pool, createdAt: 0 }, SAMPLE_POOL, { limit: 3 }).flatMap(
        (match) => {
          const card = SAMPLE_BY_ID.get(match.id);
          return card ? [toDemoHit(match, card.content)] : [];
        },
      );
    }
    if (!mineTarget) return [];
    return findRelatedMatches(mineTarget, mineCandidates, { limit: 3 }).flatMap((match) => {
      const note = mineCandidates.find((n) => n.id === match.id);
      return note ? [toDemoHit(match, note.content, annotTimeLabel(note.createdAt, now))] : [];
    });
  }, [relatedEnabled, mode, targetText, customText, mineTarget, mineCandidates, now]);

  return (
    <SettingsGroup label={COPY.smartDemoGroup} footnote={COPY.smartDemoFootnote}>
      {!relatedEnabled ? (
        <div className="smart-off-row">
          <div className="smart-off-main">
            <p className="smart-off-title">{COPY.smartDemoOffTitle}</p>
            <p className="smart-off-desc">{COPY.smartDemoOffDesc}</p>
          </div>
          <button type="button" className="btn btn-line btn-sm" onClick={() => writeRelatedEnabled(true)}>
            {COPY.smartDemoTurnOn}
          </button>
        </div>
      ) : (
        <div className="smart-demo-body">
          <div className="smart-demo-toolbar">
            <Segmented value={mode} options={MODE_OPTIONS} onChange={setMode} ariaLabel={COPY.smartDemoModeLabel} />
          </div>

          {mode === 'sample' && (
            <div className="smart-demo-source">
              <div className="smart-demo-target">
                <div className="smart-demo-target-head">
                  <span className="smart-demo-kicker">{COPY.smartDemoTargetLabel}</span>
                  <div className="smart-sample-tabs" role="group" aria-label={COPY.smartDemoPickerLabel}>
                    {SAMPLE_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className="smart-sample-tab"
                        aria-pressed={sample.id === option.value}
                        onClick={() => setSampleId(option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="smart-demo-text">{sample.text}</p>
              </div>
            </div>
          )}

          {mode === 'custom' && (
            <div className="smart-demo-source">
              <label className="smart-demo-input-label" htmlFor="smart-custom-input">
                {COPY.smartDemoCustomLabel}
              </label>
              <textarea
                id="smart-custom-input"
                className="field smart-demo-textarea"
                rows={2}
                value={customText}
                placeholder={COPY.smartDemoCustomPlaceholder}
                aria-label={COPY.smartDemoCustomLabel}
                onChange={(e) => setCustomText(e.target.value)}
              />
            </div>
          )}

          {mode === 'mine' && mineTarget && openNotes.length >= 2 ? (
            <div className="smart-demo-source">
              <div className="smart-demo-target">
                <div className="smart-demo-target-head">
                  <span className="smart-demo-kicker">{COPY.smartDemoMineLabel}</span>
                  <span className="smart-demo-pool-meta">{smartMineMeta(annotTimeLabel(mineTarget.createdAt, now), mineCandidates.length)}</span>
                </div>
                <p className="smart-demo-text">{smartBodyExcerpt(mineTarget.content, 120)}</p>
              </div>
            </div>
          ) : null}

          {mode === 'mine' && openNotes.length < 2 ? (
            <div className="smart-demo-empty-card" role="status">
              <p className="smart-off-title">{COPY.smartDemoMineNeedMoreTitle}</p>
              <p className="smart-off-desc">{COPY.smartDemoMineNeedMoreDesc}</p>
            </div>
          ) : mode === 'custom' && customText.trim().length === 0 ? (
            <p className="smart-demo-guide">{COPY.smartDemoCustomEmpty}</p>
          ) : (
            <div className="smart-demo-result">
              <div className="smart-demo-result-head">
                <span className="smart-demo-kicker">{COPY.smartDemoResultLabel}</span>
                <span className="smart-demo-count tabular">{hits.length}</span>
              </div>
              {hits.length === 0 ? (
                <p className="smart-demo-guide">{mode === 'mine' ? COPY.smartDemoMineEmpty : COPY.smartDemoResultEmpty}</p>
              ) : (
                <ul className="smart-demo-list">
                  {hits.map((hit) => (
                    <li key={hit.id} className="smart-demo-hit">
                      <div className="smart-demo-hit-main">
                        <span className="smart-demo-hit-text">{smartBodyExcerpt(hit.content)}</span>
                        <span className="smart-demo-clues">
                          {hit.tags.map((tag) => (
                            <span key={`tag-${tag}`} className="smart-clue is-tag">
                              #{tag}
                            </span>
                          ))}
                          {hit.clues.map((clue) => (
                            <span key={clue} className="smart-clue" title={COPY.smartClueWordTitle}>
                              {clue}
                            </span>
                          ))}
                          {hit.when ? <span className="smart-demo-hit-meta">{hit.when}</span> : null}
                        </span>
                      </div>
                      <div className="smart-demo-score">
                        <span className="smart-demo-bar" aria-hidden="true">
                          <span className="smart-demo-bar-fill" style={{ width: `${smartSimilarityWidth(hit.percent)}%` }} />
                        </span>
                        <span className="tabular">{smartSimilarityLabel(hit.percent)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
      {/* 读屏只播报结果数量，避免切换示例时朗读整列内容 */}
      <span className="sr-only" aria-live="polite">
        {relatedEnabled && targetText.trim().length > 0 ? smartHitCountLabel(hits.length) : ''}
      </span>
    </SettingsGroup>
  );
}
