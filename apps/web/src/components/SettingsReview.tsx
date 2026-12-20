/** 设置 · 每日回顾：提醒开关、通知权限与选卡范围（偏好存设备本地，ADR-0009） */
import { useState } from 'react';
import { COPY, reviewAgeLabel, reviewCountLabel } from '../design/copy.ts';
import {
  REVIEW_AGES,
  REVIEW_COUNTS,
  readReviewPrefs,
  setReviewReminder,
  writeReviewPrefs,
  type ReviewAge,
  type ReviewCount,
  type ReviewPrefs,
} from '../domain/review/reviewPrefs.ts';
import type { TagCount } from '../domain/notes/view.ts';
import { Segmented, SelectField, SettingsGroup, SettingsRow, Switch } from './SettingsPrimitives.tsx';

function notificationPermission(): string {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export function SettingsReview({ tags }: { tags: TagCount[] }) {
  const [prefs, setPrefs] = useState<ReviewPrefs>(() => readReviewPrefs());
  const [permission, setPermission] = useState<string>(notificationPermission);

  const update = (next: ReviewPrefs) => {
    setPrefs(next);
    writeReviewPrefs(next);
  };

  const remindOn = prefs.remindAt !== null;

  return (
    <>
      <SettingsGroup label={COPY.reviewReminderGroup} footnote={COPY.reviewPrefsHint}>
        <SettingsRow title={COPY.reviewReminderLabel} desc={COPY.reviewReminderDesc}>
          <Switch
            checked={remindOn}
            label={COPY.reviewReminderLabel}
            onChange={(next) => update(setReviewReminder(prefs, next))}
          />
        </SettingsRow>
        {remindOn && (
          <SettingsRow title={COPY.reviewReminderTime}>
            <input
              type="time"
              className="field field-time"
              aria-label={COPY.reviewReminderTime}
              value={prefs.remindAt ?? ''}
              onChange={(e) => update({ ...prefs, remindAt: e.target.value || null })}
            />
          </SettingsRow>
        )}
        {remindOn && permission === 'default' && (
          <SettingsRow title={COPY.reviewNotifyLabel} desc={COPY.reviewNotifyDesc}>
            <button
              type="button"
              className="btn btn-line btn-sm"
              onClick={() => {
                void Notification.requestPermission().then(setPermission);
              }}
            >
              {COPY.reviewPrefsNotify}
            </button>
          </SettingsRow>
        )}
        {remindOn && permission === 'denied' && (
          <SettingsRow title={COPY.reviewNotifyLabel} desc={COPY.reviewNotifyDenied} />
        )}
      </SettingsGroup>

      <SettingsGroup label={COPY.reviewRhythmGroup} footnote={COPY.reviewRhythmHint}>
        <SettingsRow title={COPY.reviewRhythmLabel} desc={COPY.reviewRhythmDesc}>
          <Switch
            checked={prefs.rhythm}
            label={COPY.reviewRhythmLabel}
            onChange={(next) => update({ ...prefs, rhythm: next })}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup label={COPY.reviewScopeGroup}>
        <SettingsRow stack title={COPY.reviewPrefsScope} desc={COPY.reviewScopeDesc}>
          <SelectField
            ariaLabel={COPY.reviewPrefsScope}
            value={prefs.scopeTag ?? ''}
            onChange={(value) => update({ ...prefs, scopeTag: value || null })}
          >
            <option value="">{COPY.reviewScopeAll}</option>
            {tags.map((t) => (
              <option key={t.key} value={t.key}>
                #{t.name}
              </option>
            ))}
          </SelectField>
        </SettingsRow>
        <SettingsRow stack title={COPY.reviewPrefsCount} desc={COPY.reviewCountDesc}>
          <Segmented<ReviewCount>
            ariaLabel={COPY.reviewPrefsCount}
            value={prefs.count}
            options={REVIEW_COUNTS.map((n) => ({ value: n, label: reviewCountLabel(n) }))}
            onChange={(count) => update({ ...prefs, count })}
          />
        </SettingsRow>
        <SettingsRow stack title={COPY.reviewPrefsAge} desc={COPY.reviewAgeDesc}>
          <Segmented<ReviewAge>
            ariaLabel={COPY.reviewPrefsAge}
            value={prefs.minAgeDays}
            options={REVIEW_AGES.map((n) => ({ value: n, label: reviewAgeLabel(n) }))}
            onChange={(minAgeDays) => update({ ...prefs, minAgeDays })}
          />
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
