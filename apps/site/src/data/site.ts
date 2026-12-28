export type NavItem = { label: string; href: string };
export type VisualKey = 'capture' | 'find' | 'look' | 'write';

export type Chapter = {
  id: string;
  index: string;
  verb: string;
  title: string;
  body: string;
  proofs: string[];
  visualKey: VisualKey;
};

export type FaqItem = { question: string; answer: string };

export type BookSection = { ordinal: string; name: string; count: number; blurb: string; tag?: string };

export type StartKey = 'web' | 'desktop' | 'selfhost';
export type StartPath = { key: StartKey; step: string; title: string; tag: string; body: string };

const webAppUrl = 'https://note.quiet-b42a0e04.workers.dev';

export const links = {
  repo: 'https://github.com/iamnowhere001/note',
  webApp: webAppUrl,
  toolsApp: `${webAppUrl}/#/learn`,
  releases: 'https://github.com/iamnowhere001/note/releases',
  changelog: 'https://github.com/iamnowhere001/note/blob/main/CHANGELOG.md',
  deployDocs: 'https://github.com/iamnowhere001/note/blob/main/docs/deploy.md',
  issues: 'https://github.com/iamnowhere001/note/issues',
  readme: 'https://github.com/iamnowhere001/note#readme',
  selfhost: 'https://github.com/iamnowhere001/note/blob/main/docs/deploy.md#3-自部署同步服务器',
} as const;

export const meta = {
  title: 'note. — 一张安静的纸，装得下你所有的想法。',
  description:
    'note 是本地优先的卡片笔记与知识库，也夹着一本九大板块、九十九讲的思维工具别册。随手记、找得到、愿意回看，也写得了长文；数据先落在本机，可选同步到你自己的 Cloudflare 免费账号。',
  ogAlt: 'note. 官网：一张安静的纸，装得下你所有的想法。',
  themeColor: '#FAF8F3',
} as const;

export const nav: NavItem[] = [
  { label: '记与找', href: '#chapter-capture' },
  { label: '回看', href: '#chapter-look' },
  { label: '知识库', href: '#chapter-write' },
  { label: '思维工具', href: '#thinking-tools' },
  { label: '数据与部署', href: '#trust' },
  { label: '更新', href: '#updates' },
];

export const hero = {
  eyebrow: '本地优先 · 你自己的云 · 可选 AI',
  titleLines: ['一张安静的纸，', '装得下你所有的想法。'],
  body: 'note 是卡片笔记，也是知识库。随手记、找得到、愿意回看，也写得了长文。数据先落在本机；要多设备同步，就放进你自己的 Cloudflare 免费账号。',
  primaryCta: '在线打开 note',
  secondaryCta: '下载桌面端',
  metaParts: ['macOS · Windows · Web', '无需注册'],
} as const;

export const stance = {
  lines: ['不是第二大脑。', '是一张你愿意每天回来的书桌。'],
  sub: '没有红点，没有签到，没有排行榜。打开，就是一页等你落笔的纸。',
  noteLabel: '作者手记',
  note: [
    '做 note，是因为想要一个不催我、也不替我拿主意的本子。',
    '打开就能写，断网也能找；回看由我决定，数据放在自己手里。功能可以少一点，但每天用它的时候，要顺手、安静、不打扰。',
  ],
  sign: '—— note 的作者',
} as const;

export const chapters: Chapter[] = [
  {
    id: 'chapter-capture',
    index: '01',
    verb: '记',
    title: '打开就是一张纸。',
    body: '不用先选分类，也不用等网络。打开就能写，⌘Enter 记下；桌面端按 ⌘⇧Space 从任何地方唤出小窗。离线照写，联网后同步在后台追。',
    proofs: ['不登录可写', '离线可用', '图片直接粘贴', '#标签 与轻标记'],
    visualKey: 'capture',
  },
  {
    id: 'chapter-find',
    index: '02',
    verb: '找',
    title: '想得起来，才算真的记下。',
    body: '中文一两个字也能搜到，支持拼音与首字母。#标签、has:、is:、after: 这些条件，像问自己一个问题那样找旧想法。',
    proofs: ['本机全文搜索', '多级标签树', '搜索记忆与补全'],
    visualKey: 'find',
  },
  {
    id: 'chapter-look',
    index: '03',
    verb: '看',
    title: '记过的东西，会回来找你。',
    body: '每日回顾、每周回顾、随机漫步、认知地图与统计，把散落的卡片连成一条回来的路。全部在本机计算，可一键关闭。',
    proofs: ['每日 5 张回顾', '循迹 / 随缘漫步', '本机认知地图'],
    visualKey: 'look',
  },
  {
    id: 'chapter-write',
    index: '04',
    verb: '写',
    title: '从一张卡片，写成一篇文章。',
    body: '知识库与 Markdown 文档，所见即所得和源码双模式。文档能引用卡片，卡片能提到文档，共用同一套搜索、同步与备份。',
    proofs: ['知识库与文档树', '卡片引用', '专注 / 打字机模式', '本机版本历史'],
    visualKey: 'write',
  },
];

export const chapterVisualMeta: Record<VisualKey, { alt: string; caption: string; tone: 'paper' | 'night' }> = {
  capture: {
    alt: 'note 首页：顶部输入台和今天写下的三张卡片',
    caption: '首页 · 输入台与今天的三张卡片',
    tone: 'paper',
  },
  find: {
    alt: 'note 搜索浮层：搜索“卡片”命中三条笔记并高亮关键词',
    caption: '搜索 · 三条命中，关键词高亮',
    tone: 'paper',
  },
  look: {
    alt: 'note 认知地图：墨色等高线地形上亮起读书、产品、投资、生活等认知高地',
    caption: '认知地图 · 13 张卡片长成 6 片高地',
    tone: 'night',
  },
  write: {
    alt: 'note 知识库文档页：左侧目录与《把想法写成一页纸》，正文里有卡片引用胶囊',
    caption: '知识库 · 左栏目录与卡片引用',
    tone: 'paper',
  },
};

export const thinkingBook = {
  id: 'thinking-tools',
  eyebrow: '别册 · 思维工具',
  titleLines: ['笔记本里，', '夹着一本别册。'],
  body: [
    '别册是 note 里的思维工具：收录《现代思维工具 100 讲》九大板块、九十九讲，另有一篇发刊词与一篇尾声。01 基本世界观是六块基石，02 到 09 的八个方法板块都踩在它上面。',
    '每个板块都把零散的讲次接成一张「板块脉络」：每一讲踩在哪些地基上、和别的板块怎么接，一眼看得见。读完一讲，还能带着它回看你写过的卡片；阅读进度只记在这台设备上。',
  ],
  proofs: ['01 地基 + 8 个方法板块', '每板块一张「板块脉络」', '读完回看自己的卡片'],
  cta: '翻开在线思维工具',
  tocLabel: '别册目录',
  tocMeta: '九大板块 · 99 讲',
  quote: '先有世界观，才能谈方法论。',
  quoteSource: '——《现代思维工具 100 讲》发刊词',
  sections: [
    {
      ordinal: '01',
      name: '基本世界观',
      count: 6,
      tag: '地基',
      blurb: '先看清世界的底层设定：叙事、重尾、能动、约束、可能与三个「自我」。',
    },
    { ordinal: '02', name: '成长战略', count: 15, blurb: '把力气用在对的地方：复利、自我决定、探索与利用、场域与共鸣。' },
    { ordinal: '03', name: '决策判断', count: 16, blurb: '在不确定中下注：概率、贝叶斯、非遍历性、凯利公式与 OODA 环。' },
    { ordinal: '04', name: '学习教育', count: 10, blurb: '学习如何发生、学什么、怎样高效地学：从认知负荷到知识迁移。' },
    { ordinal: '05', name: '赚钱逻辑', count: 10, blurb: '理解价值与杠杆：经济租、阿尔法、平台、机会窗口与商业模式。' },
    { ordinal: '06', name: '参与者', count: 14, blurb: '看懂社会博弈：地位、礼、激励相容、柠檬市场与公共契约。' },
    { ordinal: '07', name: '领导者', count: 10, blurb: '如何组织协作：叙事权、委托—代理、指挥官意图与制度设计。' },
    { ordinal: '08', name: '演化者', count: 8, blurb: '与复杂系统共舞：生成、反馈回路、邻近可能、路径创造与适应性循环。' },
    { ordinal: '09', name: '高观点', count: 10, blurb: '把镜头拉高：目标函数、二阶意愿、副产品、自我约束与立题。' },
  ] satisfies BookSection[],
} as const;

export const loopIndex: NavItem & { index: string; verb: string } = {
  label: '守',
  href: '#trust',
  index: '05',
  verb: '守',
};

export const trust = {
  index: '05',
  verb: '守',
  title: '你的数据，走你自己的路。',
  localLead: '先写进本机 SQLite / OPFS；要多设备，就部署到你自己的 Cloudflare 免费账号。',
  localBody: 'note 没有托管账号，没有一台替你保管笔记的服务器，也不要求你绑信用卡。',
  aiLead: 'AI 是可选件，不是发动机。',
  aiBody: '默认关闭；配置自己的模型后才工作，只发当前卡片附近的最少片段，结果只缓存本机，服务端零 AI。',
  facts: ['没有 note 托管账号', '没有 note 托管服务器', '不绑 R2', '不绑信用卡'],
  blocks: [
    { title: '带走', lines: ['JSON / ZIP / Markdown', 'flomo 备份导入'], note: '随时导出，不锁在服务器里。' },
    { title: 'AI 的边界', lines: ['默认关闭', '最少片段', '写入先确认', '服务端零 AI'], note: '' },
  ],
} as const;

export const audiences = {
  lead: '做笔记的工具已经很多，note 不打算把功能清单拉得更长。先把「记、找、看、写、守」这条回路做顺，其余的事宁可不做。',
  suitableTitle: '它适合',
  notForTitle: '它不打算',
  suitable: [
    '想把记录留在自己手里的人',
    '卡片和长文都想放一处的人',
    '愿意为自部署花几分钟换长期安心的人',
    '喜欢安静、不被打扰的回顾节奏的人',
  ],
  notFor: [
    '多人协作、评论与分享',
    '任务、日历与网页剪藏',
    '重度双链 / 白板',
    '移动端优先的原生 App',
    '一个「注册就能用」的托管账号',
  ],
} as const;

export const startPaths: StartPath[] = [
  {
    key: 'web',
    step: '01',
    title: '先在浏览器里写一张',
    tag: '零安装',
    body: '免安装；记录保存在当前浏览器。公开体验站不开放注册，想要自己的同步请走第三条。',
  },
  {
    key: 'desktop',
    step: '02',
    title: '装到桌面',
    tag: 'macOS / Windows',
    body: 'macOS（Apple Silicon）与 Windows x64；免费、无订阅；安装包尚未签名 / 公证，首次打开需按说明放行。',
  },
  {
    key: 'selfhost',
    step: '03',
    title: '放进自己的云',
    tag: '约 1 分钟',
    body: '约 1 分钟部署到自己的 Cloudflare 免费账号；Worker + D1，不需要 R2，不绑信用卡。',
  },
];

export const startTitle = '现在，给自己留一张空白的纸。';

export const startFootnote = '免费指没有订阅；同步运行在你自己的 Cloudflare 免费额度里。';

export const faqs: FaqItem[] = [
  {
    question: 'note 收费吗？',
    answer: '免费使用、无订阅；同步运行在你自己的 Cloudflare 免费额度里。',
  },
  {
    question: '必须注册或登录吗？',
    answer: '不用。Web 端记在当前浏览器，桌面端记在本机；只有多设备同步才需要自己的服务器和账号。',
  },
  {
    question: '在线体验会把我的笔记传走吗？',
    answer: '不会自动传。公开体验站不开放注册，记录保存在当前浏览器；想让多台设备同步，部署自己的服务器。',
  },
  {
    question: '支持哪些平台？',
    answer: 'Web、macOS（Apple Silicon）、Windows x64；暂时没有 iOS / Android 原生客户端，移动浏览器可使用基础响应式界面。',
  },
  {
    question: '为什么 macOS / Windows 会拦截安装包？',
    answer: '尚未做开发者签名与公证；首次打开按安装说明放行，并在下载区提供 SHA-256 校验文件。',
  },
  {
    question: 'AI 会自动上传我的笔记吗？',
    answer: '不会。AI 默认关闭，只有你配置模型并主动触发时才请求，只发送当前任务需要的最少片段，结果只缓存本机。',
  },
  {
    question: '怎么把数据带走？',
    answer: '可导出 JSON / ZIP（Markdown + 图片 + manifest），也能导入 flomo 备份。',
  },
];

export const footer = {
  tagline: '个人作品 · 本地优先的卡片笔记与知识库。',
  privacy: '这个页面不加载第三方脚本，不设 Cookie，也不收集你的阅读行为。',
  columns: [
    {
      title: '产品',
      items: [
        { label: '在线体验', href: links.webApp, external: true },
        { label: '下载桌面端', href: '#start', external: false },
        { label: '最近更新', href: '#updates', external: false },
      ],
    },
    {
      title: '开发者',
      items: [
        { label: 'GitHub', href: links.repo, external: true },
        { label: '部署文档', href: links.deployDocs, external: true },
        { label: '更新日志', href: links.changelog, external: true },
      ],
    },
    {
      title: '关于',
      items: [
        { label: '源码仓库', href: links.repo, external: true },
        { label: '问题反馈', href: links.issues, external: true },
        { label: '回到顶部', href: '#top', external: false },
      ],
    },
  ],
} as const;