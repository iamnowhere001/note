/** 服务端单页初始化（/setup，M36-01）：邮箱 + 密码（+ 可选 SETUP_TOKEN），提交后直接登录并进入 /app */
import { pageHtml, DEVICE_SCRIPT } from './pages.ts';
import { getSetupStatus } from './setup.ts';
import type { Env } from './types.ts';

export async function renderSetupPage(env: Env, _requestUrl: string): Promise<Response> {
  const status = await getSetupStatus(env);
  if (status.mode === 'ready') {
    const page = pageHtml(
      '设置这台服务器',
      `<h1>这台服务器已经设置好了</h1>
<p>可以直接打开 note 应用。</p>
<div class="row"><a class="btn" href="/app">打开 note</a></div>`,
      `if (location.hash.startsWith('#setup=')) location.replace('/app' + location.hash);`,
    );
    return new Response(page.html, { status: 200, headers: page.headers });
  }

  const secretField =
    status.mode === 'secret'
      ? `<label>初始化口令（部署时设置的 SETUP_TOKEN）<input id="token" type="password" autocomplete="off" required></label>`
      : '';
  const body = `<h1>设置这台服务器</h1>
<p>第一次使用，先为这台服务器创建一个账号。卡片只保存在你自己的 Cloudflare 账号里。</p>
<form id="form" autocomplete="on">
  <label>邮箱<input id="email" type="email" required autocomplete="username"></label>
  <label>密码（至少 12 位）<input id="password" type="password" required minlength="12" autocomplete="new-password"></label>
  ${secretField}
  <button type="submit" id="go">完成设置并打开 note</button>
</form>
<p id="msg" class="err" role="alert"></p>`;
  const script = `${DEVICE_SCRIPT}
const $ = (id) => document.getElementById(id);
$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('go'); btn.disabled = true; $('msg').textContent = '';
  const body = { email: $('email').value.trim(), password: $('password').value, device: noteDevice(), channel: 'web' };
  if ($('token')) body.setupToken = $('token').value.trim();
  try {
    const res = await fetch('/api/v1/auth/setup', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'content-type': 'application/json', 'x-note-protocol': '${'3'}' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { $('msg').textContent = data.message || '设置失败，请重试。'; btn.disabled = false; return; }
    location.replace('/app');
  } catch (err) { $('msg').textContent = '网络错误，请稍后再试。'; btn.disabled = false; }
});`;
  const page = pageHtml('设置这台服务器', body, script);
  return new Response(page.html, { status: 200, headers: page.headers });
}
