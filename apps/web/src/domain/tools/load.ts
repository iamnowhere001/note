/** 思维工具静态内容加载（`/tools/*.json` 按需拉取并缓存）：目录一次，正文按板块一次，延伸阅读按需一次。
 *  PWA 预缓存清单不包含 `/tools/`（vite.config.ts），首次访问时由 Service Worker 运行时缓存接管离线。 */
import type { RelatedDoc, SectionContent, ToolDoc, ToolMeta, ToolRef, ToolsCatalog } from './types.ts';
import { locateTool } from './tools.ts';

const cache = new Map<string, Promise<unknown>>();
const resolved = new Map<string, unknown>();

/** 测试或切换环境时清空内存缓存 */
export function clearToolsCache(): void {
  cache.clear();
  resolved.clear();
}

/** 已解析的目录（同步读）：从阅读页回到首页时首帧即可渲染，不再闪「正在翻开…」 */
export function peekToolsCatalog(): ToolsCatalog | null {
  return (resolved.get('catalog.json') as ToolsCatalog | undefined) ?? null;
}

function contentUrl(relative: string): string {
  const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/';
  return new URL(`tools/${relative}`, base).href;
}

function fetchJson<T>(relative: string): Promise<T> {
  const hit = cache.get(relative) as Promise<T> | undefined;
  if (hit) return hit;
  const pending = fetch(contentUrl(relative))
    .then((res) => {
      if (!res.ok) throw new Error(`tools ${relative}: ${res.status}`);
      return res.json() as Promise<T>;
    })
    .then((value) => {
      resolved.set(relative, value);
      return value;
    })
    .catch((error: unknown) => {
      cache.delete(relative);
      resolved.delete(relative);
      throw error;
    });
  cache.set(relative, pending);
  return pending;
}

export function loadToolsCatalog(): Promise<ToolsCatalog> {
  return fetchJson<ToolsCatalog>('catalog.json');
}

export function loadSectionContent(sectionId: string): Promise<SectionContent> {
  return fetchJson<SectionContent>(`sections/section-${sectionId}.json`);
}

export function loadRelatedDocs(): Promise<Record<string, RelatedDoc>> {
  return fetchJson<Record<string, RelatedDoc>>('related.json');
}

export interface LoadedToolDoc {
  ref: ToolRef | null;
  title: string;
  lead: string;
  sub: string;
  md: string;
  meta: ToolMeta | null;
  related: RelatedDoc[];
  /** 延伸阅读页所属的父条目（用于尾注回链与标签） */
  parent: ToolRef | null;
}

async function relatedDocsOf(ref: ToolRef | null): Promise<RelatedDoc[]> {
  if (!ref || ref.related.length === 0) return [];
  const table = await loadRelatedDocs();
  return ref.related.map((item) => table[item.id] ?? { id: item.id, title: item.title, md: '' });
}

/** 按路由 id 取一页正文：编号讲次/卷首卷尾/延伸阅读统一入口 */
export async function loadToolDoc(catalog: ToolsCatalog, id: string): Promise<LoadedToolDoc | null> {
  const location = locateTool(catalog, id);
  if (!location) return null;

  if (location.kind === 'related') {
    const table = await loadRelatedDocs();
    const doc = table[id];
    if (!doc) return null;
    return {
      ref: null,
      title: doc.title,
      lead: doc.title,
      sub: '',
      md: doc.md,
      meta: null,
      related: [],
      parent: location.parent,
    };
  }

  if (location.kind === 'preface' || location.kind === 'epilogue') {
    const content = await loadSectionContent('bookends');
    const md = content.pages?.[id]?.md ?? '';
    const ref = location.ref;
    return {
      ref,
      title: ref.title,
      lead: ref.lead,
      sub: ref.sub,
      md,
      meta: null,
      related: [],
      parent: null,
    };
  }

  const content = await loadSectionContent(location.sectionId);
  const doc: ToolDoc | undefined = content.tools.find((item) => item.id === id);
  if (!doc) return null;
  const ref = location.ref;
  return {
    ref,
    title: doc.title,
    lead: doc.lead,
    sub: doc.sub,
    md: doc.md,
    meta: doc,
    related: await relatedDocsOf(ref),
    parent: null,
  };
}