/** 思维工具首页的行与子类目：讲次行、内嵌「学习 · 九讲」、01「基本世界观 · 地基」与 02–09 各板块的「板块脉络」折叠行。
 *  从 ToolsHome 拆出，保持首页组件在 400 行内（M96-03）。 */
import { COPY, learnMinutes } from '../../design/copy.ts';
import { CHAPTERS, lessonsByChapter } from '../../domain/learn/lessons.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { FOUNDATION_GROUPS, foundationHash, stonesOfTier } from '../../domain/tools/foundation.ts';
import { sectionAtlasOf, sectionAtlasHash } from '../../domain/tools/sectionAtlas.ts';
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

export function FoundationSubcategory({ onOpenFoundation }: { onOpenFoundation: (focus?: string) => void }) {
  return (
    <li className="tools-subcat">
      <div className="fd-subcat-tools">
        <button type="button" className="btn-text btn-sm" onClick={() => onOpenFoundation()}>
          {COPY.foundationOpen} →
        </button>
      </div>
      <div className="fd-chapters">
        {FOUNDATION_GROUPS.map((group) => (
          <div key={group.key} className="fd-chapter">
            <p className="fd-chapter-name">{group.label}</p>
            <ul className="tools-rows tools-rows-sub">
              {stonesOfTier(group.key).map((stone) => (
                <li key={stone.toolId} className="tools-row-item">
                  <a
                    href={foundationHash(stone.toolId)}
                    className="tools-row tools-foundation-row"
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenFoundation(stone.toolId);
                    }}
                  >
                    <span className="tools-row-no tabular">{stone.toolId}</span>
                    <span className="tools-row-name">{stone.name}</span>
                    <span className="tools-row-dots" aria-hidden="true" />
                    <span className="tools-row-meta fd-subcat-q">{stone.question}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </li>
  );
}

/** 02–09 各板块内嵌的「板块脉络」展开区：按层列出讲次（每行右侧是它在骨架里的职能）；进图入口在折叠行右侧。 */
export function DeepSubcategory({
  sectionId,
  onOpenAtlas,
}: {
  sectionId: string;
  onOpenAtlas: (sectionId: string, focus?: string) => void;
}) {
  const atlas = sectionAtlasOf(sectionId);
  if (!atlas) return null;
  const byId = new Map(atlas.tools.map((tool) => [tool.toolId, tool]));
  return (
    <li className="tools-subcat">
      <div className="fd-chapters sa-subcat-groups">
        {atlas.groups.map((group) => (
          <div key={group.key} className="fd-chapter">
            <p className="fd-chapter-name">{group.label}</p>
            <ul className="tools-rows tools-rows-sub">
              {group.toolIds.map((toolId) => {
                const tool = byId.get(toolId);
                if (!tool) return null;
                return (
                  <li key={toolId} className="tools-row-item">
                    <a
                      href={sectionAtlasHash(sectionId, toolId)}
                      className="tools-row sa-subcat-row"
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenAtlas(sectionId, toolId);
                      }}
                    >
                      <span className="tools-row-no tabular">{tool.toolId}</span>
                      <span className="tools-row-name">{tool.name}</span>
                      <span className="tools-row-dots" aria-hidden="true" />
                      <span className="tools-row-meta fd-subcat-q">{tool.role}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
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
