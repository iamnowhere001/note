import { describe, expect, it } from 'vitest';
import {
  aboutLastChecked,
  aboutPublishedAt,
  aboutUpdateDownloadingTitle,
  aboutUpdateInstallingTitle,
  aboutUpdateReadyDesc,
  cloudBackupCountLabel,
  compareVersions,
  connectionInfoText,
  dataClearedLabel,
  dataImportedLabel,
  dataLastExportLabel,
  dataPackCounts,
  desktopMerged,
  devicePlatformLabel,
  deviceSeenLabel,
  formatLatencyMs,
  formatStorageBytes,
  imageCacheClearedLabel,
  imageCacheDesc,
  isServerOutdated,
  reviewScopeMissingTag,
  smartSimilarityLabel,
  smartSimilarityWidth,
  storageCardChip,
  storageImageChip,
  storagePercentLabel,
  storageQuotaLabel,
  storageTrashChip,
  storageUsedLabel,
  storageUsedPercent,
  syncProgressLabel,
  syncRevokeCurrentConfirm,
} from './settingsCopy.ts';
import { accountLastUsed, passwordNeedMore } from './accountSecurityCopy.ts';

describe('设置文案辅助', () => {
  it('连接信息文件只含地址、邮箱与协议，不含任何密钥/密码', () => {
    const text = connectionInfoText('https://note.example.workers.dev', 'owner@example.com', 1, '0.1.0');
    expect(text).toContain('https://note.example.workers.dev');
    expect(text).toContain('owner@example.com');
    expect(text).toContain('v1');
    expect(text).toContain('0.1.0');
    expect(text).not.toMatch(/token|password\s*[:=]/i);
  });

  it('首次带入笔记提示包含条数', () => {
    expect(desktopMerged(3)).toContain('3 条笔记');
  });

  it('版本号按数字段比较（0.10.0 > 0.9.0），服务端落后时提示过旧', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBe(1);
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
    expect(compareVersions('0.0.9', '0.1.0')).toBe(-1);
    expect(isServerOutdated('0.1.0', '0.2.0')).toBe(true);
    expect(isServerOutdated('0.2.0', '0.2.0')).toBe(false);
    expect(isServerOutdated(undefined, '0.2.0')).toBe(false);
  });

  it('撤销当前设备的确认文案提示会退出登录', () => {
    const confirm = syncRevokeCurrentConfirm('Mac 桌面端');
    expect(confirm).toContain('Mac 桌面端');
    expect(confirm).toContain('退出登录');
  });

  it('回顾范围标签已不存在时仍保留选项并明确标注', () => {
    expect(reviewScopeMissingTag('读书/认知')).toBe('#读书/认知（标签已不存在）');
  });

  it('设备最近活跃与平台文案：从未活跃单独说明，平台按中文展示', () => {
    const now = 10_000_000;
    expect(deviceSeenLabel(null, now)).toBe('尚未活跃');
    expect(deviceSeenLabel(now - 20_000, now)).toBe('最近活跃：刚刚');
    expect(deviceSeenLabel(now - 5 * 60_000, now)).toBe('最近活跃：5 分钟前');
    expect(devicePlatformLabel('desktop')).toBe('桌面端');
    expect(devicePlatformLabel('web')).toBe('网页端');
    expect(devicePlatformLabel('custom')).toBe('custom');
  });

  it('备份份数只在多于一份时追加，延迟按毫秒/秒格式化', () => {
    expect(cloudBackupCountLabel(0)).toBe('');
    expect(cloudBackupCountLabel(1)).toBe('');
    expect(cloudBackupCountLabel(3)).toBe(' · 共 3 份');
    expect(formatLatencyMs(0)).toBe('1 ms');
    expect(formatLatencyMs(42.4)).toBe('42 ms');
    expect(formatLatencyMs(1250)).toBe('1.3 s');
    expect(formatLatencyMs(Number.NaN)).toBe('');
  });

  it('存储字节按 1024 进制格式化，去掉多余的 .0 并保持合理精度', () => {
    expect(formatStorageBytes(Number.NaN)).toBe('0 B');
    expect(formatStorageBytes(-1)).toBe('0 B');
    expect(formatStorageBytes(0)).toBe('0 B');
    expect(formatStorageBytes(512)).toBe('512 B');
    expect(formatStorageBytes(1024)).toBe('1 KB');
    expect(formatStorageBytes(1536)).toBe('1.5 KB');
    expect(formatStorageBytes(12.4 * 1024 * 1024)).toBe('12.4 MB');
    expect(formatStorageBytes(2.1 * 1024 * 1024 * 1024)).toBe('2.1 GB');
    expect(formatStorageBytes(200 * 1024 * 1024)).toBe('200 MB');
  });

  it('存储占用进度与概览文案：缺失数据按 0 处理，百分比限制在 0–100', () => {
    expect(storageUsedPercent(null, null)).toBe(0);
    expect(storageUsedPercent(10, 0)).toBe(0);
    expect(storageUsedPercent(1, 3)).toBe(33);
    expect(storageUsedPercent(5, 3)).toBe(100);
    expect(storageUsedLabel('12.4 MB')).toBe('已用约 12.4 MB');
    expect(storageQuotaLabel('2.1 GB')).toBe('浏览器配额约 2.1 GB');
    expect(storagePercentLabel(33)).toBe('已用 33%');
    expect(storagePercentLabel(0, 0)).toBe('已用 0%');
    expect(storagePercentLabel(0, 1024)).toBe('已用不足 1%');
    expect(storageCardChip(25)).toBe('笔记 25 条');
    expect(storageTrashChip(2)).toBe('回收站 2 条');
    expect(storageImageChip(null, '0 B')).toBe('图片缓存统计中…');
    expect(storageImageChip(0, '0 B')).toBe('图片缓存 0 张');
    expect(storageImageChip(3, '1.2 MB')).toBe('图片缓存 3 张 · 1.2 MB');
  });

  it('导入导出文案：打包数量、上次导出、导入与清空结果', () => {
    expect(dataPackCounts(12, 3)).toBe('将打包 12 条笔记、3 张图片');
    expect(dataLastExportLabel(null, 1000)).toBe('尚未在这台设备导出过备份');
    expect(dataLastExportLabel(1000, 1000 + 5 * 60_000)).toBe('上次导出：5 分钟前');
    expect(dataImportedLabel(4)).toBe('已导入 4 条笔记。');
    expect(imageCacheDesc(0, '0 B')).toContain('暂无图片缓存');
    expect(imageCacheDesc(3, '1.2 MB')).toContain('3 张图片');
    expect(imageCacheDesc(3, '1.2 MB')).toContain('1.2 MB');
    expect(imageCacheClearedLabel(0)).toBe('没有可清理的图片缓存。');
    expect(imageCacheClearedLabel(3)).toBe('已清理 3 项图片缓存。');
    expect(dataClearedLabel(0)).toBe('本地数据已清空。');
    expect(dataClearedLabel(5)).toBe('已清空 5 条笔记与本地数据。');
  });

  it('本地智能相似度展示：百分比四舍五入并限制在 0–100，极小值保留可见宽度', () => {
    expect(smartSimilarityLabel(0.284)).toBe('相似 28%');
    expect(smartSimilarityLabel(0.875)).toBe('相似 88%');
    expect(smartSimilarityLabel(1.4)).toBe('相似 100%');
    expect(smartSimilarityLabel(-0.2)).toBe('相似 0%');
    expect(smartSimilarityLabel(Number.NaN)).toBe('相似 0%');
    expect(smartSimilarityWidth(0)).toBe(0);
    expect(smartSimilarityWidth(0.01)).toBe(6);
    expect(smartSimilarityWidth(0.5)).toBe(50);
    expect(smartSimilarityWidth(2)).toBe(100);
  });

  it('关于页更新状态：上次检查相对时间、发布时间与下载/安装/就绪文案', () => {
    const now = new Date(2026, 11, 21, 10, 0, 0).getTime();
    expect(aboutLastChecked(now - 20_000, now)).toBe('上次检查：刚刚');
    expect(aboutLastChecked(now - 5 * 60_000, now)).toBe('上次检查：5 分钟前');
    expect(aboutLastChecked(now - 3 * 3_600_000, now)).toBe('上次检查：3 小时前');
    const monthAgo = now - 30 * 3_600_000;
    const old = new Date(monthAgo);
    expect(aboutLastChecked(monthAgo, now)).toBe(
      `上次检查：${old.getMonth() + 1}月${old.getDate()}日 ${String(old.getHours()).padStart(2, '0')}:${String(old.getMinutes()).padStart(2, '0')}`,
    );
    expect(aboutLastChecked(now + 60_000, now)).toBe('上次检查：刚刚');
    expect(aboutPublishedAt(new Date(2026, 11, 21, 12, 0, 0).getTime() / 1000)).toBe('发布于 2026年12月21日');
    expect(aboutUpdateDownloadingTitle('0.2.0')).toBe('正在下载更新 v0.2.0…');
    expect(aboutUpdateInstallingTitle('0.2.0')).toBe('正在安装更新 v0.2.0…');
    expect(aboutUpdateReadyDesc('0.2.0')).toContain('重启 note 后生效');
    expect(aboutUpdateReadyDesc('0.2.0')).toContain('下次启动');
  });

  it('同步进度文案：尚无进展显示同步中，有进展显示已推与剩余条数', () => {
    expect(syncProgressLabel(0, 3040)).toBe('同步中…');
    expect(syncProgressLabel(40, 3000)).toBe('已推 40 条 · 剩余 3000 条');
    expect(syncProgressLabel(3040, 0)).toBe('已推 3040 条 · 剩余 0 条');
    expect(syncProgressLabel(10, -1)).toBe('已推 10 条 · 剩余 0 条');
  });

  it('账号与安全：密码还差位数与相对使用时间', () => {
    expect(passwordNeedMore(4)).toBe('还差 4 位（至少 12 位）');
    const now = 10_000_000;
    expect(accountLastUsed(null, now)).toBe('从未使用');
    expect(accountLastUsed(now - 20_000, now)).toBe('最近使用：刚刚');
    expect(accountLastUsed(now - 5 * 60_000, now)).toBe('最近使用：5 分钟前');
    expect(accountLastUsed(now - 3 * 3_600_000, now)).toBe('最近使用：3 小时前');
    expect(accountLastUsed(now - 2 * 86_400_000, now)).toBe('最近使用：2 天前');
  });
});