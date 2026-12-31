/**
 * 知识库文档域共享常量（无 Zod 依赖；Web 首屏只引用限额/图标时不打包协议校验代码）。
 */
export const DOC_LIMITS = {
  kbTitle: 120,
  kbDescription: 500,
  docTitle: 200,
  docContent: 300_000,
  docContentWarnAt: 240_000,
  attachmentIds: 30,
  treeDepth: 8,
  pushTextWeight: 200_000,
  pullPageBytes: 512 * 1024,
  historyCount: 30,
  historyBytes: 2 * 1024 * 1024,
  pasteHtmlBytes: 2 * 1024 * 1024,
  pasteImageBytes: 5 * 1024 * 1024,
  pasteImageCount: 20,
  pasteImageTotalBytes: 20 * 1024 * 1024,
} as const;

/** 应用统一图标预设白名单：48 个固定 emoji（标签/知识库/文档共用；服务端按枚举校验，不猜字素，ADR-0053） */
export const DOC_ICONS = [
  // 书册与记录
  '📘',
  '📗',
  '📙',
  '📕',
  '📒',
  '📓',
  '📔',
  '📚',
  '📖',
  '📝',
  '🗒',
  '📎',
  // 归档与标记
  '📌',
  '🔖',
  '📁',
  '📂',
  '🗂',
  '🏷',
  '🧩',
  // 思考与创作
  '🧠',
  '💡',
  '✍️',
  '🔭',
  '🧪',
  '🔧',
  '🎨',
  '💬',
  // 自然与灵感
  '🌱',
  '🌿',
  '🍀',
  '🌸',
  '🌙',
  '⭐',
  '🔥',
  '⚡',
  // 目标与生活
  '🎯',
  '🧭',
  '✅',
  '📥',
  '❤️',
  '💼',
  '💰',
  '📅',
  '🏠',
  '✈️',
  '🎓',
  '📈',
  // 安全
  '🔒',
] as const;

export type DocIcon = (typeof DOC_ICONS)[number];
