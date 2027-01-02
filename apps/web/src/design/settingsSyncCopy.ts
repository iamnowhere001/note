/** 设置页回调里的用户可见提示（主线程 settingsActions 引用；统一收口，避免动作模块硬编码）。 */
export const SETTINGS_ACTION_COPY = {
  offlineHint: '无法连接服务器，请检查地址与网络。',
  originRequired: '请先填写服务器地址',
  switchStoreFailed: '切换本地库失败',
  pairLinkInvalid: '链接格式不对，请粘贴从另一台设备复制的完整连接链接。',
  pairLinkExpired: '这个连接链接已失效或已被使用，请在原设备上重新生成。',
  setupFailed: '初始化失败',
  switchLocalFailed: '切回本地模式失败，请重启应用后再试',
  cloudDataKept: '已退出登录。云端数据仍在，重新登录后就会回到这台设备。',
  revealFailed: '无法在文件夹中显示',
} as const;

export function flomoImportInterrupted(imported: number, reason: string): string {
  return `已导入 ${imported} 条后中断：${reason}`;
}
