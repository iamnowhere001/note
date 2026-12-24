/** 文档搜索文本构建（M66-03）：标题 + 去 Markdown 标记正文，复用卡片 bigram 索引规则。 */
import { buildSearchText } from './search.ts';

const MD_LINK = /!?\[([^\]]*)\]\([^)]*\)/g;
const MD_FENCE = /^```[^\n]*$/gm;
const MD_LINE_PREFIX = /^[ \t]*[>#*+-]+\s+/gm;
const MD_SYMBOLS = /[*_~`#>|]/g;
const HTML_TAG = /<[^>\n]{1,120}>/g;

export function stripMarkdownForSearch(content: string): string {
  return content
    .replace(MD_FENCE, ' ')
    .replace(MD_LINK, '$1')
    .replace(HTML_TAG, ' ')
    .replace(MD_LINE_PREFIX, '')
    .replace(MD_SYMBOLS, ' ');
}

export function buildDocSearchText(title: string, content: string): string {
  return buildSearchText(`${title}\n${stripMarkdownForSearch(content)}`);
}
