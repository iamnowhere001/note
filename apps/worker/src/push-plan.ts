/**
 * push 批量裁决入口（协议 v3 / ADR-0023、ADR-0036；共享基座归位 M101-02）：纯规划层，不做任何 D1 往返。
 * 组合根职责：幂等判定（本请求内重复 / mutation_results 命中）+ PLANNERS 表逐条分发到
 * notes / settings 侧（push-plan-ops.ts）与文档域侧（push-plan-docs.ts）对等 planner；
 * 共享类型与写语句辅助在 push-plan-base.ts。所有写语句追加到同一个数组，交给外层 1 个 db.batch() 原子提交。
 */
import type { MutationInput } from '@note/core';
import type { DocRow, KbRow } from './docs-rows.ts';
import type { NoteRow, SettingRow } from './notes.ts';
import {
  duplicateResult,
  type PlanContext,
  type PlanCtx,
  type PlanOutcome,
  type PushResultOut,
} from './push-plan-base.ts';
import { planDocDelete, planDocPut, planKbDelete, planKbPut } from './push-plan-docs.ts';
import { planNoteDelete, planNotePut, planSettingPut } from './push-plan-ops.ts';
import type { D1PreparedStatement } from './types.ts';

export type { PlanContext, PlanOutcome, Prefetched, PushResultOut } from './push-plan-base.ts';

type Planners = {
  [K in MutationInput['type']]: (m: Extract<MutationInput, { type: K }>, ctx: PlanCtx) => PushResultOut;
};

/** 实体处理器表：两侧 planner 在此汇合（表内签名按类型精确收窄，调用处还原为联合入参） */
const PLANNERS: Planners = {
  'setting.put': planSettingPut,
  'note.delete': planNoteDelete,
  'note.put': planNotePut,
  'kb.put': planKbPut,
  'kb.delete': planKbDelete,
  'doc.put': planDocPut,
  'doc.delete': planDocDelete,
};

/** 单点分发：按 mutation.type 选 planner */
export function planMutation(m: MutationInput, ctx: PlanCtx): PushResultOut {
  const planner = PLANNERS[m.type] as (mutation: MutationInput, context: PlanCtx) => PushResultOut;
  return planner(m, ctx);
}

export function planBatch(mutations: MutationInput[], ctx: PlanContext): PlanOutcome {
  const statements: D1PreparedStatement[] = [];
  const results: PushResultOut[] = [];
  /** 批内已模拟的最新卡片 / 设置 / 知识库 / 文档状态（跨 mutation 生效，不写回数据库） */
  const noteStates = new Map<string, NoteRow | null>();
  const kbStates = new Map<string, KbRow | null>();
  const docStates = new Map<string, DocRow | null>();
  const kbDocs = new Map<string, Set<string>>();
  for (const [kbId, ids] of ctx.kbDocs) kbDocs.set(kbId, new Set(ids));
  let settingState: SettingRow | null = ctx.setting;
  /** 已处理过的 mutationId：同批重复出现时直接返回 duplicate */
  const processed = new Set<string>();

  const getDocState = (id: string): DocRow | null => (docStates.has(id) ? docStates.get(id) ?? null : ctx.docs.get(id) ?? null);
  const setDocState = (id: string, row: DocRow | null): void => {
    const prev = getDocState(id);
    if (prev && (!row || prev.kb_id !== row.kb_id)) kbDocs.get(prev.kb_id)?.delete(id);
    docStates.set(id, row);
    if (row) {
      const set = kbDocs.get(row.kb_id) ?? new Set<string>();
      set.add(id);
      kbDocs.set(row.kb_id, set);
    }
  };
  const planCtx: PlanCtx = {
    ...ctx,
    statements,
    getNoteState: (id) => (noteStates.has(id) ? noteStates.get(id) ?? null : ctx.notes.get(id) ?? null),
    setNoteState: (id, row) => {
      noteStates.set(id, row);
    },
    getSettingState: () => settingState,
    setSettingState: (row) => {
      settingState = row;
    },
    getKbState: (id) => (kbStates.has(id) ? kbStates.get(id) ?? null : ctx.kbs.get(id) ?? null),
    setKbState: (id, row) => {
      kbStates.set(id, row);
    },
    getDocState,
    setDocState,
    getKbDocs: (kbId) => kbDocs.get(kbId) ?? new Set<string>(),
  };
  const record = (mutationId: string, result: PushResultOut): void => {
    processed.add(mutationId);
    results.push(result);
  };

  for (const m of mutations) {
    // 1) 幂等：本请求内已处理过，或服务端已有回执
    if (processed.has(m.mutationId)) {
      results.push(duplicateResult(m, planCtx));
      continue;
    }
    if (ctx.mutationResults.has(m.mutationId)) {
      record(m.mutationId, duplicateResult(m, planCtx));
      continue;
    }
    // 2) 单点分发到 PLANNERS 表：setting.put / note.* / kb.* / doc.*
    record(m.mutationId, planMutation(m, planCtx));
  }

  return { results, statements };
}