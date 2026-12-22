/** 一次性配对链接解析（M35-01）：链接形如 https://host/pair#note_pair_xxx，令牌只在 # 片段里 */
export interface PairLink {
  /** 规范化 origin；空字符串表示使用当前/已保存的服务器地址 */
  baseUrl: string;
  token: string;
}

const PAIR_PREFIX = 'note_pair_';

export function parsePairLink(input: string): PairLink | null {
  const text = input.trim();
  if (!text) return null;
  if (text.startsWith(PAIR_PREFIX)) {
    return text.length > PAIR_PREFIX.length ? { baseUrl: '', token: text } : null;
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!/\/pair\/?$/.test(url.pathname)) return null;
  let token = '';
  try {
    token = decodeURIComponent(url.hash.replace(/^#/, ''));
  } catch {
    return null;
  }
  if (!token.startsWith(PAIR_PREFIX) || token.length <= PAIR_PREFIX.length) return null;
  return { baseUrl: url.origin, token };
}
