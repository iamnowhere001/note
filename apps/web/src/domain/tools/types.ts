/** 思维工具（原「探索利用」）静态知识库的数据形状：由 Feishu Wiki《现代思维工具 100 讲》导入生成（ADR-0056）。 */

export interface ToolRelatedRef {
  id: string;
  title: string;
}

/** 目录与元数据（catalog.json 里的条目，不含正文） */
export interface ToolMeta {
  id: string;
  no: number | null;
  title: string;
  /** 标题冒号前的概念名（卡片主标题） */
  lead: string;
  /** 冒号后的副题（可能为空） */
  sub: string;
  chars: number;
  minutes: number;
  abstract: string;
  keywords: string[];
  profile: string;
  related?: ToolRelatedRef[];
}

export interface ToolExtra extends Omit<ToolMeta, 'no' | 'related'> {
  sectionId: string;
}

export interface ToolSection {
  id: string;
  ordinal: string;
  name: string;
  blurb: string;
  count: number;
  tools: ToolMeta[];
  extras?: ToolExtra[];
}

export interface ToolsCatalog {
  version: number;
  title: string;
  sections: ToolSection[];
  bookends: { preface: ToolMeta; epilogue: ToolMeta };
}

/** 阅读页正文（按板块按需加载） */
export interface ToolDoc extends ToolMeta {
  md: string;
  sectionId?: string;
}

export interface SectionContent {
  id: string;
  tools: ToolDoc[];
  extras?: ToolDoc[];
  pages?: Record<string, { md: string }>;
}

export interface RelatedDoc {
  id: string;
  title: string;
  md: string;
}

/** 目录树里的一条引用：主页目录与阅读页页眉共用 */
export interface ToolRef {
  id: string;
  no: number | null;
  title: string;
  lead: string;
  sub: string;
  kind: 'preface' | 'tool' | 'extra' | 'epilogue';
  sectionId: string;
  sectionOrdinal: string;
  sectionName: string;
  minutes: number;
  chars: number;
  abstract: string;
  keywords: readonly string[];
  profile: string;
  related: readonly ToolRelatedRef[];
}