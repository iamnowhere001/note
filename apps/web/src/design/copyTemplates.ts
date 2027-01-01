/** 由 copy.ts 统一再导出的文案模板（只依赖限额常量，不反向引用 COPY）。 */
import { HARD_LENGTH_LIMIT } from '@note/core';

export function wordCountLabel(count: number): string {
  return `字数统计：${count}`;
}

export function reviewSubtitle(days: number, count: number): string {
  return `${days} 天前的笔记里挑 ${count} 条`;
}

export function reviewProgressLabel(index: number, total: number): string {
  return `第 ${index + 1} 条，共 ${total} 条`;
}

export function reviewAgeText(days: number): string {
  return `写于 ${days} 天前`;
}

export function reviewCharsLabel(chars: number): string {
  return `${chars} 字`;
}

export function reviewEmptyWait(days: number): string {
  return `再等 ${days} 天，最早的一条就会出现在这里。`;
}

export function reviewDoneSummary(count: number, chars: number, oldestDays: number): string {
  return `看了 ${count} 条，共 ${chars} 字 · 最早的一条写于 ${oldestDays} 天前`;
}

/** 回顾卡来由：上次看过它已满若干天（M173-04） */
export function reviewReasonAbsence(days: number): string {
  return `${days} 天没见`;
}

/** 回顾卡来由：这张卡的标签本周在别的笔记里也出现过（M173-04） */
export function reviewReasonWeeklyTag(tag: string): string {
  return `和本周 #${tag} 相邻`;
}

/** 首页桌边旧笺的「多久之前」（M173-05）：60 天内按天，一年内按月，再往上按年 */
export function deskAgeLabel(days: number): string {
  const d = Math.max(0, Math.floor(days));
  if (d === 0) return '今天';
  if (d < 60) return `${d} 天前`;
  if (d < 365) return `${Math.floor(d / 30)} 个月前`;
  return `${Math.floor(d / 365)} 年前`;
}

/** 问句信箱收起行的未答计数（M173-06） */
export function inboxCountLabel(count: number): string {
  return `未答 ${Math.max(0, Math.floor(count))} 问`;
}

/** 问句信箱超过一次展示上限时的提示（M173-06） */
export function inboxMoreLabel(count: number): string {
  return `还有 ${Math.max(0, Math.floor(count))} 问，先处理眼前这几条。`;
}

export function reviewAgeLabel(days: number): string {
  return `${days} 天`;
}

export function reviewCountLabel(count: number): string {
  return `${count} 条`;
}

export function heatCellTitle(date: string, count: number): string {
  return count > 0 ? `${date} · ${count} 条笔记` : `${date} · 没有记录`;
}

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

/** 由本地日期键得到星期名（按本地日历构造，避免 UTC 换算跨日） */
export function dateWeekday(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return WEEKDAY_NAMES[new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).getDay()]!;
}

export function dateFilterCount(count: number): string {
  return count > 0 ? `${count} 条笔记` : '没有笔记';
}

export function dateFilterSummary(date: string, count: number): string {
  return `${date} ${dateWeekday(date)} · ${dateFilterCount(count)}`;
}

/** 日签头计数：这一天写下的笔记则数（如 `3 则`） */
export function dayFolioCount(count: number): string {
  return `${count} 则`;
}

export function heatCellAria(date: string, count: number, selected: boolean, selectable = count > 0): string {
  const head = count > 0 ? `${date} ${dateWeekday(date)}，${count} 条笔记` : `${date} ${dateWeekday(date)}，没有记录`;
  if (!selectable) return `${head}，不可筛选`;
  return selected ? `${head}，已筛选；再按一下取消` : `${head}；按一下筛选这一天`;
}

export function heatCellTip(date: string, count: number, selected: boolean): string {
  const base = heatCellTitle(date, count);
  return selected ? `${base} · 已筛选` : base;
}

/** 统计页日期短标签：同年省略年份（如 `12月18日`），跨年补年份 */
export function statsDateLabel(date: string, now: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const base = `${m}月${d}日`;
  return y === new Date(now).getFullYear() ? base : `${y}年${base}`;
}

/** 日签年份前缀：2026 年 */
export function folioYearLabel(year: number | string): string {
  return `${year} 年`;
}

export function composerCountLabel(count: number): string {
  return `已输入 ${count} 字`;
}

/** 输入台可见字数：带单位，避免只看到一个孤零零的数字 */
export function composerCountShort(count: number): string {
  return `${count} 字`;
}

/** 发送键快捷键提示：按平台显示 ⌘ / Ctrl */
export function composerHintFor(modifier: string): string {
  return `${modifier} Enter 记下 · Enter 换行`;
}

export function statsStreakHint(longest: number): string {
  return longest > 0 ? `最长 ${longest} 天` : '从今天开始';
}

export function statsDaysHint(firstDate: string | null, now: number): string {
  return firstDate ? `始于 ${statsDateLabel(firstDate, now)}` : '还没有记录';
}

export function statsMaxDayHint(date: string | null, now: number): string {
  return date ? `发生在 ${statsDateLabel(date, now)}` : '还没有记录';
}

export function statsAvgHint(): string {
  return '按笔记正文去空白计';
}

export function statsHeatSummary(count: number, activeDays: number): string {
  return `共 ${count.toLocaleString('zh-CN')} 条 · 活跃 ${activeDays} 天`;
}

export function statsYearTotal(count: number, chars: number): string {
  return `共 ${count.toLocaleString('zh-CN')} 条 · ${chars.toLocaleString('zh-CN')} 字`;
}

export function statsMonthLabel(year: number, month: number): string {
  return `${year}年${month}月`;
}

export function statsDayAria(month: number, day: number, count: number): string {
  return count > 0 ? `${month}月${day}日，${count} 条笔记` : `${month}月${day}日，没有记录`;
}

export function statsDayTip(month: number, day: number, count: number, chars: number): string {
  return count > 0
    ? `${month}月${day}日 · ${count} 条 · ${chars.toLocaleString('zh-CN')} 字`
    : `${month}月${day}日 · 没有记录`;
}

export function statsBarTip(label: string, count: number, chars: number): string {
  return count > 0 ? `${label} · ${count} 条 · ${chars.toLocaleString('zh-CN')} 字` : `${label} · 没有记录`;
}

export function statsHourPeak(hour: number, count: number): string {
  return count > 0 ? `最常在 ${hour} 点记录 · ${count.toLocaleString('zh-CN')} 条` : `最常在 ${hour} 点记录`;
}

export function statsWeekdayPeak(label: string, count: number): string {
  return count > 0 ? `最常在${label}记录 · ${count.toLocaleString('zh-CN')} 条` : `最常在${label}记录`;
}

export function statsLengthMeta(count: number, total: number): string {
  return total > 0 ? `${count} 条 · ${Math.round((count / total) * 100)}%` : '0 条';
}

export function statsMonthDaysLabel(year: number, month: number): string {
  return `${year}年${month}月每日记录`;
}

export function statsHourTip(hour: number, count: number): string {
  return `${hour} 点 · ${count.toLocaleString('zh-CN')} 条`;
}

export function statsWeekdayTip(label: string, count: number): string {
  return `${label} · ${count.toLocaleString('zh-CN')} 条`;
}

export function tagComposerHint(tagName: string): string {
  return `自动加上 #${tagName} · 点击修改`;
}

export function randomHeroText(total: number): string {
  return `从 ${total} 条笔记里随机翻一条。`;
}

export function tagRenamePreview(count: number, merge: boolean): string {
  return merge ? `将把 ${count} 条笔记上的这个标签合并到目标标签` : `将改写 ${count} 条笔记上的标签`;
}

export function tagMovePreview(count: number, tagCount: number): string {
  return tagCount > 1 ? `将改写 ${count} 条笔记上的 ${tagCount} 个标签` : `将改写 ${count} 条笔记上的标签`;
}

export function tagDeleteIncludeChildren(count: number): string {
  return `同时删除子标签（${count} 个）`;
}

export function tagDeleteEmptyWarning(count: number): string {
  return `其中 ${count} 条笔记会变成空白。`;
}

export function tagDeletedToast(count: number): string {
  return count > 0 ? `已移除标签，改写了 ${count} 条笔记` : '已移除标签';
}

export function tagCountSummary(count: number, scope: 'subtree' | 'self' | 'leaf'): string {
  if (scope === 'subtree') return `${count} 条笔记（含子标签）`;
  if (scope === 'self') return `${count} 条笔记（仅此标签）`;
  return `${count} 条笔记`;
}

export function storageClearedCache(count: number): string {
  return count > 0 ? `已清理 ${count} 项本地图片缓存` : '没有可清理的图片缓存';
}

export function exportedTo(path: string): string {
  return `已导出到 ${path}`;
}

/** Android 导出落到系统「下载/note」目录（M185-03）：不展示应用私有路径，只给文件名 */
export function savedToDownloads(name: string): string {
  return `已保存到「下载/note」：${name}`;
}

/** 底部输入坞草稿摘要（M185-04）：只展示首行前 24 个字，空草稿返回空串 */
export function mobileDockDraftPreview(plain: string): string {
  const line = plain.replace(/\s+/g, ' ').trim();
  if (!line) return '';
  const chars = [...line];
  const head = chars.slice(0, 24).join('');
  return `继续写：${head}${chars.length > 24 ? '…' : ''}`;
}

export function flomoPreviewSummary(p: {
  parsedCount: number;
  newCount: number;
  duplicateCount: number;
  skippedCount: number;
}): string {
  return `识别 ${p.parsedCount} 条：新增 ${p.newCount} 条，重复 ${p.duplicateCount} 条，跳过 ${p.skippedCount} 条`;
}

export function trashDaysLeftText(days: number): string {
  return `还有 ${days} 天到期`;
}

export interface TrashCounts {
  notes: number;
  docs?: number;
  kbs?: number;
}

/** 回收站待清理数量的中文列表：1 条笔记、2 篇文档、1 个知识库 */
function trashCountParts(counts: number | TrashCounts): string[] {
  const notes = typeof counts === 'number' ? counts : counts.notes;
  const docs = typeof counts === 'number' ? 0 : (counts.docs ?? 0);
  const kbs = typeof counts === 'number' ? 0 : (counts.kbs ?? 0);
  const parts: string[] = [];
  if (notes > 0) parts.push(`${notes} 条笔记`);
  if (docs > 0) parts.push(`${docs} 篇文档`);
  if (kbs > 0) parts.push(`${kbs} 个知识库`);
  return parts;
}

/** 回收站顶部合计行：笔记 / 文档 / 知识库统一口径 */
export function trashLedgerText(counts: TrashCounts): string {
  return `待清理：${trashCountParts(counts).join('、')}`;
}

export function trashClearConfirmText(counts: number | TrashCounts): string {
  return `确定清空回收站中的 ${trashCountParts(counts).join('、')}吗？清空后不可恢复。`;
}

export function tagExported(filename: string): string {
  return `已导出 ${filename}`;
}

export function flomoImported(count: number, images = 0, failed = 0): string {
  const base = images > 0 ? `已导入 ${count} 条笔记（含 ${images} 张图片）` : `已导入 ${count} 条笔记`;
  return failed > 0 ? `${base}；${failed} 张图片处理失败未导入` : base;
}

export function flomoSkippedSummary(skipped: Array<{ reason: string }>): string {
  const counts = new Map<string, number>();
  for (const item of skipped) counts.set(item.reason, (counts.get(item.reason) ?? 0) + 1);
  return [...counts.entries()].map(([reason, count]) => `${reason} ${count} 条`).join('、');
}

export function flomoImagesIgnored(count: number): string {
  return `有 ${count} 张图片未随笔记导入（来自 HTML 单文件、远程地址、重复笔记或缺文件）`;
}

export function flomoImagesReady(count: number): string {
  return `将随笔记导入 ${count} 张图片`;
}

export function flomoMore(count: number): string {
  return `另有 ${count} 条未在预览中列出`;
}

export function topicDeletedToast(name: string): string {
  return `已删除主题「${name}」`;
}

export function topicSummary(count: number): string {
  return `保存的搜索 · ${count} 条笔记`;
}

/** 顶栏同步状态文案：协议过旧 / 仅本机 / 离线待同步 / 同步中 / 待同步 / 已同步 */

export function lengthLimitOver(current?: number): string {
  return typeof current === 'number'
    ? `正文最多 ${HARD_LENGTH_LIMIT} 字，当前 ${current} 字。`
    : `正文最多 ${HARD_LENGTH_LIMIT} 字。`;
}

/** 笔记标签跳转按钮的 title */

export function tagLinkTitle(name: string): string {
  return `查看标签 #${name}`;
}

/** 笔记图片缩略图的无障碍名称 */

export function trashOnlyHome(count: number): string {
  return `时间线里暂时没有笔记，回收站里还有 ${count} 条。`;
}

/** 搜索结果计数行 */

export function searchResultSummary(count: number, tag: string | null | undefined): string {
  const base = `${count} 条结果 · 本地搜索`;
  return tag ? `${base} · 标签 ${tag}` : base;
}

export function capsulesHint(count: number): string {
  return `时间胶囊 · ${count} 条封存中`;
}

export function onThisDayHint(count: number): string {
  return `那年今日 · ${count} 条`;
}

export function historySavedAtLabel(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 桌面端更新横幅标题：发现新版本 vX */

export function updateAvailableTitle(version: string): string {
  return `发现新版本 v${version}`;
}

/** 桌面端更新横幅标题：新版本 vX 已就绪 */

export function updateReadyTitle(version: string): string {
  return `新版本 v${version} 已就绪`;
}

/** 侧栏更新图标在就绪态的悬停提示：重启以升级到 0.2.18 */

export function updateRestartTip(version: string): string {
  return `重启以升级到 ${version}`;
}

/** 桌面端更新横幅标题：正在下载新版本 vX（百分比放在进度摘要里，避免读屏反复播报） */

export function updateDownloadingTitle(version: string): string {
  return `正在下载新版本 v${version}`;
}

/** 桌面端更新横幅标题：正在安装新版本 vX */

export function updateInstallingTitle(version: string): string {
  return `正在安装新版本 v${version}`;
}

/** 重启后的确认标题：已更新到 vX */

export function updateInstalledTitle(version: string): string {
  return `已更新到 v${version}`;
}

/** 重启后的确认说明：带来源版本时说明从哪一版更新而来 */

export function updateInstalledFromDesc(from: string, version: string): string {
  return `已从 v${from} 更新到 v${version}，可以继续记录了。`;
}

/** 更新包字节数：B / KB / MB / GB（MB 以上保留 1 位小数） */

export function updateBytesLabel(bytes: number): string {
  const value = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`;
  if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(1)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${Math.round(value)} B`;
}

/** 下载进度大小：已知总大小时「12.4 MB / 26.8 MB」，未知时「已下载 12.4 MB」 */

export function updateSizeLabel(downloaded: number, total: number | null): string {
  const done = updateBytesLabel(downloaded);
  if (total === null || total <= 0) return `已下载 ${done}`;
  return `${done} / ${updateBytesLabel(total)}`;
}

/** 下载速度：字节/秒 →「2.1 MB/s」；未知或非正数返回空串（不占位） */

export function updateSpeedLabel(speedBps: number | null): string {
  if (speedBps === null || !Number.isFinite(speedBps) || speedBps <= 0) return '';
  return `${updateBytesLabel(speedBps)}/s`;
}

/** 预计剩余时间：0 为「即将完成」，未知或超过 1 小时返回空串（不预估） */

export function updateEtaLabel(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds === 0) return '即将完成';
  if (seconds < 60) return `还剩 ${Math.ceil(seconds)} 秒`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return rest === 0 ? `还剩 ${minutes} 分钟` : `还剩 ${minutes} 分 ${rest} 秒`;
}

/** 更新进度摘要：「45% · 12.4 MB / 26.8 MB · 2.1 MB/s · 还剩 8 秒」（未知项自动省略） */

export function updateProgressSummary(
  percent: number | null,
  downloaded: number,
  total: number | null,
  speedBps: number | null,
  etaSeconds: number | null,
): string {
  const parts: string[] = [];
  if (percent !== null) parts.push(`${percent}%`);
  parts.push(updateSizeLabel(downloaded, total));
  const speed = updateSpeedLabel(speedBps);
  if (speed) parts.push(speed);
  const eta = updateEtaLabel(etaSeconds);
  if (eta) parts.push(eta);
  return parts.join(' · ');
}

/** 顶栏更新按钮的下载中文案：「下载中 42%」/「下载中…」 */

export function updateDownloadingBadge(percent: number | null): string {
  return percent === null ? '下载中…' : `下载中 ${percent}%`;
}

/** 进度条的无障碍说明：「45%，已下载 12.4 MB，共 26.8 MB」 */

export function updateProgressAria(percent: number | null, downloaded: number, total: number | null): string {
  const head =
    percent === null ? `已下载 ${updateBytesLabel(downloaded)}` : `${percent}%，已下载 ${updateBytesLabel(downloaded)}`;
  return total !== null && total > 0 ? `${head}，共 ${updateBytesLabel(total)}` : head;
}

export function tagSelectHeader(count: number): string {
  return `已选择 ${count} 条笔记`;
}

export function tagAddedMany(count: number, name: string): string {
  return `已为 ${count} 条笔记添加 #${name}`;
}

export function tagAddNone(name: string): string {
  return `所选笔记已带有 #${name}`;
}

export function tagSelectTagHint(count: number): string {
  return `将为选中的 ${count} 条笔记添加同一个标签`;
}

/** 原图查看器张数提示：1 / 3 */
export function imageCounterLabel(index: number, total: number): string {
  return `${index} / ${total}`;
}

/** 输入台今日一问芯片的无障碍说明：把问题原文与动作一起读出（M173-02） */
export function composerDailyAria(question: string): string {
  return `今日一问：${question}，填入输入台`;
}
