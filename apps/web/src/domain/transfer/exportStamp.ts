/** 上次导出备份的时间与文件信息（只存这台设备，用于设置「导入导出」展示） */
const KEY = 'note.lastExportAt';
const INFO_KEY = 'note.lastExportInfo';

export interface LastExportInfo {
  at: number;
  filename: string | null;
  bytes: number | null;
}

export function readLastExportAt(): number | null {
  try {
    const raw = localStorage.getItem(KEY);
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** 读取上次导出记录：旧版本只写了时间戳时仍返回 at，文件名与大小按 null 处理 */
export function readLastExportInfo(): LastExportInfo | null {
  const at = readLastExportAt();
  if (at === null) return null;
  try {
    const raw = localStorage.getItem(INFO_KEY);
    if (!raw) return { at, filename: null, bytes: null };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { at, filename: null, bytes: null };
    const rec = parsed as Record<string, unknown>;
    const sameTime = typeof rec.at === 'number' && Math.abs(rec.at - at) < 1;
    const filename = sameTime && typeof rec.filename === 'string' && rec.filename.trim() ? rec.filename : null;
    const bytes = sameTime && typeof rec.bytes === 'number' && Number.isFinite(rec.bytes) && rec.bytes > 0 ? rec.bytes : null;
    return { at, filename, bytes };
  } catch {
    return { at, filename: null, bytes: null };
  }
}

export function markExported(now: number, info?: { filename?: string; bytes?: number }): void {
  try {
    localStorage.setItem(KEY, String(now));
    if (info?.filename) {
      localStorage.setItem(
        INFO_KEY,
        JSON.stringify({
          at: now,
          filename: info.filename,
          bytes: typeof info.bytes === 'number' && Number.isFinite(info.bytes) && info.bytes > 0 ? info.bytes : null,
        }),
      );
    } else {
      localStorage.removeItem(INFO_KEY);
    }
  } catch {
    // 存储不可用时只是不记「上次导出」，不影响导出本身
  }
}
