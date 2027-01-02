/** 官方公开体验站识别（M197-01）：仅用于未登录提示，不作为默认内置同步服务器。 */
export const OFFICIAL_WEB_HOST = 'note.quiet-b42a0e04.workers.dev';

export function isOfficialDemoUrl(base: string): boolean {
  if (!base) return false;
  try {
    return new URL(base).hostname === OFFICIAL_WEB_HOST;
  } catch {
    return false;
  }
}
