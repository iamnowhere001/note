/** Hash 路由与本地偏好读取（纯函数，无 React 依赖） */
import { isDateKey } from '../domain/notes/heat.ts';
import { weekKeyFromDate } from '../domain/review/weekKey.ts';
import { isNoteCategory, type NoteCategory } from '../domain/notes/categoryFilter.ts';

/** 顶层导航键：路由与侧栏/托盘共用，定义在 app 层避免路由反向依赖界面组件 */
export type NavKey =
  | 'all'
  | 'review'
  | 'weekly'
  | 'conflicts'
  | 'random'
  | 'map'
  | 'learn'
  | 'docs'
  | 'stats'
  | 'settings'
  | 'tag'
  | 'topic'
  | 'capsules'
  | 'onthisday';

export interface Route {
  view: NavKey;
  tagKey: string | null;
  focusId: string | null;
  topicId: string | null;
  /** 热力日期筛选：`#/date/YYYY-MM-DD`（仅 `view: 'all'` 时生效） */
  dateKey: string | null;
  /** 每周回顾选中的周（周一键 YYYY-MM-DD）：`#/weekly/<日期>`；null 表示本周 */
  weekKey: string | null;
  /** 全部笔记的分类筛选：`#/category/<key>`（仅 `view: 'all'` 时生效） */
  categoryKey: NoteCategory | null;
  /** 学习：`#/learn` → null（地图）；`#/learn/check` → 'check'；`#/learn/<讲次>` → 讲次 id */
  learnId: string | null;
  /** 知识库文档：`#/docs/<kbId>` 首页/目录；`#/docs/<kbId>/<docId>[/<heading>]` 文档阅读 */
  docsKbId?: string | null;
  docsDocId?: string | null;
  docsHeading?: string | null;
  /** `#/docs/<kbId>/toc` 目录页（与首页共用 docsKbId；缺省 = 首页） */
  docsToc?: boolean;
}

/** 手动改错的 hash（非法百分号编码）不能让整个应用崩溃：解码失败时退回原文 */
function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

const empty = (view: NavKey = 'all'): Route => ({
  view,
  tagKey: null,
  focusId: null,
  topicId: null,
  dateKey: null,
  weekKey: null,
  categoryKey: null,
  learnId: null,
});

export function dateHash(date: string): string {
  return `#/date/${date}`;
}

/** 分类筛选链接：`#/category/untagged | has-image | has-link` */
export function categoryHash(category: NoteCategory): string {
  return `#/category/${category}`;
}

/** 每周回顾链接：key 为周一键或任意该周日期；null 表示本周（`#/weekly`） */
export function weeklyHash(weekKey: string | null): string {
  const normalized = weekKey === null ? null : weekKeyFromDate(weekKey);
  return normalized === null ? '#/weekly' : `#/weekly/${normalized}`;
}

export function parseHash(hash: string): Route {
  const h = (hash.replace(/^#/, '') || '/').split('?')[0] ?? '/';
  if (h.startsWith('/review')) return empty('review');
  if (h.startsWith('/weekly')) {
    const rest = h.slice('/weekly'.length);
    if (rest.startsWith('/')) {
      const key = weekKeyFromDate(safeDecode(rest.slice(1)));
      if (key !== null) return { ...empty('weekly'), weekKey: key };
    }
    return empty('weekly');
  }
  if (h.startsWith('/conflicts')) return empty('conflicts');
  // 认知地图已提升为一级导航；旧深链 #/random/map 仍进入地图视图，避免书签失效
  if (h.startsWith('/map')) return empty('map');
  if (h.startsWith('/random/map')) return empty('map');
  if (h.startsWith('/random')) return empty('random');
  if (h.startsWith('/learn')) {
    const rest = h.slice('/learn'.length);
    if (rest.startsWith('/')) {
      const id = safeDecode(rest.slice(1));
      if (id.length > 0) return { ...empty('learn'), learnId: id };
    }
    return empty('learn');
  }
  // 卡片里的文档回链 `#/doc/<docId>`：不带知识库 id，由文档视图按 docId 反查所属库
  if (h.startsWith('/doc/')) {
    const id = safeDecode(h.slice('/doc/'.length).split('/')[0] ?? '');
    if (id.length > 0) return { ...empty('docs'), docsKbId: null, docsDocId: id, docsHeading: null };
  }
  if (h === '/docs' || h.startsWith('/docs/')) {
    const segs = h
      .slice('/docs'.length)
      .split('/')
      .filter((seg) => seg.length > 0)
      .map(safeDecode);
    const [kbId, docId, heading] = segs;
    if (!kbId) return empty('docs');
    if (!docId) return { ...empty('docs'), docsKbId: kbId, docsDocId: null, docsHeading: null };
    if (docId === 'toc') return { ...empty('docs'), docsKbId: kbId, docsDocId: null, docsHeading: null, docsToc: true };
    return {
      ...empty('docs'),
      docsKbId: kbId,
      docsDocId: docId,
      docsHeading: heading && heading.length > 0 ? heading : null,
    };
  }
  if (h.startsWith('/stats')) return empty('stats');
  if (h.startsWith('/capsules')) return empty('capsules');
  if (h.startsWith('/onthisday')) return empty('onthisday');
  // 回收站已并入设置 › 数据 › 回收站；旧深链 #/trash 仍打开设置弹窗（SettingsView 按 settingsSectionFromHash 落到 trash 分区）
  if (h.startsWith('/trash')) return empty('settings');
  if (h.startsWith('/settings')) return empty('settings');
  if (h.startsWith('/topic/')) {
    const id = safeDecode(h.slice(7));
    if (id.length > 0) return { ...empty('topic'), topicId: id };
  }
  if (h.startsWith('/tags/')) return { ...empty('tag'), tagKey: safeDecode(h.slice(6)) };
  if (h.startsWith('/category/')) {
    const key = safeDecode(h.slice('/category/'.length));
    if (isNoteCategory(key)) return { ...empty('all'), categoryKey: key };
    return empty('all');
  }
  if (h.startsWith('/date/')) {
    const date = safeDecode(h.slice(6));
    if (isDateKey(date)) return { ...empty('all'), dateKey: date };
  }
  if (h.startsWith('/note/')) return { ...empty('all'), focusId: safeDecode(h.slice(6)) };
  return empty();
}

/** 视图切换 key：用于视图入场动画与滚动重置（日期/分类筛选与标签/主题/周/学习深链各自独立） */
export function viewKeyOf(route: Route): string {
  const activeDate = route.view === 'all' ? route.dateKey : null;
  const activeCategory = route.view === 'all' ? route.categoryKey : null;
  if (activeDate !== null) return `date:${activeDate}`;
  if (activeCategory !== null) return `category:${activeCategory}`;
  if (route.view === 'tag') return `tag:${route.tagKey}`;
  if (route.view === 'topic') return `topic:${route.topicId}`;
  if (route.view === 'weekly') return `weekly:${route.weekKey ?? 'current'}`;
  if (route.view === 'learn') return `learn:${route.learnId ?? 'map'}`;
  if (route.view === 'docs') {
    if (!route.docsKbId) return route.docsDocId ? `docs:doc:${route.docsDocId}` : 'docs:overview';
    if (route.docsDocId) return `docs:${route.docsKbId}:${route.docsDocId}`;
    return route.docsToc ? `docs:${route.docsKbId}:toc` : `docs:${route.docsKbId}:home`;
  }
  return route.view;
}

/**
 * 视图重挂 key（M184-01）：决定主视口子树何时整棵卸载重建。
 * 首页内的日期 / 分类筛选、标签↔标签只换数据不重挂（输入台不丢焦点、不重播入场动画）；其余视图沿用 viewKeyOf。
 */
export function remountKeyOf(route: Route): string {
  if (route.view === 'all') return 'all';
  if (route.view === 'tag') return 'tag';
  if (route.view === 'settings') return 'settings';
  return viewKeyOf(route);
}

/** 知识库首页/目录链接：`#/docs/<kbId>` 或 `#/docs/<kbId>/toc` */
export function docsKbHash(kbId: string, tab: 'home' | 'toc' = 'home'): string {
  const base = `#/docs/${encodeURIComponent(kbId)}`;
  return tab === 'toc' ? `${base}/toc` : base;
}

/** 文档链接（可带标题锚点 slug） */
export function docsDocHash(kbId: string, docId: string, heading?: string | null): string {
  const base = `${docsKbHash(kbId)}/${encodeURIComponent(docId)}`;
  return heading ? `${base}/${encodeURIComponent(heading)}` : base;
}

export function readStored(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
