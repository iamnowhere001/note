/**
 * 三套文本管线共享语料（M101-07）。
 * 同一条 Markdown 片段同时记录三条管线的期望，防止无声漂移：
 *   1) 笔记正文轻标记（domain/rich/richText.ts：parseInline / parseRich / richToPlain）
 *   2) 知识库阅读（components/docs/parse.ts：remark mdast + CJK 标点 PUA 占位）
 *   3) 候选编辑（domain/docs/editorSupport.ts：WYSIWYG 支持门，不支持则降级源码模式）
 * 标记词汇统一为 bold / italic / strike / underline / code / link / math / mention。
 * 共享子集（shared: true）要求笔记与阅读的行内分段、纯文本完全一致；其余为显式分歧（见 why）。
 * 一致性测试在 apps/web/src/app/textPipeline.test.ts。
 */

export interface InlineRun {
  text: string;
  marks: string[];
}

export interface MemoExpectation {
  /** 行内分段（块级列表语料不比对，用 blocks 代替） */
  runs?: InlineRun[];
  plain: string;
  blocks?: string[];
}

export interface ReadingExpectation {
  runs?: InlineRun[];
  plain: string;
  blocks?: string[];
}

export interface EditingExpectation {
  supported: boolean;
  reasons: string[];
}

export interface PipelineFixture {
  id: string;
  why: string;
  source: string;
  /** 笔记与阅读是否必须逐字一致（分段 + 纯文本） */
  shared: boolean;
  memo?: MemoExpectation;
  reading?: ReadingExpectation;
  editing: EditingExpectation;
}

const PLAIN: EditingExpectation = { supported: true, reasons: [] };

export const PIPELINE_FIXTURES: readonly PipelineFixture[] = [
  {
    id: 'bold-basic',
    why: '三套管线共有的加粗基线',
    source: '前 **加粗** 后',
    shared: true,
    memo: { runs: [{ text: '前 ', marks: [] }, { text: '加粗', marks: ['bold'] }, { text: ' 后', marks: [] }], plain: '前 加粗 后', blocks: ['flow'] },
    reading: { runs: [{ text: '前 ', marks: [] }, { text: '加粗', marks: ['bold'] }, { text: ' 后', marks: [] }], plain: '前 加粗 后', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'bold-cjk-quote-punct',
    why: '中文标点贴边加粗（M99-01）：阅读侧靠 PUA 占位 hack，笔记侧靠定界符查找，两侧必须一致',
    source: '**“引号”。**后文',
    shared: true,
    memo: { runs: [{ text: '“引号”。', marks: ['bold'] }, { text: '后文', marks: [] }], plain: '“引号”。后文', blocks: ['flow'] },
    reading: { runs: [{ text: '“引号”。', marks: ['bold'] }, { text: '后文', marks: [] }], plain: '“引号”。后文', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'bold-cjk-bracket',
    why: '直角引号包住的加粗（中文正文最常见写法）',
    source: '中文 **「引号」** 后文',
    shared: true,
    memo: { runs: [{ text: '中文 ', marks: [] }, { text: '「引号」', marks: ['bold'] }, { text: ' 后文', marks: [] }], plain: '中文 「引号」 后文', blocks: ['flow'] },
    reading: { runs: [{ text: '中文 ', marks: [] }, { text: '「引号」', marks: ['bold'] }, { text: ' 后文', marks: [] }], plain: '中文 「引号」 后文', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'strike',
    why: '删除线两侧语义一致（~~）',
    source: '~~删除线~~',
    shared: true,
    memo: { runs: [{ text: '删除线', marks: ['strike'] }], plain: '删除线', blocks: ['flow'] },
    reading: { runs: [{ text: '删除线', marks: ['strike'] }], plain: '删除线', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'cjk-italic',
    why: '中文标点贴边斜体（单星）：阅读支持，笔记富文本不支持单星斜体',
    source: '*「斜体」*',
    shared: false,
    memo: { runs: [{ text: '*「斜体」*', marks: [] }], plain: '*「斜体」*', blocks: ['flow'] },
    reading: { runs: [{ text: '「斜体」', marks: ['italic'] }], plain: '「斜体」', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'underscore-divergence',
    why: '`__` 分歧：笔记富文本是下划线，CommonMark 是强强调（加粗）',
    source: '__下划线__ 与 **加粗**',
    shared: false,
    memo: {
      runs: [{ text: '下划线', marks: ['underline'] }, { text: ' 与 ', marks: [] }, { text: '加粗', marks: ['bold'] }],
      plain: '下划线 与 加粗',
      blocks: ['flow'],
    },
    reading: {
      runs: [{ text: '下划线', marks: ['bold'] }, { text: ' 与 ', marks: [] }, { text: '加粗', marks: ['bold'] }],
      plain: '下划线 与 加粗',
      blocks: ['paragraph'],
    },
    editing: PLAIN,
  },
  {
    id: 'nested-mark-divergence',
    why: '嵌套标记分歧：`**__一起__**` 笔记是加粗 + 下划线，阅读是两层强强调',
    source: '**__一起__**',
    shared: false,
    memo: { runs: [{ text: '一起', marks: ['bold', 'underline'] }], plain: '一起', blocks: ['flow'] },
    reading: { runs: [{ text: '一起', marks: ['bold', 'bold'] }], plain: '一起', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'escape',
    why: '反斜杠转义：两侧都应还原字面量而不是再解析成标记',
    source: '\\*\\*原文\\*\\*',
    shared: true,
    memo: { runs: [{ text: '**原文**', marks: [] }], plain: '**原文**', blocks: ['flow'] },
    reading: { runs: [{ text: '**原文**', marks: [] }], plain: '**原文**', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'code-link-divergence',
    why: '行内代码与链接只有知识库文档支持；笔记里保持字面量',
    source: '行内 `code` 与 [链接](https://example.com)',
    shared: false,
    memo: { runs: [{ text: '行内 `code` 与 [链接](https://example.com)', marks: [] }], plain: '行内 `code` 与 [链接](https://example.com)', blocks: ['flow'] },
    reading: {
      runs: [
        { text: '行内 ', marks: [] },
        { text: 'code', marks: ['code'] },
        { text: ' 与 ', marks: [] },
        { text: '链接', marks: ['link'] },
      ],
      plain: '行内 code 与 链接',
      blocks: ['paragraph'],
    },
    editing: PLAIN,
  },
  {
    id: 'note-ref-divergence',
    why: '`@[摘要](note:id)` 笔记里是提及（纯文本 @摘要），文档里改写成 note: 链接',
    source: '见 @[昨天的笔记](note:abc-123) 里',
    shared: false,
    memo: {
      runs: [{ text: '见 ', marks: [] }, { text: '@昨天的笔记', marks: ['mention'] }, { text: ' 里', marks: [] }],
      plain: '见 @昨天的笔记 里',
      blocks: ['flow'],
    },
    reading: {
      runs: [{ text: '见 ', marks: [] }, { text: '昨天的笔记', marks: ['link'] }, { text: ' 里', marks: [] }],
      plain: '见 昨天的笔记 里',
      blocks: ['paragraph'],
    },
    editing: PLAIN,
  },
  {
    id: 'soft-line',
    why: '单换行（软换行）两侧纯文本都保留换行、不合并成空格',
    source: '第一行\n第二行',
    shared: true,
    memo: { runs: [{ text: '第一行\n第二行', marks: [] }], plain: '第一行\n第二行', blocks: ['flow'] },
    reading: { runs: [{ text: '第一行\n第二行', marks: [] }], plain: '第一行\n第二行', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'unordered-list',
    why: '无序列表：两侧都识别为列表块，纯文本逐项换行',
    source: '- 甲\n- 乙',
    shared: true,
    memo: { plain: '甲\n乙', blocks: ['list'] },
    reading: { plain: '甲\n乙', blocks: ['list'] },
    editing: PLAIN,
  },
  {
    id: 'ordered-list',
    why: '有序列表：两侧都识别为列表块，纯文本逐项换行',
    source: '1. 一\n2. 二',
    shared: true,
    memo: { plain: '一\n二', blocks: ['list'] },
    reading: { plain: '一\n二', blocks: ['list'] },
    editing: PLAIN,
  },
  {
    id: 'math-inline',
    why: '数学公式只有阅读支持；编辑器支持门必须降级源码模式，笔记保持字面量',
    source: '$a^2+b^2$',
    shared: false,
    memo: { runs: [{ text: '$a^2+b^2$', marks: [] }], plain: '$a^2+b^2$', blocks: ['flow'] },
    reading: { runs: [{ text: 'a^2+b^2', marks: ['math'] }], plain: 'a^2+b^2', blocks: ['paragraph'] },
    editing: { supported: false, reasons: ['math-inline'] },
  },
  {
    id: 'callout',
    why: '提示块默认允许所见即所得（M88-05 移出强制降级清单）',
    source: '> [!NOTE]\n> 提示内容\n',
    shared: false,
    // 现状：阅读纯文本保留 callout 标记 `[!NOTE]`（字数与搜索口径会带上标记，记录为显式期望）
    reading: { blocks: ['blockquote'], plain: '[!NOTE]\n提示内容' },
    editing: PLAIN,
  },
  {
    id: 'inline-format-whitelist',
    why: '行内格式白名单（ADR-0057）：下划线 / 字体颜色 / 背景颜色进入阅读与编辑支持子集，其余原始 HTML 仍降级',
    source: '<u>下划线</u> 与 <span style="color:#d83931">红字</span> 与 <span style="background-color:#fff3c4">底色</span>',
    shared: false,
    reading: {
      runs: [
        { text: '下划线', marks: ['underline'] },
        { text: ' 与 ', marks: [] },
        { text: '红字', marks: ['color:#d83931'] },
        { text: ' 与 ', marks: [] },
        { text: '底色', marks: ['bg:#fff3c4'] },
      ],
      plain: '下划线 与 红字 与 底色',
      blocks: ['paragraph'],
    },
    editing: PLAIN,
  },
  {
    id: 'block-align',
    why: '块级对齐标记（ADR-0063）：阅读剥离为块属性并进入支持子集，纯文本不含标记',
    source: '居中段落<!--align:center-->',
    shared: false,
    reading: { plain: '居中段落', blocks: ['paragraph'] },
    editing: PLAIN,
  },
  {
    id: 'raw-html',
    why: '原始 HTML 强制源码模式（保真契约）',
    source: '<div class="x">原始 HTML</div>\n',
    shared: false,
    editing: { supported: false, reasons: ['raw-html'] },
  },
  {
    id: 'frontmatter',
    why: 'frontmatter 强制源码模式（保真契约）',
    source: '---\ntitle: 上行\n---\n\n正文\n',
    shared: false,
    editing: { supported: false, reasons: ['frontmatter'] },
  },
  {
    id: 'math-block',
    why: '块级数学公式强制源码模式（保真契约）',
    source: '$$\nE = mc^2\n$$\n',
    shared: false,
    editing: { supported: false, reasons: ['math-block'] },
  },
];