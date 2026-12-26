/** 校样台本周一页结果（M104-10）：关键词 chips + 三条要点 + 一个问题 */
import { LLM_PLAYGROUND_COPY as LG } from '../../design/llmPlaygroundCopy.ts';
import { LLM_TASK_DISPLAY } from '../../design/llmTaskCopy.ts';
import type { WeeklyPageLine } from '../../domain/ai/weeklyPage.ts';
import { IconSpark } from '../icons/Icon.tsx';

export function WeeklyPagePlayResult({ value }: { value: WeeklyPageLine }) {
  return (
    <div className="llm-play-result">
      <span className="llm-play-badge">
        <IconSpark size={11} />
        {LLM_TASK_DISPLAY['weekly.page'].label}
      </span>
      <div className="llm-play-weekkeys" aria-label={LG.playWeekKeysLabel}>
        {value.keywords.map((kw) => (
          <span key={kw} className="llm-play-weekkey">
            {kw}
          </span>
        ))}
      </div>
      <ol className="llm-play-points">
        {value.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ol>
      <blockquote className="llm-play-annot">{value.question}</blockquote>
    </div>
  );
}
