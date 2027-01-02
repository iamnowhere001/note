/** Android 手机端专属文案（M185-05 / M200-01）：本地通知渠道 / 权限与关于页更新入口。 */

export const ANDROID_COPY = {
  androidReviewChannelName: '每日回顾',
  androidReviewNotifyDesc: '到点由系统通知栏提醒，点按直达每日回顾。',
  androidReviewNotifyDenied: '系统通知已关闭，请在系统设置 › 应用管理 › Note 里允许通知。',
  androidReviewReminderHint: '到点由系统通知提醒；需允许通知权限，息屏也会提醒。',
  androidUpdateDownload: '去下载',
} as const;

/** 关于页发现新版本说明：用系统浏览器下载安装包 */
export function androidAvailableDesc(version: string): string {
  return `新版本 v${version} 已发布，将用系统浏览器打开 Release 页面下载安装包（需网络能访问 GitHub，可开系统 VPN）。`;
}
