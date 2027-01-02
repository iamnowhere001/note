/** 相关笔记弹窗右栏的「相关的讲次」行（M175-02）：把卡片 → 讲次打分出的 Top 1–2 讲渲染成纸签链接。 */
import { COPY } from '../../design/copy.ts';
import type { RelatedLessonHit } from '../../domain/learn/relatedLessons.ts';

export function RelatedLessonsRow({ lessons }: { lessons: readonly RelatedLessonHit[] }) {
  if (lessons.length === 0) return null;
  return (
    <div className="related-lessons" role="group" aria-label={COPY.relatedLessonsLabel}>
      <span className="related-lessons-label">{COPY.relatedLessonsLabel}</span>
      {lessons.map(({ lesson }) => (
        <a key={lesson.id} className="related-lesson" href={`#/learn/${encodeURIComponent(lesson.id)}`}>
          {lesson.title}
        </a>
      ))}
    </div>
  );
}
