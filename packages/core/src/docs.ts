/**
 * 知识库文档域共享常量与协议 schema（ADR-0050 / 设计 §5.3、§6.1）：
 * Worker 校验、客户端表单与待发队列共用同一份限额、图标白名单与 mutation 信封。
 * 长度按 UTF-16 码元（与 SQLite 文本/Zod string max 一致）。
 */
import { z } from 'zod';
import { uuidSchema } from './schemas.ts';

/** 限额初值（ADR-0050：spike 实测后再由后续 ADR 微调） */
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
  '📌',
  '📎',
  '🔖',
  '🗒',
  '📁',
  '📂',
  '🗂',
  '🧠',
  '💡',
  '🔭',
  '🌱',
  '🌿',
  '🍀',
  '🌸',
  '🌙',
  '⭐',
  '🔥',
  '⚡',
  '🎯',
  '🧭',
  '🏷',
  '🧩',
] as const;

export type DocIcon = (typeof DOC_ICONS)[number];

export const docIconSchema = z.enum(DOC_ICONS);

const nonNegInt = z.number().int().nonnegative();
const nullableTimestamp = nonNegInt.nullable();

/** 按 UTF-16 码元限长（Zod 默认按码点计，emoji 等代理对会少算） */
const boundedText = (max: number, label: string) =>
  z.string().refine((s) => s.length <= max, { message: `${label}最多 ${max} 码元` });

export const kbPutPayloadSchema = z.object({
  title: boundedText(DOC_LIMITS.kbTitle, '知识库名称').min(1),
  description: boundedText(DOC_LIMITS.kbDescription, '知识库描述'),
  icon: docIconSchema.nullable(),
  sortOrder: nonNegInt,
  pinned: z.boolean(),
  createdAt: nonNegInt,
  deletedAt: nullableTimestamp,
});

export const docPutPayloadSchema = z.object({
  kbId: uuidSchema,
  parentId: uuidSchema.nullable(),
  title: boundedText(DOC_LIMITS.docTitle, '文档标题'),
  content: boundedText(DOC_LIMITS.docContent, '文档正文'),
  icon: docIconSchema.nullable(),
  sortOrder: nonNegInt,
  pinned: z.boolean(),
  createdAt: nonNegInt,
  deletedAt: nullableTimestamp,
  conflictOf: uuidSchema.nullable(),
  attachmentIds: z.array(uuidSchema).max(DOC_LIMITS.attachmentIds),
});

export const kbPutMutationSchema = z.object({
  mutationId: uuidSchema,
  type: z.literal('kb.put'),
  kbId: uuidSchema,
  baseRev: nonNegInt,
  editSeq: nonNegInt.optional(),
  payload: kbPutPayloadSchema,
  clientAt: nonNegInt.optional(),
});

export const kbDeleteMutationSchema = z.object({
  mutationId: uuidSchema,
  type: z.literal('kb.delete'),
  kbId: uuidSchema,
  baseRev: nonNegInt,
  editSeq: nonNegInt.optional(),
  clientAt: nonNegInt.optional(),
});

export const docPutMutationSchema = z.object({
  mutationId: uuidSchema,
  type: z.literal('doc.put'),
  docId: uuidSchema,
  baseRev: nonNegInt,
  editSeq: nonNegInt.optional(),
  payload: docPutPayloadSchema,
  clientAt: nonNegInt.optional(),
});

export const docDeleteMutationSchema = z.object({
  mutationId: uuidSchema,
  type: z.literal('doc.delete'),
  docId: uuidSchema,
  baseRev: nonNegInt,
  editSeq: nonNegInt.optional(),
  clientAt: nonNegInt.optional(),
});

export const docMutationSchema = z.discriminatedUnion('type', [
  kbPutMutationSchema,
  kbDeleteMutationSchema,
  docPutMutationSchema,
  docDeleteMutationSchema,
]);

export type KbPutPayload = z.infer<typeof kbPutPayloadSchema>;
export type DocPutPayload = z.infer<typeof docPutPayloadSchema>;
export type DocMutationInput = z.infer<typeof docMutationSchema>;