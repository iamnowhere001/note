/** 编辑器降级判定（M68-02 / ADR-0052 #3）：schema 不支持的语法强制源码模式；行内格式白名单（ADR-0057）放行。 */
import { stripInlineMarkTags } from './inlineMarks.ts';

export interface WysiwygSupport {
  supported: boolean;
  reasons: string[];
}

const CHECKS: Array<{ re: RegExp; reason: string }> = [
  { re: /^---\r?\n[\s\S]*?\r?\n---\r?\n/, reason: 'frontmatter' },
  { re: /^\s*\[[^\]]+\]:\s+\S+/m, reason: 'reference-definition' },
  { re: /\[\^[^\]]+\]/, reason: 'footnote' },
  { re: /\$\$[\s\S]+?\$\$/, reason: 'math-block' },
  { re: /(^|[^\\$])\$[^$\n]+\$/, reason: 'math-inline' },
  { re: /^\s*:::[a-z]/m, reason: 'directive' },
  { re: /<\/?[a-zA-Z][^>]*>/, reason: 'raw-html' },
  { re: /^\s*~~~+/m, reason: 'fenced-tilde' },
];

export function analyzeWysiwygSupport(markdown: string): WysiwygSupport {
  if (markdown.trim().length === 0) return { supported: true, reasons: [] };
  // 先剥白名单内联标签（<u> / 着色 span）再跑正则，其余原始 HTML 仍判 raw-html
  const stripped = stripInlineMarkTags(markdown);
  const reasons: string[] = [];
  for (const c of CHECKS) {
    if (c.re.test(stripped) && !reasons.includes(c.reason)) reasons.push(c.reason);
  }
  return { supported: reasons.length === 0, reasons };
}

/** 固定保真语料：支持子集与降级样本（供单测与 golden 语料复用） */
export const FIDELITY_CORPUS_SUPPORTED: readonly string[] = [
  '# 标题一\n\n正文 **加粗** 与 *斜体*、`行内代码`。\n',
  '## 小节\n\n- 列表一\n- 列表二\n  1. 嵌套有序\n\n> 引用段落\n',
  '```ts\nconst a = 1;\n```\n\n---\n\n[链接](https://example.com) 与 ![图](https://example.com/a.png)\n',
  '段落首行\n第二行软换行\n\n| 列 A | 列 B |\n| --- | --- |\n| 1 | 2 |\n',
  '- [ ] 待办\n- [x] 已完成\n',
  '\n   \n\n',
  '下划线 <u>文字</u>、<span style="color:#d83931">红字</span> 与 <span style="background-color:#fff3a3">底色</span>\n',
  '居中段落<!--align:center-->\n\n## 右对齐标题<!--align:right-->\n',
];

export const FIDELITY_CORPUS_UNSUPPORTED: readonly string[] = [
  '<div class="x">原始 HTML</div>\n',
  '[引用][ref]\n\n[ref]: https://example.com\n',
  '脚注内容[^1]\n\n[^1]: 注释\n',
  '数学公式 $a^2+b^2=c^2$\n',
  '$$\nE = mc^2\n$$\n',
  ':::note\n块指令\n:::\n',
  '---\ntitle: 上行\n---\n\n正文\n',
];