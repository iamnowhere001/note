/** 思维工具目录与阅读顺序的纯逻辑（不碰网络、不碰 DOM，便于单测）。 */
import type { ToolMeta, ToolRef, ToolRelatedRef, ToolSection, ToolsCatalog } from './types.ts';

const BOOKEND_PREFACE = { sectionOrdinal: '卷首', sectionName: '发刊词' } as const;
const BOOKEND_EPILOGUE = { sectionOrdinal: '卷尾', sectionName: '尾声' } as const;

interface RefSource {
  id: string;
  no?: number | null;
  title: string;
  lead: string;
  sub: string;
  minutes: number;
  chars: number;
  abstract: string;
  keywords: readonly string[];
  profile: string;
  related?: readonly ToolRelatedRef[];
}

function refOf(meta: RefSource, kind: ToolRef['kind'], section: { id: string; ordinal: string; name: string }): ToolRef {
  return {
    id: meta.id,
    no: meta.no ?? null,
    title: meta.title,
    lead: meta.lead,
    sub: meta.sub,
    kind,
    sectionId: section.id,
    sectionOrdinal: section.ordinal,
    sectionName: section.name,
    minutes: meta.minutes,
    chars: meta.chars,
    abstract: meta.abstract,
    keywords: meta.keywords,
    profile: meta.profile,
    related: meta.related ?? [],
  };
}

/** 首页目录里的「板块 → 工具」引用列表 */
export function sectionToolRefs(section: ToolSection): ToolRef[] {
  const base = { id: section.id, ordinal: section.ordinal, name: section.name };
  return [
    ...section.tools.map((tool) => refOf(tool, 'tool', base)),
    ...(section.extras ?? []).map((extra) => refOf(extra, 'extra', base)),
  ];
}

/** 仅编号讲次（01–99）：用于上一讲/下一讲与「继续读」 */
export function numberedRefs(catalog: ToolsCatalog): ToolRef[] {
  const out: ToolRef[] = [];
  for (const section of catalog.sections) {
    const base = { id: section.id, ordinal: section.ordinal, name: section.name };
    for (const tool of section.tools) out.push(refOf(tool, 'tool', base));
  }
  return out;
}

export function prefaceRef(catalog: ToolsCatalog): ToolRef {
  return refOf(catalog.bookends.preface, 'preface', { id: 'bookends', ordinal: BOOKEND_PREFACE.sectionOrdinal, name: BOOKEND_PREFACE.sectionName });
}

export function epilogueRef(catalog: ToolsCatalog): ToolRef {
  return refOf(catalog.bookends.epilogue, 'epilogue', { id: 'bookends', ordinal: BOOKEND_EPILOGUE.sectionOrdinal, name: BOOKEND_EPILOGUE.sectionName });
}

export function sectionById(catalog: ToolsCatalog, id: string): ToolSection | null {
  return catalog.sections.find((section) => section.id === id) ?? null;
}

/** 线性阅读顺序：卷首 → 99 个编号工具 → 尾声 */
export function orderedRefs(catalog: ToolsCatalog): ToolRef[] {
  return [prefaceRef(catalog), ...numberedRefs(catalog), epilogueRef(catalog)];
}

/** 任意条目（正文/加餐/卷首卷尾）的目录引用；找不到返回 null */
export function findToolRef(catalog: ToolsCatalog, id: string): ToolRef | null {
  if (id === catalog.bookends.preface.id) return prefaceRef(catalog);
  if (id === catalog.bookends.epilogue.id) return epilogueRef(catalog);
  for (const section of catalog.sections) {
    const hit = sectionToolRefs(section).find((ref) => ref.id === id);
    if (hit) return hit;
  }
  return null;
}

/** 上一篇 / 下一篇（只在「卷首 + 99 讲 + 尾声」的线性序列里）；其他条目没有翻页 */
export function toolNeighbors(catalog: ToolsCatalog, id: string): { prev: ToolRef | null; next: ToolRef | null } {
  const list = orderedRefs(catalog);
  const index = list.findIndex((ref) => ref.id === id);
  if (index < 0) return { prev: null, next: null };
  return { prev: list[index - 1] ?? null, next: list[index + 1] ?? null };
}

/** 按编号顺序找下一讲未读；全部读完回到第一讲 */
export function nextToolToRead(catalog: ToolsCatalog, read: readonly string[]): ToolRef {
  const list = numberedRefs(catalog);
  const unread = list.find((ref) => !read.includes(ref.id));
  return unread ?? list[0]!;
}

/** 已读计数只统计 99 个编号讲次（卷首/尾声/加餐读不读都不影响「已读 x / 99」） */
export function toolReadCount(catalog: ToolsCatalog, read: readonly string[]): number {
  return numberedRefs(catalog).filter((ref) => read.includes(ref.id)).length;
}

export interface SectionProgress {
  /** 该板块编号讲次的已读数 */
  read: number;
  total: number;
  /** 该板块首个未读讲次；全部读完为 null */
  next: ToolMeta | null;
}

/** 首页板块卡片：已读进度与「下一讲」（加餐不计入） */
export function sectionProgress(section: ToolSection, read: readonly string[]): SectionProgress {
  const total = section.tools.length;
  const readCount = section.tools.filter((tool) => read.includes(tool.id)).length;
  const next = section.tools.find((tool) => !read.includes(tool.id)) ?? null;
  return { read: readCount, total, next };
}

export interface ToolTotals {
  sections: number;
  tools: number;
}

export function toolTotals(catalog: ToolsCatalog): ToolTotals {
  return {
    sections: catalog.sections.length,
    tools: catalog.sections.reduce((sum, section) => sum + section.tools.length, 0),
  };
}

/** 写笔记时带的标签：`思维工具/<板块名>`；卷首/尾声归到「思维工具」 */
export function toolTag(ref: Pick<ToolRef, 'kind' | 'sectionName'>): string {
  if (ref.kind === 'preface' || ref.kind === 'epilogue') return '思维工具';
  return `思维工具/${ref.sectionName}`;
}

/** 在目录里找某篇延伸阅读的父级与标题（`#/learn/r-...` 页眉用） */
export function findRelatedRef(catalog: ToolsCatalog, relatedId: string): { parent: ToolRef; relatedTitle: string } | null {
  for (const section of catalog.sections) {
    for (const ref of sectionToolRefs(section)) {
      const hit = ref.related.find((item) => item.id === relatedId);
      if (hit) return { parent: ref, relatedTitle: hit.title };
    }
  }
  return null;
}

export type ToolLocation =
  | { kind: 'tool' | 'extra'; sectionId: string; ref: ToolRef }
  | { kind: 'preface' | 'epilogue'; sectionId: 'bookends'; ref: ToolRef }
  | { kind: 'related'; sectionId: string; parent: ToolRef; relatedTitle: string };

/** 路由 id → 到哪里取正文（纯函数，供阅读页加载器使用） */
export function locateTool(catalog: ToolsCatalog, id: string): ToolLocation | null {
  if (id === catalog.bookends.preface.id || id === catalog.bookends.epilogue.id) {
    const ref = findToolRef(catalog, id);
    return ref ? { kind: ref.kind as 'preface' | 'epilogue', sectionId: 'bookends', ref } : null;
  }
  for (const section of catalog.sections) {
    for (const ref of sectionToolRefs(section)) {
      if (ref.id === id) return { kind: ref.kind as 'tool' | 'extra', sectionId: section.id, ref };
    }
  }
  const related = findRelatedRef(catalog, id);
  if (related) return { kind: 'related', sectionId: related.parent.sectionId, parent: related.parent, relatedTitle: related.relatedTitle };
  return null;
}