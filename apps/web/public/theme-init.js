// 首帧前恢复主题与阅读字体偏好（CSP script-src 'self'：从 index.html 内联脚本外移，避免 'unsafe-inline'）
try {
  var t = localStorage.getItem('note.theme');
  if (t !== 'system') document.documentElement.dataset.theme = t === 'dark' ? 'dark' : 'light';
} catch {
  document.documentElement.dataset.theme = 'light';
}

// 阅读字体预写（M186-01）：首帧前落到根 CSS 变量，避免首帧默认字体→偏好字体触发整列表重排
(function () {
  var STACKS = {
    sans: 'var(--font-sans)',
    serif: 'var(--font-display)',
    kai: "'Kaiti SC', 'STKaiti', 'KaiTi', '楷体', 'LXGW WenKai', '霞鹜文楷', var(--font-display)",
    fangsong: "'FangSong', 'STFangsong', 'FangSong_GB2312', '仿宋', '仿宋_GB2312', var(--font-display)",
    round: "'Yuanti SC', 'YouYuan', '幼圆', 'PingFang SC', var(--font-sans)",
    hei: "'Heiti SC', 'SimHei', '黑体', 'Microsoft YaHei', '微软雅黑', var(--font-sans)",
    wenkai:
      "'LXGW WenKai', '霞鹜文楷', 'LXGW WenKai Screen', '霞鹜文楷 Screen', 'Kaiti SC', 'STKaiti', 'KaiTi', '楷体', var(--font-display)",
  };
  var SIZES = [13, 14, 15, 16, 17, 18];
  var LEADINGS = { snug: '1.65', default: '1.85', loose: '2.1' };
  var raw;
  try {
    raw = localStorage.getItem('note.font.prefs');
  } catch {
    return;
  }
  if (!raw) return;
  var parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  var family =
    typeof parsed.family === 'string' && Object.prototype.hasOwnProperty.call(STACKS, parsed.family)
      ? parsed.family
      : 'sans';
  var size = SIZES.indexOf(parsed.size) >= 0 ? parsed.size : 14;
  var leading =
    typeof parsed.leading === 'string' && Object.prototype.hasOwnProperty.call(LEADINGS, parsed.leading)
      ? parsed.leading
      : 'default';
  var style = document.documentElement.style;
  style.setProperty('--reading-font', STACKS[family]);
  style.setProperty('--reading-size', size + 'px');
  style.setProperty('--reading-leading', LEADINGS[leading]);
})();
