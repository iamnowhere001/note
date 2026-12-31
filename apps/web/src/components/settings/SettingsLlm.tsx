/** 设置 · 智能 · 大模型增强（可选，ADR-0032）：OpenAI 兼容 API 的入口与基础能力
 *  - 配置与 API Key 只存本机；默认关闭，配置完整才能打开；未打开时漫步/地图不显示任何大模型入口
 *  - 切换服务商时清空旧密钥，避免把上一家的密钥发给新端点；测试连接只发固定探针；清除缓存只清大模型批注/解读，不碰笔记 */
import { useEffect, useState, type KeyboardEvent } from 'react';
import { testLlmConnection } from '../../api/llm.ts';
import { COPY } from '../../design/copy.ts';
import { LLM_CONTROL_COPY, llmConnectionText, llmKeyMask } from '../../design/llmControlCopy.ts';
import {
  LLM_PROVIDER_PRESETS,
  llmErrorText,
  llmIssueText,
  llmMissingHint,
  llmProviderPreset,
  llmTestOk,
} from '../../design/llmCopy.ts';
import {
  chatCompletionsUrl,
  validateLlmConfig,
  type LlmConfig,
  type LlmConfigField,
} from '../../domain/ai/llmConfig.ts';
import {
  addLlmProfile,
  readLlmPrefs,
  readLlmTestStatus,
  removeLlmProfile,
  selectLlmProfile,
  subscribeLlmPrefs,
  writeLlmConfig,
  writeLlmEnabled,
  writeLlmTestStatus,
  type LlmPrefs,
  type LlmTestStatus,
} from '../../domain/prefs/llmPrefs.ts';
import { IconCheck, IconEye, IconEyeOff, IconLink, IconSparkles, IconSync } from '../icons/Icon.tsx';
import { LlmProfiles } from './LlmProfiles.tsx';
import { SelectField, SettingsGroup, Switch } from './SettingsPrimitives.tsx';

interface Feedback {
  kind: 'ok' | 'error' | 'note';
  text: string;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

export function SettingsLlm() {
  const [prefs, setPrefs] = useState<LlmPrefs>(readLlmPrefs);
  const [testStatus, setTestStatus] = useState<LlmTestStatus | null>(readLlmTestStatus);
  const [editing, setEditing] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [touched, setTouched] = useState<ReadonlySet<LlmConfigField>>(new Set());

  useEffect(() => subscribeLlmPrefs(() => setPrefs(readLlmPrefs())), []);

  const { enabled, config, profiles, activeProfileId } = prefs;
  const preset = llmProviderPreset(config.provider);
  const validation = validateLlmConfig(config);
  const stateText = enabled ? (validation.ok ? COPY.llmStateOn : COPY.llmStatePending) : COPY.llmStateOff;
  const stateOn = enabled && validation.ok;
  const showSummary = stateOn && !editing;
  const endpoint = chatCompletionsUrl(config.baseUrl);
  const showIssue = (field: LlmConfigField) => touched.has(field) && validation.issues.includes(field);
  const isMissing = (field: LlmConfigField) => !validation.ok && validation.issues.includes(field);
  const missingLabels = (['baseUrl', 'model', 'apiKey'] as const)
    .filter(isMissing)
    .map((field) =>
      field === 'baseUrl' ? COPY.llmBaseUrlLabel : field === 'model' ? COPY.llmModelLabel : COPY.llmKeyLabel,
    );

  const update = (patch: Partial<LlmConfig>) => {
    setTouched((prev) => {
      const next = new Set(prev);
      for (const key of Object.keys(patch)) {
        if (key === 'baseUrl' || key === 'model' || key === 'apiKey') next.add(key);
      }
      return next;
    });
    writeLlmConfig({ ...config, ...patch });
    setTestStatus(null);
    setFeedback(null);
  };

  const onProvider = (id: string) => {
    const next = llmProviderPreset(id);
    if (next.id === config.provider) return;
    const hadKey = config.apiKey.trim().length > 0;
    writeLlmConfig({ ...config, provider: next.id, baseUrl: next.baseUrl, model: next.model, apiKey: '' });
    setTestStatus(null);
    setTouched(new Set());
    setFeedback(hadKey ? { kind: 'note', text: COPY.llmProviderSwitched } : null);
  };

  const resetTransient = () => {
    setTouched(new Set());
    setFeedback(null);
    setTestStatus(null);
  };

  const onSelectProfile = (id: string) => {
    if (id === activeProfileId || !selectLlmProfile(id)) return;
    setEditing(false);
    resetTransient();
  };

  const onAddProfile = () => {
    if (!addLlmProfile()) return;
    setEditing(true);
    resetTransient();
  };

  const onRemoveProfile = () => {
    if (!removeLlmProfile(activeProfileId)) return;
    setEditing(false);
    resetTransient();
  };

  const onToggle = (next: boolean) => {
    if (next && !validation.ok) return;
    writeLlmEnabled(next);
    if (next) setEditing(false);
    setFeedback(null);
  };

  const onTest = async () => {
    if (!validation.ok || testing) return;
    setTesting(true);
    setFeedback(null);
    const started = nowMs();
    const res = await testLlmConnection(config);
    const elapsed = nowMs() - started;
    setTesting(false);
    const status: LlmTestStatus = {
      ok: res.ok,
      elapsedMs: elapsed,
      model: res.ok ? (res.model ?? config.model) : '',
      at: Date.now(),
    };
    writeLlmTestStatus(status);
    setTestStatus(status);
    setFeedback(
      res.ok
        ? { kind: 'ok', text: llmTestOk(res.model ?? config.model, elapsed) }
        : { kind: 'error', text: llmErrorText(res.code) },
    );
  };

  const onFieldKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    void onTest();
  };

  return (
    <SettingsGroup label={COPY.llmGroup} footnote={COPY.llmPrivacyNote}>
      <div className={`llm-card${stateOn ? ' is-on' : ''}`}>
        <div className="llm-head">
          <div className="llm-head-main">
            <span className="llm-head-mark" aria-hidden="true">
              <IconSparkles size={16} />
            </span>
            <div className="llm-head-copy">
              <div className="llm-head-title-row">
                <h3 className="llm-head-title">{COPY.llmSwitchLabel}</h3>
                <span className={`llm-state${stateOn ? ' is-on' : ''}`}>{stateText}</span>
              </div>
              <p className="llm-head-desc">{COPY.llmDesc}</p>
              {!validation.ok ? <p className="llm-enable-hint">{llmMissingHint(missingLabels)}</p> : null}
            </div>
          </div>
          <Switch
            checked={enabled}
            label={COPY.llmSwitchLabel}
            disabled={!enabled && !validation.ok}
            onChange={onToggle}
          />
        </div>

        <LlmProfiles
          profiles={profiles}
          activeProfileId={activeProfileId}
          onSelect={onSelectProfile}
          onAdd={onAddProfile}
          onRemove={onRemoveProfile}
        />

        {showSummary ? (
          <div className="llm-summary" aria-label={LLM_CONTROL_COPY.summaryLabel}>
            <div className="llm-fact">
              <span className="llm-fact-k">{COPY.llmProviderLabel}</span>
              <span className="llm-fact-v">{preset.label}</span>
            </div>
            <div className="llm-fact">
              <span className="llm-fact-k">{COPY.llmModelLabel}</span>
              <span className="llm-fact-v is-mono">{config.model}</span>
            </div>
            <div className="llm-fact">
              <span className="llm-fact-k">{COPY.llmKeyLabel}</span>
              <span className="llm-fact-v is-mono">{llmKeyMask(config.apiKey)}</span>
            </div>
            <span className="llm-summary-spacer" />
            <span className={`llm-conn${testStatus?.ok ? ' is-ok' : ''}`}>{llmConnectionText(testStatus)}</span>
            <button type="button" className="btn btn-text btn-sm llm-summary-edit" onClick={() => setEditing(true)}>
              {LLM_CONTROL_COPY.editConfig}
            </button>
          </div>
        ) : (
          <>
            <div className="llm-form">
              <div className="llm-grid-2">
                <div className="llm-field">
                  <span className="llm-label">{COPY.llmProviderLabel}</span>
                  <SelectField value={config.provider} onChange={onProvider} ariaLabel={COPY.llmProviderLabel}>
                    {LLM_PROVIDER_PRESETS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </SelectField>
                </div>

                <div className="llm-field">
                  <div className="llm-label-row">
                    <label className="llm-label" htmlFor="llm-model">
                      {COPY.llmModelLabel}
                    </label>
                    {isMissing('model') ? <span className="llm-missing-pill">{COPY.llmMissingBadge}</span> : null}
                  </div>
                  <input
                    id="llm-model"
                    type="text"
                    className="field llm-input"
                    aria-label={COPY.llmModelLabel}
                    aria-invalid={showIssue('model') || undefined}
                    aria-describedby={showIssue('model') ? 'llm-model-error' : undefined}
                    placeholder={COPY.llmModelPlaceholder}
                    value={config.model}
                    onChange={(e) => update({ model: e.target.value })}
                    onKeyDown={onFieldKeyDown}
                    spellCheck={false}
                    autoComplete="off"
                  />
                  {preset.models.length > 0 ? (
                    <div className="llm-model-quick" role="group" aria-label={COPY.llmModelQuickLabel}>
                      <span className="llm-quick-label">{COPY.llmModelQuickLabel}</span>
                      {preset.models.map((name) => (
                        <button
                          key={name}
                          type="button"
                          className="llm-model-chip"
                          aria-pressed={config.model === name}
                          onClick={() => update({ model: name })}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {showIssue('model') ? (
                    <p className="llm-field-error" id="llm-model-error">
                      {llmIssueText('model')}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="llm-field">
                <div className="llm-label-row">
                  <label className="llm-label" htmlFor="llm-base-url">
                    {COPY.llmBaseUrlLabel}
                  </label>
                  {isMissing('baseUrl') ? <span className="llm-missing-pill">{COPY.llmMissingBadge}</span> : null}
                </div>
                <input
                  id="llm-base-url"
                  type="url"
                  className="field llm-input"
                  aria-label={COPY.llmBaseUrlLabel}
                  aria-invalid={showIssue('baseUrl') || undefined}
                  aria-describedby={showIssue('baseUrl') ? 'llm-base-url-error' : undefined}
                  placeholder={COPY.llmBaseUrlPlaceholder}
                  value={config.baseUrl}
                  onChange={(e) => update({ baseUrl: e.target.value })}
                  onKeyDown={onFieldKeyDown}
                  spellCheck={false}
                  autoComplete="off"
                  inputMode="url"
                />
                {showIssue('baseUrl') ? (
                  <p className="llm-field-error" id="llm-base-url-error">
                    {llmIssueText('baseUrl')}
                  </p>
                ) : endpoint ? (
                  <p className="llm-endpoint">
                    {COPY.llmEndpointPrefix}
                    <span className="llm-endpoint-url">{endpoint}</span>
                  </p>
                ) : (
                  <p className="llm-hint">{COPY.llmBaseUrlDesc}</p>
                )}
              </div>

              <div className="llm-field">
                <div className="llm-label-row">
                  <label className="llm-label" htmlFor="llm-api-key">
                    {COPY.llmKeyLabel}
                  </label>
                  {isMissing('apiKey') ? <span className="llm-missing-pill">{COPY.llmMissingBadge}</span> : null}
                  {preset.keyUrl ? (
                    <a className="llm-key-link" href={preset.keyUrl} target="_blank" rel="noopener noreferrer">
                      {COPY.llmGetKey}
                      <IconLink size={12} />
                    </a>
                  ) : null}
                </div>
                <div className="settings-pw-wrap">
                  <input
                    id="llm-api-key"
                    type={showKey ? 'text' : 'password'}
                    className="field"
                    aria-label={COPY.llmKeyLabel}
                    aria-invalid={showIssue('apiKey') || undefined}
                    aria-describedby={showIssue('apiKey') ? 'llm-key-error' : undefined}
                    placeholder={COPY.llmKeyPlaceholder}
                    value={config.apiKey}
                    onChange={(e) => update({ apiKey: e.target.value })}
                    onKeyDown={onFieldKeyDown}
                    spellCheck={false}
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    className="settings-pw-toggle"
                    aria-label={showKey ? COPY.llmHideKey : COPY.llmShowKey}
                    title={showKey ? COPY.llmHideKey : COPY.llmShowKey}
                    aria-pressed={showKey}
                    onClick={() => setShowKey((value) => !value)}
                  >
                    {showKey ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                  </button>
                </div>
                {showIssue('apiKey') ? (
                  <p className="llm-field-error" id="llm-key-error">
                    {llmIssueText('apiKey')}
                  </p>
                ) : (
                  <p className="llm-hint">{COPY.llmKeyDesc}</p>
                )}
              </div>
            </div>

            <div className="llm-foot">
              <div className="llm-foot-top">
                <button
                  type="button"
                  className="btn btn-line btn-sm"
                  disabled={!validation.ok || testing}
                  onClick={() => void onTest()}
                >
                  {testing ? <IconSync size={14} className="sync-spin" /> : null}
                  {testing ? COPY.llmTesting : COPY.llmTest}
                </button>
                <div className="llm-feedback-slot">
                  {feedback ? (
                    <p className={`llm-feedback is-${feedback.kind}`} role="status" aria-live="polite">
                      {feedback.kind === 'ok' ? <IconCheck size={12} /> : null}
                      <span>{feedback.text}</span>
                      {feedback.kind === 'ok' && !enabled && validation.ok ? (
                        <button type="button" className="llm-inline-enable" onClick={() => onToggle(true)}>
                          {COPY.llmEnableNow}
                        </button>
                      ) : null}
                    </p>
                  ) : null}
                </div>
                {stateOn ? (
                  <button type="button" className="btn btn-text btn-sm llm-collapse" onClick={() => setEditing(false)}>
                    {LLM_CONTROL_COPY.collapseConfig}
                  </button>
                ) : null}
              </div>
              <p className="llm-note">{COPY.llmFootNote}</p>
            </div>
          </>
        )}
      </div>
    </SettingsGroup>
  );
}
