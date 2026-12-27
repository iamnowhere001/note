import { useCallback, useMemo, useState } from 'react';
import { ATLAS_COPY as COPY } from '../design/learnAtlasCopy.ts';
import { LearnCheck } from '../components/learn/LearnCheck.tsx';
import { LearnHome } from '../components/learn/LearnHome.tsx';
import { LearnLesson } from '../components/learn/LearnLesson.tsx';
import { AtlasOverviewView } from '../components/tools/AtlasOverview.tsx';
import { BookendAtlasView } from '../components/tools/BookendAtlas.tsx';
import { SectionAtlas } from '../components/tools/SectionAtlas.tsx';
import { ToolReaderRoute } from '../components/tools/ToolReaderRoute.tsx';
import { ToolsHomeView } from '../components/tools/ToolsHomeView.tsx';
import { readCheckRecord, scoreCheck } from '../domain/learn/check.ts';
import { LESSONS, getLesson } from '../domain/learn/lessons.ts';
import {
  readLearnProgress,
  saveLearnProgress,
  setLearnFlag,
  toggleLearnFlag,
  type LearnProgress,
} from '../domain/learn/progress.ts';
import type { NoteView } from '../domain/notes/view.ts';
import { appendRecallEvent, makeRecallEvent } from '../domain/recall/events.ts';
import type { BookendKind } from '../domain/tools/atlas/bookends.ts';
import { atlasOverviewHash, bookendHash, parseAtlasRoute } from '../domain/tools/atlasRoutes.ts';
import { parseSectionAtlasRoute, sectionAtlasHash } from '../domain/tools/sectionAtlas.ts';
import { loadToolsCatalog } from '../domain/tools/load.ts';
import { numberedRefs } from '../domain/tools/tools.ts';
import '../styles/learn.css';
import '../styles/tools.css';
import '../styles/tools-search.css';
import '../styles/tools-reader.css';
import '../styles/worldview.css';
import '../styles/section-atlas.css';
import '../styles/atlas-home.css';
import '../styles/atlas-graph.css';
import '../styles/atlas-wiring.css';
import '../styles/atlas-bookend.css';
import '../styles/page.css';

interface Props {
  /** `#/learn` → 思维工具首页；`#/learn/jiujiang` → 九讲地图；`#/learn/check` → 体检；
   *  `#/learn/<九讲 id>` → 九讲讲义；否则按思维工具 id（001–099 / 卷首 / 尾声 / 延伸）读正文 */
  learnId: string | null;
  notes: NoteView[];
  now: number;
  onCreate: (content: string) => void;
  onLocate: (id: string) => void;
  onNavigate: (hash: string) => void;
}

const NINE_MAP = 'jiujiang';

/** LearnView 随路由 key 重挂载，来源与滚动恢复要在模块级活过路由切换（M108-01）：
 *  toolOrigin = 进入阅读页时的来路（对象：地址 + 返回文案）；pendingHomeScroll = 离开首页时的滚动位置；
 *  lastAtlasSection = 从总图进入分图再返回时仍选中的节点。 */
interface ToolOrigin {
  hash: string;
  label: string;
}
let toolOrigin: ToolOrigin | null = null;
let pendingHomeScroll: number | null = null;
let lastAtlasSection: string | null = null;

/** 思维工具（原「探索利用」）：100 讲知识库首页与阅读、学习 · 九讲子类目、学习体检；进度只存本机 */
export function LearnView({ learnId, notes, now, onCreate, onLocate, onNavigate }: Props) {
  const [progress, setProgress] = useState<LearnProgress>(() => readLearnProgress());
  // 回到九讲地图时重新读取本机体检记录（只读 localStorage，结果页刚保存的新记录会立刻反映到地图）
  const lastCheck = useMemo(() => {
    if (learnId !== NINE_MAP) return null;
    const record = readCheckRecord();
    return record ? scoreCheck(record.answers) : null;
  }, [learnId]);

  const update = useCallback(
    (next: (current: LearnProgress) => LearnProgress) => {
      const value = next(progress);
      if (value === progress) return;
      saveLearnProgress(value);
      setProgress(value);
    },
    [progress],
  );

  const openTool = useCallback(
    (id: string) => {
      if (learnId === null) {
        pendingHomeScroll = typeof window === 'undefined' ? 0 : window.scrollY;
        toolOrigin = null;
      } else {
        const atlasRoute = parseAtlasRoute(learnId);
        const bookend = atlasRoute?.kind === 'bookend' ? atlasRoute : null;
        const sectionAtlas = parseSectionAtlasRoute(learnId);
        if (bookend) {
          toolOrigin = {
            hash: bookendHash(bookend.bookend, bookend.chapter),
            label: bookend.bookend === 'preface' ? COPY.toolsBackPreface : COPY.toolsBackEpilogue,
          };
        } else if (atlasRoute?.kind === 'overview') {
          toolOrigin = { hash: atlasOverviewHash(), label: COPY.toolsBackOverview };
        } else if (sectionAtlas) {
          // 返回来路带上刚读的那一讲，回到板块脉络时定位并展开对应讲次
          toolOrigin = { hash: sectionAtlasHash(sectionAtlas.sectionId, id), label: COPY.toolsBackAtlas };
        } else if (getLesson(learnId) || learnId === NINE_MAP || learnId === 'check') {
          toolOrigin = null;
        }
        // 已在阅读页（含上一篇 / 下一篇 / 延伸阅读）时保留原来源，返回仍回最初入口
      }
      onNavigate(`#/learn/${encodeURIComponent(id)}`);
    },
    [learnId, onNavigate],
  );
  const consumeHomeScroll = useCallback(() => {
    pendingHomeScroll = null;
  }, []);
  const openLesson = openTool;
  const openToolsHome = useCallback(() => onNavigate('#/learn'), [onNavigate]);
  const openNineMap = useCallback(() => onNavigate(`#/learn/${NINE_MAP}`), [onNavigate]);
  const openCheck = useCallback(() => onNavigate('#/learn/check'), [onNavigate]);
  const openAtlas = useCallback(
    (sectionId: string, focus?: string | null) => {
      lastAtlasSection = sectionId;
      onNavigate(sectionAtlasHash(sectionId, focus ?? null));
    },
    [onNavigate],
  );
  const openOverview = useCallback(
    (sectionId?: string | null) => {
      if (sectionId) lastAtlasSection = sectionId;
      onNavigate(atlasOverviewHash());
    },
    [onNavigate],
  );
  const openBookend = useCallback(
    (kind: BookendKind, chapterKey?: string | null) => onNavigate(bookendHash(kind, chapterKey)),
    [onNavigate],
  );
  const openHome = useCallback(() => onNavigate('#/'), [onNavigate]);

  const toggleRead = useCallback(
    (id: string) => update((current) => toggleLearnFlag(current, 'read', id)),
    [update],
  );
  const markRead = useCallback(
    (id: string) => update((current) => setLearnFlag(current, 'read', id, true)),
    [update],
  );

  const openRandomLesson = useCallback(() => {
    const unread = LESSONS.filter((lesson) => !progress.read.includes(lesson.id));
    const pool = unread.length > 0 ? unread : LESSONS;
    const picked = pool[Math.floor(Math.random() * pool.length)] ?? LESSONS[0]!;
    openLesson(picked.id);
  }, [progress.read, openLesson]);

  const openRandomTool = useCallback(() => {
    loadToolsCatalog()
      .then((catalog) => {
        const all = numberedRefs(catalog);
        const unread = all.filter((ref) => !progress.read.includes(ref.id));
        const pool = unread.length > 0 ? unread : all;
        const picked = pool[Math.floor(Math.random() * pool.length)] ?? all[0];
        if (picked) openTool(picked.id);
      })
      .catch(() => openToolsHome());
  }, [progress.read, openTool, openToolsHome]);

  if (learnId === null) {
    return (
      <ToolsHomeView
        progress={progress}
        onOpenTool={openTool}
        onOpenLesson={openLesson}
        onOpenNineMap={openNineMap}
        onOpenAtlas={openAtlas}
        onOpenOverview={openOverview}
        onOpenBookend={openBookend}
        onRandom={openRandomTool}
        restoreScroll={pendingHomeScroll}
        onScrollRestored={consumeHomeScroll}
      />
    );
  }

  if (learnId === 'check') {
    return <LearnCheck now={now} onOpenLesson={openLesson} onBack={openNineMap} />;
  }

  if (learnId === NINE_MAP) {
    return (
      <LearnHome
        progress={progress}
        lastCheck={lastCheck}
        onOpenLesson={openLesson}
        onRandom={openRandomLesson}
        onCheck={openCheck}
      />
    );
  }

  const atlasRoute = parseAtlasRoute(learnId);
  if (atlasRoute?.kind === 'overview') {
    return (
      <AtlasOverviewView
        read={progress.read}
        initialSection={lastAtlasSection}
        onBack={openToolsHome}
        onOpenSection={openAtlas}
        onOpenTool={openTool}
        onOpenBookend={openBookend}
      />
    );
  }
  if (atlasRoute?.kind === 'bookend') {
    return (
      <BookendAtlasView
        key={`${atlasRoute.bookend}/${atlasRoute.chapter ?? 'first'}`}
        kind={atlasRoute.bookend}
        chapterKey={atlasRoute.chapter}
        onOpenTool={openTool}
        onOpenSection={openAtlas}
        onOpenBookend={openBookend}
        onOpenOverview={() => onNavigate(atlasOverviewHash())}
      />
    );
  }

  const atlas = parseSectionAtlasRoute(learnId);
  if (atlas) {
    return (
      <SectionAtlas
        key={`${atlas.sectionId}/${atlas.focus ?? 'all'}`}
        sectionId={atlas.sectionId}
        focus={atlas.focus}
        read={progress.read}
        onOpenTool={openTool}
        onOpenSection={openAtlas}
        onOpenBookend={openBookend}
        onOpenOverview={openOverview}
        onOpenHome={openToolsHome}
      />
    );
  }

  const lesson = getLesson(learnId);
  if (lesson) {
    return (
      <LearnLesson
        key={lesson.id}
        lesson={lesson}
        progress={progress}
        notes={notes}
        now={now}
        onToggleRead={() => toggleRead(lesson.id)}
        onMarkRead={() => markRead(lesson.id)}
        onTogglePracticed={() => {
          const wasPracticed = progress.practiced.includes(lesson.id);
          update((current) => toggleLearnFlag(current, 'practiced', lesson.id));
          // 回看事件账本（ADR-0039）：只在从「未练」切到「练过」时记一次，取消不刷事件
          if (!wasPracticed) appendRecallEvent(makeRecallEvent('lesson_practice', now, { meta: { lessonId: lesson.id } }));
        }}
        onOpenLesson={openLesson}
        onBack={openNineMap}
        onLocate={onLocate}
        onCreate={onCreate}
        onGoHome={openHome}
      />
    );
  }

  const readerBack = useCallback(() => onNavigate(toolOrigin?.hash ?? '#/learn'), [onNavigate]);
  const readerBackLabel = toolOrigin?.label ?? COPY.toolsBackHome;

  return (
    <ToolReaderRoute
      toolId={learnId}
      progress={progress}
      notes={notes}
      now={now}
      onToggleRead={toggleRead}
      onMarkRead={markRead}
      onOpenTool={openTool}
      onOpenAtlas={openAtlas}
      onOpenBookend={openBookend}
      onBack={readerBack}
      backLabel={readerBackLabel}
      onLocate={onLocate}
      onCreate={onCreate}
      onGoHome={openHome}
    />
  );
}