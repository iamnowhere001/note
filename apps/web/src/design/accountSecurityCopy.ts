/** 设置 · 账号与安全专属文案与时间派生（settingsCopy 的细分文件，守住单文件 ≤ 600 行） */
import { syncAgoLabel } from './settingsCopy.ts';

export const ACCOUNT_COPY = {
  passwordShow: '显示密码',
  collapse: '收起',
  passwordHide: '隐藏密码',
  passwordCapsLock: '大写锁定已开启',
  passwordChanging: '正在修改…',
  passwordLiveMismatch: '两次输入不一致。',
  passwordLiveMatch: '两次输入一致。',
  passkeyAdding: '等待验证…',
  passkeyAddConfirm: '添加通行密钥',
  passwordRowDesc: '至少 12 位；修改后其他设备需要用新密码重新登录。',
  accountDeleteOpen: '删除账号…',
  accountDeleteWarning: '删除后，云端和这台设备上的全部卡片、图片与备份都会被清空，无法恢复。',
  apiTokenDisclosure: '给脚本和快捷指令用的连接令牌（高级）',
  passkeyRemoving: '正在移除…',
  passkeyRemoveConfirm: '确认移除',
  passkeyLoading: '正在读取 Passkey…',
  passkeyAddCancelled: '已取消添加通行密钥，没有做任何更改。',
  apiTokenCreating: '正在生成…',
  apiTokenRevoking: '正在撤销…',
  apiTokenRevokeConfirm: '确认撤销',
  apiTokenLoading: '正在读取 Token…',
  apiTokenSaved: '我已保存',
  apiTokenCopyFailed: '自动复制失败，已选中 Token，请手动复制。',
  deleteAccountStart: '删除账号…',
  deleteAccountDeleting: '正在删除…',
  deleteAccountFinalPrompt: '再确认一次：云端与本机的全部数据都会被清空，且无法恢复。',
} as const;

export const ACCOUNT_SECURITY_HEADING = {
  title: '账号与安全',
  desc: '修改密码、添加通行密钥，或删除账号。',
} as const;

/** 新密码还差几位（至少 minLength 位） */
export function passwordNeedMore(remaining: number): string {
  return `还差 ${remaining} 位（至少 12 位）`;
}

/** 添加 Passkey 成功提示：带上用户起的名字，方便核对 */
export function passkeyAdded(name: string): string {
  return `已添加「${name}」，下次可直接用它免密登录。`;
}

/** 账号设备卡片里的元信息：最近使用 + 创建 / 添加日期（本地日期 YYYY-MM-DD） */
function localDateKey(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function accountTokenDesc(lastUsedAt: number | null, now: number, createdAt: number): string {
  return `${accountLastUsed(lastUsedAt, now)} · 创建于 ${localDateKey(createdAt)}`;
}

export function accountPasskeyDesc(lastUsedAt: number | null, now: number, createdAt: number): string {
  return `${accountLastUsed(lastUsedAt, now)} · 添加于 ${localDateKey(createdAt)}`;
}

/** Passkey / API Token 的最近使用时间：用相对时间更好读，从未用过单独说明 */
export function accountLastUsed(ts: number | null, now: number): string {
  return ts === null ? '从未使用' : `最近使用：${syncAgoLabel(ts, now)}`;
}