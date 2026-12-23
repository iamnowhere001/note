/** 设置 · 平台区分与桌面客户端引导文案（仅懒加载设置视图引用；不进入首屏 COPY，也不撑大 settingsCopy 行数） */
export type SettingsPlatform = 'web' | 'macos' | 'desktop';

/** 桌面客户端下载入口：GitHub Releases 最新版本页 */
export const CLIENT_DOWNLOAD_URL = 'https://github.com/iamnowhere001/note/releases/latest';

export const PLATFORM_COPY = {
  railPlatformWeb: '网页版',
  railPlatformMac: 'macOS 客户端',
  railPlatformDesktop: '桌面客户端',
  clientGroup: '桌面客户端',
  clientTitleWeb: '下载 macOS 客户端',
  clientDescWeb: '独立桌面应用，离线可用，支持全局快捷键、快捷记录小窗与语音便签；目前提供 macOS（Apple Silicon）版。',
  clientDownload: '前往下载',
  clientHintWeb: '下载后可连接同一个服务器同步卡片，也可只在本机使用；网页版保持免安装、刷新即最新。',
  clientTitleMobile: '桌面客户端（macOS）',
  clientDescMobile: '桌面客户端目前提供 macOS 版；在电脑上打开本页即可下载安装。',
  clientBadgeMobile: '仅 macOS',
  aboutClientTitle: '下载 macOS 客户端',
  aboutClientDesc: '独立桌面应用，离线可用；目前提供 macOS（Apple Silicon）版。',
  aboutClientAction: '前往下载',
  scWebGlobalHint: '网页版的快捷键只在当前页面生效；桌面客户端额外支持系统级快捷记录与语音便签。',
  proxyDescWeb: '网页版沿用浏览器与系统的代理设置；应用不单独保存代理地址。',
  proxyDescDesktop: '桌面端沿用系统网络代理设置；应用不单独保存代理地址。',
  storageUsageHintDesktop: '卡片保存在客户端本机数据库中；这里的占用估算来自内嵌页面存储（图片缓存与离线资源），仅供参考。',
  storageUsageUnknownDesktop: '客户端暂不提供存储占用估算。',
} as const;

export function settingsPlatformLabel(platform: SettingsPlatform): string {
  if (platform === 'web') return PLATFORM_COPY.railPlatformWeb;
  if (platform === 'macos') return PLATFORM_COPY.railPlatformMac;
  return PLATFORM_COPY.railPlatformDesktop;
}

/** 网页版（浏览器）才展示安装到主屏与下载客户端引导；客户端不再引导下载自己 */
export function isWebPlatform(platform: SettingsPlatform): boolean {
  return platform === 'web';
}
