/** Worker 自带独立页（/setup、/pair）的公共 HTML 外壳与 CSP 头（不加载整个 SPA） */
import { randomToken } from './util.ts';

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function pageHtml(title: string, body: string, script: string): { html: string; nonce: string; headers: Record<string, string> } {
  const nonce = randomToken(16);
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${esc(title)} · note</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; font: 16px/1.6 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
         background: #f6f3ec; color: #2b2620; display: flex; min-height: 100vh; align-items: center; justify-content: center; }
  main { max-width: 520px; width: calc(100% - 40px); background: #fffdf8; border: 1px solid #e8e0d2; border-radius: 14px;
         padding: 28px 28px 24px; box-shadow: 0 8px 30px rgba(60, 45, 20, .08); }
  h1 { font-size: 22px; margin: 0 0 8px; }
  p { margin: 8px 0; color: #5b5247; }
  label { display: block; font-size: 14px; color: #5b5247; margin-top: 12px; }
  button, .btn { display: inline-block; border: 0; border-radius: 9px; padding: 10px 16px; font: inherit; cursor: pointer;
         background: #2b2620; color: #fffdf8; text-decoration: none; margin-top: 14px; }
  button:disabled { opacity: .5; cursor: default; }
  input { width: 100%; box-sizing: border-box; padding: 9px 11px; border: 1px solid #d6ccbc; border-radius: 9px; font: inherit; margin-top: 6px; background: #fff; }
  code { display: block; word-break: break-all; background: #f3efe6; border-radius: 8px; padding: 10px; font-size: 13px; margin: 10px 0; }
  .muted { font-size: 13px; color: #7a6f62; }
  .err { color: #a33a2a; }
  @media (prefers-color-scheme: dark) {
    body { background: #1c1915; color: #efe8dc; } main { background: #26221c; border-color: #3a332a; }
    p, label { color: #b9ae9f; } button, .btn { background: #efe8dc; color: #1c1915; }
    input { background: #1c1915; color: #efe8dc; border-color: #4a4034; } code { background: #1c1915; }
  }
</style>
</head>
<body>
<main>
${body}
</main>
<script nonce="${nonce}">
${script}
</script>
</body>
</html>`;
  return {
    html,
    nonce,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'`,
    },
  };
}

/** 浏览器端生成设备信息（与 SPA 的 deviceIdOf 共用 localStorage 键，后续应用沿用同一设备） */
export const DEVICE_SCRIPT = `
function noteDevice() {
  let id = '';
  try {
    id = localStorage.getItem('note.deviceId') || '';
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('note.deviceId', id); }
  } catch (e) { id = crypto.randomUUID(); }
  const ua = navigator.userAgent;
  let name = 'Web 浏览器';
  if (/iPhone|iPad/.test(ua)) name = 'iOS Safari';
  else if (/Android/.test(ua)) name = 'Android 浏览器';
  else if (/Macintosh/.test(ua)) name = 'Mac 浏览器';
  else if (/Windows/.test(ua)) name = 'Windows 浏览器';
  return { id: id, name: name, platform: 'web' };
}`;
