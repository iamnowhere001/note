/** 每周逻辑备份的轻量节奏判断：独立成模块，避免 useSync 首屏静态带入整个备份构建器 */
import type { SyncMeta } from '@note/sync';

export const BACKUP_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

export function backupDateOf(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function shouldRunWeeklyBackup(meta: SyncMeta, now: number): boolean {
  if (meta.lastBackupAt === null) return true;
  return now - meta.lastBackupAt >= BACKUP_EVERY_MS;
}
