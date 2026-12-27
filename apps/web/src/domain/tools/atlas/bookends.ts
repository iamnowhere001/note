/** 发刊词 / 尾声拆解：4 + 5 章结构、引文原文、九板块关联总表与两篇书挡的原生模块。
 *  所有章节引文都必须是 `scripts/tools-content/bookends/*.md` 原文的子串（bookends.test.ts 守卫）。 */
import type { SectionId } from './relations.ts';

export type BookendKind = 'preface' | 'epilogue';

export interface BookendChapter {
  key: string;
  no: number;
  title: string;
  lead: string;
  /** 原文摘录（必须是原文子串） */
  quote: string;
  quoteNote: string;
  paragraphs: readonly string[];
  /** 本章拆解关联到的板块 */
  sections: readonly SectionId[];
  /** 本章重点对应的讲次 */
  toolIds: readonly string[];
}

export interface BookendSectionLink {
  sectionId: SectionId;
  preface: { chapterKey: string; reason: string };
  epilogue: { chapterKey: string; reason: string };
}

export interface BookendAtlas {
  kind: BookendKind;
  /** 对应阅读页的原文 id */
  sourceId: string;
  kicker: string;
  title: string;
  subtitle: string;
  intro: string;
  chapters: readonly BookendChapter[];
}

/** 九板块 × 两篇书挡的关联总表：板块脉络「接线」tab 与书挡页尾共用这一份。 */
export const BOOKEND_SECTION_LINKS: readonly BookendSectionLink[] = [
  {
    sectionId: 'worldview',
    preface: {
      chapterKey: 'why',
      reason: '复杂世界需要一个会自我纠错的世界模型；先看清世界的底层设定，后面的方法才站得住。',
    },
    epilogue: {
      chapterKey: 'no-reward',
      reason: '宇宙只画硬约束、不设奖励函数；不设奖励才有无穷可能，终极叙事则给探索者一个身份。',
    },
  },
  {
    sectionId: 'growth',
    preface: {
      chapterKey: 'nine',
      reason: '人生成长战略先讲复利、注意力与探索—利用；系统要「有反馈、有杠杆、可迭代、不断积累复利」。',
    },
    epilogue: {
      chapterKey: 'explore-generate',
      reason: '探索 → 承诺 → 建设 → 成果 → 下一轮；自我决定、共鸣与「不怕老」都是探索者的副产品。',
    },
  },
  {
    sectionId: 'decision',
    preface: {
      chapterKey: 'system',
      reason: '从概率思维到 OODA 环：面对真实处境，稳健地预测、决策和生成。',
    },
    epilogue: {
      chapterKey: 'three-tests',
      reason: '计算不可约性让未来算不出来，「发生」本身才有价值；探索就是在不确定里持续下注。',
    },
  },
  {
    sectionId: 'learning',
    preface: {
      chapterKey: 'system',
      reason: '精英学习法把学习看成神经网络训练：结合认知规律，让认知模型迅速精确化。',
    },
    epilogue: {
      chapterKey: 'byproducts',
      reason: '教育的最高目标不是复制答案，而是多造一个答案源；把踩过的坑写出来也是生发。',
    },
  },
  {
    sectionId: 'money',
    preface: {
      chapterKey: 'why',
      reason: '科学对待风险与收益；可扩展的技能、分发渠道、所有权与某种阿尔法，才是精英的赚钱方法。',
    },
    epilogue: {
      chapterKey: 'byproducts',
      reason: '组织是可能性的二阶生成器；做产品、建组织，把不确定性变成可托付的确定性。',
    },
  },
  {
    sectionId: 'society',
    preface: {
      chapterKey: 'why',
      reason: '「礼」是社会互动的协议层；社会靠合作做大、靠规则做稳、靠意义才能长期投入。',
    },
    epilogue: {
      chapterKey: 'byproducts',
      reason: '最好的反内卷是退出摩洛克游戏、自己开新局；探索者之间不是竞争，是共鸣。',
    },
  },
  {
    sectionId: 'leader',
    preface: {
      chapterKey: 'mahayana',
      reason: '设计激励制度，在多样性与整合力之间取得平衡；大乘思维要改变环境，而不只改造自己。',
    },
    epilogue: {
      chapterKey: 'narrative',
      reason: '组织是可能性的二阶生成器；做建设者与维护者，把新的可能性留给可以被继承的人。',
    },
  },
  {
    sectionId: 'evolution',
    preface: {
      chapterKey: 'mahayana',
      reason: '作为复杂生态的演化者，理解更大图景、做结构性改造；「生成」是成就感最高的事。',
    },
    epilogue: {
      chapterKey: 'explore-generate',
      reason: '宇宙自己就在生发：组装深度与功能信息递增，而新的可能性还必须立得住、可继承。',
    },
  },
  {
    sectionId: 'meta',
    preface: {
      chapterKey: 'mahayana',
      reason: '高端反思工具、目标函数与二阶意愿：不只改变自己，还要重写自己与世界的耦合边界。',
    },
    epilogue: {
      chapterKey: 'narrative',
      reason: '没有奖励函数，意义自己选；「道」是生而不有的生成力，最后把终极叙事交到你手里。',
    },
  },
];

export const PREFACE_ATLAS: BookendAtlas = {
  kind: 'preface',
  sourceId: 'preface',
  kicker: '卷首 · 发刊词拆解',
  title: '现代精英的思维武器库',
  subtitle: '一套可操作的生活系统，而不是又一份行动清单',
  intro: '万维钢用四章交代这门课为什么存在、把什么装进系统、九大板块怎么走，以及为什么最终要改变环境。',
  chapters: [
    {
      key: 'why',
      no: 1,
      title: '为什么需要一套工具',
      lead: '努力与犬儒之间，还有第三种解法：换一个更复杂、会自我纠错的世界模型。',
      quote: '世界的确不怎么奖赏更用力的人，但世界很喜欢奖赏用对工具的人。',
      quoteNote: '——发刊词',
      paragraphs: [
        '同一件处境，三种脑内模型会给出三种做法：传统观念押勤奋与德行，市侩哲学把世界压成单一指标、专盯眼前的成本收益，精英解法则建一个会自我纠错的世界模型。',
        '真正的分水岭不是更拼或更通透，而是「头脑里有没有模型」。工具不是道德说教，它帮你灵活选择目标、借助反馈与杠杆，把生活搭成一个可迭代的系统。',
      ],
      sections: ['worldview', 'meta'],
      toolIds: ['001', '091', '096'],
    },
    {
      key: 'system',
      no: 2,
      title: '一个可操作的生活系统',
      lead: '回答「现代人应该如何生活」的内核：目标函数、世界模型、反馈回路、预算带宽。',
      quote: '四个元素相当于指南针、地图、引擎和油箱，而我们会提供组建这个系统所需要的所有重要工具。',
      quoteNote: '——发刊词',
      paragraphs: [
        '目标函数是你要最大化的东西，可以不止一个，但要明确、能排序加权；世界模型是你关心的事物如何运行，唯一评价指标是预测力。',
        '反馈回路让系统稳定或增长：负反馈稳住，正反馈放大，复利就是可积累的正反馈；预算带宽则是注意力与精力这两样最稀缺的资源。',
        '系统不是行动指南。它不告诉你该干什么，却让你分清信号与噪声，并拿回主动性和控制感。',
      ],
      sections: ['worldview', 'decision', 'learning', 'growth', 'evolution'],
      toolIds: ['091', '025', '009', '038'],
    },
    {
      key: 'nine',
      no: 3,
      title: '九大板块的路线',
      lead: '课程按你可能遇到的各种「处境」组织：从成长战略一路走到高观点。',
      quote: '这个课程是按照你可能遇到的各种「处境」组织的',
      quoteNote: '——发刊词',
      paragraphs: [
        '先讲人生成长战略与决策判断，解决个人怎么用力、怎么下注；再讲参与者、领导者与演化者，把视野从自己放到组织与复杂系统。',
        '学习与教育和赚钱逻辑穿插其中，最后用高观点做反思工具：不只讨论「怎么达到目标」，还追问「目标本身该是什么」。',
        '九个板块不是九门并列学科，而是同一套系统的九个入口；每个板块都有自己的骨架，也通过出口与入口彼此接线。',
      ],
      sections: ['worldview', 'growth', 'decision', 'learning', 'money', 'society', 'leader', 'evolution', 'meta'],
      toolIds: ['009', '025', '038', '050', '059', '074', '082', '091'],
    },
    {
      key: 'mahayana',
      no: 4,
      title: '从改造自己到改变环境',
      lead: '小乘思维改造自己，大乘思维改变环境：有「士」的精神，去重写自己与世界的耦合边界。',
      quote: '也许你不但能改变自己，而且能改变自己所在的方程，重写自己和世界之间的耦合边界。',
      quoteNote: '——发刊词',
      paragraphs: [
        '刻意练习、微习惯、成长思维模式，都是把低效个体训练成高效能人士；这是最基础的觉醒，但仍停留在改造自己。',
        '更大的图景需要理解复杂系统、做结构性改造、承担超越自我的责任。这也是为什么课程既有最基础的建模工具，也有最高端的反思工具。',
        '工具最终换来的不是优越感，而是三种更大气的关系：合作比竞争更大气，共鸣比比较更幸福，生成比占有更快乐。',
      ],
      sections: ['growth', 'society', 'leader', 'evolution', 'meta'],
      toolIds: ['020', '070', '081', '082', '096'],
    },
  ],
};

export const EPILOGUE_ATLAS: BookendAtlas = {
  kind: 'epilogue',
  sourceId: 'epilogue',
  kicker: '尾声 · 探索和生发拆解',
  title: '探索和生发：一种人生意义',
  subtitle: '把意义设定为创造新的可能性：先发现，再让它立得住',
  intro: '前九十九讲讲工具理性，最后一讲回答「应该要什么」：一个没有奖励函数的宇宙，把意义交还给每个人自己选择。',
  chapters: [
    {
      key: 'no-reward',
      no: 1,
      title: '宇宙没有奖励函数',
      lead: '没有金榜，只有悬崖；不设奖励，世界才能多姿多彩地长久存在。',
      quote: '它只有一片片不能踩的悬崖，也就是「硬约束」。',
      quoteNote: '——尾声',
      paragraphs: [
        '如果宇宙明码标价地奖励某一种行为，所有人都会对那个奖励「古德哈特化」，挤上同一条赛道，系统反而变得脆弱。',
        '硬约束划出道德与伦理的底线；躲开悬崖之后，前方那片空白没有标准答案，意义必须由你自己选择。',
      ],
      sections: ['worldview', 'decision', 'meta'],
      toolIds: ['001', '004', '093'],
    },
    {
      key: 'explore-generate',
      no: 2,
      title: '探索，是发现；生发，是立住',
      lead: '把人生的意义设定为创造新的可能性，并让它从发现走到立得住。',
      quote: '探索，是发现新的可能性；生发，是让你发现的那个可能性立得住，而且还能据此长出更多的可能性。',
      quoteNote: '——尾声',
      paragraphs: [
        '立德、立功、立言，或留下孩子与财产，本质都是给世界留下新的可能性：有你和没你，世界稍微不一样。',
        '探索负责发现，生发负责把它做成能自我延续的结构。光探索不行：三个月换一个爱好，什么都尝试，什么都不深入，还没有完成生发。',
      ],
      sections: ['worldview', 'growth', 'evolution'],
      toolIds: ['005', '020', '084', '089'],
    },
    {
      key: 'three-tests',
      no: 3,
      title: '什么样的「新」值得留下',
      lead: '新的、尊重硬约束的、能被继承的，才算创造了新的可能性。',
      quote: '不是重复已有的东西，而是创造出前所未有的东西。',
      quoteNote: '——尾声',
      paragraphs: [
        '宇宙整体不可预测，却镶嵌着可约的口袋：新思想、新规律、新结构才是值得要的「新」，它必须立得住、能被复用。',
        '三个检验缺一不可：它是新的；它尊重硬约束；它能被其他人继承。制造一场不可继承的大毁灭，在生发的账本上是负数。',
        '真正立得住要经过回路：探索 → 承诺 → 建设 → 形成成果 → 再打开下一轮。',
      ],
      sections: ['growth', 'decision', 'evolution'],
      toolIds: ['020', '004', '082', '085'],
    },
    {
      key: 'byproducts',
      no: 4,
      title: '副产品清单',
      lead: '快乐、共鸣、抗内卷、声望与不怕老：不能直接追求，只能通过创造新的可能性得到。',
      quote: '你不能直接追求它们，但你可以通过追求“创造新的可能性”来得到它们。',
      quoteNote: '——尾声',
      paragraphs: [
        '科学、艺术、产品、组织、教育、维护，甚至把踩过的坑写成帖子，都是生发；它不挑行业、天赋和年龄。',
        '这些好处都是副产品：直接追快乐、追声望、追不焦虑，反而容易落空；把注意力放在创造新的可能性上，它们会自己跟来。',
      ],
      sections: ['growth', 'learning', 'money', 'society', 'meta'],
      toolIds: ['010', '021', '070', '014'],
    },
    {
      key: 'narrative',
      no: 5,
      title: '把终极叙事交到你手里',
      lead: '你是一个探索和生发的人；意义提供叙事，叙事提供身份。',
      quote: '意义提供叙事，叙事提供身份。',
      quoteNote: '——尾声',
      paragraphs: [
        '「道生一，一生二，二生三，三生万物」像越来越多的邻近可能；「生而不有，为而不恃，长而不宰」正是不设奖励函数的生成力。',
        '顺的时候不飘，因为成就只是你生发出来的东西；败的时候不慌，因为探索没有白做的，你至少替后人划掉了一条歧路。',
      ],
      sections: ['worldview', 'growth', 'society', 'leader', 'meta'],
      toolIds: ['001', '016', '081', '096'],
    },
  ],
};

export const BOOKEND_ATLASES: Record<BookendKind, BookendAtlas> = {
  preface: PREFACE_ATLAS,
  epilogue: EPILOGUE_ATLAS,
};

export function bookendAtlas(kind: BookendKind): BookendAtlas {
  return BOOKEND_ATLASES[kind];
}

export function bookendChapter(kind: BookendKind, chapterKey: string | null): BookendChapter {
  const atlas = bookendAtlas(kind);
  return atlas.chapters.find((chapter) => chapter.key === chapterKey) ?? atlas.chapters[0]!;
}

export function bookendSectionLink(sectionId: string): BookendSectionLink | null {
  return BOOKEND_SECTION_LINKS.find((link) => link.sectionId === sectionId) ?? null;
}

/** 书挡页每章的「关联板块」：理由取自总表，避免两端维护两份说法 */
export function chapterSectionReasons(kind: BookendKind, chapter: BookendChapter): { sectionId: SectionId; reason: string }[] {
  return chapter.sections.map((sectionId) => {
    const link = bookendSectionLink(sectionId);
    return { sectionId, reason: link?.[kind]?.reason ?? '' };
  });
}
