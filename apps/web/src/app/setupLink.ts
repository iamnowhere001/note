/** 一键部署后的连接链接：#setup=<令牌>（片段不会发给服务器）；取出后存到 sessionStorage 并在设置页预填 */
export const SETUP_TOKEN_KEY = 'note.setupToken';

export function parseSetupHash(hash: string): string | null {
  const m = /^#setup=(.+)$/.exec(hash);
  if (!m || !m[1]) return null;
  try {
    const token = decodeURIComponent(m[1]).trim();
    return token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

export function buildSetupLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/#setup=${encodeURIComponent(token)}`;
}

export function rememberSetupToken(token: string): void {
  try {
    sessionStorage.setItem(SETUP_TOKEN_KEY, token);
  } catch {
    // 隐私模式禁用存储时仍可在当前页面表单里手动填写
  }
}

export function readSetupToken(): string | null {
  try {
    return sessionStorage.getItem(SETUP_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function clearSetupToken(): void {
  try {
    sessionStorage.removeItem(SETUP_TOKEN_KEY);
  } catch {
    // ignore
  }
}
