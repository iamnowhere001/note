/** 账号与安全表单派生逻辑（纯函数）：修改密码的实时校验状态，供输入时提示与提交校验复用 */

export type PasswordCheck = 'empty' | 'waiting' | 'short' | 'mismatch' | 'match';

/**
 * 修改密码的实时状态：
 * - empty：还没输入新密码
 * - mismatch：确认框已输入且不是新密码的前缀（中途就能提醒，不必等到点按钮）
 * - short：新密码不足最短长度（确认框仍在跟着输入时不报不一致）
 * - waiting：长度已够，等待把确认框输完
 * - match：两次一致且长度达标
 */
export function passwordCheck(pw1: string, pw2: string, minLength: number): PasswordCheck {
  if (pw1.length === 0) return 'empty';
  if (pw2.length > 0 && !pw1.startsWith(pw2)) return 'mismatch';
  if (pw1.length < minLength) return 'short';
  if (pw2.length === 0 || pw1.length !== pw2.length) return 'waiting';
  return 'match';
}

/** 新密码还差多少位（已达标返回 0） */
export function passwordRemaining(pw1: string, minLength: number): number {
  return Math.max(0, minLength - pw1.length);
}