/** 设置页专属文案：并入 copy.ts 的 COPY（COPY 仍是界面文案唯一出口；拆文件只为守住单文件 ≤ 400 行） */
export { formatStorageBytes } from './formatBytes.ts';
export const SETTINGS_COPY = {
  settingsClose: '关闭设置',
  settingsNavLabel: '设置分类',
  settingsNavGroupPrefs: '偏好',
  settingsNavGroupCloud: '同步与隐私',
  settingsNavGroupData: '数据',
  settingsNavGroupInfo: '更多',
  settingsSecGeneral: '通用',
  settingsSecGeneralSub: '外观、字体与阅读体验。',
  settingsSecShortcuts: '快捷键',
  settingsSecShortcutsSub: '常用操作，手不离键盘。',
  settingsSecSync: '同步',
  settingsSecSyncSub: '登录 note 账号，在多台设备之间自动同步笔记。',
  settingsSecReview: '每日回顾',
  settingsSecReviewSub: '从旧笔记里挑几条，每天重逢一次。',
  settingsSecTransfer: '导入导出',
  settingsSecTransferSub: '导出备份、从备份恢复，或迁移 flomo 笔记。',
  settingsSecStorage: '缓存',
  settingsSecStorageSub: '本机存储占用、图片缓存与本地数据。',
  railLocalTitle: '仅保存在本机',
  railLocalDesc: '登录 note 账号后，可在多台设备间同步。',
  railCloudTitle: '云端同步已开启',
  railCloudDesc: '笔记先写本机，联网后自动同步。',
  railDesktopTitle: '桌面本地模式',
  railDesktopDesc: '数据只保存在这台电脑上。',
  themeLabel: '外观',
  themeDesc: '选择界面的明暗外观；跟随系统会随设备自动切换。',
  themeHint: '外观偏好只影响这台设备。',
  prefsDisplayGroup: '显示偏好',
  fontFamilyLabel: '字体',
  fontFamilySans: '默认',
  fontFamilySerif: '衬线',
  fontFamilyKai: '楷体',
  fontFamilyFangsong: '仿宋',
  fontFamilyRound: '圆体',
  fontFamilyHei: '黑体',
  fontFamilyWenkai: '文楷',
  fontFamilyDesc: '使用系统字体或本机已安装的免费字体；缺少时会自动回退到相近字体。',
  fontSizeLabel: '正文字体大小',
  fontLeadingLabel: '正文字体行高',
  fontLeadingSnug: '紧凑',
  fontLeadingDefault: '默认',
  fontLeadingLoose: '宽松',
  fontPreviewLabel: '预览',
  fontPreviewText: '记下来只是开始，愿意回头看才算数。',
  fontHint: '字体、字号与行高只影响笔记正文，保存在这台设备。',
  scGroupGlobal: '全局',
  scGroupComposer: '记录与卡片',
  scGroupComposerHint: '输入台与卡片编辑',
  scGroupSearch: '搜索',
  scGroupSearchHint: '搜索弹层打开时',
  scGroupReview: '每日回顾',
  scGroupReviewHint: '翻看今天的回顾时',
  scGroupDocsTree: '知识库 · 目录',
  scGroupDocsTreeHint: '焦点在左侧文档目录时',
  scGroupDocsRead: '知识库 · 文档',
  scGroupDocsReadHint: '阅读文档时；专注与退出在编辑时同样有效',
  scGroupDocsEdit: '知识库 · 文档编辑',
  scGroupDocsEditHint: '在文档编辑态生效',
  scGroupDesktop: '桌面端',
  scGroupDesktopHint: '仅桌面客户端；在任何应用里都生效',
  scSceneAll: '全部',
  scSceneGlobal: '全局',
  scSceneComposer: '记录与卡片',
  scSceneSearch: '搜索',
  scSceneReview: '每日回顾',
  scSceneDocs: '知识库',
  scSceneDesktop: '桌面端',
  scFilterLabel: '筛选快捷键',
  scFilterPlaceholder: '搜功能或按键，如 查找、替换',
  scFilterClear: '清除筛选',
  scFilterEmptyTitle: '没有找到对应的快捷键。',
  scFilterEmptyHint: '换个词试试，或清除筛选。',
  scTryStart: '按一下试试',
  scTryListening: '请按快捷键…',
  scTryExit: '退出',
  scProbeWait: '按下任意组合键，自动定位到对应的功能。',
  scKeysOr: '或',
  scSearch: '搜索笔记',
  scNew: '新建笔记',
  scSettings: '打开设置',
  scSubmit: '记下 / 保存',
  scCancel: '取消 / 关闭',
  scTagComplete: '标签 / @ 提及补全',
  scTagCompleteDesc: '↑↓ 选择，Enter 或 Tab 接受，Esc 收起',
  scBold: '加粗',
  scUnderline: '下划线',
  scStrike: '删除线',
  scSearchSelect: '选择结果',
  scSearchOpen: '打开选中的笔记',
  scSearchClose: '关闭搜索',
  scReviewReply: '记下回应',
  scDocsKbSearch: '库内搜索',
  scDocsTreeMove: '选择文档',
  scDocsTreeFold: '展开 / 收起',
  scDocsTreeOpen: '打开文档',
  scDocsTreeRename: '重命名',
  scDocsTreeDelete: '移到回收站',
  scDocsEdit: '进入编辑',
  scDocsFocus: '专注模式',
  scDocsExitRead: '退出专注 / 关闭浮层',
  scDocsFinish: '完成编辑',
  scDocsItalic: '斜体',
  scDocsCode: '行内代码',
  scDocsLink: '插入链接',
  scDocsFind: '查找',
  scDocsReplace: '替换',
  scDocsParagraph: '段落聚焦',
  scDocsTypewriter: '打字机模式',
  scDocsExitEdit: '退出编辑 / 关闭浮层',
  scCapture: '唤起快捷记录',
  scCaptureDesc: '唤起快捷记录小窗的全局快捷键，可以换一个组合。',
  scCaptureConflict: '这个快捷键已被其他应用占用，已保留原来的组合。',
  scCaptureDefault: '默认',
  scFixedHint: '除桌面端的「唤起快捷记录」外，其余键位固定。',
  scHint: '输入法组合输入期间不会触发快捷键。',
  syncModeGroup: '存储方式',
  syncAccountGroup: '账号',
  syncDevicesGroup: '登录的设备',
  syncBackupGroup: '云端备份',
  syncDevicesLoading: '正在读取设备…',
  syncDevicesEmpty: '还没有登录的设备。',
  syncDeviceCurrent: '当前设备',
  syncDeviceRevoked: '已撤销',
  devicesRefresh: '刷新设备列表',
  devicePlatformDesktop: '桌面端',
  devicePlatformWeb: '网页端',
  deviceSeenNever: '尚未活跃',
  deviceSeenPrefix: '最近活跃：',
  deviceRevokeConfirm: '确认撤销',
  deviceRevoking: '撤销中…',
  syncServerGroup: '服务器',
  syncServerCurrent: '当前同步服务',
  syncDesktopNeedServer: '填入你的同步服务地址（如 https://note.example.workers.dev）。',
  desktopDisconnect: '断开并切回本地模式',
  connInfoGroup: '连接信息',
  connInfoTitle: '保存服务器地址',
  connInfoDesc: '其他设备在「设置 → 同步 → 连接设置」里填入这个地址，再用邮箱和密码登录。地址不是密钥，请勿把密码发给别人。',
  connCopyUrl: '复制地址',
  connOpen: '打开',
  connSaveFile: '存成文件…',
  nudgeTitle: '备一份恢复文件（可选）',
  nudgeDesc: '现在只有这台设备和你的服务器保存着笔记。导出一份备份放好，万一设备或服务器出问题，也能从这里找回笔记。',
  nudgeExport: '导出备份…',
  nudgeDismiss: '不用了',
  serverStatusGroup: '服务器状态',
  serverPlan: 'D1 · 免费层（无需绑卡）',
  connStatusOn: '已连接',
  connStatusOld: '版本过旧',
  connStatusChecking: '检测中',
  connStatusFail: '暂时无法检测',
  serverRecheck: '重新检测',
  reloadApp: '重新加载',
  reviewReminderGroup: '提醒',
  reviewReminderLabel: '每日回顾提醒',
  reviewReminderDesc: '每天到点提醒你回来看看旧笔记。',
  reviewReminderTime: '提醒时间',
  reviewNotifyLabel: '系统通知',
  reviewNotifyDesc: '允许浏览器在到点时发送系统通知。',
  reviewNotifyDenied: '系统通知已被浏览器禁用，改为在页面内提示。',
  reviewScopeGroup: '挑选范围',
  reviewScopeDesc: '只从这个标签下挑选笔记。',
  reviewCountDesc: '每次回顾挑选几条。',
  reviewAgeDesc: '只挑选写于这么多天前的笔记。',
  dataBackupGroup: '备份与迁移',
  dataExportTitle: '导出全部数据',
  dataExportDesc: '打包为 ZIP（notes.json、按月 Markdown、附件与校验和），在本机离线完成。',
  dataExportButton: '导出 ZIP',
  dataExporting: '正在打包…',
  dataExportFailed: '导出失败，请稍后重试。',
  dataPackLabel: '导出包包含',
  dataPackJson: 'notes.json',
  dataPackMarkdown: '按月 Markdown',
  dataPackManifest: 'manifest.json 校验和',
  dataBackupFootnote: '备份文件只包含你的笔记与附件，不包含账号密码；请保存在自己信任的位置。',
  dataImportTitle: '导入备份',
  dataImportDesc: '支持 JSON / ZIP；选择后先预览内容与校验结果，再选择覆盖恢复或合并导入。',
  dataImportButton: '选择文件',
  dataImportReading: '正在读取…',
  dataImportFileLabel: '已选择的备份文件',
  dataImportFormatZip: 'ZIP 备份',
  dataImportFormatJson: 'JSON 备份',
  dataImportConfirm: '确认导入',
  dataImporting: '正在导入…',
  dataImportReadFailed: '读取文件失败，请重新选择。',
  dataImportFailed: '导入失败：文件可能已损坏或格式不受支持。',
  dataFlomoTitle: '从 flomo 导入',
  dataFlomoDesc: '解析 flomo 导出的 HTML / ZIP，可逐条勾选并预览，按创建时间与内容去重；ZIP 内能对应到的图片会随笔记一起导入。',
  dataFlomoButton: '选择导出包',
  flomoImporting: '正在写入…',
  dataStorageGroup: '本机存储',
  storageUsageLabel: '存储占用',
  storageUsageHint: '占用由浏览器按整个站点估算，包含笔记数据、图片缓存与离线资源。',
  storageUsageUnknown: '当前环境无法读取存储占用估算。',
  storageMeterLabel: '本机存储占用比例',
  storagePersistTitle: '持久存储保护',
  storagePersistDescOn: '已开启：设备空间紧条时，浏览器不会自动清理 note 的本地数据。',
  storagePersistDescOff: '未开启：设备空间紧条时，浏览器可能会清理本地缓存与数据。',
  storagePersistAction: '申请保护',
  storagePersistRequesting: '正在申请…',
  storagePersistGranted: '已开启持久存储保护。',
  storagePersistDenied: '浏览器暂时没有授予保护，可以继续使用，稍后再试。',
  storagePersistBadgeOn: '已开启',
  dataImageCacheTitle: '图片缓存',
  storageCacheLoading: '正在统计本机图片缓存…',
  storageCacheClearing: '正在清理…',
  storageCacheFailed: '清理图片缓存失败，请稍后重试。',
  dataLocalTitle: '本地数据',
  dataClearLocalDesc: '清空这台设备上的本地数据；云端数据不受影响，重新同步会重新拉取。',
  dataClearLocalDescLocal: '清空全部笔记与附件；这台设备是唯一副本，清空后无法恢复，建议先导出备份。',
  dataClearConfirmCloud: '确认清空这台设备上的本地数据？云端数据不受影响，重新同步会重新拉取。',
  dataClearConfirmLocal: '确认清空全部笔记与附件？这台设备没有云端副本，清空后无法恢复。',
  dataClearBackupFirst: '先导出备份',
  dataClearConfirmButton: '确认清空',
  dataClearing: '正在清空…',
  dataDangerGroup: '危险操作',
  dataDangerFootnoteCloud: '清空只影响这台设备，服务器上的云端数据不受影响。',
  clearLocalOnly: '清空本地数据',
  settingsLoadFailed: '读取失败，稍后重试。',
  settingsRetry: '重试',
  settingsActionFailed: '操作失败，请稍后重试。',
  settingsSecSmart: '智能',
  settingsSecSmartSub: '本机智能默认不联网；可选接入你自己的大模型。',
  smartHeroTitle: '本机打底，大模型按需增强',
  smartHeroDesc: '笔记联想、漫步向导在本机即时计算，不下载模型、不联网、不上传；需要时再接入你自己的大模型，只在点击时发送最少片段。',
  smartFactLocal: '本机即时计算',
  smartFactPrivate: '本机能力不联网',
  smartFactStable: '确定性结果',
  smartCapGroup: '智能能力',
  smartRelatedLabel: '笔记联想（想起另一条）',
  smartRelatedDesc: '在每条笔记底部提供「想起另一条」：点开后按当前笔记的正文，找出内容相近的旧笔记。',
  smartStateOn: '已开启',
  smartStateOff: '已关闭',
  smartDemoTitle: '试一试',
  smartDemoHint: '选一句话，看看它在本机会想起哪些示例笔记；示例不会写入你的笔记。',
  smartDemoPickerLabel: '示例句子',
  smartDemoTargetLabel: '当作一条新笔记',
  smartDemoResultLabel: '会想起',
  smartDemoEmpty: '示例里没有足够相近的笔记。',
  smartDemoOff: '笔记联想已关闭：笔记底部不再出现「想起另一条」入口，也不会做任何计算。',
  smartHowGroup: '它是怎么工作的',
  smartHowLocalTitle: '只在这台设备上运行',
  smartHowLocalDesc: '不下载模型、不联网、不上传，笔记文字只留在本机。',
  smartHowHashTitle: '256 维特征哈希',
  smartHowHashDesc: '把文字拆成词与字的特征做成向量，再用余弦相似度找相近笔记；不使用随机数，结果稳定。',
  smartHowScopeTitle: '只做联想，不改动笔记',
  smartHowScopeDesc: '不自动打标签、不写摘要、不修改正文；关闭后笔记底部不再显示入口，其他行为不变。',
  smartNextNote: '本机智能只在这台设备运行；大模型增强是可选功能，默认关闭，需要你填写自己的 API 并手动开启。',
  voiceGroup: '语音便签',
  voiceInputLabel: '语音便签（按住说话）',
  voiceInputDesc: '在快捷记录小窗显示「按住说话」按钮：调用系统听写（本机识别），文字直接进笔记，note 不记录、也不保存音频。',
  voiceInputHint: '需要系统已开启「键盘 → 听写」；如果未能自动启动，小窗会提示用 🌐 键两次手动开始。关闭后小窗回到纯键盘输入。',
  accountSecurityGroupLabel: '密码与登录',
  accountPasswordGroup: '修改密码',
  accountNewPasswordTitle: '新密码',
  accountNewPasswordDesc: '至少 12 位；修改后其他设备需要用新密码重新登录。',
  accountConfirmTitle: '再次输入新密码',
  accountDangerGroup: '账号与数据',
  confirmImport: '导入会覆盖这台设备上的本地数据，且无法撤销。建议先导出一份备份。',
  flomoParseFailed: '解析 flomo 文件失败。',
  flomoImportFailed: '导入失败。',
  flomoSkippedPrefix: '跳过原因：',
  settingsSecChangelog: '更新日志',
  settingsSecChangelogSub: '看看每个版本带来了什么。',
  settingsSecAbout: '关于',
  settingsSecAboutSub: '版本信息、检查更新与项目链接。',
  aboutTagline: '本地优先的笔记应用：无需注册，笔记先保存在你自己的设备上。',
  aboutCheckChecking: '正在检查更新…',
  aboutCheckLatest: '已是最新版本',
  aboutCheckLatestDescMobile: '已和服务器上的版本核对过，当前就是最新版本。',
  aboutCheckLatestDescDesktop: '已和更新源核对过，当前就是最新版本。',
  aboutCheckAvailable: '发现新版本',
  aboutCheckUnknown: '暂时无法检查更新',
  aboutCheckUnknownDesc: '可能离线或连不上更新源，稍后再试。',
  aboutCheckButton: '检查更新',
  aboutCheckCheckingButton: '检查中…',
  aboutUpdateDownload: '下载并更新',
  aboutUpdateRestart: '重启以更新',
  aboutUpdateDownloading: '正在下载更新…',
  aboutUpdateReady: '更新已就绪',
  aboutUpdateFailed: '更新下载失败',
  aboutUpdateFailedDesc: '可能是网络中断或磁盘空间不足，稍后再试。',
  aboutUpdateRetry: '重试下载',
  aboutRefreshNow: '刷新页面',
  aboutLinksGroup: '更多',
  aboutChangelogTitle: '更新日志',
  aboutChangelogDesc: '看看每个版本带来了什么。',
  aboutChangelogOpen: '查看',
  aboutGuideTitle: '使用说明',
  aboutGuideDesc: '功能概览、同步部署与常见命令。',
  aboutHomepageTitle: '项目主页',
  aboutHomepageDesc: 'github.com/iamnowhere001/note',
  aboutOpen: '打开',
  changelogGroup: '所有版本',
  changelogLoading: '正在读取更新日志…',
  changelogEmpty: '还没有版本记录。',
  changelogCurrent: '当前版本',
  changelogUnreleased: '未发布',
  changelogDevBadge: '开发中',
  changelogFootnote: '这里只列出要点，可展开查看每个版本的完整条目。',
} as const;

/** 本地智能示例：只用于设置页「试一试」的只读演示，走与真实笔记相同的本机向量与排序 */
export const SMART_DEMO_CARDS = [
  { id: 'demo-reading', content: '读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。', when: '3 天前', createdAt: 5 },
  { id: 'demo-product', content: '想法：本地优先意味着点发送就落库，不等网络。', when: '5 天前', createdAt: 4 },
  { id: 'demo-life-east', content: '东湖绿道骑了一圈，傍晚的风比早上更舒服。', when: '上周', createdAt: 3 },
  { id: 'demo-life-weekend', content: '周末去东湖骑车，风很好，顺手记了一条。', when: '上月', createdAt: 2 },
  { id: 'demo-thought', content: '重读旧笔记时，才发现很多想法早就写过。', when: '上月', createdAt: 1 },
] as const;

export const SMART_DEMO_SAMPLES = [
  { id: 'reading', label: '读书', text: '愿意回头重读旧笔记，才算真正读懂一本书。' },
  { id: 'product', label: '产品', text: '本地优先意味着点发送就先落库，不等网络。' },
  { id: 'life', label: '生活', text: '周末去东湖绿道骑车，傍晚的风很舒服。' },
] as const;

export type SmartDemoSampleId = (typeof SMART_DEMO_SAMPLES)[number]['id'];

/** 把余弦相似度收敛成 0–100 的整数百分比（非法值按 0） */
function smartScorePercent(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.round(Math.min(1, Math.max(0, score)) * 100);
}

/** 相似度展示：把 0–1 的余弦相似度写成「相似 42%」 */
export function smartSimilarityLabel(score: number): string {
  return `相似 ${smartScorePercent(score)}%`;
}

/** 相似度进度条宽度（0–100），极小值保留一点可见宽度 */
export function smartSimilarityWidth(score: number): number {
  const pct = smartScorePercent(score);
  return pct > 0 ? Math.max(6, pct) : 0;
}

/** 「从未同步 / 刚刚 / N 分钟前 / N 小时前 / N 天前」 */
export function syncAgoLabel(ts: number | null, now: number): string {
  if (ts === null) return '从未同步';
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return '刚刚';
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  return `${Math.floor(s / 86400)} 天前`;
}

export function syncLastLabel(ts: number | null, now: number): string {
  return `最近同步：${syncAgoLabel(ts, now)}`;
}

/** 大批量同步进行中的进度：已推 / 剩余；尚无进展时回落到通用「同步中…」（ADR-0047） */
export function syncProgressLabel(pushed: number, remaining: number): string {
  if (pushed <= 0) return '同步中…';
  return `已推 ${pushed} 条 · 剩余 ${Math.max(0, remaining)} 条`;
}

/** 已用配额百分比（0–100 的整数）；数据缺失或非法时返回 0 */
export function storageUsedPercent(usage: number | null, quota: number | null): number {
  if (usage === null || quota === null || !Number.isFinite(usage) || !Number.isFinite(quota) || quota <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((usage / quota) * 100)));
}

export function storageUsedLabel(used: string): string {
  return `已用约 ${used}`;
}

export function storageQuotaLabel(quota: string): string {
  return `浏览器配额约 ${quota}`;
}

export function storagePercentLabel(percent: number, usage = 0): string {
  return usage > 0 && percent <= 0 ? '已用不足 1%' : `已用 ${percent}%`;
}

export function storageCardChip(count: number): string {
  return `笔记 ${count} 条`;
}

export function storageTrashChip(count: number): string {
  return `回收站 ${count} 条`;
}

export function storageImageChip(count: number | null, size: string): string {
  if (count === null) return '图片缓存统计中…';
  return count > 0 ? `图片缓存 ${count} 张 · ${size}` : '图片缓存 0 张';
}

export function dataPackCounts(notes: number, images: number): string {
  return `将打包 ${notes} 条笔记、${images} 张图片`;
}

export function dataLastExportLabel(ts: number | null, now: number): string {
  return ts === null ? '尚未在这台设备导出过备份' : `上次导出：${syncAgoLabel(ts, now)}`;
}

export function dataExportedFile(filename: string): string {
  return `已导出 ${filename}`;
}

export function dataImportedLabel(count: number): string {
  return `已导入 ${count} 条笔记。`;
}

export function imageCacheDesc(count: number, size: string): string {
  return count > 0
    ? `本机缓存了 ${count} 张图片，约 ${size}。清理后再次查看需重新加载，笔记与云端不受影响。`
    : '暂无图片缓存。清理只删除本机图片缓存文件，笔记与云端数据不受影响。';
}

export function imageCacheClearedLabel(count: number): string {
  return count > 0 ? `已清理 ${count} 项图片缓存。` : '没有可清理的图片缓存。';
}

export function dataClearedLabel(cards: number): string {
  return cards > 0 ? `已清空 ${cards} 条笔记与本地数据。` : '本地数据已清空。';
}

export function syncPendingLabel(count: number): string {
  return count > 0 ? ` · ${count} 条待同步` : '';
}

/** 设备最近活跃：null 表示从未上报过心跳 */
export function deviceSeenLabel(ts: number | null, now: number): string {
  if (ts === null) return SETTINGS_COPY.deviceSeenNever;
  return `${SETTINGS_COPY.deviceSeenPrefix}${syncAgoLabel(ts, now)}`;
}

/** 设备平台中文名（未知平台按原值展示，不吞信息） */
export function devicePlatformLabel(platform: string): string {
  if (platform === 'desktop') return SETTINGS_COPY.devicePlatformDesktop;
  if (platform === 'web') return SETTINGS_COPY.devicePlatformWeb;
  return platform;
}

/** 云端备份总数后缀（只有 1 份时不展示，避免冗余） */
export function cloudBackupCountLabel(count: number): string {
  return count > 1 ? ` · 共 ${count} 份` : '';
}

/** 服务器健康检测耗时：小于 1s 用毫秒，否则保留一位小数的秒 */
export function formatLatencyMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '';
  return ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function syncHasAccount(email: string): string {
  return `已有账号：${email}`;
}

export function syncRevokeConfirm(name: string): string {
  return `撤销设备「${name}」的会话？`;
}

export function syncRevokeCurrentConfirm(name: string): string {
  return `撤销当前设备「${name}」会立即退出登录，之后需要重新登录。确定撤销吗？`;
}

export function reviewScopeMissingTag(key: string): string {
  return `#${key}（标签已不存在）`;
}

export function connectionInfoText(serverUrl: string, email: string, protocol: number, version?: string): string {
  return [
    'note 服务器连接信息',
    `服务器地址：${serverUrl}`,
    `登录邮箱：${email}`,
    `同步协议：v${protocol}${version ? ` · 服务端版本 ${version}` : ''}`,
    '说明：地址不是密钥；登录需要邮箱和密码，密码不会保存在这里，请用密码管理器保存。',
    '',
  ].join('\n');
}

export function desktopMerged(count: number): string {
  return `已把本机 ${count} 条笔记带入这台服务器，首次同步会把它们上传。`;
}

export function fontSizeOption(size: number): string {
  return `${size}px`;
}

/** 点分版本号比较：a>b 返回 1，a<b 返回 -1，相等 0；缺失/非数字段按 0 处理（如 0.10.0 > 0.9.0） */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** 服务端版本是否落后于当前 Web 客户端（缺版本号时不判断，避免误报） */
export function isServerOutdated(serverVersion: string | undefined, clientVersion: string): boolean {
  if (!serverVersion) return false;
  return compareVersions(serverVersion, clientVersion) < 0;
}

export function aboutVersionLabel(version: string): string {
  return `版本 ${version}`;
}

/** 移动端（PWA）发现新版本：刷新页面即可拿到新部署的资源 */
export function aboutAvailableMobileDesc(version: string): string {
  return `服务器上已有 v${version}，刷新页面即可使用新版本。`;
}

/** 桌面端发现新版本：应用内下载并校验签名，安装后重启即更新 */
export function aboutAvailableDesktopDesc(version: string): string {
  return `新版本 v${version} 会在应用内下载并校验签名，安装完成后重启即可使用。`;
}

/** 桌面端下载中标题：正在下载更新 vX… */
export function aboutUpdateDownloadingTitle(version: string): string {
  return `正在下载更新 v${version}…`;
}

/** 桌面端安装中标题：正在安装更新 vX… */
export function aboutUpdateInstallingTitle(version: string): string {
  return `正在安装更新 v${version}…`;
}

/** 桌面端更新已安装完成：等待重启（下次启动也会自动生效） */
export function aboutUpdateReadyDesc(version: string): string {
  return `新版本 v${version} 已安装完成，重启 note 后生效，下次启动也会自动使用新版本。`;
}

/** 关于页「上次检查」相对时间：刚刚 / N 分钟前 / N 小时前 / 具体日期 */
export function aboutLastChecked(checkedAt: number, now: number): string {
  const diff = Math.max(0, now - checkedAt);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '上次检查：刚刚';
  if (minutes < 60) return `上次检查：${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `上次检查：${hours} 小时前`;
  const d = new Date(checkedAt);
  return `上次检查：${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 新版本发布时间（Unix 秒）→「发布于 2026年12月21日」 */
export function aboutPublishedAt(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  return `发布于 ${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 桌面端下载中：总大小未知时只显示「正在下载更新…」 */
export function aboutUpdateDownloadingDesc(percent: number | null): string {
  return percent === null ? '正在下载更新，下载完成后会自动安装…' : `正在下载更新… ${percent}%`;
}

/** 快捷键速查：筛选/搜索结果计数（如「共 12 项」） */
export function scResultCount(count: number): string {
  return `共 ${count} 项`;
}

/** 「按一下试试」命中提示：按下的键 → 命中的功能（多处命中时带数量） */
export function scProbeHit(keys: string, label: string, count: number): string {
  return count > 1 ? `按下 ${keys} · ${label} 等 ${count} 项` : `按下 ${keys} · ${label}`;
}

/** 「按一下试试」未命中提示 */
export function scProbeMiss(keys: string): string {
  return `没有找到 ${keys} 对应的功能`;
}
