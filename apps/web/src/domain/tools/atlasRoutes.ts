/** 九板块总图与卷首/尾声拆解的路由解析（纯函数）。
 *  `#/learn/atlas` → 总图；`#/learn/atlas/preface[/<chapterKey>]` / `epilogue[...]` → 书挡拆解。 */
import { bookendAtlas, type BookendKind } from './atlas/bookends.ts';

export type AtlasRoute =
  | { kind: 'overview' }
  | { kind: 'bookend'; bookend: BookendKind; chapter: string | null };

export function parseAtlasRoute(learnId: string | null): AtlasRoute | null {
  if (learnId === 'atlas') return { kind: 'overview' };
  if (!learnId || !learnId.startsWith('atlas/')) return null;
  const [kind, chapterKey] = learnId.slice('atlas/'.length).split('/');
  if (kind !== 'preface' && kind !== 'epilogue') return null;
  const atlas = bookendAtlas(kind);
  const chapter = chapterKey && atlas.chapters.some((item) => item.key === chapterKey) ? chapterKey : null;
  return { kind: 'bookend', bookend: kind, chapter };
}

export function atlasOverviewHash(): string {
  return '#/learn/atlas';
}

export function bookendHash(kind: BookendKind, chapterKey?: string | null): string {
  const base = `#/learn/atlas/${kind}`;
  if (!chapterKey) return base;
  const atlas = bookendAtlas(kind);
  return atlas.chapters.some((item) => item.key === chapterKey) ? `${base}/${chapterKey}` : base;
}
