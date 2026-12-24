/**
 * 请求侧协议 schema（Zod 单一来源：Worker 校验、客户端类型都由它派生）。
 * 与 schemas.ts 的常量/响应类型分离：Web 首屏只引用常量与类型，不打包文档校验代码。
 */
import { z } from 'zod';
import { docDeleteMutationSchema, docPutMutationSchema, kbDeleteMutationSchema, kbPutMutationSchema } from './docs.ts';
import { MAX_PULL_LIMIT, MAX_PUSH_LIMIT, SYNC_ENTITY_TYPES } from './schemas.ts';
import { graphemeLength, HARD_LENGTH_LIMIT } from './text.ts';
import { uuidSchema } from './uuid-schema.ts';

export const contentSchema = z
  .string()
  .refine((s) => graphemeLength(s) <= HARD_LENGTH_LIMIT, { message: `正文最多 ${HARD_LENGTH_LIMIT} 字` });

export const notePutPayloadSchema = z.object({
  content: contentSchema,
  createdAt: z.number().int().nonnegative(),
  pinned: z.boolean(),
  deletedAt: z.number().int().nonnegative().nullable(),
  conflictOf: uuidSchema.nullable(),
  attachmentIds: z.array(uuidSchema).max(9),
  /** 时间胶囊解锁时间（毫秒时间戳）；null/缺省 = 普通卡片 */
  unlockAt: z.number().int().nonnegative().nullable().optional(),
});

export const settingPutPayloadSchema = z.object({
  value: z.record(z.string(), z.unknown()),
});

export const mutationSchema = z.discriminatedUnion('type', [
  z.object({
    mutationId: uuidSchema,
    type: z.literal('note.put'),
    noteId: uuidSchema,
    baseRev: z.number().int().nonnegative(),
    editSeq: z.number().int().nonnegative().optional(),
    payload: notePutPayloadSchema,
    clientAt: z.number().int().nonnegative().optional(),
  }),
  z.object({
    mutationId: uuidSchema,
    type: z.literal('setting.put'),
    noteId: z.literal('settings'),
    baseRev: z.number().int().nonnegative(),
    editSeq: z.number().int().nonnegative().optional(),
    payload: settingPutPayloadSchema,
    clientAt: z.number().int().nonnegative().optional(),
  }),
  // 回收站彻底删除（ADR-0029）：物理删除服务端卡片并由 changes 下发 op=delete
  z.object({
    mutationId: uuidSchema,
    type: z.literal('note.delete'),
    noteId: uuidSchema,
    baseRev: z.number().int().nonnegative(),
    editSeq: z.number().int().nonnegative().optional(),
    clientAt: z.number().int().nonnegative().optional(),
  }),
  // 知识库文档域（ADR-0050 / M66-02）：加法接入，PROTOCOL_VERSION 保持 3
  kbPutMutationSchema,
  kbDeleteMutationSchema,
  docPutMutationSchema,
  docDeleteMutationSchema,
]);

export const pushRequestSchema = z.object({
  deviceId: z.string().min(8).max(64),
  mutations: z.array(mutationSchema).min(1).max(MAX_PUSH_LIMIT),
});

/** POST /api/v1/sync：一次请求完成「可选的一批 push + 一页 pull」（ADR-0035，协议 v3 增量） */
export const syncRequestSchema = z.object({
  deviceId: z.string().min(8).max(64),
  after: z.number().int().nonnegative(),
  limit: z.number().int().positive().max(MAX_PULL_LIMIT).optional(),
  mutations: z.array(mutationSchema).max(MAX_PUSH_LIMIT).optional(),
  entities: z.array(z.enum(SYNC_ENTITY_TYPES)).optional(),
});

export type NotePutPayload = z.infer<typeof notePutPayloadSchema>;
export type SettingPutPayload = z.infer<typeof settingPutPayloadSchema>;
export type MutationInput = z.infer<typeof mutationSchema>;
export type PushRequest = z.infer<typeof pushRequestSchema>;
export type SyncRequest = z.infer<typeof syncRequestSchema>;

