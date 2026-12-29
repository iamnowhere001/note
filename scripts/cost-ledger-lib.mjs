/**
 * 任务卡成本自报台账（E3）：解析卡头一行「成本自报：轮次 N / 返工 N / 模型 强|中|便宜」。
 * 不采集 token；模型分层约定见 AGENTS.md；类型分类按标题关键词启发式，只用于看趋势。
 */
const COST_RE = /成本自报[：:]\s*轮次\s*(\d+)\s*[\/／]\s*返工\s*(\d+)\s*[\/／]\s*模型\s*(强|中|便宜)/;

/** 解析成本自报行；占位符 / 缺项返回 null */
export function parseCostLine(src) {
  const m = COST_RE.exec(src ?? '');
  if (!m) return null;
  return { turns: Number(m[1]), rework: Number(m[2]), model: m[3] };
}

export function hasCostLine(src) {
  return parseCostLine(src) !== null;
}

const TYPE_RULES = [
  [/UI|样式|视觉|版式|界面|响应式|桌面临|动效/i, 'UI/样式'],
  [/脚本|度量|守卫|提交|钩子|CI|发布|流程|ADR|E2E|任务卡|预算|复审|机检|快照/, '工程流程/脚本'],
  [/AI|大模型|批注|周记|回顾|智能|地图|漫步/, 'AI/回顾'],
  [/同步|备份|迁移|存储|导出|导入|数据库|协议|账号|安全|限流/, '数据/同步'],
  [/文档|归档|README|官网|文案|copy/i, '文档/内容'],
];

/** 按标题关键词归一卡类型（启发式，未知归「其他」） */
export function classifyCardType(title) {
  const text = String(title ?? '');
  for (const [re, name] of TYPE_RULES) if (re.test(text)) return name;
  return '其他';
}

/**
 * 聚合成「哪类卡最贵」：仅统计有成本行的卡，按总轮次降序取前 3。
 * @param {Array<{ id: string, title: string, cost?: { turns: number, rework: number, model: string } | null }>} rows
 */
export function summarizeCost(rows) {
  const priced = rows.filter((r) => r.cost && typeof r.cost.turns === 'number');
  const groups = new Map();
  for (const r of priced) {
    const type = classifyCardType(r.title);
    const g = groups.get(type) ?? { type, cards: 0, turns: 0, rework: 0 };
    g.cards += 1;
    g.turns += r.cost.turns;
    g.rework += r.cost.rework;
    groups.set(type, g);
  }
  const ranked = [...groups.values()].sort(
    (a, b) => b.turns - a.turns || b.rework - a.rework || a.type.localeCompare(b.type),
  );
  return {
    recorded: priced.length,
    missing: rows.length - priced.length,
    avgTurns:
      priced.length === 0 ? 0 : Math.round((priced.reduce((n, r) => n + r.cost.turns, 0) / priced.length) * 10) / 10,
    totalRework: priced.reduce((n, r) => n + r.cost.rework, 0),
    topTypes: ranked.slice(0, 3),
  };
}
