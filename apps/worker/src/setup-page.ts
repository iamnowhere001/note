/** 独立设置页（/setup）：不加载整个应用，只有一个「设置这台服务器」按钮与连接链接 */
import { getSetupStatus } from './setup.ts';
import type { Env } from './types.ts';
import { randomToken } from './util.ts';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function pageHtml(nonce: string, body: string, script: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>设置这台服务器 · note</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; font: 16px/1.6 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
         background: #f6f3ec; color: #2b2620; display: flex; min-height: 100vh; align-items: center; justify-content: center; }
  main { max-width: 560px; width: calc(100% - 40px); background: #fffdf8; border: 1px solid #e8e0d2; border-radius: 14px;
         padding: 28px 28px 24px; box-shadow: 0 8px 30px rgba(60, 45, 20, .08); }
  h1 { font-size: 22px; margin: 0 0 8px; }
  p { margin: 8px 0; color: #5b5247; }
  button, .btn { display: inline-block; border: 0; border-radius: 9px; padding: 10px 16px; font: inherit; cursor: pointer;
         background: #2b2620; color: #fffdf8; text-decoration: none; }
  button:disabled { opacity: .5; cursor: default; }
  input { width: 100%; box-sizing: border-box; padding: 9px 11px; border: 1px solid #d6ccbc; border-radius: 9px; font: inherit; margin: 8px 0; }
  code, .link { display: block; word-break: break-all; background: #f3efe6; border-radius: 8px; padding: 10px; font-size: 13px; margin: 10px 0; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 14px; }
  .muted { font-size: 13px; color: #7a6f62; }
  .err { color: #a33a2a; }
  @media (prefers-color-scheme: dark) {
    body { background: #1c1915; color: #efe8dc; } main { background: #26221c; border-color: #3a332a; }
    p { color: #b9ae9f; } button, .btn { background: #efe8dc; color: #1c1915; } input { background: #1c1915; color: #efe8dc; border-color: #4a4034; }
    code, .link { background: #1c1915; }
  }
</style>
</head>
<body>
<main>
${body}
</main>
<script nonce="${nonce}">
// 根路径 302 到 /setup 时浏览器会继承 #setup= 片段：转交 SPA 入口处理（片段不会发给服务器）
if (location.hash.startsWith('#setup=')) location.replace('/app' + location.hash);
${script}
</script>
</body>
</html>`;
}

export async function renderSetupPage(env: Env, requestUrl: string): Promise<Response> {
  const origin = new URL(requestUrl).origin;
  const status = await getSetupStatus(env);
  const nonce = randomToken(16);
  let body = '';
  let script = '';

  if (status.mode === 'ready') {
    body = `<h1>这台服务器已经设置好了</h1>
<p>可以直接打开 note 应用连接它。</p>
<div class="row"><a class="btn" href="/">打开 note</a></div>`;
  } else if (status.mode === 'claim') {
    body = `<h1>设置这台服务器</h1>
<p>点下面的按钮，服务器会生成一把随机密钥并显示一次性连接链接。部署后 60 分钟内可设置，之后入口自动关闭。</p>
<p class="muted">部署地址：<code>${esc(origin)}</code></p>
<div class="row"><button id="claim">设置这台服务器</button></div>
<p id="msg" class="err" role="alert"></p>
<div id="result" hidden>
  <p>连接链接（含密钥，只显示这一次，请立即使用或妥善保存）：</p>
  <code class="link" id="link"></code>
  <div class="row">
    <a class="btn" id="open" href="#">打开 note 并预填密钥</a>
    <button id="copy" type="button">复制链接</button>
  </div>
  <p class="muted">也可以只复制链接里的密钥（#setup= 之后的部分），在 note 的「设置 → 同步」里粘贴到 SETUP_TOKEN。</p>
</div>`;
    script = `
const $ = (id) => document.getElementById(id);
$('claim').addEventListener('click', async () => {
  const btn = $('claim'); btn.disabled = true; $('msg').textContent = '';
  try {
    const res = await fetch('/api/v1/setup/claim', { method: 'POST', headers: { 'x-note-protocol': '2' } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { $('msg').textContent = data.message || '设置失败，请刷新重试。'; btn.disabled = false; return; }
    $('link').textContent = data.link;
    $('open').href = '/app#setup=' + encodeURIComponent(data.token);
    $('result').hidden = false;
    $('copy').onclick = async () => {
      try { await navigator.clipboard.writeText(data.link); $('copy').textContent = '已复制'; }
      catch { $('copy').textContent = '请手动复制'; }
    };
  } catch (e) { $('msg').textContent = '网络错误，请稍后再试。'; btn.disabled = false; }
});`;
  } else if (status.mode === 'secret' || status.mode === 'claimed') {
    body = `<h1>设置这台服务器</h1>
<p>${status.mode === 'secret' ? '这台服务器配置了 SETUP_TOKEN。输入它即可生成连接链接。' : '这台服务器已经生成过一次连接链接。输入 SETUP_TOKEN，或在 Cloudflare 控制台重置后重试。'}</p>
<input id="token" type="password" placeholder="SETUP_TOKEN" autocomplete="off">
<div class="row"><button id="go" type="button">打开 note 并预填密钥</button></div>
<p class="muted">也可以打开 note → 设置 → 同步，把服务器地址 <code>${esc(origin)}</code> 和这个令牌一起填入。</p>`;
    script = `
const $ = (id) => document.getElementById(id);
$('go').addEventListener('click', () => {
  const token = $('token').value.trim();
  if (!token) return;
  // 直接进入 SPA 入口 /app：根路径 / 会被重定向到 /setup，地址栏片段不会让它加载应用
  location.href = '/app#setup=' + encodeURIComponent(token);
});`;
  } else {
    body = `<h1>需要手动完成设置</h1>
<p>部署已超过 60 分钟，自动设置入口已关闭。</p>
<p>请在 Cloudflare 控制台打开这个 Worker → 设置 → 变量和机密 → 添加机密 <code>SETUP_TOKEN</code>（自己生成一串随机字符，至少 16 位），保存后刷新本页输入它。</p>
<p class="muted">部署地址：<code>${esc(origin)}</code></p>
<div class="row"><button type="button" id="reload">我已添加，刷新本页</button></div>`;
    script = `document.getElementById('reload').addEventListener('click', () => location.reload());`;
  }

  return new Response(pageHtml(nonce, body, script), {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'content-security-policy': `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'`,
    },
  });
}

