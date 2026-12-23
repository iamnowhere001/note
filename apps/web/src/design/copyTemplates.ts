/** 由 copy.ts 统一再导出的文案模板（只依赖限额常量，不反向引用 COPY）。 */
import { HARD_LENGTH_LIMIT } from '@note/core';

export function wordCountLabel(count: number): string {
  return `字数统计：${count}`;
}

export function weeklySubtitle(weekLabel: string, relative?: string): string {
  return `${weekLabel} · 周一至周日${relative ? ` · ${relative}` : ''}`;
}

/** 周相对标签：本周 / 上周 / N 周前 */
export function weeklyRelativeLabel(weeksAgo: number): string {
  if (weeksAgo <= 0) return '本周';
  if (weeksAgo === 1) return '上周';
  return `${weeksAgo} 周前`;
}

export function weeklyHeatSummary(activeDays: number): string {
  return `这一周有 ${activeDays} 天记录了卡片`;
}

export function conflictCreatedAt(time: string): string {
  return `副本产生于 ${time}`;
}

export function conflictImageCount(count: number): string {
  return `图片 ${count} 张`;
}

export function conflictGroupLabel(count: number): string {
  return `${count} 组冲突待处理`;
}

export function weeklyPicksHint(noteCount: number): string {
  if (noteCount <= 3) return `这一周的 ${noteCount} 张卡片`;
  return `从这一周 ${noteCount} 张卡片里抽 3 张重读`;
}

export function weeklyAllTab(noteCount: number): string {
  return `全部 ${noteCount} 张`;
}

export function weeklyAllHint(noteCount: number): string {
  return `这一周写下的 ${noteCount} 张卡片，按时间倒序`;
}

export function weeklyDayCount(count: number): string {
  return `${count} 张卡片`;
}

export function weeklyNotesHint(previousCount: number, isCurrent = true): string {
  const scope = isCurrent ? '上周' : '前一周';
  return previousCount > 0 ? `${scope} ${previousCount} 张` : `${scope}没有记录`;
}

export function weeklyCharsHint(avgChars: number): string {
  return `平均每条 ${avgChars.toLocaleString('zh-CN')} 字`;
}

export function weeklyPeakDayHint(weekday: string, count: number): string {
  return `最多 ${weekday} · ${count} 张`;
}

export function weeklyTopTagHint(name: string): string {
  return `最常用 #${name}`;
}

/** 周记首句：把活跃天数与写得最多的一天写成一句人话（不出现连续/坚持类施压词） */
export function weeklyStory(activeDays: number, peakWeekday: string | null): string {
  if (activeDays <= 0) return '这一周还没有动笔。';
  if (activeDays >= 7) {
    return peakWeekday ? `这一周，你每天都动笔，${peakWeekday}写得最多。` : '这一周，你每天都动笔。';
  }
  if (activeDays === 1) return peakWeekday ? `这一周，你在${peakWeekday}动了笔。` : '这一周，你动了一次笔。';
  return peakWeekday ? `这一周，你在 ${activeDays} 天里动笔，${peakWeekday}写得最多。` : `这一周，你在 ${activeDays} 天里动笔。`;
}

/** 留白日的温和提示（只在确实有过去的日子没写时出现） */
export function weeklyRestNote(restDays: number): string {
  return restDays === 1 ? '另一天留白，也没关系。' : `另外 ${restDays} 天留白，也没关系。`;
}

/** 周签（日历撕页）月栏：12月 */
export function weeklySlipMonth(month: number): string {
  return `${month}月`;
}

/** 周签尾注：同月只写日（—20），跨月带月份（—1.3） */
export function weeklySlipEnd(crossMonth: boolean, month: number, day: number): string {
  return crossMonth ? `—${month}.${day}` : `—${day}`;
}

export function weeklyTagsMeta(total: number, shown: number): string {
  return total > shown ? `共 ${total} 个标签，显示前 ${shown} 个` : `共 ${total} 个标签`;
}

export function weeklyPickerLabel(relative: string): string {
  return `选择周：${relative}`;
}

export function weeklyPickerMeta(relative: string, count: number): string {
  return `${relative} · ${count > 0 ? `${count} 张` : '没有卡片'}`;
}

export function weeklyDayLabel(date: string, weekday: string, count: number): string {
  return `${date} ${weekday} · ${count > 0 ? weeklyDayCount(count) : '没有记录'}`;
}

export function weeklyDayFutureLabel(date: string, weekday: string): string {
  return `${date} ${weekday} · 还没到`;
}

export function weeklyDayAction(date: string, weekday: string): string {
  return `${date} ${weekday}，点按查看当天卡片`;
}

export function reviewSubtitle(days: number, count: number): string {
  return `${days} 天前的卡片里挑 ${count} 张`;
}

export function reviewProgressLabel(index: number, total: number): string {
  return `第 ${index + 1} 张，共 ${total} 张`;
}

export function reviewAgeText(days: number): string {
  return `写于 ${days} 天前`;
}

export function reviewCharsLabel(chars: number): string {
  return `${chars} 字`;
}

export function reviewEmptyWait(days: number): string {
  return `再等 ${days} 天，最早的一张就会出现在这里。`;
}

export function reviewDoneSummary(count: number, chars: number, oldestDays: number): string {
  return `看了 ${count} 张，共 ${chars} 字 · 最早的一张写于 ${oldestDays} 天前`;
}

export function reviewAgeLabel(days: number): string {
  return `${days} 天`;
}

export function reviewCountLabel(count: number): string {
  return `${count} 张`;
}

export function heatCellTitle(date: string, count: number): string {
  return count > 0 ? `${date} · ${count} 张卡片` : `${date} · 没有记录`;
}

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

/** 由本地日期键得到星期名（按本地日历构造，避免 UTC 换算跨日） */
export function dateWeekday(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return WEEKDAY_NAMES[new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).getDay()]!;
}

export function dateFilterCount(count: number): string {
  return count > 0 ? `${count} 张卡片` : '没有卡片';
}

export function dateFilterSummary(date: string, count: number): string {
  return `${date} ${dateWeekday(date)} · ${dateFilterCount(count)}`;
}

/** 日签头计数：这一天写下的卡片则数（如 `3 则`） */
export function dayFolioCount(count: number): string {
  return `${count} 则`;
}

export function heatCellAria(date: string, count: number, selected: boolean, selectable = count > 0): string {
  const head = count > 0 ? `${date} ${dateWeekday(date)}，${count} 张卡片` : `${date} ${dateWeekday(date)}，没有记录`;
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

export function statsAvgHint(maxDayChars: number): string {
  return maxDayChars > 0 ? `单日最多 ${maxDayChars.toLocaleString('zh-CN')} 字` : '按卡片正文去空白计';
}

export function statsHeatSummary(count: number, activeDays: number): string {
  return `共 ${count.toLocaleString('zh-CN')} 张 · 活跃 ${activeDays} 天`;
}

export function statsYearTotal(count: number, chars: number): string {
  return `共 ${count.toLocaleString('zh-CN')} 张 · ${chars.toLocaleString('zh-CN')} 字`;
}

export function statsMonthLabel(year: number, month: number): string {
  return `${year}年${month}月`;
}

export function statsDayAria(month: number, day: number, count: number): string {
  return count > 0 ? `${month}月${day}日，${count} 张卡片` : `${month}月${day}日，没有记录`;
}

export function statsDayTip(month: number, day: number, count: number, chars: number): string {
  return count > 0
    ? `${month}月${day}日 · ${count} 张 · ${chars.toLocaleString('zh-CN')} 字`
    : `${month}月${day}日 · 没有记录`;
}

export function statsBarTip(label: string, count: number, chars: number): string {
  return count > 0 ? `${label} · ${count} 张 · ${chars.toLocaleString('zh-CN')} 字` : `${label} · 没有记录`;
}

export function statsHourPeak(hour: number, count: number): string {
  return count > 0 ? `最常在 ${hour} 点记录 · ${count.toLocaleString('zh-CN')} 张` : `最常在 ${hour} 点记录`;
}

export function statsWeekdayPeak(label: string, count: number): string {
  return count > 0 ? `最常在${label}记录 · ${count.toLocaleString('zh-CN')} 张` : `最常在${label}记录`;
}

export function statsLengthMeta(count: number, total: number): string {
  return total > 0 ? `${count} 张 · ${Math.round((count / total) * 100)}%` : '0 张';
}

export function statsMonthDaysLabel(year: number, month: number): string {
  return `${year}年${month}月每日记录`;
}

export function statsHourTip(hour: number, count: number): string {
  return `${hour} 点 · ${count.toLocaleString('zh-CN')} 张`;
}

export function statsWeekdayTip(label: string, count: number): string {
  return `${label} · ${count.toLocaleString('zh-CN')} 张`;
}

export function tagComposerHint(tagName: string): string {
  return `自动加上 #${tagName} · 点击修改`;
}

export function randomHeroText(total: number): string {
  return `从 ${total} 张卡片里随机翻一张旧卡片。`;
}

export function tagRenamePreview(count: number, merge: boolean): string {
  return merge ? `将把 ${count} 张卡片上的这个标签合并到目标标签` : `将改写 ${count} 张卡片上的标签`;
}

export function tagMovePreview(count: number, tagCount: number): string {
  return tagCount > 1 ? `将改写 ${count} 张卡片上的 ${tagCount} 个标签` : `将改写 ${count} 张卡片上的标签`;
}

export function tagDeleteHint(name: string, count: number): string {
  return `将把 #${name} 从 ${count} 张卡片中移除，卡片本身会保留。`;
}

export function tagDeleteIncludeChildren(count: number): string {
  return `同时删除子标签（${count} 个）`;
}

export function tagDeleteEmptyWarning(count: number): string {
  return `其中 ${count} 张卡片会变成空白。`;
}

export function tagDeletedToast(count: number): string {
  return count > 0 ? `已删除标签，改写了 ${count} 张卡片` : '已删除标签';
}

export function tagCountSummary(count: number, scope: 'subtree' | 'self' | 'leaf'): string {
  if (scope === 'subtree') return `${count} 张卡片（含子标签）`;
  if (scope === 'self') return `${count} 张卡片（仅此标签）`;
  return `${count} 张卡片`;
}

export function storageClearedCache(count: number): string {
  return count > 0 ? `已清理 ${count} 项本地图片缓存` : '没有可清理的图片缓存';
}

export function exportedTo(path: string): string {
  return `已导出到 ${path}`;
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

export function trashClearConfirmText(count: number): string {
  return `确定清空回收站中的 ${count} 张笔记吗？清空后不可恢复。`;
}

export function tagExported(filename: string): string {
  return `已导出 ${filename}`;
}

export function flomoImported(count: number, images = 0, failed = 0): string {
  const base = images > 0 ? `已导入 ${count} 张卡片（含 ${images} 张图片）` : `已导入 ${count} 张卡片`;
  return failed > 0 ? `${base}；${failed} 张图片处理失败未导入` : base;
}

export function flomoSkippedSummary(skipped: Array<{ reason: string }>): string {
  const counts = new Map<string, number>();
  for (const item of skipped) counts.set(item.reason, (counts.get(item.reason) ?? 0) + 1);
  return [...counts.entries()].map(([reason, count]) => `${reason} ${count} 条`).join('、');
}

export function flomoImagesIgnored(count: number): string {
  return `有 ${count} 张图片未随卡片导入（来自 HTML 单文件、远程地址、重复卡片或缺文件）`;
}

export function flomoImagesReady(count: number): string {
  return `将随卡片导入 ${count} 张图片`;
}

export function flomoMore(count: number): string {
  return `另有 ${count} 条未在预览中列出`;
}

export function topicDeletedToast(name: string): string {
  return `已删除主题「${name}」`;
}

export function topicSummary(count: number): string {
  return `只读查询视图 · ${count} 张卡片`;
}

/** 顶栏同步状态文案：协议过旧 / 仅本机 / 离线待同步 / 同步中 / 待同步 / 已同步 */

export function lengthLimitOver(current?: number): string {
  return typeof current === 'number' ? `正文最多 ${HARD_LENGTH_LIMIT} 字，当前 ${current} 字。` : `正文最多 ${HARD_LENGTH_LIMIT} 字。`;
}

/** 卡片标签跳转按钮的 title */

export function tagLinkTitle(name: string): string {
  return `查看标签 #${name}`;
}

/** 卡片图片缩略图的无障碍名称 */

export function trashOnlyHome(count: number): string {
  return `时间线里暂时没有卡片，回收站里还有 ${count} 张。`;
}

/** 搜索结果计数行 */

export function searchResultSummary(count: number, tag: string | null | undefined): string {
  const base = `${count} 条结果 · 本地搜索`;
  return tag ? `${base} · 标签 ${tag}` : base;
}

export function capsulesHint(count: number): string {
  return `时间胶囊 · ${count} 张封存中`;
}

export function onThisDayHint(count: number): string {
  return `那年今日 · ${count} 张`;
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
    percent === null
      ? `已下载 ${updateBytesLabel(downloaded)}`
      : `${percent}%，已下载 ${updateBytesLabel(downloaded)}`;
  return total !== null && total > 0 ? `${head}，共 ${updateBytesLabel(total)}` : head;
}

export function tagSelectHeader(count: number): string {
  return `已选择了 ${count} 条笔记`;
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
