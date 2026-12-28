// 首帧前恢复主题偏好（CSP script-src 'self'：从 index.html 内联脚本外移，避免 'unsafe-inline'）
try {
  var t = localStorage.getItem('note.theme');
  if (t !== 'system') document.documentElement.dataset.theme = t === 'dark' ? 'dark' : 'light';
} catch {
  document.documentElement.dataset.theme = 'light';
}
