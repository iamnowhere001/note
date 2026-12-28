import { describe, expect, it } from 'vitest';
import { buildDocCopyPayload, DOC_COPY_JSON_MIME, extractDocRefs, fillCopyEvent, writeDocClipboard } from './clipboard.ts';

const SAMPLE = [
  '# 标题',
  '',
  '正文 **粗** [外链](https://example.com/a) [卡片](note:n1) [文档](doc:d1#sec) [坏](javascript:alert(1))',
  '',
  '- [x] 完成',
  '',
  '```ts',
  'const a = 1 < 2;',
  '```',
  '',
  '| 名称 | 值 |',
  '| --- | ---: |',
  '| a | 1 |',
  '',
  '![外图](https://img.example.com/a.png)',
  '',
  '![附件](attachment:a1)',
  '',
  '<script>alert(1)</script>',
].join('\n');

describe('复制引用清单提取', () => {
  it('收集 note:/doc: 引用并去重保序，忽略危险与普通外链', () => {
    const md = '[a](note:n1) [b](note:n1) [c](doc:d1#x) [d](note:n2) `[e](note:code)` [f](https://x.com)';
    expect(extractDocRefs(md)).toEqual({ notes: ['n1', 'n2'], docs: ['d1'] });
  });

  it('definition 引用链接也计入', () => {
    const md = '[参考][r]\n\n[r]: doc:d9\n';
    expect(extractDocRefs(md)).toEqual({ notes: [], docs: ['d9'] });
  });
});

describe('三载荷构建', () => {
  const payload = buildDocCopyPayload(SAMPLE + '\r\n');

  it('plain 为归一后的 Markdown 源（含内部引用，不含文档外标题）', () => {
    expect(payload.plain).toBe(SAMPLE);
    expect(payload.plain).not.toContain('未命名文档');
    expect(payload.plain).toContain('[卡片](note:n1)');
    expect(payload.plain).toContain('[文档](doc:d1#sec)');
  });

  it('html 语义等价：标题、强调、列表、任务、代码、表格与安全链接', () => {
    const html = payload.html;
    expect(html).toContain('<h2>标题</h2>');
    expect(html).toContain('<strong>粗</strong>');
    expect(html).toContain(
      '<a href="https://example.com/a" target="_blank" rel="noopener noreferrer">外链</a>',
    );
    expect(html).toContain('<a href="note:n1">卡片</a>');
    expect(html).toContain('<a href="doc:d1#sec">文档</a>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('坏');
    expect(html).toContain('<ul><li><input type="checkbox" disabled checked> 完成</li></ul>');
    expect(html).toContain('<pre><code>const a = 1 &lt; 2;</code></pre>');
    expect(html).toContain('<table><thead><tr><th>名称</th><th align="right">值</th></tr></thead>');
    expect(html).toContain('<td align="right">1</td>');
  });

  it('html 不含 style/class/data-* 等内部属性；外链与附件图片降级为安全链接', () => {
    const html = payload.html;
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toMatch(/\sclass=/);
    expect(html).not.toMatch(/\sdata-[a-z-]+=/);
    expect(html).not.toContain('<img');
    expect(html).toContain('<a href="https://img.example.com/a.png" target="_blank" rel="noopener noreferrer">外图</a>');
    expect(html).toContain('<a href="attachment:a1">附件</a>');
  });

  it('原始 HTML 转义输出，不生成 script 元素', () => {
    expect(payload.html).not.toContain('<script');
    expect(payload.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('行内格式白名单：下划线 / 字体色 / 背景色输出语义标签（ADR-0057）', () => {
    const fmt = buildDocCopyPayload(
      '前 <u>下划线</u> 与 <span style="color:#d83931">红字</span> 与 <span style="background-color:#fff3c4">**底色**</span>\n',
    );
    expect(fmt.html).toBe(
      '<p>前 <u>下划线</u> 与 <span style="color:#d83931">红字</span> 与 <span style="background-color:#fff3c4"><strong>底色</strong></span></p>',
    );
    expect(fmt.plain).toContain('<u>下划线</u>');
    expect(fmt.plain).toContain('<span style="color:#d83931">红字</span>');
  });

  it('块级对齐标记还原为 style="text-align:…"（ADR-0063），正文不残留标记', () => {
    const aligned = buildDocCopyPayload('居中<!--align:center-->\n\n## 右<!--align:right-->\n\n- 项<!--align:justify-->\n');
    expect(aligned.html).toBe(
      '<p style="text-align:center">居中</p><h3 style="text-align:right">右</h3><ul><li style="text-align:justify">项</li></ul>',
    );
    expect(aligned.html).not.toContain('<!--');
  });

  it('json 载荷为 note+doc 结构化引用清单', () => {
    expect(JSON.parse(payload.json)).toEqual({
      kind: 'doc-selection',
      version: 1,
      refs: { notes: ['n1'], docs: ['d1'] },
    });
    expect(payload.refs).toEqual({ notes: ['n1'], docs: ['d1'] });
  });
});

describe('剪贴板事件填充与写入降级', () => {
  it('fillCopyEvent 写入三个 MIME 并阻止默认行为', () => {
    const written: Record<string, string> = {};
    let prevented = false;
    const payload = buildDocCopyPayload('正文 [卡片](note:n1)');
    const ok = fillCopyEvent(
      {
        clipboardData: { setData: (type, data) => void (written[type] = data) },
        preventDefault: () => void (prevented = true),
      },
      payload,
    );
    expect(ok).toBe(true);
    expect(prevented).toBe(true);
    expect(Object.keys(written).sort()).toEqual(['text/html', 'text/plain', DOC_COPY_JSON_MIME].sort());
    expect(written['text/plain']).toBe(payload.plain);
    expect(written['text/html']).toBe(payload.html);
    expect(JSON.parse(written[DOC_COPY_JSON_MIME] ?? '{}')).toEqual(JSON.parse(payload.json));
  });

  it('clipboardData 缺失返回 false 不抛异常', () => {
    expect(fillCopyEvent({ clipboardData: null }, buildDocCopyPayload('x'))).toBe(false);
  });

  it('node 环境无剪贴板 API 时返回 false（不抛异常）', async () => {
    await expect(writeDocClipboard(buildDocCopyPayload('正文'))).resolves.toBe(false);
  });
});