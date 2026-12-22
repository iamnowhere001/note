/** 存储字节数格式化：1024 进制，保留一位小数并去掉多余的 .0（0 B / 512 B / 1.5 KB / 12.4 MB / 2.1 GB） */
/** 存储字节数：1024 进制，保留一位小数并去掉多余的 .0（0 B / 512 B / 1.5 KB / 12.4 MB / 2.1 GB） */
export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'] as const;
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, '');
  return `${text} ${units[unit] ?? 'TB'}`;
}
