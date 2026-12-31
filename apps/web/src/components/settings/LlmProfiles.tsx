/** 设置 › 智能 · AI 配置：已保存的模型选择条（M182-01）——点选切换、添加、删除当前配置（行内确认） */
import { useEffect, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { LLM_CONTROL_COPY, llmProfileLabel } from '../../design/llmControlCopy.ts';
import { MAX_LLM_PROFILES, llmProviderPreset } from '../../design/llmCopy.ts';
import type { LlmProfile } from '../../domain/prefs/llmPrefs.ts';
import { IconCheck } from '../icons/Icon.tsx';
import { IconPlus } from '../icons/IconDocs.tsx';
import { SettingsInlineConfirm } from './SettingsPrimitives.tsx';

interface Props {
  profiles: readonly LlmProfile[];
  activeProfileId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRemove: () => void;
}

export function LlmProfiles({ profiles, activeProfileId, onSelect, onAdd, onRemove }: Props) {
  const [confirming, setConfirming] = useState(false);
  const activeProfile = profiles.find((profile) => profile.id === activeProfileId) ?? profiles[0];

  useEffect(() => {
    setConfirming(false);
  }, [activeProfileId]);

  const pick = (id: string) => {
    setConfirming(false);
    onSelect(id);
  };

  const remove = () => {
    setConfirming(false);
    onRemove();
  };

  return (
    <div className="llm-profiles">
      <div className="llm-profiles-head">
        <span className="llm-profiles-label">{COPY.llmProfilesLabel}</span>
        <button
          type="button"
          className="llm-profile-add"
          disabled={profiles.length >= MAX_LLM_PROFILES}
          onClick={() => {
            setConfirming(false);
            onAdd();
          }}
        >
          <IconPlus size={12} />
          {COPY.llmProfileAdd}
        </button>
      </div>
      <div className="llm-profile-list" role="group" aria-label={COPY.llmProfilesLabel}>
        {profiles.map((profile) => {
          const active = profile.id === activeProfileId;
          return (
            <button
              key={profile.id}
              type="button"
              className="llm-profile"
              aria-pressed={active}
              aria-label={llmProfileLabel(profile)}
              onClick={() => pick(profile.id)}
            >
              <span className="llm-profile-text" aria-hidden="true">
                <span className="llm-profile-provider">{llmProviderPreset(profile.provider).label}</span>
                <span className="llm-profile-model">{profile.model.trim() || COPY.llmProfileUntitled}</span>
              </span>
              {active ? <IconCheck size={12} className="llm-profile-check" /> : null}
            </button>
          );
        })}
      </div>
      {profiles.length >= MAX_LLM_PROFILES ? <p className="llm-hint">{COPY.llmProfileLimit}</p> : null}
      {confirming ? (
        <SettingsInlineConfirm
          text={LLM_CONTROL_COPY.profileDeleteConfirm(activeProfile ? llmProfileLabel(activeProfile) : '')}
          confirmLabel={COPY.llmProfileDeleteAction}
          busyLabel={COPY.llmProfileDeleteAction}
          danger
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      ) : profiles.length > 1 ? (
        <button type="button" className="llm-profile-remove" onClick={() => setConfirming(true)}>
          {COPY.llmProfileDelete}
        </button>
      ) : null}
    </div>
  );
}
