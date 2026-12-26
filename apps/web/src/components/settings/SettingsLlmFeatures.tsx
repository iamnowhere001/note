/** 设置 › 智能 · 大模型功能开关（M104-04）：按任务注册表逐项开关；关闭只隐藏正式入口、不删缓存 */
import { useEffect, useState } from 'react';
import { LLM_CONTROL_COPY, LLM_FEATURE_COPY } from '../../design/llmControlCopy.ts';
import { LLM_TASK_DISPLAY } from '../../design/llmTaskCopy.ts';
import { LLM_TASK_IDS, type LlmTaskId } from '../../domain/ai/taskRegistry.ts';
import {
  readLlmTaskFlags,
  subscribeLlmTaskFlags,
  writeLlmTaskFlag,
  type LlmTaskFlagMap,
} from '../../domain/ai/taskFlags.ts';
import { SettingsGroup, SettingsRow, Switch } from './SettingsPrimitives.tsx';

export function SettingsLlmFeatures() {
  const [flags, setFlags] = useState<LlmTaskFlagMap>(readLlmTaskFlags);

  useEffect(() => subscribeLlmTaskFlags(() => setFlags(readLlmTaskFlags())), []);

  return (
    <SettingsGroup label={LLM_CONTROL_COPY.featureGroup} hint={LLM_CONTROL_COPY.featureGroupHint}>
      {LLM_TASK_IDS.map((id: LlmTaskId) => {
        const display = LLM_TASK_DISPLAY[id];
        const feature = LLM_FEATURE_COPY[id];
        return (
          <SettingsRow
            key={id}
            className="llm-feature-row"
            title={
              <span className="llm-feature-title">
                <span className={`llm-layer-tag ${display.layerClass}`}>{display.layerLabel}</span>
                <span>{feature.name}</span>
              </span>
            }
            desc={feature.desc}
          >
            <Switch
              checked={flags[id] !== false}
              label={feature.name}
              onChange={(next) => writeLlmTaskFlag(id, next)}
            />
          </SettingsRow>
        );
      })}
    </SettingsGroup>
  );
}