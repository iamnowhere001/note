/** 思维工具首页的数据壳：拉取 `/tools/catalog.json`，带加载 / 失败重试状态。
 *  已解析过的目录同步首帧渲染（M108-01：从阅读页返回不闪加载态）。 */
import { useEffect, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import { loadToolsCatalog, peekToolsCatalog } from '../../domain/tools/load.ts';
import type { ToolsCatalog } from '../../domain/tools/types.ts';
import { ToolsHome } from './ToolsHome.tsx';

interface Props {
  progress: LearnProgress;
  onOpenTool: (id: string) => void;
  onOpenLesson: (id: string) => void;
  onOpenNineMap: () => void;
  onOpenFoundation: (focus?: string) => void;
  onOpenAtlas: (sectionId: string, focus?: string) => void;
  onRandom: () => void;
  restoreScroll?: number | null;
  onScrollRestored?: () => void;
}

export function ToolsHomeView({
  progress,
  onOpenTool,
  onOpenLesson,
  onOpenNineMap,
  onOpenFoundation,
  onOpenAtlas,
  onRandom,
  restoreScroll,
  onScrollRestored,
}: Props) {
  const [catalog, setCatalog] = useState<ToolsCatalog | null>(() => peekToolsCatalog());
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (catalog) return;
    let alive = true;
    setFailed(false);
    loadToolsCatalog()
      .then((data) => {
        if (alive) setCatalog(data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt, catalog]);

  if (catalog) {
    return (
      <ToolsHome
        catalog={catalog}
        progress={progress}
        onOpenTool={onOpenTool}
        onOpenLesson={onOpenLesson}
        onOpenNineMap={onOpenNineMap}
        onOpenFoundation={onOpenFoundation}
        onOpenAtlas={onOpenAtlas}
        onRandom={onRandom}
        restoreScroll={restoreScroll}
        onScrollRestored={onScrollRestored}
      />
    );
  }

  return (
    <div className="learn-page tools-page">
      <div className="tools-state" role={failed ? 'alert' : 'status'}>
        {failed ? (
          <>
            <p>{COPY.toolsLoadError}</p>
            <button type="button" className="btn btn-line btn-sm" onClick={() => setAttempt((n) => n + 1)}>
              {COPY.toolsRetry}
            </button>
          </>
        ) : (
          <p>{COPY.toolsLoading}</p>
        )}
      </div>
    </div>
  );
}