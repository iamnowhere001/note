/** 设置 · 通用 › 每日回顾分章：提醒开关、通知权限与选卡范围（偏好存设备本地，ADR-0009） */
import { useEffect, useState } from 'react';
import { COPY, reviewAgeLabel, reviewCountLabel } from '../../design/copy.ts';
import { reviewScopeMissingTag } from '../../design/settingsCopy.ts';
import {
  REVIEW_AGES,
  REVIEW_COUNTS,
  readReviewPrefs,
  setReviewReminder,
  writeReviewPrefs,
  type ReviewAge,
  type ReviewCount,
  type ReviewPrefs,
} from '../../domain/review/reviewPrefs.ts';
import { readDeskEnabled, writeDeskEnabled } from '../../domain/home/deskNotePrefs.ts';
import type { TagCount } from '../../domain/notes/view.ts';
import { Segmented, SelectField, SettingsGroup, SettingsRow, Switch } from './SettingsPrimitives.tsx';
import { isTauri } from '../../app/tauri.ts';
import { isAndroidShell } from '../../app/runtime.ts';
import { getAndroidNotificationPermission, requestAndroidNotificationPermission } from '../../app/androidReview.ts';
import { haptic } from '../../app/haptics.ts';
import {
  readHapticsEnabled,
  readRecapChipsEnabled,
  writeHapticsEnabled,
  writeRecapChipsEnabled,
} from '../../domain/prefs/androidPrefs.ts';

function notificationPermission(): string {
  // 桌面端提醒走系统通知（macOS）或应用内轻提示（Windows），不依赖浏览器 Notification 权限
  if (isTauri()) return 'unsupported';
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export function SettingsReview({ tags }: { tags: TagCount[] }) {
  const [prefs, setPrefs] = useState<ReviewPrefs>(() => readReviewPrefs());
  const [deskOn, setDeskOn] = useState(() => readDeskEnabled());
  const androidShell = isAndroidShell();
  const [permission, setPermission] = useState<string>(() => (androidShell ? 'default' : notificationPermission()));
  const [hapticsOn, setHapticsOn] = useState(() => readHapticsEnabled());
  const [recapOn, setRecapOn] = useState(() => readRecapChipsEnabled());

  // 通知权限状态：网页版读浏览器 Notification；Android 壳向原生查（系统弹窗关闭 / 授权回来时刷新）
  useEffect(() => {
    if (androidShell) {
      let alive = true;
      const sync = () => {
        void getAndroidNotificationPermission().then((state) => {
          if (alive) setPermission(state);
        });
      };
      sync();
      const onVisible = () => {
        if (document.visibilityState === 'visible') sync();
      };
      window.addEventListener('focus', sync);
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        alive = false;
        window.removeEventListener('focus', sync);
        document.removeEventListener('visibilitychange', onVisible);
      };
    }
    const sync = () => setPermission(notificationPermission());
    window.addEventListener('focus', sync);
    return () => window.removeEventListener('focus', sync);
  }, [androidShell]);

  const askNotification = () => {
    if (androidShell) {
      void requestAndroidNotificationPermission().then(setPermission);
      return;
    }
    void Notification.requestPermission().then(setPermission);
  };
  const notifyDesc = androidShell ? COPY.androidReviewNotifyDesc : COPY.reviewNotifyDesc;
  const notifyDenied = androidShell ? COPY.androidReviewNotifyDenied : COPY.reviewNotifyDenied;

  const update = (next: ReviewPrefs) => {
    setPrefs(next);
    writeReviewPrefs(next);
  };

  const remindOn = prefs.remindAt !== null;
  const scopeMissing = prefs.scopeTag !== null && !tags.some((t) => t.key === prefs.scopeTag);

  return (
    <section className="settings-chapter" aria-labelledby="settings-review-title">
      <header className="settings-chapter-head">
        <h2 id="settings-review-title" className="settings-chapter-title">
          {COPY.settingsSecReview}
        </h2>
        <p className="settings-chapter-sub">{COPY.settingsSecReviewSub}</p>
      </header>
      <div className="settings-chapter-body">
        <SettingsGroup
          label={COPY.reviewReminderGroup}
          footnote={androidShell ? COPY.androidReviewReminderHint : COPY.reviewPrefsHint}
        >
          <SettingsRow title={COPY.reviewReminderLabel} desc={COPY.reviewReminderDesc}>
            <Switch
              checked={remindOn}
              label={COPY.reviewReminderLabel}
              onChange={(next) => {
                update(setReviewReminder(prefs, next));
                if (next && androidShell) void requestAndroidNotificationPermission().then(setPermission);
              }}
            />
          </SettingsRow>
          {remindOn && (
            <SettingsRow title={COPY.reviewReminderTime}>
              <input
                type="time"
                className="field field-time"
                aria-label={COPY.reviewReminderTime}
                value={prefs.remindAt ?? ''}
                onChange={(e) => {
                  // 清空时间不等于关闭提醒：开关是唯一的关闭入口；空值触发一次重渲染恢复原时间
                  update(e.target.value ? { ...prefs, remindAt: e.target.value } : { ...prefs });
                }}
              />
            </SettingsRow>
          )}
          {remindOn && permission === 'default' && (
            <SettingsRow title={COPY.reviewNotifyLabel} desc={notifyDesc}>
              <button type="button" className="btn btn-line btn-sm" onClick={askNotification}>
                {COPY.reviewPrefsNotify}
              </button>
            </SettingsRow>
          )}
          {remindOn && permission === 'granted' && <SettingsRow title={COPY.reviewNotifyLabel} desc={notifyDesc} />}
          {remindOn && permission === 'denied' && <SettingsRow title={COPY.reviewNotifyLabel} desc={notifyDenied} />}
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
              {scopeMissing && prefs.scopeTag && (
                <option value={prefs.scopeTag}>{reviewScopeMissingTag(prefs.scopeTag)}</option>
              )}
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

        <SettingsGroup label={COPY.deskGroup}>
          <SettingsRow title={COPY.deskSettingLabel} desc={COPY.deskSettingDesc}>
            <Switch
              checked={deskOn}
              label={COPY.deskSettingLabel}
              onChange={(next) => {
                setDeskOn(next);
                writeDeskEnabled(next);
              }}
            />
          </SettingsRow>
        </SettingsGroup>

        {androidShell && (
          <SettingsGroup label={COPY.androidGroup}>
            <SettingsRow title={COPY.androidRecapTitle} desc={COPY.androidRecapDesc}>
              <Switch
                checked={recapOn}
                label={COPY.androidRecapTitle}
                onChange={(next) => {
                  setRecapOn(next);
                  writeRecapChipsEnabled(next);
                }}
              />
            </SettingsRow>
            <SettingsRow title={COPY.androidHapticsTitle} desc={COPY.androidHapticsDesc}>
              <Switch
                checked={hapticsOn}
                label={COPY.androidHapticsTitle}
                onChange={(next) => {
                  setHapticsOn(next);
                  writeHapticsEnabled(next);
                  if (next) haptic('selection');
                }}
              />
            </SettingsRow>
          </SettingsGroup>
        )}
      </div>
    </section>
  );
}
