/** 设置 · 账号与安全专属文案（settingsCopy 的细分文件，守住单文件 ≤ 600 行） */
export const ACCOUNT_COPY = {
  passwordShow: '显示密码',
  collapse: '收起',
  passwordHide: '隐藏密码',
  passwordCapsLock: '大写锁定已开启',
  passwordChanging: '正在修改…',
  passwordLiveMismatch: '两次输入不一致。',
  passwordLiveMatch: '两次输入一致。',
  passwordRowDesc: '至少 12 位；修改后其他设备需要用新密码重新登录。',
  accountDeleteOpen: '删除账号…',
  accountDeleteWarning: '云端和这台设备上的全部笔记、图片与备份都会被清空，且无法恢复。',
  deleteAccountStart: '删除账号…',
  deleteAccountDeleting: '正在删除…',
  deleteAccountFinalPrompt: '再确认一次：云端与本机的全部数据都会被清空，且无法恢复。',
} as const;

export const ACCOUNT_SECURITY_HEADING = {
  title: '账号与安全',
  desc: '修改密码，或删除账号。',
} as const;

/** 新密码还差几位（至少 minLength 位） */
export function passwordNeedMore(remaining: number): string {
  return `还差 ${remaining} 位（至少 12 位）`;
}