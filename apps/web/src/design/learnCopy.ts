/** 学习模块界面文案：并入 copy.ts 的 COPY（COPY 仍是界面文案唯一出口；拆文件只为守住单文件 ≤ 600 行）。 */

export const LEARN_COPY = {
  navLearn: '学习',
  learnCoverKicker: '学习 · 九讲',
  learnQuote: '我们塑造了工具，工具也塑造了我们。',
  learnCoverSub: '九讲，关于什么是学习、学习什么，以及如何更高效地学。',
  learnStart: '从第一讲开始',
  learnContinue: '继续读',
  learnRestart: '从头再读',
  learnPracticeNext: '去练一练',
  learnRandom: '随机一讲',
  learnCheckEntry: '学习体检',
  learnCheckEntryAction: '开始体检',
  learnCheckEntrySub: '九道情境题，看看你的学习方式停在哪一格；结果只保存在这台设备。',
  learnCheckEntryHas: '查看结果',
  learnTriadLabel: '学习的三问：什么是学习、学习什么、如何高效学习',
  learnReadToggle: '标记已读',
  learnReadDone: '已读',
  learnCardPracticed: '已练过',
  learnAtlasLabel: '九讲地图',
  learnBackMap: '学习地图',
  learnConceptsLabel: '关键概念',
  learnThesisLabel: '核心命题',
  learnTakeaways: '带走三件事',
  learnToolNote: '工具的反身',
  learnPracticeKicker: '试一试',
  learnPracticeDone: '我练过了',
  learnPracticeDoneOn: '已练过 · 再按取消',
  learnBridgeTitle: '回到你的卡片',
  learnBridgeSub: '带着这一讲，回看你写过的卡片。',
  learnBridgeEmpty: '你的卡片里还没有和这一讲相遇的内容。带着这个问题写一张，过些天它会在回顾里回来找你。',
  learnBridgeEmptyAction: '去写一张',
  learnWriteTitle: '写一张卡片',
  learnWritePlaceholder: '用自己的话记一句，不必完整。',
  learnWriteHint: '会加上 #学习 标签，回到时间线。',
  learnWriteSubmit: '记下',
  learnWriteDone: '已记入你的卡片，过些天回顾里见。',
  learnWriteView: '去时间线看看',
  learnWriteFailed: '没有记下来，请再试一次。',
  learnPrev: '上一讲',
  learnNext: '下一讲',
  learnFinish: '读完，回到学习地图',
  learnAllDone: '九讲读完了',
  learnCheckTitle: '学习体检',
  learnCheckIntroTitle: '看看你的学习方式，停在哪一格',
  learnCheckIntroMeta: '约两分钟 · 没有对错 · 只保存在这台设备',
  learnCheckIntroBody: '每题选一个最接近你日常做法的选项。测完会得到三问画像，以及最值得先读的三讲。',
  learnCheckDimsLabel: '三问画像',
  learnCheckStart: '开始',
  learnCheckPrev: '上一题',
  learnCheckNext: '下一题',
  learnCheckFinish: '看结果',
  learnCheckResultTitle: '你的学习画像',
  learnCheckResultSub: '这不是考试，只是一面镜子。',
  learnCheckRecommendedTitle: '接下来，先读这三讲',
  learnCheckAgain: '再测一次',
  learnCheckBackMap: '回到学习地图',
} as const;

export function learnReadMeta(read: number, total: number): string {
  return `已读 ${read} / ${total}`;
}

export function learnPracticeMeta(practiced: number, total: number): string {
  return `练过 ${practiced} / ${total}`;
}

export function learnProgressSummary(read: number, practiced: number, total: number): string {
  return `已读 ${read} / ${total} · 练过 ${practiced} / ${total}`;
}

export function learnLessonMeta(order: number, total: number, minutes: number): string {
  return `第 ${order} / ${total} 讲 · 约 ${minutes} 分钟`;
}

export function learnKicker(ordinal: string, chapterName: string, order: number): string {
  return `${ordinal} · ${chapterName} · 第 ${order} 讲`;
}

export function learnMinutes(minutes: number): string {
  return `约 ${minutes} 分钟`;
}

export function learnPracticeTime(minutes: number): string {
  return `${minutes} 分钟`;
}

export function learnDotsAria(order: number, total: number, read: number): string {
  return `第 ${order} 讲，共 ${total} 讲，已读 ${read} 讲`;
}

export function learnBridgeCount(count: number): string {
  return `相关 ${count} 张`;
}

export function learnBridgeMore(total: number, shown: number): string {
  return `共 ${total} 张相关，先看最相关的 ${shown} 张`;
}

export function learnCheckProgress(step: number, total: number): string {
  return `第 ${step} / ${total} 题`;
}

export function learnCheckPercent(percent: number): string {
  return `${percent}%`;
}

export function learnCheckTakenAt(label: string): string {
  return `测于 ${label}`;
}

export function learnCheckQuestionMeta(questionNo: number, prompt: string): string {
  return `第 ${questionNo} 题 · ${prompt}`;
}

export function learnCheckReadFirst(title: string): string {
  return `先读 · ${title}`;
}

export function learnCheckLastSummary(dimensions: readonly { label: string; percent: number }[]): string {
  return `上次画像：${dimensions.map((dim) => `${dim.label} ${dim.percent}%`).join(' · ')}`;
}

/** 结果页的一句画像：先看是否都已成形，再看是否一样稳，最后点出底子与短板 */
export function learnCheckInsight(
  best: { label: string; score: number },
  weakest: { label: string; score: number },
): string {
  if (weakest.score >= 7) return '三问都已经成形，挑最想再往前走一步的一讲读。';
  if (best.score === weakest.score) return '三问走得一样稳，从推荐的第一讲开始读就好。';
  return `你已经有底子的是「${best.label}」，最值得先补的是「${weakest.label}」。`;
}
