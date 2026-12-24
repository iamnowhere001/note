/** 桌面端首次连接服务器时，把「仅本机（local）」库里的笔记并入该服务器对应的本地库（纯函数，可单测）。 */
import type { LocalNote } from '@note/sync';
import type { SnapshotData } from '../store/sqlite-protocol.ts';

export interface DesktopMergeResult {
  snapshot: SnapshotData;
  addedNotes: number;
  addedSetting: boolean;
}

/**
 * 合并规则（ADR-0005：分库不混游标，但允许用户把本机笔记带入新服务器）：
 * - 目标库已有的 id 一律不覆盖（可能是该服务器上更新过的版本）；
 * - 源库独有笔记按源 localEditSeq 顺序追加进目标库，重置为未同步状态（serverRev=0 / dirty / neverSynced / 新 localEditSeq）；
 * - 不搬运源库的 pending（baseRev 属于另一个库）、游标与限流元数据；
 * - 目标库还没有设置时，把源库设置作为待同步设置带入。
 */
export function mergeLocalIntoRemote(target: SnapshotData, source: SnapshotData): DesktopMergeResult {
  const snapshot: SnapshotData = structuredClone(target);
  let maxSeq = 0;
  for (const n of Object.values(snapshot.notes)) maxSeq = Math.max(maxSeq, n.localEditSeq);
  for (const p of Object.values(snapshot.pending)) maxSeq = Math.max(maxSeq, p.editSeq);

  const incoming = Object.values(source.notes)
    .filter((n) => !(n.id in snapshot.notes))
    .sort((a, b) => a.localEditSeq - b.localEditSeq || a.updatedAt - b.updatedAt || a.id.localeCompare(b.id));

  for (const src of incoming) {
    maxSeq += 1;
    const note: LocalNote = {
      ...structuredClone(src),
      serverRev: 0,
      dirty: true,
      localEditSeq: maxSeq,
      neverSynced: true,
    };
    snapshot.notes[note.id] = note;
  }

  let addedSetting = false;
  if (snapshot.setting === null && source.setting !== null) {
    snapshot.setting = {
      value: structuredClone(source.setting.value),
      serverRev: 0,
      dirty: true,
      localEditSeq: 1,
      pending: null,
    };
    addedSetting = true;
  }

  return { snapshot, addedNotes: incoming.length, addedSetting };
}