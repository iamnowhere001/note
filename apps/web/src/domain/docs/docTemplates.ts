/** 空白文档的四个静态起笔模板（M175-03）：纯 Markdown，只有小节标题与起笔提示，不调 AI、不改 schema。 */
import { DOCS_COPY } from '../../design/docsCopy.ts';

export type DocTemplateId = 'decision' | 'reading' | 'retro' | 'weekly';

export interface DocTemplate {
  id: DocTemplateId;
  label: string;
  body: string;
}

const DECISION = `## 要决定什么

- 现在的情况：
- 不决定的代价：

## 有哪些选项

1. 
2. 

## 我的判断

- 我选：
- 因为：
- 我可能错在哪：

## 什么时候回看

- 验证的时间点：
- 看到什么算对、什么算错：
`;

const READING = `## 这本书在说什么

- 一句话概括：

## 打动我的三处

- 

## 我原来怎么想，现在怎么想

- 

## 接下来想做的一件事

- 
`;

const RETRO = `## 发生了什么

- 

## 做对了什么

- 

## 哪里没做好

- 

## 下次怎么做

- 
`;

const WEEKLY = `## 这周写下的

- 

## 反复出现的一件事

- 

## 下周想试一下

- 
`;

export const DOC_TEMPLATES: readonly DocTemplate[] = [
  { id: 'decision', label: DOCS_COPY.docsTemplateDecision, body: DECISION },
  { id: 'reading', label: DOCS_COPY.docsTemplateReading, body: READING },
  { id: 'retro', label: DOCS_COPY.docsTemplateRetro, body: RETRO },
  { id: 'weekly', label: DOCS_COPY.docsTemplateWeekly, body: WEEKLY },
];

export function getDocTemplate(id: DocTemplateId): DocTemplate {
  const template = DOC_TEMPLATES.find((t) => t.id === id);
  if (!template) throw new Error(`未知文档模板：${id}`);
  return template;
}

/** 模板正文：原样写入编辑区（Markdown） */
export function buildDocTemplate(id: DocTemplateId): string {
  return getDocTemplate(id).body;
}
