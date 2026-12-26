/** 大模型任务的展示名与三层能力标签（M104-03 校样台与后续功能开关共用；与 domain/ai/taskRegistry 的任务 id 一一对应） */
export type LlmTaskDisplayId = 'annotation.single' | 'annotation.pair' | 'annotation.weekly' | 'map.insight' | 'doc.selection' | 'doc.digest' | 'doc.qa' | 'doc.polish' | 'related.pick' | 'tag.suggest' | 'weekly.page';
export type LlmTaskDisplayLayer = 'sidenote' | 'insight' | 'draft';

export interface LlmTaskDisplay {
  label: string;
  layer: LlmTaskDisplayLayer;
  layerLabel: string;
  layerClass: 'is-sidenote' | 'is-insight' | 'is-draft';
}

export const LLM_TASK_DISPLAY: Record<LlmTaskDisplayId, LlmTaskDisplay> = {
  'annotation.single': { label: '单卡批注', layer: 'sidenote', layerLabel: '旁注', layerClass: 'is-sidenote' },
  'annotation.pair': { label: '对读批注', layer: 'sidenote', layerLabel: '旁注', layerClass: 'is-sidenote' },
  'annotation.weekly': { label: '周记批注', layer: 'sidenote', layerLabel: '旁注', layerClass: 'is-sidenote' },
  'map.insight': { label: '地图解读', layer: 'insight', layerLabel: '洞见', layerClass: 'is-insight' },
  'doc.selection': { label: '文档选区', layer: 'sidenote', layerLabel: '旁注', layerClass: 'is-sidenote' },
  'doc.digest': { label: '文档要点', layer: 'insight', layerLabel: '洞见', layerClass: 'is-insight' },
  'doc.qa': { label: '文档问答', layer: 'insight', layerLabel: '洞见', layerClass: 'is-insight' },
  'doc.polish': { label: '选区润色', layer: 'draft', layerLabel: '起草', layerClass: 'is-draft' },
  'related.pick': { label: '相关挑选', layer: 'insight', layerLabel: '洞见', layerClass: 'is-insight' },
  'tag.suggest': { label: '标签建议', layer: 'insight', layerLabel: '洞见', layerClass: 'is-insight' },
  'weekly.page': { label: '本周一页', layer: 'insight', layerLabel: '洞见', layerClass: 'is-insight' },
};