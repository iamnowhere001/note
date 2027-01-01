/**
 * GitHub 最新 Release 读取（Android 应用内检查更新，M185-05）：只读公开 API；
 * 解析失败 / 离线 / 限流都返回 null（调用方按「暂时无法检查」处理，不弹错）。
 */
export const LATEST_RELEASE_API = 'https://api.github.com/repos/iamnowhere001/note/releases/latest';

export interface LatestRelease {
  version: string;
  url: string;
  notes: string | null;
  publishedAt: string | null;
}

/** 纯函数：解析 GitHub release JSON（tag_name 去前缀 v，要求语义化版本与 https 页面地址） */
export function parseLatestRelease(raw: unknown): LatestRelease | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const data = raw as Record<string, unknown>;
  const tag = typeof data.tag_name === 'string' ? data.tag_name.trim() : '';
  const version = tag.replace(/^v/i, '');
  const url = typeof data.html_url === 'string' ? data.html_url.trim() : '';
  if (!/^\d+\.\d+\.\d+/.test(version)) return null;
  if (!url.startsWith('https://')) return null;
  return {
    version,
    url,
    notes: typeof data.body === 'string' ? data.body : null,
    publishedAt: typeof data.published_at === 'string' ? data.published_at : null,
  };
}

export async function fetchLatestRelease(): Promise<LatestRelease | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(LATEST_RELEASE_API, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return null;
    return parseLatestRelease(await res.json());
  } catch {
    return null;
  }
}
