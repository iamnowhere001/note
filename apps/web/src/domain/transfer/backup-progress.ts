/** 备份 ZIP 内的本机进度段：读取、校验与恢复，保持 backupImport 主体精简。 */
import {
  PROGRESS_FILE,
  applyProgressBundle,
  parseProgressJson,
  progressItemCount,
  type ProgressBundle,
  type ProgressStorage,
} from './progressBundle.ts';
import { sha256Hex } from './hash.ts';
import { defaultStorage } from '../common/storage.ts';

export type { ProgressBundle, ProgressStorage } from './progressBundle.ts';

export interface ProgressSegment {
  progress: ProgressBundle | null;
  bytes: Uint8Array | null;
  count: number;
}

const decoder = new TextDecoder();

export function readProgressSegment(files: ReadonlyArray<{ path: string; data: Uint8Array }>): ProgressSegment {
  const entry = files.find((f) => f.path === PROGRESS_FILE);
  if (!entry) return { progress: null, bytes: null, count: 0 };
  const progress = parseProgressJson(decoder.decode(entry.data));
  return { progress, bytes: entry.data, count: progress ? progressItemCount(progress) : 0 };
}

/** manifest 声明了 progress 计数时，要求备份内有合法进度且计数一致 */
export function progressDeclaredOk(segment: ProgressSegment | null, declared: number | undefined): boolean {
  if (declared === undefined) return true;
  const progress = segment?.progress ?? null;
  return progress !== null && declared === progressItemCount(progress);
}

export async function progressHashOk(
  segment: ProgressSegment | null,
  sha256: Record<string, string>,
): Promise<boolean> {
  const hash = sha256[PROGRESS_FILE]?.toLowerCase() ?? null;
  const bytes = segment?.bytes ?? null;
  if (bytes) return hash === null || (await sha256Hex(bytes)) === hash;
  return hash === null;
}

/** 备份含进度才写入（replace 替换 / merge 并入）；旧备份不触碰本机进度 */
export function applyBackupProgress(
  progress: ProgressBundle | null,
  mode: 'replace' | 'merge',
  storage?: ProgressStorage | null,
): void {
  if (!progress) return;
  applyProgressBundle(progress, mode, storage === undefined ? defaultStorage() : storage);
}
