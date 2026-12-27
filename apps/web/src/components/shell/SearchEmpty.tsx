/** 搜索零结果：一条说明 + 按当前查询给出的出路（去掉筛选条件 / 用关键词写一张 / 清空） */
import { COPY, searchRecoverWrite } from '../../design/copy.ts';
import { searchRecovery } from '../../domain/search/searchRecovery.ts';

interface Props {
  /** 生效中的查询（去抖后的原文），用于判断能否放宽为只搜关键词、能否写成一张 */
  query: string;
  /** 把查询改写成 next 并回到输入框 */
  onReplaceQuery: (next: string) => void;
  /** 用去掉语法片段后的纯文字写一张（由应用层关闭浮层并预填输入台） */
  onWrite: (text: string) => void;
}

export function SearchEmpty({ query, onReplaceQuery, onWrite }: Props) {
  const recovery = searchRecovery(query);
  return (
    <div className="search-empty">
      <p className="search-empty-title" role="status">
        {COPY.searchEmpty}
      </p>
      <p className="search-empty-hint">{COPY.searchEmptyHint}</p>
      <div className="search-empty-actions" role="group" aria-label={COPY.searchRecoverActionsLabel}>
        {recovery.relaxQuery !== null && (
          <button type="button" className="btn btn-line btn-sm" onClick={() => onReplaceQuery(recovery.relaxQuery ?? '')}>
            {COPY.searchRecoverRelax}
          </button>
        )}
        {recovery.writeText !== null && (
          <button
            type="button"
            className="btn btn-primary btn-sm search-empty-write"
            title={searchRecoverWrite(recovery.writeText)}
            onClick={() => onWrite(recovery.writeText ?? '')}
          >
            <span className="search-empty-write-label">{searchRecoverWrite(recovery.writeText)}</span>
          </button>
        )}
        <button
          type="button"
          className={`btn btn-sm ${recovery.writeText === null ? 'btn-line' : 'btn-text'}`}
          onClick={() => onReplaceQuery('')}
        >
          {COPY.searchRecoverClear}
        </button>
      </div>
    </div>
  );
}
