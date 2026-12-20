/** 回顾范围控件（回顾页「范围设置」面板内联使用；设置页的「每日回顾」已改用分组行布局） */
import { COPY, reviewAgeLabel } from '../design/copy.ts';
import { REVIEW_AGES, REVIEW_COUNTS, type ReviewAge, type ReviewCount, type ReviewPrefs } from '../domain/review/reviewPrefs.ts';
import type { TagCount } from '../domain/notes/view.ts';

interface ScopeProps {
  prefs: ReviewPrefs;
  tags: TagCount[];
  onChange: (next: ReviewPrefs) => void;
  idPrefix: string;
}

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
