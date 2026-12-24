import { useCallback, useMemo, useState } from 'react';
import { LearnCheck } from '../components/learn/LearnCheck.tsx';
import { LearnHome } from '../components/learn/LearnHome.tsx';
import { LearnLesson } from '../components/learn/LearnLesson.tsx';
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
import '../styles/learn.css';
import '../styles/page.css';

interface Props {
  /** `#/learn` → null（地图）；`#/learn/check` → 'check'；`#/learn/<讲次>` → 讲次 id */
  learnId: string | null;
  notes: NoteView[];
  now: number;
  onCreate: (content: string) => void;
  onLocate: (id: string) => void;
  onNavigate: (hash: string) => void;
}

/** 学习（「学习 · 九讲」）：三问地图、讲义阅读、学习体检、与用户笔记的桥接；进度只存本机 */
export function LearnView({ learnId, notes, now, onCreate, onLocate, onNavigate }: Props) {
  const [progress, setProgress] = useState<LearnProgress>(() => readLearnProgress());
  // 回到地图时重新读取本机体检记录（只读 localStorage，结果页刚保存的新记录会立刻反映到地图）
  const lastCheck = useMemo(() => {
    if (learnId !== null) return null;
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

  const openLesson = useCallback((id: string) => onNavigate(`#/learn/${encodeURIComponent(id)}`), [onNavigate]);
  const openMap = useCallback(() => onNavigate('#/learn'), [onNavigate]);
  const openCheck = useCallback(() => onNavigate('#/learn/check'), [onNavigate]);
  const openHome = useCallback(() => onNavigate('#/'), [onNavigate]);

  const openRandom = useCallback(() => {
    const unread = LESSONS.filter((lesson) => !progress.read.includes(lesson.id));
    const pool = unread.length > 0 ? unread : LESSONS;
    const picked = pool[Math.floor(Math.random() * pool.length)] ?? LESSONS[0]!;
    openLesson(picked.id);
  }, [progress.read, openLesson]);

  if (learnId === 'check') {
    return <LearnCheck now={now} onOpenLesson={openLesson} onBack={openMap} />;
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
        onToggleRead={() => update((current) => toggleLearnFlag(current, 'read', lesson.id))}
        onMarkRead={() => update((current) => setLearnFlag(current, 'read', lesson.id, true))}
        onTogglePracticed={() => {
          const wasPracticed = progress.practiced.includes(lesson.id);
          update((current) => toggleLearnFlag(current, 'practiced', lesson.id));
          // 回看事件账本（ADR-0039）：只在从「未练」切到「练过」时记一次，取消不刷事件
          if (!wasPracticed) appendRecallEvent(makeRecallEvent('lesson_practice', now, { meta: { lessonId: lesson.id } }));
        }}
        onOpenLesson={openLesson}
        onBack={openMap}
        onLocate={onLocate}
        onCreate={onCreate}
        onGoHome={openHome}
      />
    );
  }

  return (
    <LearnHome
      progress={progress}
      lastCheck={lastCheck}
      onOpenLesson={openLesson}
      onRandom={openRandom}
      onCheck={openCheck}
    />
  );
}
