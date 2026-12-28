/**
 * 大模型任务 id 轻量清单：首屏的开关订阅只依赖本模块，
 * 不把任务注册表与各任务的提示词 / 解析 / 缓存模块带进首屏包（M104 / 首屏预算）。
 */
export const LLM_TASK_IDS = [
  'annotation.single',
  'annotation.pair',
  'annotation.weekly',
  'map.insight',
  'doc.selection',
  'doc.digest',
  'doc.qa',
  'doc.polish',
  'related.pick',
  'tag.suggest',
  'weekly.page',
] as const;

export type LlmTaskId = (typeof LLM_TASK_IDS)[number];

const TASK_ID_SET: ReadonlySet<string> = new Set(LLM_TASK_IDS);

/** 是否已登记的任务 id（运行时兜底；TS 调用方直接受 LlmTaskId 约束） */
export function isLlmTaskId(value: string): value is LlmTaskId {
  return TASK_ID_SET.has(value);
}