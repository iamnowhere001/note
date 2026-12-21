/** 上次导出备份的时间戳（只存这台设备，用于设置「导入导出」展示） */
const KEY = 'note.lastExportAt';

export function readLastExportAt(): number | null {
  try {
    const raw = localStorage.getItem(KEY);
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function markExported(now: number): void {
  try {
    localStorage.setItem(KEY, String(now));
  } catch {
    // 存储不可用时只是不记「上次导出」，不影响导出本身
  }
}