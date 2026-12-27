/** 基本世界观 · 地基：001–006 六讲的深度解读与结构（纯数据与纯函数，不碰网络 / DOM，便于单测）。
 *  它回答一个问题：六条世界观如何搭成思维工具的地基，又分别托起后面的哪几个板块。
 *  原文正文只保留正文（删图、去解读），「深度解读」集中写在这里（ADR-0056 / M96-02）。 */

export const FOUNDATION_ID = 'diji';

export type FoundationTier = 'principle' | 'world' | 'agent';

export interface FoundationGroup {
  key: FoundationTier;
  /** 结构说明：一条第一性原理 / 四块世界设定 / 一个行动者 */
  label: string;
  hint: string;
}

export interface FoundationSupport {
  /** 板块序号：'02'–'09' */
  ordinal: string;
  /** 板块名：成长战略 / 决策判断 … */
  name: string;
  reason: string;
}

export interface FoundationStone {
  /** 对应原文讲次 id：'001'–'006' */
  toolId: string;
  no: number;
  name: string;
  title: string;
  tier: FoundationTier;
  /** 层位短标：第一性原理 / 回报的分布 / 时代的默认 / 行动的边界 / 未来的性质 / 看世界的人 */
  role: string;
  /** 这块基石回答的问题 */
  question: string;
  /** 一句话判词 */
  oneLine: string;
  /** 深度解读：它到底在说什么、为什么成立、怎么接到原文 */
  reading: readonly string[];
  /** 它推翻的旧默认 */
  overturns: string;
  /** 容易读偏成什么 */
  misread: string;
  /** 怎么用：一个可执行的动作 */
  lever: string;
  /** 地基自检问句 */
  ask: string;
  /** 后面哪些板块站在它上面 */
  supports: readonly FoundationSupport[];
}

export const FOUNDATION_GROUPS: readonly FoundationGroup[] = [
  { key: 'principle', label: '一条第一性原理', hint: '所有推演从这里出发' },
  { key: 'world', label: '四块世界设定', hint: '分布、时代、边界、未来' },
  { key: 'agent', label: '一个行动者', hint: '站在世界里的那个人' },
];

export const FOUNDATION_STONES: readonly FoundationStone[] = [
  {
    toolId: '001',
    no: 1,
    name: '叙事',
    title: '叙事：这个宇宙的第一性原理',
    tier: 'principle',
    role: '第一性原理',
    question: '世界靠什么组织？',
    oneLine: '世界不是事实堆，而是叙事场。',
    reading: [
      '叙事不只是「讲故事」，而是把一串事实接成有先后、有因果的线索。沃尔夫勒姆物理项目的推演说，我们这个宇宙恰好长出了允许叙事的物理定律：狭义相对论给出因果，量子力学留下悬念，广义相对论搭好舞台——所以世界能被讲成一个故事，才有「自我」、意义与合作。',
      '叙事有三件差事：预测处理（拿故事当世界模型）、提供意义（有意图才有关心的方向）、公共协调（货币、公司、国家都是共同相信的叙事）。我们不是对事实做反应，而是对叙事做反应——所以别只列举事实，要把事实穿成叙事。',
      '一切叙事都是主观的：同一份财报、半瓶水，都能被装进不同的故事。最关键的是，叙事决定你的目标函数。你可以跳出别人写好的剧本，也可以反过来为别人设定叙事——那就是叙事权。',
    ],
    overturns: '世界由事实决定：只要我摆出事实，别人就该理解。',
    misread: '把叙事当成编故事、玩话术。叙事不是造假——事实是硬约束（见 004），你只是选择强调哪些事实、把它们接成什么因果。',
    lever: '先停下问一句：我现在拼命追的目标，是谁写进我脑子里的故事？',
    ask: '此刻推着我走的目标函数，是谁写的？',
    supports: [
      { ordinal: '04', name: '学习教育', reason: '用自己的话重讲，是给知识编一条自己能调用的叙事。' },
      { ordinal: '06', name: '参与者', reason: '身份、地位与共同知识都是公共叙事，礼是社会脚本。' },
      { ordinal: '07', name: '领导者', reason: '叙事权与指挥官意图：把方向讲成别人愿意接的故事。' },
      { ordinal: '09', name: '高观点', reason: '目标函数与立题，先讲清「为了什么」。' },
    ],
  },
  {
    toolId: '002',
    no: 2,
    name: '重尾',
    title: '重尾：世界服从极端值',
    tier: 'world',
    role: '回报的分布',
    question: '回报怎么分布？',
    oneLine: '世界不按平均值分配，极端值拿走大头。',
    reading: [
      '我们从家庭、学校、同乡的小世界里养出「平均才公平」的体感；但财富、名气、公司规模、科研产出全是重尾分布：少数头部占据大部分份额，均值失去意义。背后的机制是正反馈——越大越容易更大，也就是马太效应。',
      '重尾分出两个世界：加法世界是「这一天劳动换这一天报酬」，和过去无关；乘法世界是「你的增量 = 你当前的动作 × 你的存量」，存量越大，同样的动作越值钱，也就是复利。财富、机会、声望都属于乘法世界。',
      '所以别把力气都花在补短板、求平均上：打造一块足够长的长板，积累信用与存量，找到能放大你的乘数（资本、网络、平台、内容），同时守住底线做好反脆弱——不下牌桌，才吃得到长期的正反馈。',
    ],
    overturns: '多劳多得、平均回报：把每科都考到 80 分最稳。',
    misread: '读成「世界不公平，那就躺平或赌一把」。重尾奖励的是长板、正反馈与长期在场；它不承诺努力必有回报，但指出了杠杆在哪。',
    lever: '从今天做的三件事里挑一件：它能不能留下会被下一次动作乘上的存量？',
    ask: '我是在加法世界卖时间，还是在乘法世界攒存量？',
    supports: [
      { ordinal: '02', name: '成长战略', reason: '复利、赛道选择、探索与利用，都是去找能做乘法的长板。' },
      { ordinal: '03', name: '决策判断', reason: '非遍历性、凯利公式与反脆弱：在极端世界里先活下来。' },
      { ordinal: '05', name: '赚钱逻辑', reason: '商业杠杆、经济租与平台，放大存量与乘数。' },
      { ordinal: '08', name: '演化者', reason: '反馈回路与自组织临界，是正反馈的另一张脸。' },
    ],
  },
  {
    toolId: '003',
    no: 3,
    name: '能动',
    title: '能动：稳态生存的观念陷阱',
    tier: 'world',
    role: '时代的默认',
    question: '现在是什么时代？',
    oneLine: '世界已经高波动，旧观念还在教你求稳。',
    reading: [
      '时代变了：一辈子一份工作、一个地方、一群熟人的稳态生活已经松动；但观念更新总慢半拍（文化滞后），于是「稳态生存逻辑」还写着默认答案：求稳定、别出头、听话、求平均。',
      '这套逻辑有三大基因：资源匮乏（风险厌恶、零和思维、把匮乏美化成美德）、强从众（弱规则下靠随大流保安全，于是态度比结果重要、面子比收益重要）、简单模型（线性地以为付出就该有回报，把考分、学历、编制当成终点）。',
      '这些观念不是道德，而是上一代环境里的生存策略；它把你训练成省心好用的工具，而不是能主动操作局面的人。要做「能动者」：调用工具的人，不是别人的工具——去高密度的地方，练可迁移的本事，用小成本试错，给自己扩充选项。',
    ],
    overturns: '听安排、走稳路、别出头，世界会按努力给回报。',
    misread: '读成个人英雄主义或怪环境、喊口号。能动是先承认旧剧本已经过期，再在给定局面里主动出手；它不是否认约束，004 会在后面兜住。',
    lever: '把一件「大家都这么做所以我忍着」的事，改写成「我选它，因为我要的是 ___」。',
    ask: '这件事我是主动在做，还是被旧剧本推着做？',
    supports: [
      { ordinal: '02', name: '成长战略', reason: '自我决定、身份认同与安全感：先做自己的能动者。' },
      { ordinal: '04', name: '学习教育', reason: '自主支持与拥抱桥接，学习先要立起学的主体。' },
      { ordinal: '06', name: '参与者', reason: '地位、礼与弱规则社会里的博弈，看清从众的来路。' },
      { ordinal: '07', name: '领导者', reason: '从被安排到认领、授予与授权，组织里的能动性。' },
    ],
  },
  {
    toolId: '004',
    no: 4,
    name: '约束',
    title: '约束：先尊重，再行动',
    tier: 'world',
    role: '行动的边界',
    question: '行动的边界在哪？',
    oneLine: '世界不是愿望实现机，而是硬约束之网。',
    reading: [
      '人们日常活在神话里：小说把一厢情愿分成六层——系统外挂、霸总爱上我、金庸武侠、升级打怪、对抗体制、寻找意义。大多数人的计划其实也停在前几层：把叙事当许愿。',
      '现实和想象的区别是硬约束：能量守恒（资源有限）、时间窗口（机会只在某些时段打开）、自然规律（事物有自身规律）、他人的能动性（别人不是 NPC）。碰到资源边界才会醒；再大的权力和决心，也得先算账。',
      '「先尊重，再行动」不是认命：承认硬约束，才谈得上可预期、讲章法，也才找得到属于你的机会结构。有效的叙事是在约束范围内找出路；别只问「这是不是机会」，要问「这是不是值得我下注的机会」。',
    ],
    overturns: '只要想清楚了、决心够大，就能按计划一路推下去。',
    misread: '读成认命、别折腾。尊重约束是为了把力气用在能撬动的地方：有约束才可预期，才有章法可学。',
    lever: '把想做的事写成一张账：要花多少资源、窗口什么时候关、谁不会配合？',
    ask: '我现在是在许愿，还是在算账？',
    supports: [
      { ordinal: '03', name: '决策判断', reason: '概率、凯利公式与选择偏差：把「想」折成「值不值得下注」。' },
      { ordinal: '05', name: '赚钱逻辑', reason: '机会窗口、沃德利地图与商业模式：在约束里找结构。' },
      { ordinal: '07', name: '领导者', reason: '委托—代理与制度设计，承认每个人都有自己的能动性。' },
      { ordinal: '08', name: '演化者', reason: '邻近可能与路径创造：约束之内的可行下一步。' },
    ],
  },
  {
    toolId: '005',
    no: 5,
    name: '可能',
    title: '可能：不确定性是意义的燃料',
    tier: 'world',
    role: '未来的性质',
    question: '未来可以确定吗？',
    oneLine: '世界不给绝对确定，不确定性是意义的燃料。',
    reading: [
      '五种不确定性逃不掉：混沌（对初始条件敏感）、计算不可约性（只能一步步算出来）、量子随机（世界自己掷骰子）、奈特不确定性（模型外的事，连概率都没有）、反身性（你一说出未来，就会改变未来）。再聪明也只能和不确定共处。',
      '能力本身也有运气的成分：智商、兴趣、时代、遇到的书，都是随机凑成的。模拟实验里，最富的往往不是最能干的人，而是幸运事件最多的人。承认这点不是放弃努力，而是放下「世界欠我一个确定回报」的委屈。',
      '对待不确定性有四种姿态：抗拒、接受、拥抱、制造。坏的不确定性要管理（保险、底线、反脆弱），好的要主动去碰（低成本多试、杠铃策略），最高级的是给自己制造选项。人真正上瘾的不是确定，而是把不确定变成确定的那个瞬间——写故事、下注、探索，都是拿它当燃料。',
    ],
    overturns: '先把一切算准、等确定性出现，再行动。',
    misread: '读成听天由命或瞎赌。不确定性可以分类管理：管住下行，拥抱上行，主动制造选项。',
    lever: '给正在纠结的事加一根杠铃：一头保底，另一头用很小的成本去试大的可能。',
    ask: '我是在躲不确定性，还是在把它当燃料？',
    supports: [
      { ordinal: '02', name: '成长战略', reason: '探索与利用：总得留一块地，去试还没长出来的可能。' },
      { ordinal: '03', name: '决策判断', reason: '概率、贝叶斯、非遍历性与期权：给不确定性定价。' },
      { ordinal: '05', name: '赚钱逻辑', reason: '效果推理与机会窗口：用手头的东西试出可能。' },
      { ordinal: '08', name: '演化者', reason: '适应性循环、邻近可能与路径创造：在开放系统里生长。' },
    ],
  },
  {
    toolId: '006',
    no: 6,
    name: '内核',
    title: '内核：你的三个「自我」',
    tier: 'agent',
    role: '看世界的人',
    question: '是谁在看世界？',
    oneLine: '你有三个自我；真正的成长是改写内核。',
    reading: [
      '进程自我是你每时每刻感到的那个「我」：它像系统运行日志，记录感觉、情绪与念头，却是被动的——你意识到决定之前，大脑已经动了。翻日志不算反思，还碰不到决定长期命运的东西。',
      '界面自我是你在不同场合调用的人设、标签与自传，是你放在前端的用户界面。它能约束进程自我，但它是变量而不是常量：在老板、服务员、孩子面前，「你」会换皮肤。',
      '谁在生成这一切？内核自我：一套无意识的先验假设与概率分布，是出厂设置加上所有历史数据。它是慢变量，平时不说话，却决定你的直觉与判断。重塑它不靠改人设，而是改三样东西：语料库（喂给自己的信息）、奖励函数（什么被正反馈）、预测误差（被打脸时肯不肯更新）。元认知，就是你终于看见自己那套生成规则的时刻。',
    ],
    overturns: '我就是我的性格和情绪；成长就是更努力、更自律。',
    misread: '读成原生家庭宿命或怪父母。内核是慢变量而不是常量，可以被语料、反馈与一次次打脸重新训练。',
    lever: '记下一次「我又这样了」的反应：触发它的是什么？我想把它换成什么反应？',
    ask: '我是在修界面（人设），还是在改内核（底层参数）？',
    supports: [
      { ordinal: '02', name: '成长战略', reason: '自我决定、自由能原理与认知解耦：从内部换引擎。' },
      { ordinal: '04', name: '学习教育', reason: '学习就是改自己的世界模型；拥抱与桥接先动内核。' },
      { ordinal: '08', name: '演化者', reason: '适应性循环：内核也需要周期性升级和重训。' },
      { ordinal: '09', name: '高观点', reason: '二阶意愿、元表征与自我约束：内核自我才做得到的事。' },
    ],
  },
];

const STONE_BY_ID = new Map(FOUNDATION_STONES.map((stone) => [stone.toolId, stone]));

export function foundationStone(toolId: string): FoundationStone | null {
  return STONE_BY_ID.get(toolId) ?? null;
}

export function stonesOfTier(tier: FoundationTier): FoundationStone[] {
  return FOUNDATION_STONES.filter((stone) => stone.tier === tier);
}

export interface FoundationSectionUse {
  ordinal: string;
  name: string;
  stones: { stone: FoundationStone; reason: string }[];
}

/** 反向汇总：02–09 每个板块站在哪几块基石上（按板块序号排序） */
export function foundationSections(): FoundationSectionUse[] {
  const map = new Map<string, FoundationSectionUse>();
  for (const stone of FOUNDATION_STONES) {
    for (const support of stone.supports) {
      const key = `${support.ordinal} ${support.name}`;
      const entry = map.get(key) ?? { ordinal: support.ordinal, name: support.name, stones: [] };
      entry.stones.push({ stone, reason: support.reason });
      map.set(key, entry);
    }
  }
  return [...map.values()].sort((a, b) => a.ordinal.localeCompare(b.ordinal));
}

/** 地基页路由：`#/learn/diji` 或 `#/learn/diji/001`（focus 为某块基石）；不是地基页返回 null */
export function parseFoundationRoute(learnId: string | null): { focus: string | null } | null {
  if (!learnId) return null;
  if (learnId === FOUNDATION_ID) return { focus: null };
  const prefix = `${FOUNDATION_ID}/`;
  if (!learnId.startsWith(prefix)) return null;
  const focus = learnId.slice(prefix.length);
  return STONE_BY_ID.has(focus) ? { focus } : { focus: null };
}

/** 01 板块脉络的规范地址（`#/learn/diji` 仅保留旧链接兼容解析） */
export function foundationHash(focusToolId?: string | null): string {
  const base = '#/learn/deep/worldview';
  return focusToolId && STONE_BY_ID.has(focusToolId) ? `${base}/${focusToolId}` : base;
}