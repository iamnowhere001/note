/** 领域层共享本机存储入口：SSR、隐私模式或禁用存储时安全返回 null，读写异常由调用方兜底。 */

export function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
