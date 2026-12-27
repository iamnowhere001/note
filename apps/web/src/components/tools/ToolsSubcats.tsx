/** 思维工具首页的行与子类目：讲次行、内嵌「学习 · 九讲」与 01–09 统一的「板块脉络」层链预览。
 *  从 ToolsHome 拆出，保持首页组件在 400 行内（M96-03）。 */
import { learnMinutes, sectionDeepLayerNo } from '../../design/copy.ts';
import { ATLAS_COPY as COPY, sectionDeepPreviewCount } from '../../design/learnAtlasCopy.ts';
import { CHAPTERS, lessonsByChapter } from '../../domain/learn/lessons.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { layerName } from '../../domain/tools/atlasGraph.ts';
import { sectionAtlasOf } from '../../domain/tools/sectionAtlas.ts';
import type { ToolRef } from '../../domain/tools/types.ts';
import { IconCheck, IconChevron } from '../icons/Icon.tsx';

interface RowProps {
  tool: ToolRef | { id: string; title: string; minutes: number };
  no?: number | null;
  /** 行首标签：讲次数字 / 卷首 / 尾声；传空串表示不显示标签 */
  label?: string;
  read?: boolean;
  onOpen: (id: string) => void;
}

export function ToolRow({ tool, no, label, read, onOpen }: RowProps) {
  const href = `#/learn/${encodeURIComponent(tool.id)}`;
  const noLabel = label ?? (no !== null && no !== undefined ? String(no).padStart(3, '0') : '');
  return (
    <li className="tools-row-item">
      <a
        href={href}
        className={`tools-row${read ? ' is-read' : ''}`}
        onClick={(e) => {
          e.preventDefault();
          onOpen(tool.id);
        }}
      >
        {noLabel.length > 0 ? <span className="tools-row-no tabular">{noLabel}</span> : null}
        <span className="tools-row-name">{tool.title}</span>
        <span className="tools-row-dots" aria-hidden="true" />
        <span className="tools-row-meta tabular">
          {read ? (
            <>
              <IconCheck size={12} />
              <span className="sr-only">{COPY.learnReadDone}</span>
            </>
          ) : (
            learnMinutes(tool.minutes)
          )}
        </span>
      </a>
    </li>
  );
}

export function NineSubcategory({
  progress,
  onOpenLesson,
  onOpenNineMap,
}: {
  progress: LearnProgress;
  onOpenLesson: (id: string) => void;
  onOpenNineMap: () => void;
}) {
  return (
    <li className="tools-subcat">
      <div className="tools-subcat-head">
        <button type="button" className="btn-text btn-sm tools-subcat-map" onClick={onOpenNineMap}>
          {COPY.toolsNineMap} →
        </button>
      </div>
      <div className="tools-nine-chapters">
        {CHAPTERS.map((chapter) => (
          <div key={chapter.id} className="tools-nine-chapter">
            <p className="tools-nine-chapter-name">
              <span className="tabular">{chapter.ordinal}</span> · {chapter.name}
            </p>
            <ul className="tools-rows tools-rows-sub">
              {lessonsByChapter(chapter.id).map((lesson) => (
                <ToolRow
                  key={lesson.id}
                  tool={{ id: lesson.id, title: lesson.title, minutes: lesson.minutes }}
                  label=""
                  read={progress.read.includes(lesson.id)}
                  onOpen={onOpenLesson}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </li>
  );
}

/** 01–09 各板块内嵌的「板块脉络」展开区：只给层链预览（层名 · 讲数 · 前三讲），不再把全部讲次塞进面板。 */
export function DeepSubcategory({ sectionId }: { sectionId: string }) {
  const atlas = sectionAtlasOf(sectionId);
  if (!atlas) return null;
  const byId = new Map(atlas.tools.map((tool) => [tool.toolId, tool]));
  return (
    <li className="tools-subcat">
      <ol className="sa-preview">
        {atlas.groups.map((group, index) => {
          const names = group.toolIds
            .map((toolId) => byId.get(toolId)?.name)
            .filter((name): name is string => Boolean(name));
          const shown = names.slice(0, 3).join('、');
          return (
            <li key={group.key} className="sa-preview-row">
              <span className="sa-preview-layer">
                <span className="sa-preview-no tabular">{sectionDeepLayerNo(index)}</span>
                {layerName(group.label)}
              </span>
              <span className="sa-preview-count tabular">{sectionDeepPreviewCount(group.toolIds.length)}</span>
              <span className="sa-preview-names">
                {shown}
                {names.length > 3 ? COPY.sectionDeepPreviewMore : ''}
              </span>
            </li>
          );
        })}
      </ol>
    </li>
  );
}

/** 首页折叠行（地基 / 九讲 / 板块脉络共用）：标签、标题与说明只出现一次；可选的右侧直达链接与折叠按钮并排，折叠时也能一步进图 */
export function SubcatToggle({
  open,
  tag,
  title,
  desc,
  action,
  onToggle,
}: {
  open: boolean;
  tag?: string;
  title: string;
  desc: string;
  action?: { href: string; label: string; onOpen: () => void };
  onToggle: () => void;
}) {
  return (
    <li className="tools-subcat-toggle">
      <div className="tools-subcat-toggle-row">
        <button type="button" className="tools-subcat-toggle-btn" aria-expanded={open} onClick={onToggle}>
          <IconChevron size={12} className={open ? 'is-open' : undefined} />
          {tag ? <span className="tools-subcat-tag">{tag}</span> : null}
          <span className="tools-subcat-title">{title}</span>
          <span className="tools-subcat-desc">{desc}</span>
        </button>
        {action ? (
          <a
            className="btn btn-text btn-sm tools-subcat-go"
            href={action.href}
            onClick={(e) => {
              e.preventDefault();
              action.onOpen();
            }}
          >
            {action.label} →
          </a>
        ) : null}
      </div>
    </li>
  );
}
