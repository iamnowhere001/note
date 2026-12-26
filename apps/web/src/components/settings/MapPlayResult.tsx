/** 校样台地图解读结果（M104-10：解读 + 高地改名 + 可以接着写）；从 LlmPlaygroundParts 拆出以守住单文件行数 */
import { LLM_PLAYGROUND_COPY as LG } from '../../design/llmPlaygroundCopy.ts';
import type { CognitiveMap } from '../../domain/map/cognitiveMap.ts';
import type { MapAiCache } from '../../domain/map/mapInsight.ts';
import { IconSpark } from '../icons/Icon.tsx';

export function MapPlayResult({ value, map }: { value: MapAiCache; map: CognitiveMap }) {
  const nameRows = Object.entries(value.names).flatMap(([id, to]) => {
    const from = map.regions.find((region) => region.id === id)?.name;
    return from ? [{ id, from, to }] : [];
  });
  return (
    <div className="llm-play-result">
      <span className="llm-play-badge">
        <IconSpark size={11} />
        {LG.playBadgeMap}
      </span>
      {value.reading ? <blockquote className="llm-play-annot">{value.reading}</blockquote> : null}
      {nameRows.length > 0 ? (
        <div className="llm-play-mapnames">
          <span className="llm-play-mapnames-label">{LG.playMapNamesLabel}</span>
          <ul className="llm-play-mapnames-list">
            {nameRows.map((row) => (
              <li key={row.id} className="llm-play-mapname">
                <span className="llm-play-mapname-from">{row.from}</span>
                <span className="llm-play-mapname-arrow" aria-hidden="true">
                  →
                </span>
                <span className="llm-play-mapname-to">{row.to}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {value.next && value.next.length > 0 ? (
        <div className="llm-play-mapnext">
          <span className="llm-play-mapnames-label">{LG.playMapNextLabel}</span>
          <ul className="llm-play-mapnext-list">
            {value.next.map((item) => (
              <li key={item} className="llm-play-mapnext-item">
                {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
