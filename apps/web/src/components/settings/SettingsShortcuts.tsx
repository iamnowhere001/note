/** 设置 · 快捷键（M85-01）：场景化速查（目录单一事实来源 + 关键词/场景筛选 + 「按一下试试」）+ 桌面端快捷记录预设键帽单选与语音便签 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { PLATFORM_COPY, type SettingsPlatform } from '../../design/platformCopy.ts';
import { scProbeHit, scProbeMiss, scResultCount } from '../../design/settingsCopy.ts';
import {
  chordLabel,
  chordSpoken,
  countShortcutRows,
  eventKeys,
  eventSignature,
  filterShortcutGroups,
  matchShortcutRows,
  platformFromNavigator,
  shortcutRowKeys,
  shortcutScenes,
  type ShortcutPlatform,
  type ShortcutRow,
  type ShortcutSceneId,
} from '../../domain/shortcuts/catalog.ts';
import { readCaptureShortcut, writeCaptureShortcut } from '../../domain/prefs/shortcutPrefs.ts';
import { tauriInvoke } from '../../app/tauri.ts';
import { dictationAvailable, readVoiceEnabled, writeVoiceEnabled } from '../../capture/dictation.ts';
import { IconClose, IconKeyboard, IconSearch } from '../icons/Icon.tsx';
import { SettingsGroup, SettingsRow, Switch } from './SettingsPrimitives.tsx';
import { ShortcutKeycaps } from '../shortcuts/ShortcutKeycaps.tsx';
import { ShortcutPresetPicker } from '../shortcuts/ShortcutPresetPicker.tsx';
import { useShortcutProbe } from '../shortcuts/useShortcutProbe.ts';

function currentPlatform(): ShortcutPlatform {
  const raw = typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent || '';
  return platformFromNavigator(raw);
}

interface ProbeResult {
  /** 按下的组合文本（⌘F / Ctrl+F） */
  label: string;
  rowIds: string[];
  hitLabel: string | null;
}

export function SettingsShortcuts({
  desktop,
  platform: settingsPlatform,
}: {
  desktop: boolean;
  platform: SettingsPlatform;
}) {
  const platform = useMemo(currentPlatform, []);
  const [accelerator, setAccelerator] = useState(readCaptureShortcut);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(() => readVoiceEnabled());
  const [query, setQuery] = useState('');
  const [scene, setScene] = useState<ShortcutSceneId>('all');
  const [listening, setListening] = useState(false);
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const results = useMemo(
    () => filterShortcutGroups({ query, scene, platform, desktop, accelerator }),
    [query, scene, platform, desktop, accelerator],
  );
  const matchCount = countShortcutRows(results);
  const filtering = query.trim().length > 0 || scene !== 'all';
  const hitIds = useMemo(() => new Set(probe?.rowIds ?? []), [probe]);

  const exitProbe = useCallback(() => {
    setListening(false);
    setProbe(null);
  }, []);

  const toggleProbe = () => {
    if (listening) {
      exitProbe();
      return;
    }
    setQuery('');
    setScene('all');
    setProbe(null);
    setListening(true);
  };

  const onProbePress = useCallback(
    (e: KeyboardEvent) => {
      const like = {
        key: e.key,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        isComposing: e.isComposing || e.keyCode === 229,
      };
      const signature = eventSignature(like, platform);
      if (signature === null) return;
      const label = chordLabel(eventKeys(like, platform), platform);
      const hits = matchShortcutRows(signature, { platform, desktop, accelerator });
      setQuery('');
      setScene('all');
      setProbe({ label, rowIds: hits.map((r) => r.id), hitLabel: hits[0]?.label ?? null });
    },
    [platform, desktop, accelerator],
  );

  useShortcutProbe({ listening, onPress: onProbePress, onExit: exitProbe });

  // 命中后把第一行滚入视野（减少动效偏好下直接定位）
  useEffect(() => {
    if (!probe || probe.rowIds.length === 0) return;
    const first = rootRef.current?.querySelector<HTMLElement>(`[data-shortcut-row="${probe.rowIds[0]}"]`);
    if (!first) return;
    const reduce =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    first.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }, [probe]);

  const changeShortcut = (next: string) => {
    if (busy || next === accelerator) return;
    setBusy(true);
    setError(null);
    void tauriInvoke('set_capture_shortcut', { accelerator: next })
      .then(() => {
        writeCaptureShortcut(next);
        setAccelerator(next);
      })
      .catch(() => setError(COPY.scCaptureConflict))
      .finally(() => setBusy(false));
  };

  const resetFilters = () => {
    setQuery('');
    setScene('all');
    setProbe(null);
    setListening(false);
  };

  const captureRow = (row: ShortcutRow) => (
    <SettingsRow
      key={row.id}
      rowId={row.id}
      title={row.label}
      desc={row.desc}
      stack
      className={hitIds.has(row.id) ? 'is-sc-hit' : undefined}
    >
      <div className="sc-preset-wrap">
        <ShortcutPresetPicker accelerator={accelerator} platform={platform} busy={busy} onChange={changeShortcut} />
        {error && (
          <p role="alert" className="sc-preset-error">
            {error}
          </p>
        )}
      </div>
    </SettingsRow>
  );

  const keyRow = (row: ShortcutRow) => (
    <SettingsRow
      key={row.id}
      rowId={row.id}
      title={row.label}
      desc={row.desc}
      // 带说明的行在窄屏折成上下两段，避免说明被键帽列挤成多行
      className={
        [row.desc ? 'is-mobile-stack' : '', hitIds.has(row.id) ? 'is-sc-hit' : ''].filter(Boolean).join(' ') ||
        undefined
      }
    >
      <ShortcutKeycaps
        chords={shortcutRowKeys(row, platform, accelerator)}
        spoken={row.chords.map((c) => chordSpoken(c, platform)).join(` ${COPY.scKeysOr} `)}
      />
    </SettingsRow>
  );

  let status = '';
  if (listening) {
    if (probe === null) status = COPY.scProbeWait;
    else if (probe.hitLabel !== null) status = scProbeHit(probe.label, probe.hitLabel, probe.rowIds.length);
    else status = scProbeMiss(probe.label);
  } else if (filtering && matchCount > 0) {
    status = scResultCount(matchCount);
  }

  const showVoice = desktop && dictationAvailable() && !filtering && !listening && probe === null;

  return (
    <div ref={rootRef} className="settings-shortcuts">
      <div className="sc-toolbar">
        <div className="sc-filter-row">
          <label className="sc-search">
            <span className="sr-only">{COPY.scFilterLabel}</span>
            <IconSearch size={16} className="sc-search-icon" />
            <input
              type="search"
              className="field sc-search-input"
              value={query}
              placeholder={listening ? COPY.scTryListening : COPY.scFilterPlaceholder}
              aria-label={COPY.scFilterLabel}
              readOnly={listening}
              onFocus={() => {
                if (listening) exitProbe();
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setProbe(null);
              }}
            />
            {query.length > 0 && !listening ? (
              <button
                type="button"
                className="sc-search-clear"
                aria-label={COPY.scFilterClear}
                title={COPY.scFilterClear}
                onClick={() => {
                  setQuery('');
                  setProbe(null);
                }}
              >
                <IconClose size={12} />
              </button>
            ) : null}
          </label>
          <button
            type="button"
            className={`sc-try${listening ? ' is-listening' : ''}`}
            aria-pressed={listening}
            onClick={toggleProbe}
          >
            <IconKeyboard size={16} />
            <span>{listening ? COPY.scTryListening : COPY.scTryStart}</span>
          </button>
        </div>
        <div className="sc-chips" role="group" aria-label={COPY.scFilterLabel}>
          {shortcutScenes(desktop).map((s) => (
            <button
              key={s.id}
              type="button"
              className={`sc-chip${scene === s.id ? ' is-active' : ''}`}
              aria-pressed={scene === s.id}
              onClick={() => {
                if (listening) exitProbe();
                setScene(s.id);
                setProbe(null);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        {(listening || status) && (
          <div className="sc-status" role="status" aria-live="polite">
            <span className="sc-status-text">{status}</span>
            {listening ? (
              <span className="sc-status-hint">
                <kbd className="kbd sc-key">Esc</kbd>
                {COPY.scTryExit}
              </span>
            ) : null}
          </div>
        )}
      </div>

      {filtering && matchCount === 0 && !listening ? (
        <div className="settings-empty sc-empty" role="status">
          <p className="sc-empty-title">{COPY.scFilterEmptyTitle}</p>
          <p className="sc-empty-hint">{COPY.scFilterEmptyHint}</p>
          <button type="button" className="settings-link" onClick={resetFilters}>
            {COPY.scFilterClear}
          </button>
        </div>
      ) : (
        results.map(({ group, rows }) => (
          <SettingsGroup
            key={group.id}
            label={group.label}
            action={group.hint ? <span className="sc-group-hint">{group.hint}</span> : undefined}
          >
            {rows.map((row) => (row.accelerator ? captureRow(row) : keyRow(row)))}
          </SettingsGroup>
        ))
      )}

      {showVoice && (
        <SettingsGroup label={COPY.voiceGroup} footnote={COPY.voiceInputHint}>
          <SettingsRow title={COPY.voiceInputLabel} desc={COPY.voiceInputDesc}>
            <Switch
              checked={voiceEnabled}
              label={COPY.voiceInputLabel}
              onChange={(next) => {
                writeVoiceEnabled(next);
                setVoiceEnabled(next);
              }}
            />
          </SettingsRow>
        </SettingsGroup>
      )}

      <p className="settings-footnote sc-footnote">
        {COPY.scHint}
        <br />
        {COPY.scFixedHint}
        {settingsPlatform === 'web' && (
          <>
            <br />
            {PLATFORM_COPY.scWebGlobalHint}
          </>
        )}
      </p>
    </div>
  );
}
