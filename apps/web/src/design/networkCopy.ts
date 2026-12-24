/** 设置 · 网络与隐私专属文案（settingsCopy 的细分文件，守住单文件 ≤ 600 行）
 *  只描述本应用真实存在的联网行为：网络图片按需下载、自动检查更新、零第三方统计/崩溃上报与系统代理。 */
export const NETWORK_COPY = {
  settingsSecNetwork: '网络与隐私',
  settingsSecNetworkSub: '联网行为、更新检查与隐私边界。',
  networkGroup: '联网行为',
  autoImagesLabel: '自动加载网络图片',
  autoImagesDesc:
    '图片在这台设备上还没有缓存时，打开笔记会自动从你的服务器下载。关闭后不联网，图片显示为占位，点一下单独加载。',
  autoUpdateLabel: '自动检查更新',
  autoUpdateDescDesktop:
    '启动、回到前台和定时复查时读取一份版本信息，不发送任何数据；新版本由你决定何时下载安装。',
  autoUpdateDescMobile: '打开「关于」时读取一份版本信息，不发送任何数据；发现新版本后由你决定是否刷新。',
  autoUpdateDescWeb: '网页版刷新页面即使用最新版本，无需检查更新。',
  autoUpdateBadgeWeb: '刷新即最新',
  networkPrefsFootnote: '这些开关只保存在这台设备，不随同步带到其他设备。',
  privacyGroup: '隐私边界',
  privacyStatsLabel: '使用统计',
  privacyStatsDesc: 'note 不接入第三方统计，不上报打开次数、操作记录或任何使用数据。',
  privacyStatsBadge: '不收集',
  privacyCrashLabel: '崩溃报告',
  privacyCrashDesc: '应用不会在后台上传错误日志或崩溃报告，笔记内容与文件名也不会外发。',
  privacyCrashBadge: '不发送',
  privacyDataLabel: '数据去向',
  privacyDataDesc: '笔记与图片只保存在本机和你的服务器；搜索、标签与本机智能都在设备上计算。',
  privacyDataBadge: '本机 + 你的服务器',
  proxyLabel: '网络代理',
  proxyBadge: '跟随系统',
  imageBlockedTitle: '网络图片',
  imageBlockedAction: '点击加载',
  imageBlockedAria: '加载网络图片',
  imageLoadOriginalAction: '点击加载原图',
  aboutCheckOffDesc: '自动检查更新已关闭，可随时手动检查。',
} as const;