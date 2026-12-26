/** 设置 › 智能 ·「AI 试一试」校样台专属文案与格式化（M104-03）：任务 id 标签在 llmTaskCopy.ts，错误文案复用 llmCopy.ts */

export const LLM_PLAY_CUSTOM_MAX = 500;

export const LLM_PLAYGROUND_COPY = {
  playGroup: 'AI 试一试',
  playGroupHint: '校样台 · 不写缓存、不动笔记',
  playTasksLabel: '任务',
  playSourceLabel: '素材来源',
  playSourceSample: '示例',
  playSourceMine: '我的笔记',
  playSourceCustom: '自己写',
  playRun: '运行',
  playRunning: '正在运行…',
  playRerun: '再跑一次',
  playRetry: '再试一次',
  playCopy: '复制',
  playCopied: '已复制',
  playExpand: '展开全文',
  playCollapse: '收起',
  playLeftTitle: '会发出去',
  playRightTitle: '模型回的',
  playPromptSizePrefix: '约 ',
  playPromptSizeSuffix: ' 字',
  playConfigMissing: '先在上面填好地址、模型与 Key，就能在这里试',
  playGoConfig: '去填写',
  playSwitchOff: '总开关关着：调试可用，正式入口不会出现',
  playEnableNow: '打开总开关',
  playIdle: '点「运行」，看看模型怎么回。',
  playSilenceAnnotation: '这一次没有批注。',
  playSilenceMap: '这一次没有解读。',
  playBadgeAnnotation: 'AI 批注',
  playBadgeMap: '地图解读',
  playMapNamesLabel: '高地重新命名',
  playMapNextLabel: '可以接着写',
  playWeekKeysLabel: '关键词',
  playSampleKicker: '当作一条新笔记',
  playSampleTabsLabel: '示例主题',
  playCustomLabel: '想试的内容',
  playCustomPlaceholder: '写一段想试的内容，最多 500 字',
  playMineLabel: '选一条最近的笔记（只读）',
  playMineSelectLabel: '我的笔记',
  playMineEmpty: '还没有笔记。可以先切到「示例」或「自己写」。',
  playContextPairPrefix: '对读：',
  playFootHint: '调试不写正式缓存，也不改动你的笔记；这次运行照常计入本机用量。',
  playParamsToggle: '本次参数（不改正式配置）',
  playParamsCollapse: '收起本次参数',
  playParamsNote: '只对这次运行生效，不会写回 AI 配置。',
  playParamTempLabel: 'temperature',
  playParamTempPlaceholder: '0–2，留空不发送',
  playParamMaxLabel: 'max_tokens',
  playParamMaxPlaceholder: '整数，留空不发送',
  playParamThinkingLabel: '思考模式',
  playParamFollow: '跟随任务',
  playParamOn: '开',
  playParamOff: '关',
  playHistoryLabel: '刚才的',
  playHistoryClear: '清空',
  playHistoryModelFallback: '已返回',
  playHistorySilence: '沉默',
  playHistoryError: '未完成',
  playStatusIdle: '等待运行',
  playStatusRunning: '正在运行…',
  playDonePrefix: '完成 · ',
  playSilencePrefix: '沉默 · ',
  playErrorPrefix: '未完成 · ',
  playTokensInputPrefix: '输入 ',
  playTokensOutputPrefix: '输出 ',
  playTokensMid: ' · ',
  playTokensTotalPrefix: '共 ',
  playTokensSuffix: ' tokens',
  playMsSuffix: ' 毫秒',
  playSecSuffix: ' 秒',
  playWeekContextPrefix: '本周 ',
  playWeekContextMid: ' 条笔记，会取 ',
  playWeekContextSuffix: ' 条片段',
  playMapContextPrefix: ' 条笔记汇成 ',
  playMapContextSuffix: ' 片高地',
} as const;

export type LlmPlayUsage = {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
};

export function llmElapsedText(ms: number): string {
  const value = Number.isFinite(ms) && ms > 0 ? ms : 0;
  if (value < 1000) return `${Math.max(1, Math.round(value))}${LLM_PLAYGROUND_COPY.playMsSuffix}`;
  return `${(value / 1000).toFixed(1)}${LLM_PLAYGROUND_COPY.playSecSuffix}`;
}

export function llmPromptSizeText(chars: number): string {
  const n = Number.isFinite(chars) && chars > 0 ? Math.round(chars) : 0;
  return `${LLM_PLAYGROUND_COPY.playPromptSizePrefix}${n}${LLM_PLAYGROUND_COPY.playPromptSizeSuffix}`;
}

export type LlmPlayStatus = 'idle' | 'running' | 'ok' | 'silence' | 'error';

export function llmPlayStatusText(status: LlmPlayStatus, elapsedMs = 0): string {
  const C = LLM_PLAYGROUND_COPY;
  if (status === 'idle') return C.playStatusIdle;
  if (status === 'running') return C.playStatusRunning;
  if (status === 'ok') return `${C.playDonePrefix}${llmElapsedText(elapsedMs)}`;
  if (status === 'silence') return `${C.playSilencePrefix}${llmElapsedText(elapsedMs)}`;
  return `${C.playErrorPrefix}${llmElapsedText(elapsedMs)}`;
}

/** 结果底部一行：输入 / 输出 tokens；只有 total 时显示「共 N tokens」；没有 usage 返回 null（不自己估算） */
export function llmTokensLine(usage?: LlmPlayUsage): string | null {
  if (!usage) return null;
  const C = LLM_PLAYGROUND_COPY;
  const parts: string[] = [];
  if (typeof usage.promptTokens === 'number' && Number.isFinite(usage.promptTokens)) {
    parts.push(`${C.playTokensInputPrefix}${usage.promptTokens}`);
  }
  if (typeof usage.completionTokens === 'number' && Number.isFinite(usage.completionTokens)) {
    parts.push(`${C.playTokensOutputPrefix}${usage.completionTokens}`);
  }
  if (parts.length > 0) return `${parts.join(C.playTokensMid)}${C.playTokensSuffix}`;
  if (typeof usage.totalTokens === 'number' && Number.isFinite(usage.totalTokens)) {
    return `${C.playTokensTotalPrefix}${usage.totalTokens}${C.playTokensSuffix}`;
  }
  return null;
}

export type LlmDebugOutcomeLabel = 'ok' | 'silence' | 'error';

/** 调试记录里的结果字：成功给模型名（无则「已返回」），沉默给「沉默」，失败给「未完成」 */
export function llmDebugOutcomeText(outcome: LlmDebugOutcomeLabel, model: string | null): string {
  const C = LLM_PLAYGROUND_COPY;
  if (outcome === 'ok') return model && model.trim().length > 0 ? model.trim() : C.playHistoryModelFallback;
  if (outcome === 'silence') return C.playHistorySilence;
  return C.playHistoryError;
}

export function llmDebugTokensText(totalTokens?: number): string | null {
  return typeof totalTokens === 'number' && Number.isFinite(totalTokens)
    ? `${totalTokens}${LLM_PLAYGROUND_COPY.playTokensSuffix}`
    : null;
}

export function llmClockText(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function llmNoteExcerpt(content: string, max = 24): string {
  const clean = content.replace(/[*_`>#]/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(1, max - 1))}…`;
}

export function llmPlayCustomCount(length: number): string {
  return `${length} / ${LLM_PLAY_CUSTOM_MAX}`;
}

export function llmPlayWeekContext(cards: number, snippets: number): string {
  const C = LLM_PLAYGROUND_COPY;
  return `${C.playWeekContextPrefix}${cards}${C.playWeekContextMid}${snippets}${C.playWeekContextSuffix}`;
}

export function llmPlayMapContext(notes: number, regions: number): string {
  const C = LLM_PLAYGROUND_COPY;
  return `${notes}${C.playMapContextPrefix}${regions}${C.playMapContextSuffix}`;
}

export function llmPlayPairContext(text: string): string {
  return `${LLM_PLAYGROUND_COPY.playContextPairPrefix}${llmNoteExcerpt(text, 42)}`;
}

export function llmPlayLiveText(elapsedMs: number): string {
  return `已返回（${llmElapsedText(elapsedMs)}）`;
}

export type LlmPlaygroundCopyPayload =
  | { kind: 'annotation'; text: string }
  | { kind: 'lines'; lines: readonly string[] }
  | { kind: 'map'; reading: string; names: ReadonlyArray<{ from: string; to: string }>; next?: readonly string[] };

/** 「复制」写进剪贴板的纯文本：批注只给正文；地图解读给解读正文 + 每片高地「原名称 → 新名称」+ 可以接着写 */
export function llmPlaygroundCopyText(payload: LlmPlaygroundCopyPayload): string {
  if (payload.kind === 'annotation') return payload.text;
  if (payload.kind === 'lines') return payload.lines.join('\n');
  const lines = [payload.reading, ...payload.names.map((item) => `${item.from} → ${item.to}`)];
  for (const next of payload.next ?? []) lines.push(`接着写：${next}`);
  return lines.filter((line) => line.length > 0).join('\n');
}