/**
 * 知识库文档域共享常量（无 Zod 依赖；Web 首屏只引用限额/图标时不打包协议校验代码）。
 */
export const DOC_LIMITS = {
  kbTitle: 120,
  kbDescription: 500,
  docTitle: 200,
  docContent: 100_000,
  docContentWarnAt: 80_000,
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

/** 知识库/文档图标白名单：32 个固定 emoji（服务端按枚举校验，不猜字素） */
export const DOC_ICONS = [
  '📘', '📗', '📙', '📕', '📒', '📓', '📔', '📚',
  '📖', '📝', '📌', '📎', '🔖', '🗒', '📁', '📂',
  '🗂', '🧠', '💡', '🔭', '🌱', '🌿', '🍀', '🌸',
  '🌙', '⭐', '🔥', '⚡', '🎯', '🧭', '🏷', '🧩',
] as const;

export type DocIcon = (typeof DOC_ICONS)[number];
