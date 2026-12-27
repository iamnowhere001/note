/** 九板块之间的关系单一来源：每一对板块只写一次，双向各给一条理由。
 *  01 基本世界观不在此表；它与 02–09 的托举关系由 `foundation.ts` 的 supports 派生（见 `atlasGraph.ts`）。 */

export type SectionId = 'worldview' | 'growth' | 'decision' | 'learning' | 'money' | 'society' | 'leader' | 'evolution' | 'meta';

export interface SectionRelationPair {
  /** 规范顺序里的较小一侧（按 SECTION_ORDER 排序） */
  a: Exclude<SectionId, 'worldview'>;
  b: Exclude<SectionId, 'worldview'>;
  /** 从 a 看向 b 的理由（a → b） */
  aToB: string;
  /** 从 b 看向 a 的理由（b → a） */
  bToA: string;
}

export const SECTION_ORDER: readonly SectionId[] = [
  'worldview',
  'growth',
  'decision',
  'learning',
  'money',
  'society',
  'leader',
  'evolution',
  'meta',
];

/** 8 个方法板块的规范顺序，用于稳定关系两侧与总图布局 */
export const METHOD_SECTION_ORDER = SECTION_ORDER.filter((id): id is Exclude<SectionId, 'worldview'> => id !== 'worldview');

/** 16 对板块互接：每对都有 a→b 与 b→a 两个方向的理由 */
export const SECTION_RELATION_PAIRS: readonly SectionRelationPair[] = [
  {
    a: 'growth',
    b: 'decision',
    aToB: '探索与利用的那块预算，到了决策判断里要按概率与期望值下注。',
    bToA: '用概率、期望值与凯利给探索预算定仓位，成长才不是凭感觉押注。',
  },
  {
    a: 'growth',
    b: 'learning',
    aToB: '复利与赛道选择要落到每天的动作，靠的是刻意练习与自主支持。',
    bToA: '刻意练习与自主支持，放进成长战略就是复利与赛道选择怎么落到每天的动作。',
  },
  {
    a: 'growth',
    b: 'money',
    aToB: '复利与赛道选择，进入赚钱逻辑就变成杠杆、经济租与机会窗口。',
    bToA: '复利与赛道选择，进入赚钱逻辑就变成经济租、杠杆与机会窗口。',
  },
  {
    a: 'growth',
    b: 'evolution',
    aToB: '在复杂系统里，路径创造与适应性循环是个人成长战略的放大版。',
    bToA: '复利与路径创造、适应性循环：同一个正反馈，在个人是雪球，在系统是盛衰周期。',
  },
  {
    a: 'decision',
    b: 'learning',
    aToB: '心智模型到了判断现场，就是先验、颗粒度与因果中介。',
    bToA: '心智模型到了决策判断，就变成贝叶斯先验与颗粒度：模型越准，判断越稳。',
  },
  {
    a: 'decision',
    b: 'money',
    aToB: '机会窗口、阿尔法与效果推理，是决策判断进入商业世界后的下注对象。',
    bToA: '阿尔法与机会窗口，本质是在不确定里找不对称下注；凯利与期权在这里兑现。',
  },
  {
    a: 'decision',
    b: 'leader',
    aToB: '剩余判断权与 OODA 环：最终的拍板，是决策回路里的一环。',
    bToA: '委托—代理与剩余判断权：把个人的判断回路扩成组织的判断权分配。',
  },
  {
    a: 'decision',
    b: 'evolution',
    aToB: 'OODA 环与反馈回路、适应性循环是同一个东西的个人版与系统版。',
    bToA: '系统在反馈与临界里演化，OODA 环只是它在个人身上的缩影。',
  },
  {
    a: 'decision',
    b: 'meta',
    aToB: '先问目标函数和二阶意愿，才知道这一注该不该下、为谁而下。',
    bToA: '目标函数与二阶意愿，决定你在决策判断里把什么当成真正要下注的东西。',
  },
  {
    a: 'learning',
    b: 'meta',
    aToB: '预训练与后训练，就是学习教育的压缩、刻意练习与反馈校准的元版本。',
    bToA: '学习学的是压缩模型；高观点把这层反思再拉高，变成目标函数与二阶意愿。',
  },
  {
    a: 'money',
    b: 'society',
    aToB: '平台、经济租与托付都嵌在制度与网络里；参与者这一层，正是赚钱逻辑的土壤。',
    bToA: '平台、租与托付都嵌在制度与网络里，绕不开地位、礼与外部性。',
  },
  {
    a: 'society',
    b: 'leader',
    aToB: '委托—代理、激励相容与共同知识，都是同一套多人博弈的组织版。',
    bToA: '激励相容、共同知识与替罪羊，进入组织就是授权、叙事权与复盘怎么设计。',
  },
  {
    a: 'society',
    b: 'evolution',
    aToB: '摩洛克与慢变量都在讲系统演化：局部理性的叠加，怎样把整体推向谁都不想要的结局。',
    bToA: '摩洛克与慢变量，是反馈回路与路径依赖落在人群里的样子。',
  },
  {
    a: 'society',
    b: 'meta',
    aToB: '制度与指标的反噬，正是内部优化器与二阶反思的社会版。',
    bToA: '内部优化器与指标，放进社会就是委托—代理、古德哈特与制度如何被反噬。',
  },
  {
    a: 'leader',
    b: 'evolution',
    aToB: '组织资本、流程与基线漂移，本质是在适应性循环里认相位。',
    bToA: '组织资本、流程与基线漂移：领导者要守的，正是系统在循环里的相位。',
  },
  {
    a: 'leader',
    b: 'meta',
    aToB: '叙事权与立题：领导者定题，高观点把这层反思再拉高一级。',
    bToA: '叙事权与立题，到了领导者那里就是定议题、定身份、定集体行动。',
  },
];