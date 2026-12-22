import { COPY } from '../../design/copy.ts';

/** 卷首的三问罗盘：中心「学习」，三卷各守一问。纯 SVG，颜色全部走令牌（浅/深自动适配） */
export function LearnTriad() {
  return (
    <svg className="learn-triad-svg" viewBox="0 0 320 250" role="img" aria-label={COPY.learnTriadLabel}>
      <line className="learn-triad-line" x1="160" y1="66" x2="160" y2="112" />
      <line className="learn-triad-line" x1="131" y1="140" x2="88" y2="171" />
      <line className="learn-triad-line" x1="189" y1="140" x2="232" y2="171" />
      <circle className="learn-triad-ring" cx="160" cy="118" r="50" />
      <circle className="learn-triad-core" cx="160" cy="118" r="38" />
      <text className="learn-triad-core-text" x="160" y="118" textAnchor="middle" dominantBaseline="central">
        学习
      </text>
      <g>
        <circle className="learn-triad-node" cx="160" cy="38" r="28" />
        <text className="learn-triad-node-text" x="160" y="34" textAnchor="middle" dominantBaseline="central">
          是什么
        </text>
        <text className="learn-triad-node-sub" x="160" y="49" textAnchor="middle" dominantBaseline="central">
          卷一
        </text>
      </g>
      <g>
        <circle className="learn-triad-node" cx="62" cy="192" r="30" />
        <text className="learn-triad-node-text" x="62" y="187" textAnchor="middle" dominantBaseline="central">
          学什么
        </text>
        <text className="learn-triad-node-sub" x="62" y="203" textAnchor="middle" dominantBaseline="central">
          卷二
        </text>
      </g>
      <g>
        <circle className="learn-triad-node" cx="258" cy="192" r="30" />
        <text className="learn-triad-node-text" x="258" y="187" textAnchor="middle" dominantBaseline="central">
          怎么学
        </text>
        <text className="learn-triad-node-sub" x="258" y="203" textAnchor="middle" dominantBaseline="central">
          卷三
        </text>
      </g>
    </svg>
  );
}
