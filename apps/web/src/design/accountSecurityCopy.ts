/** 设置 · 账号与安全专属文案与时间派生（settingsCopy 的细分文件，守住单文件 ≤ 600 行） */
import { syncAgoLabel } from './settingsCopy.ts';

export const ACCOUNT_COPY = {
  passwordShow: '显示密码',
  passwordHide: '隐藏密码',
  passwordCapsLock: '大写锁定已开启',
  passwordChanging: '正在修改…',
  passwordLiveMismatch: '两次输入不一致。',
  passwordLiveMatch: '两次输入一致。',
  passkeyAdding: '等待验证…',
  passkeyRemoving: '正在移除…',
  passkeyRemoveConfirm: '确认移除',
  passkeyLoading: '正在读取 Passkey…',
  passkeyAddCancelled: '已取消添加 Passkey，没有做任何更改。',
  apiTokenCreating: '正在生成…',
  apiTokenRevoking: '正在撤销…',
  apiTokenRevokeConfirm: '确认撤销',
  apiTokenLoading: '正在读取 Token…',
  apiTokenSaved: '我已保存',
  apiTokenCopyFailed: '自动复制失败，已选中 Token，请手动复制。',
  deleteAccountStart: '删除账号',
  deleteAccountDeleting: '正在删除…',
  deleteAccountFinalPrompt: '再确认一次：云端与本机的全部数据都会被清空，且无法恢复。',
} as const;

/** 新密码还差几位（至少 minLength 位） */
export function passwordNeedMore(remaining: number): string {
  return `还差 ${remaining} 位（至少 12 位）`;
}

/** 添加 Passkey 成功提示：带上用户起的名字，方便核对 */
export function passkeyAdded(name: string): string {
  return `已添加「${name}」，下次可直接用它免密登录。`;
}

/** Passkey / API Token 的最近使用时间：用相对时间更好读，从未用过单独说明 */
export function accountLastUsed(ts: number | null, now: number): string {
  return ts === null ? '从未使用' : `最近使用：${syncAgoLabel(ts, now)}`;
}