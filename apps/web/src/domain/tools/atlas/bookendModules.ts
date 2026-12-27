/** 发刊词 / 尾声原生模块数据：三种解法、四件套、四层境界、三类悬崖、生发回路与副产品清单。 */

/** 发刊词模块：三种解法对照 */
export const PREFACE_PATHS = [
  {
    label: '传统观念',
    model: '线性因果',
    bet: '押注勤奋与德行',
    outcome: '努力就有回报',
  },
  {
    label: '市侩哲学',
    model: '单一指标',
    bet: '只算眼前成本收益',
    outcome: '低信任环境里的局部最优',
  },
  {
    label: '精英解法',
    model: '会自我纠错的复杂世界模型',
    bet: '工具、系统、反馈与杠杆',
    outcome: '稳健预测、决策与生成',
  },
] as const;

/** 发刊词模块：四件套系统盘 */
export const PREFACE_SYSTEM_PIECES = [
  {
    key: 'goal',
    name: '目标函数',
    role: '指南针',
    desc: '你要把什么最大化：金钱、关系、健康都可以，不止一个也可以，但要明确、能排序和加权。',
    sections: ['meta', 'decision'],
    toolIds: ['091', '090'],
  },
  {
    key: 'model',
    name: '世界模型',
    role: '地图',
    desc: '你关心的事物如何运行；评价模型好坏只有一个指标：预测力。不断更新信息，减少预测误差。',
    sections: ['worldview', 'learning'],
    toolIds: ['025', '041'],
  },
  {
    key: 'feedback',
    name: '反馈回路',
    role: '引擎',
    desc: '负反馈让系统稳定，正反馈让系统增长或失衡；复利就是可积累的正反馈。',
    sections: ['growth', 'decision', 'evolution'],
    toolIds: ['009', '020', '089'],
  },
  {
    key: 'budget',
    name: '预算带宽',
    role: '油箱',
    desc: '资源有限，最稀缺的是注意力与精力：前者决定专注什么，后者决定有多少能量维持专注。',
    sections: ['learning', 'growth'],
    toolIds: ['038', '012', '044'],
  },
] as const;

/** 尾声模块：生发的三个检验 */
export const EPILOGUE_TESTS = [
  { key: 'new', label: '它是新的', desc: '不是重复已有的东西，而是创造出前所未有的东西。' },
  { key: 'constraint', label: '它尊重硬约束', desc: '道德不是探索的税，而是可能性这块公地的维护成本。' },
  { key: 'inherit', label: '它能被继承', desc: '别人能站在你这个东西上面，打开更多新的可能。' },
] as const;

/** 尾声模块：探索和生发的回路 */
export const EPILOGUE_LOOP = ['探索', '承诺', '建设', '形成成果', '再开下一轮'] as const;

/** 尾声模块：副产品清单 */
export const EPILOGUE_BYPRODUCTS = [
  { label: '快乐', desc: '发现新的可能性，是一种内在动机。', toolIds: ['010'] },
  { label: '共鸣', desc: '探索者之间不是竞争，是我发现好东西喊你来看。', toolIds: ['021'] },
  { label: '少很多纠结', desc: '遇到困难，先想：我还没经历过这样的事，且看怎么应对。', toolIds: ['005'] },
  { label: '最好的反内卷', desc: '不挤摩洛克的祭坛，自己开辟一个新游戏。', toolIds: ['070'] },
  { label: '声望与资本', desc: '每进入一个新领域，弱连接与结构洞自动就有了。', toolIds: ['014'] },
  { label: '不怕老', desc: '「正在探索的人」是你随时可以重新发起的行动。', toolIds: ['020'] },
] as const;

/** 结束语（尾声最后交给读者的叙事） */
export const EPILOGUE_CLOSING = '你是一个探索和生发的人。顺的时候不飘，败的时候不慌。';
/** 发刊词模块：小乘 → 大乘 */
export const PREFACE_LEVELS = [
  {
    key: 'small',
    label: '小乘思维',
    desc: '以改造自我为核心：刻意练习、微习惯、弱联系、成长思维模式，把低效个体训练成稳定发挥的人。是最基础的觉醒，但还不是终点。',
  },
  {
    key: 'great',
    label: '大乘思维',
    desc: '改变环境：理解更大的图景、研究复杂系统、做结构性改造，承担超越自我的责任——也就是「士」的精神。',
  },
] as const;

/** 尾声模块：只画悬崖，不设奖励 */
export const EPILOGUE_CLIFFS = [
  {
    key: 'no-reward',
    label: '不设奖励函数',
    desc: '如果宇宙明码标价地奖励某一种行为，所有人都会对那个东西「古德哈特化」，千军万马挤上同一条赛道，系统反而变得脆弱。',
  },
  {
    key: 'constraint',
    label: '只画硬约束',
    desc: '它只有一片片不能踩的悬崖，也就是硬约束。硬约束决定了道德和伦理；躲开悬崖之后，前方那片空白交给你自己选择。',
  },
] as const;

/** 尾声模块：探索与生发的定义 */
export const EPILOGUE_MEANING = [
  {
    key: 'explore',
    label: '探索',
    desc: '发现新的可能性。把人生的意义设为创造新的可能性：有你和没你，世界稍微不一样。',
  },
  {
    key: 'generate',
    label: '生发',
    desc: '让发现的可能性立得住，而且还能据此长出更多的可能性。新思想、新规律、新结构，能被其他人继承。',
  },
] as const;
