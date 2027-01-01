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
  settingsSecGeneralSub: '外观、字体与每日回顾。',
  settingsSecShortcuts: '快捷键',
  settingsSecShortcutsSub: '常用操作，手不离键盘。',
  settingsSecSync: '同步',
  settingsSecSyncSub: '登录 note 账号，在多台设备之间自动同步笔记。',
  settingsSecSyncConnectedSub: '管理登录设备、云端备份与账号安全。',
  settingsSecReview: '每日回顾',
  settingsSecReviewSub: '从旧笔记里挑几条，每天重逢一次。',
  settingsSecTransfer: '导入导出',
  settingsSecTransferSub: '导出备份、从备份恢复，或迁移 flomo 笔记。',
  settingsSecStorage: '存储与缓存',
  settingsSecStorageSub: '本机存储占用、图片缓存与本地数据。',
  railLocalTitle: '仅保存在本机',
  railLocalDesc: '登录 note 账号后，可在多台设备间同步。',
  railExpiredTitle: '待重新登录',
  railExpiredDesc: '本机笔记仍在，不会丢失。',
  railCloudTitle: '云端同步已开启',
  railCloudDesc: '笔记先写本机，联网后自动同步。',
  railDesktopTitle: '桌面本地模式',
  railDesktopDesc: '数据只保存在这台电脑上。',
  railAndroidTitle: '手机本地模式',
  railAndroidDesc: '数据只保存在这台手机上。',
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
  scFilterPlaceholder: '搜功能或按键，例如查找、替换',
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
  scDocsAlignLeft: '左对齐',
  scDocsAlignCenter: '居中对齐',
  scDocsAlignRight: '右对齐',
  scDocsAlignJustify: '两端对齐',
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
  syncDeviceRevoked: '已移除',
  devicesRefresh: '刷新设备列表',
  devicePlatformDesktop: '桌面端',
  devicePlatformWeb: '网页端',
  devicePlatformAndroid: '手机端',
  deviceSeenNever: '尚未活跃',
  deviceSeenPrefix: '最近活跃：',
  deviceRevokeConfirm: '确认移除',
  deviceRevoking: '移除中…',
  syncDesktopNeedServer: '填入你的同步服务地址（如 https://note.example.workers.dev）。',
  desktopDisconnect: '断开并切回本地模式',
  connInfoTitle: '连接信息',
  connInfoDesc:
    '其他设备在「设置 → 同步 → 连接设置」里填入这个地址，再用邮箱和密码登录。地址不是密钥，请勿把密码发给别人。',
  connCopyUrl: '复制地址',
  connSaveFile: '存成文件…',
  nudgeTitle: '备一份恢复文件（可选）',
  nudgeDesc: '现在只有这台设备和你的服务器保存着笔记。导出一份备份放好，万一设备或服务器出问题，也能从这里找回笔记。',
  nudgeExport: '导出备份…',
  nudgeDismiss: '不用了',
  serverStatusGroup: '服务器状态',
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
  deskGroup: '首页旧笺',
  androidGroup: '手机端',
  androidRecapTitle: '首页回看入口',
  androidRecapDesc: '在时间线顶部显示每日回顾、随机漫步与那年今日的快捷入口。',
  androidHapticsTitle: '触感反馈',
  androidHapticsDesc: '发送笔记、切换条目时轻震一下。',
  deskSettingLabel: '桌边旧笺',
  deskSettingDesc: '每天在输入台下方放一张旧笔记；收起后明天再来。',
  reviewScopeGroup: '挑选范围',
  reviewScopeDesc: '只从这个标签下挑选笔记。',
  reviewCountDesc: '每次回顾挑选几条。',
  reviewAgeDesc: '只挑选写于这么多天前的笔记。',
  dataBackupGroup: '备份与迁移',
  dataExportTitle: '导出全部数据',
  dataExportDesc: '打包为 ZIP（笔记、知识库与文档、按月 Markdown、本机进度、附件与校验和），在本机离线完成。',
  dataExportButton: '导出 ZIP',
  dataExporting: '正在打包…',
  dataExportFailed: '导出失败，请稍后重试。',
  dataPackLabel: '导出包包含',
  dataPackJson: 'notes.json',
  dataPackMarkdown: '按月 Markdown',
  dataPackDocs: '知识库与文档',
  dataPackProgress: '本机进度（学习 / 回顾 / 问句 / 漫步）',
  dataExportIncludeProgress: '包含本机进度（学习、回顾、问句、漫步）',
  dataPackManifest: 'manifest.json 校验和',
  dataBackupFootnote:
    '备份文件包含你的笔记、知识库文档、图片与本机进度（学习、回顾、问句、漫步），不包含账号密码、AI 缓存与大模型密钥；请保存在自己信任的位置。自动云端备份见「同步 › 云端备份」。',
  dataImportTitle: '导入备份',
  dataImportDesc: '支持 JSON / ZIP；选择后先预览内容与校验结果，再选择覆盖恢复或合并导入。',
  dataImportButton: '选择文件',
  dataImportReading: '正在读取…',
  dataImportFileLabel: '已选择的备份文件',
  dataImportConfirm: '确认导入',
  dataImporting: '正在导入…',
  dataImportFailed: '导入失败：文件可能已损坏或格式不受支持。',
  dataFlomoTitle: '从 flomo 导入',
  dataFlomoDesc:
    '解析 flomo 导出的 HTML / ZIP，可逐条勾选并预览，按创建时间与内容去重；ZIP 内能对应到的图片会随笔记一起导入。',
  dataFlomoButton: '选择导出包',
  flomoImporting: '正在写入…',
  dataStorageGroup: '本机存储',
  storageUsageLabel: '存储占用',
  storageUsageHint: '占用由浏览器按整个站点估算，包含笔记数据、图片缓存与离线资源。',
  storageUsageUnknown: '当前环境无法读取存储占用估算。',
  storageMeterLabel: '本机存储占用比例',
  storagePersistTitle: '持久存储保护',
  storagePersistDescOn: '设备空间紧张时，浏览器不会自动清理 note 的本地数据。',
  storagePersistDescOff: '设备空间紧张时，浏览器可能会清理本地缓存与数据。',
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
  dataClearLocalDesc: '清空这台设备上的本地数据；云端数据不受影响。',
  dataClearLocalDescLocal: '清空全部笔记、知识库文档与附件；这台设备是唯一副本，清空后无法恢复，建议先导出备份。',
  dataClearConfirmCloud: '确认清空这台设备上的本地数据？',
  dataClearConfirmLocal: '确认清空全部笔记、知识库文档与附件？这台设备没有云端副本，清空后无法恢复。',
  dataClearBackupFirst: '先导出备份',
  dataClearConfirmButton: '确认清空',
  dataClearing: '正在清空…',
  dataDangerGroup: '危险操作',
  dataDangerFootnoteCloud: '清空后重新同步，会从云端重新拉取。',
  clearLocalOnly: '清空本地数据',
  settingsLoadFailed: '读取失败，稍后重试。',
  settingsRetry: '重试',
  settingsActionFailed: '操作失败，请稍后重试。',
  settingsSecSmart: '智能',
  settingsSecSmartSub: '本机能力默认开启；也可接入你自己的 AI 服务。',
  voiceGroup: '语音便签',
  voiceInputLabel: '语音便签（按住说话）',
  voiceInputDesc: '用系统听写把说的话写进笔记；note 不记录、也不保存音频。',
  voiceInputHint:
    '需要系统已开启「键盘 → 听写」；如果未能自动启动，小窗会提示用 🌐 键两次手动开始。关闭后小窗回到纯键盘输入。',
  accountSecurityGroupLabel: '密码与登录',
  accountPasswordGroup: '修改密码',
  accountDangerGroup: '账号与数据',
  confirmImport: '导入会覆盖这台设备上的本地数据，且无法撤销。建议先导出一份备份。',
  flomoParseFailed: '解析 flomo 文件失败。',
  flomoImportFailed: '导入失败。',
  flomoSkippedPrefix: '跳过原因：',
  settingsSecChangelog: '更新日志',
  settingsSecAbout: '关于',
  aboutTagline: '本地优先的笔记应用：无需注册，笔记先保存在你自己的设备上。',
  aboutCheckChecking: '正在检查更新…',
  aboutCheckLatest: '已是最新版本',
  aboutCheckLatestDescMobile: '已和服务器上的版本核对过。',
  aboutCheckLatestDescDesktop: '已和更新源核对过。',
  aboutCheckAvailable: '发现新版本',
  aboutCheckUnknown: '暂时无法检查更新',
  aboutCheckUnknownDesc: '可能离线或连不上更新源，稍后再试。',
  aboutCheckButton: '检查更新',
  aboutCheckCheckingButton: '检查中…',
  aboutUpdateDownload: '下载并更新',
  aboutUpdateRestart: '重启以更新',
  aboutUpdateReady: '更新已就绪',
  aboutUpdateFailed: '更新下载失败',
  aboutUpdateRetry: '重试下载',
  aboutRefreshNow: '刷新页面',
  aboutLinksGroup: '更多',
  aboutSiteTitle: '官网',
  aboutSiteDesc: 'note-site-13x.pages.dev',
  aboutHomepageTitle: '项目主页',
  aboutHomepageDesc: 'github.com/iamnowhere001/note',
  aboutOpen: '打开',
  changelogGroup: '所有版本',
  changelogLoading: '正在读取更新日志…',
  changelogEmpty: '还没有版本记录。',
  changelogCurrent: '当前版本',
  changelogFootnote: '这里只列出要点，可展开查看每个版本的完整条目。',
} as const;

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

/** 同步进行中的进度（ADR-0047 / ADR-0066）：快照取回 / 增量拉取 / 已推与剩余；尚无进展回落到「同步中…」 */
export function syncProgressLabel(
  pushed: number,
  remaining: number,
  progress?: { phase?: 'push' | 'pull' | 'snapshot'; pulled?: number } | null,
): string {
  const pulled = Math.max(0, progress?.pulled ?? 0);
  if (progress?.phase === 'snapshot') {
    return pulled > 0 ? `正在取回云端内容 · 已取回 ${pulled} 条` : '正在取回云端内容…';
  }
  if (pushed > 0) return `已推 ${pushed} 条 · 剩余 ${Math.max(0, remaining)} 条`;
  if (pulled > 0) return `正在从云端取回 · 已取回 ${pulled} 条`;
  return '同步中…';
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

export function dataImportedLabel(count: number, docs?: { knowledgeBases: number; documents: number } | null): string {
  if (docs && (docs.knowledgeBases > 0 || docs.documents > 0)) {
    return `已导入 ${count} 条笔记、${docs.knowledgeBases} 个知识库与 ${docs.documents} 篇文档。`;
  }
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
  if (platform === 'android') return SETTINGS_COPY.devicePlatformAndroid;
  return platform;
}

/** 设备行次要信息：设备名已写明平台时不再重复（如「Mac 浏览器」省略「网页端」），再拼上最近活跃 */
export function deviceMetaLabel(name: string, platform: string, seen: string): string {
  const platformText = devicePlatformLabel(platform);
  const implied =
    platform === 'web'
      ? /浏览器|网页|Safari|Chrome|Firefox|Edge/i.test(name)
      : platform === 'desktop'
        ? /桌面端|客户端|桌面/i.test(name)
        : platform === 'android'
          ? /手机|Android/i.test(name)
          : name.includes(platformText);
  return (implied ? [seen] : [platformText, seen]).join(' · ');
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
  return `移除设备「${name}」？该设备会退出登录，之后需要重新登录。`;
}

export function syncRevokeCurrentConfirm(name: string): string {
  return `移除当前设备「${name}」会立即退出登录，之后需要重新登录。确定移除吗？`;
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

export function aboutVersionLabel(version: string, platform?: 'web' | 'macos' | 'desktop' | 'android'): string {
  if (platform === 'android') return `Android 客户端 · v${version}`;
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
