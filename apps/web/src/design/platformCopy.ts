/** 设置 · 平台区分与桌面客户端引导文案（仅懒加载设置视图引用，下载入口只在「关于」页；不进入首屏 COPY，也不撑大 settingsCopy 行数） */
export type SettingsPlatform = 'web' | 'macos' | 'desktop' | 'android';

/** 桌面客户端下载入口：GitHub Releases 最新版本页 */
export const CLIENT_DOWNLOAD_URL = 'https://github.com/iamnowhere001/note/releases/latest';

export const PLATFORM_COPY = {
  clientGroup: '桌面客户端',
  aboutClientTitle: '下载桌面客户端',
  aboutClientDesc:
    '独立桌面应用，离线可用；支持 macOS（Apple Silicon）与 Windows（x64，Windows 10 及以上），Windows 包未签名，首次运行按 SmartScreen 提示放行。',
  aboutClientAction: '前往下载',
  scWebGlobalHint: '网页版的快捷键只在当前页面生效；桌面客户端额外支持系统级快捷记录（macOS 另支持语音便签）。',
  proxyDescWeb: '网页版沿用浏览器与系统的代理设置；应用不单独保存代理地址。',
  proxyDescDesktop: '桌面端沿用系统网络代理设置；应用不单独保存代理地址。',
  proxyDescAndroid: '手机端沿用系统网络（含系统 VPN）设置；应用不单独保存代理地址。',
  storageUsageHintDesktop: '笔记保存在客户端本机数据库里；这里的估算只包含图片缓存与离线资源，仅供参考。',
  storageUsageUnknownDesktop: '客户端暂不提供存储占用估算。',
  storageUsageHintAndroid: '笔记保存在这台手机的本机数据库里；这里的估算只包含图片缓存与离线资源，仅供参考。',
  storageUsageUnknownAndroid: '手机端暂不提供存储占用估算。',
} as const;

/** 网页版（浏览器）才展示安装到主屏引导；客户端不展示 */
export function isWebPlatform(platform: SettingsPlatform): boolean {
  return platform === 'web';
}

/** 设置页是否按桌面端能力展示：Android 壳复用桌面本地库（store.kind = desktop），但平台仍是手机 */
export function desktopSettingsEnabled(desktop: boolean, platform: SettingsPlatform): boolean {
  return desktop && platform !== 'android';
}
