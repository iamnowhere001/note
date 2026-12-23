/** 界面文案的唯一来源（v3.0 §3.11 / §3.3 / §3.4）。改文案只改这里（设置页文案在 settingsCopy.ts，并入下方 COPY）。 */
import { HARD_LENGTH_LIMIT, MAX_ATTACHMENTS } from '@note/core';
import { SETTINGS_COPY } from './settingsCopy.ts';
import { CATEGORY_COPY } from './categoryCopy.ts';
import { COMPOSER_COPY } from './composerCopy.ts';
import { VIEWER_COPY } from './viewerCopy.ts'; import { LEARN_COPY } from './learnCopy.ts';
import { WALK_COPY } from './walkCopy.ts';
import { MAP_COPY } from './mapCopy.ts';
import { TRASH_COPY } from './trashCopy.ts'; import { STATS_COPY } from './statsCopy.ts';
import { RELATED_COPY } from './relatedCopy.ts';
import { HOME_COPY } from './homeCopy.ts';
import { LLM_COPY } from './llmCopy.ts';
import { ANNOTATION_COPY } from './annotationCopy.ts';
export { fontSizeOption } from './settingsCopy.ts';
export * from './copyTemplates.ts'; export * from './statsCopy.ts';
export * from './relatedCopy.ts';
export * from './learnCopy.ts';
export { categoryLabel } from './categoryCopy.ts';

export const PLACEHOLDERS = ['此刻在想什么？', '一句也值得记下。', '写给三个月后的自己。'] as const;

export const COPY = {
  appName: 'note',
  emptyFirst: '这里还很安静。写下第一张卡片，它会留在这里。',
  emptyFirstHint: '可以是一句话、一个刚冒出的念头，或今天学到的东西。',
  searchEmpty: '没有找到。试试更短的关键词，或只搜一个标签。',
  reviewEmpty: '还没有足够旧的卡片。过几天再来看看。',
  reviewEmptyNoNotes: '还没有卡片。写下第一张，过些天它会回到这里。',
  reviewEmptyScope: '这个标签下还没有卡片。换个范围，或者先去记一张。',
  reviewTitle: '今天的回顾',
  reviewShuffle: '换一批',
  reviewScopeAll: '全部',
  reviewLocate: '在原时间线查看',
  reviewStageLabel: '回顾卡片',
  reviewPrev: '上一张',
  reviewNext: '下一张',
  reviewFinish: '看完了',
  reviewReplay: '再看一遍',
  reviewKeysHint: '翻看',
  reviewDoneTitle: '今天的回顾看完了',
  reviewDoneNext: '明天再回来，会有另一批。',
  reviewDoneTags: '这一批出现的标签',
  reviewPrefsSection: '回顾',
  reviewPrefsScope: '范围标签',
  reviewPrefsCount: '每日数量',
  reviewPrefsAge: '最短卡片年龄',
  reviewPrefsRemindAt: '提醒时间',
  reviewPrefsRemindOff: '关闭提醒',
  reviewPrefsHint: '应用运行时到点提醒；Web 端仅在页面打开时提醒。',
  reviewPrefsNotify: '允许系统通知',
  reviewReminderTitle: '今天的回顾',
  reviewReminderBody: '旧卡片里挑了几张，回来看看。',
  reviewReminderToast: '今天的回顾已经准备好了。',
  reviewGo: '去回顾',
  reviewRhythmGroup: '选卡节律',
  reviewRhythmLabel: '回顾节律',
  reviewRhythmDesc: '久未回顾的卡片权重更高；刚看过的卡片隔几天再出现，仍按日稳定、可换一批。',
  reviewRhythmHint: '关闭后与原来的选卡方式完全一致；已回顾记录只保存在这台设备上。',
  weeklyTitle: '每周回顾',
  weeklyFolioLabel: '这一周概览',
  weeklyStoryKicker: '周记',
  weeklySealLabel: '常写',
  weeklyPicksStable: '同一周每次来，都是这三张。',
  weeklyEmpty: '这一周还没有写下卡片。什么时候想记，都可以回来。',
  weeklyWeekEmpty: '这一周没有写下卡片。',
  weeklyStatNotes: '本周卡片',
  weeklyStatNotesPast: '这一周卡片',
  weeklyStatChars: '写下字数',
  weeklyStatDays: '活跃天数',
  weeklyStatTags: '活跃标签',
  weeklyHeatTitle: '这一周的热力',
  weeklyHeatHint: '点按日期，查看当天卡片',
  weeklyTagsTitle: '活跃标签',
  weeklyTagsEmpty: '这一周还没有标签。',
  weeklyPicksTitle: '重读三张',
  weeklyAllTitle: '这一周全部卡片',
  weeklyReviewLabel: '回顾卡片',
  weeklyPrev: '上一周',
  weeklyNext: '下一周',
  weeklyBackCurrent: '回到本周',
  weeklyPicker: '选择周',
  weeklyPickerHint: '选一个想回看的周',
  weeklyNavLabel: '切换周',
  weeklyEmptyPrev: '看上一个有记录的周',
  weeklyEmptyNext: '看下一个有记录的周',
  weeklyDayNone: '没有记录',
  weeklyDayShort: '张',
  unitNotes: '张',
  unitChars: '字',
  unitDays: '天',
  unitTags: '个',
  randomTitle: '随机漫步',
  randomAll: '全部',
  randomEmpty: '还没有卡片。先去时间线写一张吧。',
  randomNext: '下一条',
  randomBack: '回到时间线',
  randomScopeLabel: '限定标签',
  randomStart: '开始漫步',
  capturePlaceholder: '记下此刻的想法…',
  captureHint: '⌘↵ 记下并收起 · Esc 收起',
  captureLabel: '快捷记录',
  captureSubmit: '记下并收起',
  relatedButton: '想起另一张',
  relatedEmpty: '暂时没有想起相关的卡片',
  relatedHint: '本地计算，仅在本机；不会上传，也不会自动改标签或摘要',
  captureVoiceButton: '按住说话',
  captureVoiceListening: '松开结束',
  captureVoiceHint: '按住说话：调用系统听写（本机识别），文字直接进卡片；note 不录也不存音频。',
  captureVoiceFallback: '系统听写没有自动启动：请按 🌐 键两次（或菜单 编辑 → 开始听写）开始说话，再按一次结束。',
  captureDropImage: '松开以添加图片',
  captureImageHint: '可粘贴或拖入图片',
  captureImageProcessing: '处理中…',
  captureRemoveImage: '移除图片',
  offline: '离线',
  pendingSuffix: ' 条待同步',
  localOnly: '仅本机',
  syncSyncing: '同步中…',
  syncDone: '已同步',
  syncOldClient: '这台设备上的 note 版本太旧，无法继续同步。请升级后再试。',
  movedToTrash: '已移到回收站',
  undo: '撤销',
  conflictHint: '另一台设备也修改过这张卡片。保留了冲突副本，去查看。',
  navConflicts: '冲突副本',
  conflictTitle: '冲突副本',
  conflictSub: '同一张卡片在两处被修改时会保留一份副本。并排看清差异，选一边保留，或合并成新版本；处理完的副本会移到回收站。',
  conflictEmpty: '没有需要处理的冲突副本。',
  conflictOpen: '去处理',
  conflictChip: '冲突副本',
  conflictLocate: '定位当前卡片',
  conflictLeft: '当前卡片',
  conflictLeftHint: '这端已保存的版本',
  conflictRight: '冲突副本',
  conflictRightHint: '另一端还没合并的修改',
  conflictChooseLeft: '选左：保留当前卡片',
  conflictChooseRight: '选右：采用冲突副本',
  conflictMerge: '合并保存为新版本',
  conflictMergeTitle: '合并为新版本',
  conflictMergeHint: '可以直接修改合并后的正文；保存后写回当前卡片，并删除冲突副本。',
  conflictMergeConfirm: '保存合并结果',
  conflictMergeCancel: '取消',
  conflictMergeEmpty: '合并后的正文不能为空。',
  conflictMergeTooLong: `合并后的正文超过 ${HARD_LENGTH_LIMIT} 字上限。`,
  conflictBlank: '（空）',
  longHint: '这张卡片有点长了，要不要拆成两张？',
  placeholderLenHint: '还没有内容',
  savedLocal: '已记下',
  composerCapsule: '时间胶囊',
  composerCapsuleHint: '到期后才出现在时间线；不提醒、不加密',
  composerCapsuleDate: '解锁日期',
  capsuleDateMissing: '请选择解锁日期。',
  capsuleDatePast: '请选择今天之后的日期。',
  capsulesTitle: '时间胶囊',
  capsulesSub: '封存中的卡片，到日子才会回到时间线。',
  capsulesEmpty: '没有封存中的时间胶囊。',
  capsulesUnlockAt: '解锁于',
  capsulesBack: '回到时间线',
  capsulesManageHint: '到期前内容不可见，也不能编辑。',
  trashCapsuleLocked: '封存中的时间胶囊',
  onThisDayTitle: '那年今日',
  onThisDaySub: '往年今天写下的卡片',
  onThisDayBack: '回到时间线',
  onThisDayEmpty: '往年今天没有写下卡片。',
  allSealedHome: '卡片都封存着，到解锁日会自动出现。',
  historyTitle: '历史版本',
  historyCurrent: '当前版本',
  historyRestore: '恢复此版本',
  historyEmpty: '还没有历史版本。改过一次之后，旧版本会留在这里。',
  historyLoading: '正在读取…',
  pageLoading: '正在载入…',
  historyRestored: '已恢复到这个版本',
  historySub: '仅保存在这台设备',
  historyClose: '关闭',
  revealInFinder: '在访达中显示',
  more: '更多',
  navAll: '全部笔记',
  backTop: '回到顶部',
  navReview: '每日回顾',
  navWeekly: '每周回顾',
  navRandom: '随机漫步',
  navStats: '记录统计',
  navTrash: '回收站',
  navSettings: '设置',
  tagsTitle: '标签',
  pinnedTagsTitle: '置顶标签',
  allTagsTitle: '全部标签',
  pinnedTitle: '置顶',
  today: '今天',
  yesterday: '昨天',
  searchTitle: '搜索卡片',
  searchPlaceholder: '搜索卡片、#标签或条件…',
  searchLocalHint: '搜索只在本地进行，不会把关键词发给服务器。',
  searchPinyinTip: '支持拼音或首字母，如 shuijiao / sj 找「睡觉」。',
  searchTipPrefix: '支持',
  searchRecent: '最近搜索',
  searchClearRecent: '清除记录',
  searchSortLabel: '结果排序',
  searchSortRelevance: '相关度',
  searchSortTime: '时间',
  searchCompletionLabel: '搜索补全',
  topicsTitle: '主题',
  topicSave: '存为主题',
  topicSaveTitle: '保存为主题',
  topicSaveConfirm: '保存主题',
  topicNameLabel: '主题名称',
  topicNamePlaceholder: '给这组搜索起个名字',
  topicNameEmpty: '主题名称不能为空。',
  topicNameTooLong: '主题名称最多 24 个字。',
  topicQueryEmpty: '先输入有效的搜索条件，再存为主题。',
  topicQueryTooLong: '搜索条件最多 120 个字。',
  topicDuplicate: '已有相同的主题搜索。',
  topicLimit: '主题数量已达上限（20 个）。',
  topicRename: '重命名',
  topicRenameTitle: '重命名主题',
  topicRenameConfirm: '保存改名',
  topicDelete: '删除主题',
  topicMore: '主题操作',
  topicQueryLabel: '查询条件',
  topicEmpty: '这个主题下暂时没有卡片。',
  topicMissing: '这个主题已不存在，可能已在其他设备删除。',
  settingsTitle: '设置',
  pwaInstallGroup: '安装到主屏',
  pwaInstallTitle: '添加到主屏',
  pwaInstallDesc: '把 note 安装成独立应用，离线也能打开记录。',
  pwaInstallButton: '安装',
  pwaInstallHint: '安装后可从主屏或桌面直接打开；数据仍保存在这台设备。',
  appearance: '外观',
  themeSystem: '跟随系统',
  themeLight: '浅色',
  themeDark: '深色',
  syncSection: '同步与设备',
  dataSection: '数据',
  exportData: '导出全部数据（ZIP）',
  importData: '导入备份（JSON / ZIP）',
  importFlomo: '导入 flomo（HTML / ZIP）',
  flomoParsing: '正在解析 flomo 文件…',
  flomoPreviewTitle: 'flomo 导入预览',
  flomoConfirm: '确认导入',
  flomoEmpty: '没有可导入的新卡片。',
  dataHint:
    '导出为 ZIP（notes.json、按月份 Markdown 与 manifest 校验和），离线可用；导入支持 ZIP 或 JSON，会覆盖本地数据，导入前建议先导出一份。flomo 导出包（HTML / ZIP）只解析时间、正文与标签，先预览再写入、按创建时间与内容去重，ZIP 内能对应到的图片会随卡片导入。',
  clearLocal: '清空本地缓存',
  tagRename: '重命名 / 合并',
  tagRenameTitle: '重命名或合并标签',
  tagRenameTargetLabel: '目标标签',
  tagRenameTargetPlaceholder: '输入新的标签名，如 读书/认知',
  tagRenameConfirm: '确认改写',
  tagRenameInvalid: '标签名不合法：最多 4 层、32 字，不能包含空格或 #。',
  tagRenameSame: '目标标签与当前标签相同。',
  tagRenameNoChange: '没有需要改写的卡片。',
  tagRenameScopeHint: '只改写这个标签本身，不影响子标签。',
  tagMore: '标签操作',
  tagPin: '置顶',
  tagUnpin: '取消置顶',
  tagEdit: '编辑名称/图标',
  tagMove: '移动到…',
  tagDelete: '删除标签',
  tagEditTitle: '编辑标签',
  tagEditButton: '编辑标签',
  tagNameLabel: '标签名称',
  tagIconLabel: '图标',
  tagIconNone: '无图标',
  tagIconCustomLabel: '自定义图标',
  tagIconCustomPlaceholder: '输入一个表情或符号',
  tagIconInvalid: '图标只支持 1–2 个字符，且不能包含空格或 #。',
  tagEditConfirm: '保存修改',
  tagMoveTitle: '移动到…',
  tagMoveTargetLabel: '目标位置',
  tagMoveRoot: '顶层（不归属其他标签）',
  tagMoveConfirm: '确认移动',
  tagMoveSame: '已经在这个位置了。',
  tagMoveInvalid: '移动后会超出标签限制：最多 4 层、32 字。',
  tagMoveNoChange: '没有需要改写的卡片。',
  tagMoveMergeHint: '目标位置已有同名标签，移动后会合并。',
  tagMovePlaceholder: '选择目标位置',
  tagDeleteTitle: '删除标签',
  tagDeleteConfirm: '删除标签',
  tagDeleteNoChange: '没有可删除的卡片。',
  tagExpand: '展开',
  tagCollapse: '折叠',
  tagSearch: '搜索标签',
  tagSearchPlaceholder: '搜索标签…',
  tagSearchClear: '清空搜索',
  tagSearchEmpty: '没有找到匹配的标签。',
  tagSort: '排序',
  tagSortTitle: '标签排序',
  tagSortHint: '拖动或使用上下按钮调整同级顺序。',
  tagSortDrag: '拖动排序',
  tagSortUp: '上移',
  tagSortDown: '下移',
  tagSortExpandAll: '展开全部',
  tagSortCollapseAll: '收起全部',
  tagSortReset: '恢复默认',
  tagSortResetTitle: '默认顺序：按卡片数从多到少',
  tagSortSave: '保存',
  tagBreadcrumb: '标签路径',
  tagSubtabs: '子标签',
  tagEmpty: '这个标签下暂时没有卡片。',
  tagExportMarkdown: '导出 Markdown',
  tagExportFailed: '导出 Markdown 失败，请稍后再试。',
  tagPageMenu: '标签页菜单',
  tagPageEdit: '编辑标签/图标',
  tagPageSort: '排序方式',
  tagSortCreatedDesc: '创建时间，从新到旧',
  tagSortCreatedAsc: '创建时间，从旧到新',
  tagSortUpdatedDesc: '编辑时间，从新到旧',
  tagSortUpdatedAsc: '编辑时间，从旧到新',
  tagPageSource: '笔记来源',
  tagSourceAll: '全部',
  tagSourceSelf: '仅本标签',
  tagSourceChildren: '子标签',
  tagPageMultiSelect: '多选笔记',
  tagPageExport: '导出',
  tagPageDelete: '删除',
  tagSelectAll: '全选',
  tagSelectNone: '取消全选',
  tagSelectDelete: '删除',
  tagSelectCopy: '复制',
  tagSelectCopyFailed: '复制失败，请检查剪贴板权限。',
  tagSelectTagPlaceholder: '输入或选择标签',
  tagSelectTagConfirm: '添加',
  tagSelectTagExisting: '已有标签',
  tagSelectDone: '完成',
  tagSelectItem: '选择这张卡片',
  storageFull: '本地存储空间不足，新内容可能无法保存。先导出备份，或在设置里清理图片缓存。',
  storageExport: '导出',
  storageClearCache: '清理图片缓存',
  fallbackNotice: '当前浏览器不支持离线本地库，已回退到旧版存储；建议升级到最新 Chrome、Safari 17 或 Firefox。',
  updateRegionLabel: '应用更新',
  updateIndicatorAvailable: '有新版本',
  updateIndicatorInstalling: '正在安装…',
  updateIndicatorReady: '重启更新',
  updateIndicatorFailed: '更新失败',
  updateBackgroundHint: '关闭面板后会在后台继续下载，完成后提醒重启。',
  updateAvailableDesc: '下载并校验签名后安装，重启即更新。',
  updateDownload: '下载更新',
  updateLater: '稍后',
  updateNextLaunch: '下次启动生效',
  updateProgressUnknown: '正在下载…',
  updateInstallingDesc: '正在校验并替换应用；如果系统弹出授权提示，请输入管理员密码。',
  updateReadyDesc: '新版本已安装完成，重启 Note 即可使用；下次启动也会自动生效。',
  updateRestart: '立即重启',
  updateFailedTitle: '更新没有完成',
  updateRetry: '重试下载',
  updateCancel: '取消下载',
  updateCancelling: '正在取消…',
  updateNotesTitle: '更新内容',
  updateNotesCollapse: '收起',
  updateInstalledDesc: '新版本已就绪，可以继续记录了。',
  updateInstalledDismiss: '知道了',
  updateErrNetwork: '网络中断，下载没有完成。检查网络后重试。',
  updateErrSignature: '更新包没有通过签名校验，已放弃安装，当前版本不受影响。',
  updateErrPermission:
    '没有权限替换应用。如果系统弹出授权提示，请输入管理员密码；也可以把 Note 移到「应用程序」文件夹后再试。',
  updateErrDisk: '磁盘空间不足，无法下载或安装更新。清理空间后重试。',
  updateErrBusy: '更新正在下载中，请稍候。',
  updateErrUnsupported: '当前设备架构暂时没有可用的安装包。',
  updateErrInstall: '安装更新时出错，当前版本不受影响，请稍后重试。',
  updateErrUnknown: '更新没有完成，请稍后再试。',
  desktopLocalOnly: '本地模式 · 数据只保存在这台电脑上；不连接服务器也能完整记录、搜索与导出。',
  accountSection: '账号',
  logout: '退出登录',
  deleteNote: '删除',
  pin: '置顶',
  unpin: '取消置顶',
  edit: '编辑',
  copyLink: '复制链接',
  copyContent: '复制正文',
  copied: '已复制',
  cardMenu: '卡片操作',
  writtenAt: '写于',
  editedAt: '编辑于',
  collapse: '收起',
  save: '保存',
  cancel: '取消',
  back: '返回',
  close: '关闭',
  send: '记下',
  statsNotes: '卡片',
  statsNotesHint: '全部未删除卡片',
  statsChars: '字数',
  statsCharsHint: '按正文去空白计数',
  statsDays: '记录天数',
  statsStreak: '连续记录',
  statsMaxDay: '单日最多',
  statsAvg: '平均每条',
  statsHeatmap: '最近一年',
  statsMonthly: '月度趋势',
  statsTags: '标签分布',
  statsSub: '持续记录，意义自然浮现。这里是你记录的工作台，也是成长的台阶。',
  statsMetricCount: '条数',
  statsMetricChars: '字数',
  statsYearPrev: '上一年',
  statsYearNext: '下一年',
  statsBackCurrent: '回到本月',
  statsMonthTitle: '月度记录',
  statsMaxDayCount: '单日最多条数',
  statsMaxDayChars: '单日最多字数',
  statsMonthActive: '坚持记录天数',
  statsMonthEmpty: '这个月还没有记录，换个月份看看。',
  statsRhythm: '记录节律',
  statsHourTitle: '时段分布',
  statsWeekdayTitle: '星期分布',
  statsLength: '字数分布',
  statsLenLe50: '50 字以内',
  statsLenLe150: '51–150 字',
  statsLenLe300: '151–300 字',
  statsLenLe600: '301–600 字',
  statsLenGt600: '600 字以上',
  statsPeakEmpty: '还没有记录',
  statsEmpty: '还没有可统计的记录。写下第一张卡片后，这里会出现你的记录节律。',
  statsPrevMonth: '上个月',
  statsNextMonth: '下个月',
  statsTrendLabel: '趋势指标',
  sideHeatTitle: '记录节奏',
  sideHeatRange: '近 12 周',
  sideHeatHint: '点按日期筛选',
  dateFilterLabel: '按日期筛选',
  dateFilterClear: '清除筛选',
  dateFilterEmpty: '这一天没有写下卡片。',
  dateFilterEmptyHint: '换一天看看，或回到全部笔记。',
  dateFilterBack: '回到全部笔记',
  statCards: '笔记',
  statChars: '字',
  statCharsWan: '万字',
  statDays: '天',
  composerRegion: '写一张新卡片',
  composerInput: '卡片内容',
  composerPendingImages: '待发送图片',
  composerRemoveImage: '移除图片',
  composerProcessing: '处理中…',
  editCardInput: '编辑卡片',
  pinnedBadge: '置顶',
  conflictBadge: '冲突副本',
  noteNotFound: '没有找到这张卡片，可能已被删除，或还在时间胶囊里。',
  trashLink: '去回收站看看',
  navOpen: '打开导航',
  searchFieldLabel: '搜索',
  sidebarLabel: '侧栏',
  navMainLabel: '主导航',
  searchRemoveCondition: '移除这个条件',
  searchTagToken: '#标签',
  sideTagsHint: '正文里写 #标签 就会出现在这里；用 / 分层，如 #读书/认知。',
  heatLow: '少',
  heatHigh: '多',
  statsNoTags: '还没有标签。在正文里写 #标签 即可。',
  captureInput: '快捷记录内容',
  captureTagTip: '在正文中直接输入 #标签',
  loginTitle: '连接你的 note 服务器',
  loginEmail: '邮箱',
  loginPassword: '密码',
  loginButton: '登录',
  setupButton: '初始化并登录',
  setupTokenLabel: '初始化口令（可选）',
  loginFailed: '登录失败，请检查邮箱或密码。',
  syncNow: '立即同步',
  notLoggedIn: '未连接云端',
  connectedAs: '已连接',
  serverLabel: 'Worker 地址（留空表示同源）',
  revokeDevice: '撤销',
  devices: '设备列表',
  accountSecurity: '账号安全',
  changePassword: '修改密码',
  newPassword: '新密码（至少 12 位）',
  confirmPassword: '再次输入新密码',
  passwordTooShort: '密码至少需要 12 位。',
  passwordMismatch: '两次输入的密码不一致。',
  passwordChanged: '密码已修改，其他设备已退出登录。',
  passwordFailed: '修改密码失败，请稍后再试。',
  deleteAccount: '删除账号与云端数据',
  deleteAccountHint: '会清空云端全部卡片、附件与备份，并清空这台设备的本地数据；不可恢复。',
  deleteAccountConfirmLabel: '输入当前密码以确认删除',
  deleteAccountConfirm: '确认删除',
  deleteAccountFailed: '删除账号失败，请检查密码或稍后再试。',
  deleteAccountDone: '账号与云端数据已删除',
  cloudBackup: '云端逻辑备份',
  cloudBackupNever: '尚无云端备份；同步到最新游标后每周自动上传一次。',
  cloudBackupLast: '最近云端备份：',
  backupNow: '立即备份',
  backupUploading: '备份中…',
  backupFailed: '云端备份失败，稍后会自动重试；不影响本地同步。',
  composerImageLimit: `最多添加 ${MAX_ATTACHMENTS} 张图片。`,
  imageUnsupported: '只支持 JPEG / PNG / WebP / GIF 图片。',
  imageTooLarge: '图片过大：压缩前不能超过 20MB，压缩后不能超过 10MB。',
  imageProcessFailed: '图片处理失败，请换一张试试。',
  imageLoading: '图片加载中…',
  imageLoadFailed: '图片加载失败',
  imageVerifyFailed: '图片校验失败，已重试下载。',
  imageLightboxClose: '关闭原图',
  imageViewerLabel: '查看原图',
  cardImagesLabel: '卡片图片',
  imageAlt: '卡片图片',
  clearImageCache: '清理图片缓存',
  ...SETTINGS_COPY,
  ...CATEGORY_COPY,
  ...COMPOSER_COPY,
  ...VIEWER_COPY, ...LEARN_COPY, ...WALK_COPY, ...MAP_COPY,
...TRASH_COPY, ...STATS_COPY, ...RELATED_COPY, ...HOME_COPY, ...LLM_COPY, ...ANNOTATION_COPY,
} as const;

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

export const WEEKDAY_SHORT = ['一', '二', '三', '四', '五', '六', '日'] as const;

export function sideHeatSummary(activeDays: number): string {
  return `${COPY.sideHeatTitle}：${COPY.sideHeatRange}有 ${activeDays} 天记录了卡片，${COPY.sideHeatHint}`;
}

export function placeholderAt(index: number): string {
  return PLACEHOLDERS[index % PLACEHOLDERS.length]!;
}

export function tagSelfEmpty(subtreeCount: number): string {
  return subtreeCount > 0 ? `这个标签本身还没有卡片；子标签下有 ${subtreeCount} 张。` : COPY.tagEmpty;
}

export function tagSearchCount(count: number): string {
  return `找到 ${count} 个标签`;
}

export function tagCountLabel(count: number): string {
  return `共 ${count} 个标签`;
}

export function tagSortMoved(name: string, index: number): string {
  return `已将 ${name} 移到第 ${index} 位`;
}

export function notesMovedToTrash(count: number): string {
  return `已移入回收站 ${count} 张卡片`;
}

export function flomoConfirmLabel(count: number): string {
  return `${COPY.flomoConfirm}（${count} 条）`;
}

export function syncStatusText(state: {
  protocolTooOld: boolean;
  email: string | null;
  online: boolean;
  syncing: boolean;
  pending: number;
  lastSyncAt: number | null;
}): string {
  if (state.protocolTooOld) return COPY.syncOldClient;
  if (!state.email) return COPY.localOnly;
  if (!state.online) return `${COPY.offline} · ${state.pending} 条待同步`;
  if (state.syncing) return COPY.syncSyncing;
  if (state.pending > 0) return `${state.pending} 条待同步`;
  return state.lastSyncAt !== null ? COPY.syncDone : '';
}

export function imageThumbLabel(index: number, total: number): string {
  return total > 1 ? `查看第 ${index} 张原图（共 ${total} 张）` : COPY.imageViewerLabel;
}

export function updateErrorDesc(stage: 'check' | 'download', code: string): string {
  if (stage === 'check') {
    if (code === 'unsupported') return COPY.updateErrUnsupported;
    if (code === 'network') return COPY.aboutCheckUnknownDesc;
    return COPY.updateErrUnknown;
  }
  switch (code) {
    case 'network':
      return COPY.updateErrNetwork;
    case 'signature':
      return COPY.updateErrSignature;
    case 'permission':
      return COPY.updateErrPermission;
    case 'disk':
      return COPY.updateErrDisk;
    case 'busy':
      return COPY.updateErrBusy;
    case 'unsupported':
      return COPY.updateErrUnsupported;
    case 'install':
      return COPY.updateErrInstall;
    default:
      return COPY.updateErrUnknown;
  }
}

/** 更新说明条目过多时的展开按钮文案 */
export function updateNotesMore(hidden: number): string {
  return `展开其余 ${hidden} 条`;
}

