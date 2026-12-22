/** 随机漫步专属文案与模板（M41-01 / ADR-0027；并入 COPY，避免 copy.ts 触达 600 行红线）。 */
export const WALK_COPY = {
  walkModeLabel: '漫步步法',
  walkModeTrace: '循迹',
  walkModeDrift: '随缘',
  walkModeTraceDesc: '从一张旧卡片出发，沿着内容与标签的线索，走向和它相近的另一张；每一步都说明为什么走到这里。',
  walkModeDriftDesc: '不按任何算法，从范围里随机翻开一张；翻到哪张，就看哪张。',
  walkCoverTitle: '旧笔记里，还有没走完的线索',
  walkCoverSub: '不设终点。一步一张旧卡片，循着线索走，或者随缘翻。',
  walkCoverNote: '相关度与线索都在本机即时计算，不联网、不上传。',
  walkCoverStart: '开始漫步',
  walkFinish: '收步',
  walkBackStep: '退回上一步',
  walkAgain: '再走一程',
  walkDriftOne: '随缘再走一条',
  walkSummaryKicker: '漫步小结',
  walkSummaryTitle: '这一程，走到这里',
  walkSummaryNext: '走过的卡片都还在时间里，想它们了，随时再来。',
  walkFigureSteps: '走过',
  walkFigureStepsUnit: '步',
  walkFigureOldest: '最远的一张',
  walkFigureOldestUnit: '天前',
  walkFigureTags: '途经标签',
  walkFigureTagsUnit: '个',
  walkSummaryTagsLabel: '这一程的标签',
  walkSummaryListLabel: '这一程走过的卡片',
  walkSummaryResume: '从这一步继续走',
  walkTrailLabel: '漫步足迹',
  walkTrailCurrent: '当前',
  walkNextTitle: '从这里，还可以走向',
  walkNextLabel: '下一步的候选卡片',
  walkDeadEnd: '这里的线索走到头了',
  walkDeadEndHint: '没有找到还没走过的相关卡片。可以随缘再翻一张，或者收步看看这一程。',
  walkDeadEndSingle: '这个范围里只有这一张卡片，没有别的线索可以延伸。',
  walkClueStart: '起点',
  walkClueDrift: '随缘',
  walkClueTrace: '循迹',
  walkRelated: '相关度',
  walkNoClue: '内容相近',
  walkEmptyScope: '这个标签下还没有卡片。换个范围，或者先去记一张。',
  walkImageOnly: '只有图片，没有正文',
  walkKeysHint: '← 退回上一步 · → 下一条',
  walkMuseLabel: '沿途一问',
  walkMuseLocal: '本机提示',
  walkMuseAi: '大模型批注',
  walkMuseNext: '换一句',
  walkStepAria: '第 ',
  walkGuideSettingTitle: '漫步向导（沿途一问）',
  walkGuideSettingDesc: '随机漫步的每一步下方，给一句本机提示：从共享线索、写下的时间或卡片本身出发，换一句换一个角度。',
} as const;

/** 封面事实：可漫步张数与最早一张的天数（全为今天写下时换一句说法） */
export function walkCoverFacts(total: number, oldestDays: number): string {
  if (oldestDays <= 0) return `可漫步 ${total} 张 · 都是今天写下的`;
  return `可漫步 ${total} 张 · 最早的一张写于 ${oldestDays} 天前`;
}

/** 第 N 步 */
export function walkStepLabel(step: number): string {
  return `第 ${step} 步`;
}

/** 相关度：与设置页「相似 N%」同一把尺（余弦相似度 × 100） */
export function walkPercentLabel(percent: number): string {
  return `相关度 ${percent}%`;
}

/** 线索条开头：起点 / 随缘 / 循迹 */
export function walkClueLead(via: 'start' | 'drift' | 'trace', poolSize: number): string {
  if (via === 'start') return `起点 · 从 ${poolSize} 张卡片里随机翻开了这一张`;
  if (via === 'drift') return `随缘 · 从 ${poolSize} 张卡片里翻到了这一张`;
  return '循迹 · 从上一张走到这里';
}

/** 小结首句：走过 N 步，最远回到 N 天前 */
export function walkSummaryLine(steps: number, oldestDays: number): string {
  if (oldestDays <= 0) return `走过 ${steps} 步，读到的都是今天写下的卡片。`;
  return `走过 ${steps} 步，最远回到 ${oldestDays} 天前。`;
}

/** 足迹节点日期：同年只写月日，跨年补年份 */
export function walkTrailDate(ts: number, now: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() === new Date(now).getFullYear() ? `${mm}-${dd}` : `${d.getFullYear()}-${mm}-${dd}`;
}

/** 足迹两节点之间的连线标注：循迹写相关度，随缘写「随缘」 */
export function walkTrailLink(via: 'start' | 'drift' | 'trace', score: number | null): string {
  if (via === 'trace' && score !== null) return `${Math.round(Math.min(1, Math.max(0, score)) * 100)}%`;
  return via === 'drift' ? '随缘' : '';
}

/** 足迹节点读屏文案 */
export function walkTrailNodeLabel(step: number, date: string, current: boolean): string {
  const index = String(step).padStart(2, '0');
  // 以可见文本（序号 + 日期）开头，读屏名称包含可见文字（WCAG 2.5.3 label-content-name-mismatch）
  const head = `${index} ${date} · 第 ${step} 步`;
  return current ? `${head} · 当前` : `${head} · 回到这一步`;
}

/* ---------- 沿途一问（本机提示模板，后续可由大模型批注替换） ---------- */

export function walkMuseSharedClue(clue: string): string {
  return `「${clue}」在前后两张卡片里都出现过。现在的你，会怎么接着写？`;
}

export function walkMuseSharedTag(tag: string): string {
  return `关于 #${tag}，这次重读，你的想法和当时一样吗？`;
}

export function walkMuseQuestion(ageDays: number): string {
  return ageDays >= 30 ? `这张卡片当时留下的问题，隔了 ${ageDays} 天，有答案了吗？` : '这张卡片当时留下的问题，现在有答案了吗？';
}

export function walkMuseOldNote(ageDays: number): string {
  return `隔了 ${ageDays} 天再读，哪一句仍然站得住？`;
}

export function walkMuseShort(): string {
  return '把这张再展开三句：因为……所以……接下来……';
}

export function walkMuseNumber(): string {
  return '把这里的数字换成今天的，结论还成立吗？';
}

export function walkMusePair(): string {
  return '把前后两张放在一起读，中间缺的那句话是什么？';
}

export function walkMuseDefaults(): string[] {
  return [
    '如果只能从这张带走一句话，你会带走哪句？',
    '把这张讲给三个月后的自己听，你会怎么说？',
    '写下这张时的你，正在为什么事情发愁或高兴？',
    '这张卡片里有没有一句，值得抄下来贴在桌前？',
  ];
}

/** 提示词模板（仅供 `guide.ts` 的 `buildGuidePrompt` 使用；本版本不发送任何请求） */
export const WALK_GUIDE_PROMPT = {
  system:
    '你是一位克制、敏锐的阅读同伴。请只输出一句 40 字以内的中文提问或提醒，帮助作者重新想一下这张旧卡片；不要复述原文，不要编造卡片里没有的事实，不要说“作为 AI”。',
  cardLabel: '卡片',
  prevLabel: '上一张卡片',
  clueLabel: '共享线索',
  ageSuffix: '天前',
} as const;