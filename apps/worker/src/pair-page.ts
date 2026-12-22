/** 一次性配对链接落地页（/pair#<token>，M35-01）：浏览器凭 URL 片段里的令牌换会话 Cookie 后进入 /app */
import { pageHtml, DEVICE_SCRIPT } from './pages.ts';
import { PROTOCOL } from './types.ts';

export function renderPairPage(): Response {
  const body = `<h1>连接这台设备</h1>
<p id="lead">正在用配对链接连接…</p>
<p id="msg" class="err" role="alert"></p>
<div id="fallback" hidden><a class="btn" href="/app">打开 note</a></div>`;
  const script = `${DEVICE_SCRIPT}
const $ = (id) => document.getElementById(id);
const token = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
function fail(text) {
  $('lead').textContent = '没能完成连接';
  $('msg').textContent = text;
  $('fallback').hidden = false;
}
if (!token) {
  fail('这个链接不完整，请让原设备重新生成配对链接。');
} else {
  (async () => {
    try {
      const res = await fetch('/api/v1/pair/claim', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-note-protocol': '${PROTOCOL}' },
        body: JSON.stringify({ token: token, device: noteDevice(), channel: 'web' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { fail(data.message || '这个连接链接已失效或已被使用，请在原设备上重新生成。'); return; }
      location.replace('/app');
    } catch (err) { fail('网络错误，请稍后再试。'); }
  })();
}`;
  const page = pageHtml('连接这台设备', body, script);
  return new Response(page.html, { status: 200, headers: page.headers });
}
