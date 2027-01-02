/** 同步 / 本地写入的运行时提示（界面与 hooks 共用，避免在业务代码里硬编码文案）。 */
export const SYNC_COPY = {
  syncGoneCopy: '这条笔记已在其他设备上被删除并清理；本地修改已保存为冲突副本。',
  syncAuthExpired: '登录已失效，请重新登录',
  syncRelogin: '重新登录',
  syncNetworkRetry: '网络异常，稍后会自动重试',
  syncTimeoutRetry: '连接同步服务超时，稍后会自动重试',
  syncServerBusy: '同步服务暂时不可用，稍后会自动重试',
  syncMissingAttachments: '图片附件还没传完，稍后会自动继续同步',
  syncInterrupted: '同步未完成，稍后会自动继续',
  syncOffline: '当前没有网络，联网后会自动同步',
  syncPullHint: '下拉同步',
  syncPullReady: '松开同步',
  localWriteFailed: '本地写入失败，请稍后重试',
} as const;

export function syncInvalidToast(reason: string): string {
  return `有一条修改暂时无法同步到云端：${reason}`;
}

/** 登录失效时的顶栏 / 侧栏状态：带待同步条数，提示下一步（ADR-0066） */
export function syncExpiredStatus(pending: number): string {
  return pending > 0 ? `登录已失效 · ${pending} 条待同步` : SYNC_COPY.syncAuthExpired;
}

/** 登录失效时登录区顶部说明：本机笔记仍在、重新登录后自动继续（ADR-0066） */
export function syncExpiredNotice(pending: number): string {
  return pending > 0
    ? `登录已失效。本机笔记都还在，还有 ${pending} 条待同步，重新登录后会自动继续。`
    : '登录已失效。本机笔记都还在，重新登录后会自动继续同步。';
}

/** 侧栏同步状态图标的提示与无障碍名称：「状态 · 点击进入同步设置」 */
export function syncStatusHint(text: string): string {
  return `${text} · 点击进入同步设置`;
}

export type SyncFailureKind = 'network' | 'timeout' | 'server' | 'retry' | 'missing' | 'snapshot';

/** 同步未收敛时给用户看的原因（ADR-0047 / M196-01）：网络 / 超时 / 服务端 / 附件未补齐 / 其他中断 */
export function syncInterruptedCopy(kind: SyncFailureKind | null): string {
  switch (kind) {
    case 'network':
      return SYNC_COPY.syncNetworkRetry;
    case 'timeout':
      return SYNC_COPY.syncTimeoutRetry;
    case 'server':
      return SYNC_COPY.syncServerBusy;
    case 'missing':
      return SYNC_COPY.syncMissingAttachments;
    default:
      return SYNC_COPY.syncInterrupted;
  }
}

function pendingSuffix(pending: number): string {
  return pending > 0 ? ` · ${pending} 条待同步` : '';
}

/** 同步失败提示：按失败类别区分文案，并带上待同步条数（M196-01） */
export function syncFailureNotice(kind: SyncFailureKind | null, pending: number): string {
  return `${syncInterruptedCopy(kind)}${pendingSuffix(pending)}`;
}

/** 离线提示：本机改动保留，联网后自动同步（M196-01） */
export function syncOfflineNotice(pending: number): string {
  return `${SYNC_COPY.syncOffline}${pendingSuffix(pending)}`;
}

/** 是否请求超时 / 主动中止（AbortSignal.timeout 抛 TimeoutError） */
export function isAbortTimeout(err: unknown): boolean {
  return err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
}

/** 设置 · 同步页专属文案（并入 COPY；与运行时 SYNC_COPY 分文件，守住单文件行数预算） */
export const SYNC_SETTINGS_COPY = {
  syncCloudTitle: '云同步',
  syncCloudDesc: '笔记先写到本机，联网后自动同步到登录同一账号的设备。',
  syncSafetyNote: '两台设备同时修改同一张卡片时，两份内容都会保留：一份是原文，另一份存为冲突副本，不会互相覆盖。',
  syncBetaPill: 'Beta',
  syncBetaNote: '同步仍在公测，可能偶尔不稳定；重要内容建议另外备份。',
  syncSwitchLabel: '打开云同步',
  syncOffTitle: '数据只保存在这台设备',
  syncOffDesc: '打开后登录 note 账号，笔记会在多台设备之间自动同步；不打开也能完整使用。',
  syncCheckingSession: '正在检查登录状态…',
  syncServerSection: '连接设置',
  syncPairLinkLabel: '连接链接',
  syncPairLinkPlaceholder: '粘贴连接链接（https://…/pair#note_pair_…）',
  syncPairLinkButton: '连接',
  syncPairLinkWorking: '正在连接…',
  syncPairAndroidGroup: '连接另一台设备',
  syncPairAndroidTitle: '粘贴连接链接',
  syncPairAndroidDesc: '在另一台设备的「设置 → 同步 → 添加新设备」生成连接链接，复制后粘贴到这里，就会登录同一个账号。',
  syncPairPaste: '从剪贴板粘贴',
  syncPairPasting: '读取中…',
  syncPairClipboardEmpty: '剪贴板里没有内容，请先在另一台设备上复制连接链接。',
  syncMobileServerSummary: '改用服务器地址与邮箱登录',
  syncDemoSiteNotice: '这是公开体验站，仅适合体验；要在自己的设备间同步，请部署自己的同步服务或填写你的服务地址。',
  syncSetupDesc: '第一次使用这个同步服务。填好邮箱和密码，就会创建你的 note 账号并开始同步。',
  setupTokenOptionalLabel: '部署口令（可选）',
  setupTokenOptionalHint: '只有部署时设置过初始化口令才需要填写；一键部署一般不用填。',
  setupTokenSummary: '需要填写部署口令？',
  syncSameOriginPlaceholder: '留空表示当前网页',
  syncAddDevice: '添加新设备',
  syncAddDeviceWorking: '正在生成…',
  syncPairTitle: '在另一台设备上登录',
  syncPairDesc: '在另一台设备的「设置 → 同步」里粘贴下面的链接，就会登录同一个账号：',
  syncPairCopy: '复制链接',
  syncPairCopied: '已复制',
  syncPairFail: '生成连接链接失败，请稍后再试。',
  syncPairRateLimited: '生成太频繁了，请一分钟后再试。',
  syncPairDisclosureSummary: '用另一台设备的连接链接登录',
  syncLoginAdvancedSummary: '连接设置（换同步服务 / 用连接链接）',
  syncDeployDisclosureSummary: '还没有同步服务？部署一个',
  syncAccountManage: '账号与安全',
  syncSpaceLabel: '已用空间',
  syncSpaceLoading: '正在统计…',
  syncSpaceUnavailable: '暂时无法读取用量',
  deployTitle: '还没有同步服务？',
  deployDesc: '一键部署到你自己的 Cloudflare 账号，大约一分钟。免费套餐够用，不用绑卡。',
  deployButton: '部署到 Cloudflare',
  deployAfterHint: '部署完成后打开分配给你的网址，填邮箱和密码创建 note 账号即可。',
  deployCopy: '复制部署命令',
  deployCopied: '已复制',
  deployCliHint: '也可以在本机终端运行 pnpm selfhost：脚本会登录 Cloudflare、创建 D1、迁移并部署。',
  cfDeployToggle: '用 Cloudflare 令牌在应用内一键部署（无需终端）',
  cfDeployHint:
    '① 打开 Cloudflare 创建令牌页（已预选所需权限），点「创建令牌」并复制；② 粘贴到下面，点「一键部署」。只会创建 D1 与 Worker，不需要绑卡。',
  cfDeployOpenToken: '① 创建部署令牌',
  cfTokenPlaceholder: 'Cloudflare API 令牌',
  cfDeployButton: '② 一键部署',
  cfDeployingButton: '部署中…',
  cfDeploying: '正在创建 D1 并上传 Worker 与网页资源（约 30 秒，请勿关闭窗口）…',
  cfDeployDone: '部署完成：已填好同步服务地址与部署口令，请设置邮箱和密码完成注册。',
  cfDeployPrivacy: '令牌只用于这一次部署，不会保存；部署完成后可在 Cloudflare 控制台撤销它。',
  syncServerAddress: '同步服务地址',
  connectTestButton: '连接',
  serverAddressNeeded: '请先填写同步服务地址。',
  syncOffline: '暂时连不上同步服务，请检查网络或地址。本地记录不受影响。',
  syncConnecting: '正在连接…',
  syncLoginDesc: '登录后，笔记会在这台设备和其他登录同一账号的设备之间自动同步。',
  syncLoginGroup: '登录 note 账号',
  syncSetupGroup: '创建 note 账号',
  syncWorking: '请稍候…',
} as const;
