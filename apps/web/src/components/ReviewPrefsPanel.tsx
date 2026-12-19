/** 回顾偏好设置（v3.0 §3.10 / ADR-0009）：范围标签、每日数量、最短卡片年龄、提醒时间 */
import { useState } from 'react';
import { COPY, reviewAgeLabel } from '../copy.ts';
import {
  REVIEW_AGES,
  REVIEW_COUNTS,
  readReviewPrefs,
  writeReviewPrefs,
  type ReviewAge,
  type ReviewCount,
  type ReviewPrefs,
} from '../reviewPrefs.ts';
import type { TagCount } from '../view.ts';

interface ScopeProps {
  prefs: ReviewPrefs;
  tags: TagCount[];
  onChange: (next: ReviewPrefs) => void;
  idPrefix: string;
}

/** 范围标签 + 每日数量 + 最短年龄：设置页与回顾页「范围设置」共用 */
export function ReviewScopeControls({ prefs, tags, onChange, idPrefix }: ScopeProps) {
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]" htmlFor={`${idPrefix}-scope`}>
        {COPY.reviewPrefsScope}
        <select
          id={`${idPrefix}-scope`}
          className="field"
          value={prefs.scopeTag ?? ''}
          onChange={(e) => onChange({ ...prefs, scopeTag: e.target.value || null })}
        >
          <option value="">{COPY.reviewScopeAll}</option>
          {tags.map((t) => (
            <option key={t.key} value={t.key}>
              #{t.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-6">
        <div>
          <div className="mb-1.5 text-[12.5px] text-[var(--ink-muted)]">{COPY.reviewPrefsCount}</div>
          <div className="seg" role="group" aria-label={COPY.reviewPrefsCount}>
            {REVIEW_COUNTS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={prefs.count === n}
                className="seg-btn"
                onClick={() => onChange({ ...prefs, count: n as ReviewCount })}
              >
                {n} 张
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-[12.5px] text-[var(--ink-muted)]">{COPY.reviewPrefsAge}</div>
          <div className="seg" role="group" aria-label={COPY.reviewPrefsAge}>
            {REVIEW_AGES.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={prefs.minAgeDays === n}
                className="seg-btn"
                onClick={() => onChange({ ...prefs, minAgeDays: n as ReviewAge })}
              >
                {reviewAgeLabel(n)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface PanelProps {
  tags: TagCount[];
}

/** 设置页「回顾」区块 */
export function ReviewPrefsPanel({ tags }: PanelProps) {
  const [prefs, setPrefs] = useState<ReviewPrefs>(() => readReviewPrefs());
  const [permission, setPermission] = useState<string>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const update = (next: ReviewPrefs) => {
    setPrefs(next);
    writeReviewPrefs(next);
  };

  return (
    <section aria-label={COPY.reviewPrefsSection}>
      <h2 className="eyebrow mb-3">{COPY.reviewPrefsSection}</h2>
      <div className="panel panel-pad flex flex-col gap-4">
        <ReviewScopeControls prefs={prefs} tags={tags} onChange={update} idPrefix="settings-review" />
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-[12.5px] text-[var(--ink-muted)]">
            {COPY.reviewPrefsRemindAt}
            <input
              type="time"
              className="field w-[140px]"
              value={prefs.remindAt ?? ''}
              onChange={(e) => update({ ...prefs, remindAt: e.target.value || null })}
            />
          </label>
          {prefs.remindAt && (
            <button type="button" className="btn btn-line btn-sm" onClick={() => update({ ...prefs, remindAt: null })}>
              {COPY.reviewPrefsRemindOff}
            </button>
          )}
          {permission === 'default' && prefs.remindAt && (
            <button
              type="button"
              className="btn btn-line btn-sm"
              onClick={() => {
                void Notification.requestPermission().then(setPermission);
              }}
            >
              {COPY.reviewPrefsNotify}
            </button>
          )}
        </div>
        <p className="text-[12px] leading-relaxed text-[var(--ink-muted)]">{COPY.reviewPrefsHint}</p>
      </div>
    </section>
  );
}
