/** 设置 › 智能 · 功能开关与缓存用量文案（M104-04）：配置摘要、任务开关、缓存分类、用量账本与格式化 */
import { LLM_COPY, llmProviderPreset, type LlmProviderId } from './llmCopy.ts';
import type { LlmTaskDisplayId } from './llmTaskCopy.ts';
import { llmElapsedText } from './llmPlaygroundCopy.ts';

export const LLM_CONTROL_COPY = {
  editConfig: '修改配置',
  collapseConfig: '收起配置',
  summaryLabel: '当前配置',
  summaryDot: ' · ',
  profileDeleteConfirm: (title: string) => `删除「${title}」？已填的 API Key 也会一起清除。`,
  testNever: '尚未测试连接',
  testFailed: '上次连接失败',
  testOkPrefix: '连接正常',
  testOkSep: ' · ',
  featureGroup: 'AI 功能',
  featureGroupHint: '关掉某一项只隐藏它的入口，缓存保留。',
  featureClosedTag: '已关闭',
  cacheGroup: 'AI 缓存与用量',
  cacheTitle: 'AI 结果缓存',
  cacheClearAll: '全部清除',
  cacheClear: '清除',
  cacheEmpty: '没有可清除的 AI 缓存。',
  cacheCountPrefix: '共 ',
  cacheCountMid: ' 条 · ',
  cacheRuleTail: '；正文改了即失效，最多 100 条。',
  usageTitle: '本月用量',
  usageBadge: '只在这台设备',
  usageReset: '重置',
  usageEmpty: '还没有用量记录。',
  usageFoot: '用量只是本机记账（服务商返回 token 数时才有明细）：不上传、不进同步与备份。',
  usageTokensMissing: 'tokens 未提供',
  usageMissingTail: '次未返回 tokens',
  timesSuffix: ' 次',
  tokensSuffix: ' tokens',
  usageResetDone: '已重置本月用量。',
  cacheClearedAll: (count: number) => `已清除 ${count} 条 AI 缓存。`,
  cacheClearedCategory: (label: string, count: number) => `已清除 ${count} 条${zhSpace(label)}${label}缓存。`,
  cacheClearedNone: '没有可清除的 AI 缓存。',
} as const;

/** 已保存模型的可读名称：服务商 · 模型（模型为空时用「未填模型」占位） */
export function llmProfileLabel(profile: { provider: LlmProviderId; model: string }): string {
  const provider = llmProviderPreset(profile.provider).label;
  const model = profile.model.trim();
  return `${provider} · ${model.length > 0 ? model : LLM_COPY.llmProfileUntitled}`;
}

/** 拉丁字母开头的分类名（如「AI 批注」）与前后中文之间补一格空格 */
function zhSpace(label: string): string {
  return /^[A-Za-z]/.test(label) ? ' ' : '';
}

/** 缓存分类「清除」按钮的读屏名：如「清除 AI 批注」/「清除对读」 */
export function llmCacheClearLabel(label: string): string {
  return `${LLM_CONTROL_COPY.cacheClear}${zhSpace(label)}${label}`;
}

export interface LlmFeatureCopy {
  name: string;
  desc: string;
}

/** 功能开关行：名称与一句说明对齐审定设计稿 v2-02；当前只注册四个任务，后续任务在此补行 */
export const LLM_FEATURE_COPY: Record<LlmTaskDisplayId, LlmFeatureCopy> = {
  'annotation.single': { name: 'AI 批注', desc: '在这条笔记旁留一条行内批注。' },
  'annotation.pair': { name: '对读批注', desc: '把两条笔记放在一起，说说它们的异同。' },
  'annotation.weekly': { name: '周记批注', desc: '每周回顾顶部，给这一周写一段观察。' },
  'map.insight': { name: '认知地图解读', desc: '读懂地图上的高地与连线，给几行解读。' },
  'doc.selection': { name: '文档选区问 AI', desc: '选中一段，让它解释、反问或找相关卡片。' },
  'doc.digest': { name: '文档要点', desc: '把一篇文档提炼成三到五条要点。' },
  'doc.qa': { name: '文档问答', desc: '就这篇文档提问，回答带段落引用。' },
  'doc.polish': { name: '文档润色改写', desc: '选中一段，让它润色、精简、扩写或改写，确认后才替换。' },
  'related.pick': { name: '相关挑选', desc: '从想起的笔记里挑出最相关的三条，各给一句理由。' },
  'tag.suggest': { name: '标签建议', desc: '从已有标签里挑一两个适合这条笔记的，点了才加上。' },
  'weekly.page': { name: '本周一页', desc: '每周回顾里把这一周收成一页：关键词、三条要点和一个问题。' },
};

export type LlmCacheCopyId =
  | 'annotation.single'
  | 'annotation.pair'
  | 'annotation.weekly'
  | 'map.insight'
  | 'doc.selection'
  | 'doc.digest'
  | 'related.pick'
  | 'weekly.page'
  | 'legacy';

export const LLM_CACHE_CATEGORY_COPY: Record<LlmCacheCopyId, string> = {
  'annotation.single': 'AI 批注',
  'annotation.pair': '对读',
  'annotation.weekly': '周记',
  'map.insight': '地图',
  'doc.selection': '文档选区',
  'doc.digest': '文档要点',
  'related.pick': '相关挑选',
  'weekly.page': '本周一页',
  legacy: '旧版漫步',
};

export const LLM_USAGE_BUCKET_COPY: Record<string, string> = {
  'annotation.single': '批注',
  'annotation.pair': '对读',
  'annotation.weekly': '周记',
  'map.insight': '地图',
  'doc.selection': '文档',
  'doc.digest': '文档',
  'doc.polish': '文档',
  'related.pick': '联想',
  'tag.suggest': '标签',
  'weekly.page': '回顾',
  debug: '调试',
};

/** 缓存体积：小于 1 KB 用 B，其余保留一位小数 KB；非数或负数按 0 */
export function llmSizeText(bytes: number): string {
  const value = Number.isFinite(bytes) && bytes > 0 ? Math.round(bytes) : 0;
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
}

/** 缓存卡片副标题：共 N 条 · 约 X KB；正文改了即失效，最多 100 条。 */
export function llmCacheSubtitle(total: number, bytes: number): string {
  const C = LLM_CONTROL_COPY;
  const n = Number.isFinite(total) && total > 0 ? Math.round(total) : 0;
  return `${C.cacheCountPrefix}${n}${C.cacheCountMid}${llmSizeText(bytes)}${C.cacheRuleTail}`;
}

/** API Key 掩码：固定八个圆点 + 末四位（不足四位只显示圆点，不泄漏长度） */
export function llmKeyMask(apiKey: string): string {
  const trimmed = apiKey.trim();
  const tail = trimmed.length >= 4 ? trimmed.slice(-4) : '';
  return `••••••••${tail}`;
}

export interface LlmConnectionSummaryInput {
  status: { ok: boolean; elapsedMs: number } | null;
}

/** 摘要行的连接状态：尚未测试 / 上次失败 / 连接正常 · 耗时 */
export function llmConnectionText(status: LlmConnectionSummaryInput['status']): string {
  const C = LLM_CONTROL_COPY;
  if (!status) return C.testNever;
  if (!status.ok) return C.testFailed;
  return `${C.testOkPrefix}${C.testOkSep}${llmElapsedText(status.elapsedMs)}`;
}

function formatCount(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

/** 本月用量大字：N 次 · N tokens；一次都没拿到服务商 usage 时显示「tokens 未提供」而不是 0 */
export function llmUsageBigText(runs: number, tokens: number, missing: number): string {
  const C = LLM_CONTROL_COPY;
  const r = Number.isFinite(runs) && runs > 0 ? Math.round(runs) : 0;
  const t = Number.isFinite(tokens) && tokens > 0 ? Math.round(tokens) : 0;
  const m = Number.isFinite(missing) && missing > 0 ? Math.round(missing) : 0;
  if (r === 0) return `0${C.timesSuffix}${C.summaryDot}0${C.tokensSuffix}`;
  if (m >= r) return `${r}${C.timesSuffix}${C.summaryDot}${C.usageTokensMissing}`;
  return `${r}${C.timesSuffix}${C.summaryDot}${formatCount(t)}${C.tokensSuffix}`;
}

export function llmUsageMissingText(missing: number, runs: number): string | null {
  if (!Number.isFinite(missing) || missing <= 0 || missing >= runs) return null;
  return `另有 ${Math.round(missing)} ${LLM_CONTROL_COPY.usageMissingTail}`;
}

export function llmUsageBucketLabel(bucket: string): string {
  return LLM_USAGE_BUCKET_COPY[bucket] ?? bucket;
}

export function llmUsageDistributionText(rows: ReadonlyArray<{ bucket: string; runs: number }>): string | null {
  if (rows.length === 0) return null;
  return rows.map((row) => `${llmUsageBucketLabel(row.bucket)} ${row.runs}`).join(' · ');
}
