/**
 * 样式漂移守卫纯函数（guards.mjs 与 style-budget-lib.test.mjs 共用）。
 * 口径对应 docs/design/design-system.md 原则 4 / 5 与 docs/design/ui-checklist.md：
 *   - 零散 px：0/1/2px 是发丝线、焦点环与微位移，豁免；其余须走 --space-* / --radius-* / --text-* / --control-*。
 *   - !important：只允许减少，不允许新增。
 *   - 原生 <select> 走 SelectField；无 className 的 <button> / <select> 一律视为裸控件。
 * 基线在 scripts/verify/style-budget-allow.json，棘轮只许减不许增（同 line-budget-allow.json）。
 */

export function stripCssComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}

function stripQuoted(text) {
  return text.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '');
}

/** 统计样式文本里的零散 px 个数（数值 ≤ 2 的豁免，注释内不计） */
export function countRawPx(css) {
  const clean = stripCssComments(css);
  let count = 0;
  for (const m of clean.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)px\b/g)) {
    if (Number(m[1]) > 2) count += 1;
  }
  return count;
}

/** 统计 !important 次数（注释与字符串字面量内不计） */
export function countImportant(text) {
  const clean = stripQuoted(stripCssComments(text));
  return (clean.match(/!important\b/g) ?? []).length;
}

/** 扫描 JSX/TSX 中指定小写标签的完整起始标签文本（跳过引号、花括号与箭头函数 `=>` 里的 `>`） */
export function scanTags(src, tag) {
  const out = [];
  const open = `<${tag}`;
  let i = 0;
  while ((i = src.indexOf(open, i)) >= 0) {
    const next = src[i + open.length];
    if (next && /[\w$]/.test(next)) {
      i += open.length;
      continue;
    }
    let j = i + open.length;
    let depth = 0;
    let quote = null;
    for (; j < src.length; j += 1) {
      const c = src[j];
      if (quote) {
        if (c === quote) quote = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        quote = c;
        continue;
      }
      if (c === '{') depth += 1;
      else if (c === '}') depth -= 1;
      else if (c === '>' && depth <= 0 && src[j - 1] !== '=') break;
    }
    out.push(src.slice(i, j + 1));
    i = j + 1;
  }
  return out;
}

/** 无 className 的原生 button / select 标签（裸控件） */
export function findBareControls(src) {
  const tags = [
    ...scanTags(src, 'button').map((text) => ({ tag: 'button', text })),
    ...scanTags(src, 'select').map((text) => ({ tag: 'select', text })),
  ];
  return tags
    .filter((t) => !/\bclassName=/.test(t.text))
    .map((t) => ({ tag: t.tag, snippet: t.text.replace(/\s+/g, ' ').slice(0, 80) }));
}

/** 原生 <select> 标签个数（是否允许由棘轮基线决定：SelectField 本身豁免） */
export function countRawSelects(src) {
  return scanTags(src, 'select').length;
}

/**
 * 棘轮比较：未登记文件基线为 0；返回超出基线的文件。
 * @param {Record<string, number>} current
 * @param {Record<string, number>} allow
 */
export function ratchetViolations(current, allow) {
  const violations = [];
  for (const [file, count] of Object.entries(current)) {
    const allowed = allow[file] ?? 0;
    if (count > allowed) violations.push({ file, count, allowed });
  }
  return violations;
}