/**
 * 更新日志摘要（面向用户）：内容提炼自仓库根 CHANGELOG.md，每个已发布版本给出一句主题与少量亮点；
 * 未收录的新版本自动回退为从 CHANGELOG.md 解析出的精简条目（summarizeDetail），不需要额外维护。
 */
import type { ChangelogRelease } from './changelog.ts';

export interface DigestItem {
  title: string;
  text: string;
}

export interface DigestGroup {
  title: string;
  items: DigestItem[];
}

export interface ReleaseDigest {
  tagline: string;
  groups: DigestGroup[];
}

export const CHANGELOG_DIGESTS: Record<string, ReleaseDigest> = {
  '0.1.5': {
    tagline: '大模型批注与相关笔记对读上线，认知地图更可探索，导入导出与同步更可靠。',
    groups: [
      {
        title: '新增',
        items: [
          { title: '大模型批注', text: '在笔记、回顾与周记里按需请它批注，仅本机缓存，不发送整库内容。' },
          { title: '相关笔记对读', text: '双栏弹窗并排读两条笔记，可对读批注、查看相关度与共同标签。' },
          { title: '认知地图', text: '命名更干净、高地上限 12，支持触屏缩放平移与保存独立地形图。' },
          { title: '回顾批注', text: '每日与每周回顾的重读笔记可按需展开批注，周记新增看见与一问。' },
          { title: '导入导出升级', text: '导入前预览与校验，支持覆盖或合并、恢复图片与逐条选择 flomo。' },
          { title: '平台与隐私', text: '设置区分网页版与桌面客户端；网络图片和更新可按需关闭。' },
          { title: '同步与附件', text: '同步改为单次往返并统一出站批次，附件缺失时自动补传后重推。' },
          { title: '笔记去重', text: '设置内扫描重复笔记，每组保留一条并合并附件，可随时撤销。' },
          { title: '写作与顶栏', text: '输入台可粘贴拖入图片，顶栏页题、排序菜单与吸顶更顺手。' },
        ],
      },
      {
        title: '修复',
        items: [
          { title: '可选大模型稳定性', text: '兼容推理模型与兼容响应，空回复与截断错误提示更明确。' },
        ],
      },
    ],
  },
  '0.1.4': {
    tagline: '回收站彻底删除、认知地图、学习九讲与更顺手的设置体验，一起到来。',
    groups: [
      {
        title: '新增',
        items: [
          { title: '回收站彻底删除', text: '清空回收站与单条笔记彻底删除上线，显示删除时间并按 30 天保留期自动清理。' },
          { title: '认知地图', text: '把笔记画成等高线高地，沿着标签与内容线索看见自己的思考地形。' },
          { title: '学习 · 九讲', text: '内置三卷九讲讲义、学习体检与笔记桥接，边读边把关键词写成笔记。' },
          { title: '随机漫步升级', text: '循迹与随缘双步法，每一步说明两条笔记为何相近，并附沿途一问。' },
          { title: '每周回顾 · 一页周记', text: '周签、四格数字、七日节律与重读三条合成一页周记，可跨周选周回看。' },
          { title: '标签与侧栏', text: '置顶标签独立成块并可折叠；标签排序弹窗支持拖拽、移动与恢复默认。' },
          { title: '账号与同步', text: 'Passkey 免密登录、一次性配对链接、单页初始化与更省资源的同步协议。' },
          { title: '设置与桌面端', text: '同步设置页更清晰；更新提示改为顶栏按钮与弹层，可后台下载并查看进度。' },
        ],
      },
    ],
  },
  '0.1.3': {
    tagline: '本地智能独立成区，标签与侧栏交互更顺手，阅读质感再进一阶。',
    groups: [
      {
        title: '新增',
        items: [
          { title: '设置 · 本地智能', text: '左栏独立分类：概览卡、能力开关与「试一试」示例一屏看清，关闭即停算。' },
          { title: '字体与字号', text: '新增仿宋、圆体、黑体、文楷四种字体；正文默认 14px，字号范围 13–18px。' },
          { title: '标签内联与整条笔记双击', text: '标签页输入台的当前标签写进正文首行，可直接编辑删除；笔记任意位置双击即可编辑。' },
          { title: '「全部笔记」与分类筛选', text: '侧栏「全部笔记」整行可点展开 / 收起，新增「无标签 / 有图片 / 有链接」分类筛选。' },
          { title: '多选与标签页菜单', text: '多选支持顶部计数、批量加标签、复制与删除；标签页菜单可排序、切换来源、导出与删除。' },
          { title: '「日帖」手账版式', text: '日历撕页日签、顶栏日期报头、纸片卡与纸面渐变、输入台金签与金色眉标。' },
          { title: '回顾与统计', text: '每周回顾可前后翻周与选周回看；统计新增连续记录、单日峰值、记录节律与字数分布。' },
          { title: '数据设置拆分为两页', text: '导入导出与缓存分开管理，新增存储占用概览、持久存储保护与图片缓存清理。' },
          { title: '桌面端更新提示改版', text: '顶栏按钮加弹层，支持后台下载、进度、速度与剩余时间，更新内容直接可读。' },
        ],
      },
      {
        title: '修复',
        items: [
          { title: '多行标签着色', text: '换行后行首的 #标签 不再漏着色。' },
          { title: '原图预览重做', text: '支持多图切换、缩放、旋转与手势操作；修复深色主题背景发白和多选时误开预览。' },
        ],
      },
    ],
  },
  '0.1.2': {
    tagline: '编辑器补齐 flomo 体验，每日回顾升级为一次一条，设置与标签全面打磨。',
    groups: [
      {
        title: '新增',
        items: [
          { title: '编辑器体验', text: '标签实时着色、--- 分割线；笔记编辑态工具栏与输入台一致，支持标签 / @ 补全与图片增删。' },
          { title: '每日回顾舞台', text: '一次只回顾一条：进度点、上一条 / 下一条、方向键与触屏滑动，看完有汇总。' },
          { title: '标签栏升级', text: '标签搜索、自定义排序、键盘导航，以及标签页操作菜单（置顶、编辑、排序、来源、多选、导出、删除）。' },
          { title: '设置板块梳理', text: '快捷键按平台显示，通知权限回窗刷新，导入导出补充忙碌态与失败重试。' },
          { title: '热力日期筛选', text: '点按侧栏任意热力格查看当天笔记，方向键可逐日移动，顶栏显示日期面包屑。' },
          { title: '一键部署到 Cloudflare', text: '用 Cloudflare 令牌即可创建 D1 + Worker，不绑信用卡、不填必填机密。' },
        ],
      },
      {
        title: '变更',
        items: [
          { title: '桌面端更流畅', text: '统计、标签树按需缓存复用，移除滚动路径上的模糊效果，长时间使用不再卡顿。' },
          { title: '输入台细节', text: '标签页顶部标签可就地编辑；全局默认字号调整为 14px。' },
        ],
      },
    ],
  },
  '0.1.1': {
    tagline: '桌面端支持应用内更新，富文本与 @ 提及上线，记录与复查体验更完整。',
    groups: [
      {
        title: '新增',
        items: [
          { title: '应用内更新', text: 'macOS 启动时检查更新，应用内下载并重启即更新，更新包带签名校验。' },
          { title: '富文本与 @ 提及', text: '加粗、下划线、删除线、列表与格式面板；输入 @ 插入笔记提及，点击即可跳转。' },
          { title: '顶部输入台吸顶', text: '时间线向下滚动时输入台固定在顶部，随时可以记一笔。' },
          { title: '记录与复查精修', text: '仅本机纯文本复制、定位高亮、新安装默认浅色，触屏目标统一到 44px。' },
          { title: '一条命令发版', text: '版本号、质量检查、打包与发布串成一条流程，质量检查改为并行。' },
        ],
      },
      {
        title: '变更',
        items: [
          { title: '性能提升', text: '万条笔记冷启动由约 5.5 秒降到 0.9 秒，时间线渐进渲染，滚动稳定 60fps。' },
        ],
      },
    ],
  },
  '0.1.0': {
    tagline: '首个公开版本：本地优先的笔记，同步、回顾与 macOS 桌面端一应俱全。',
    groups: [
      {
        title: '新增',
        items: [
          { title: '本地优先的笔记', text: '点发送即写入本地库，离线可用；暖金纸感浅 / 深双主题，时间线、编辑、置顶、图片与回收站齐备。' },
          { title: '多级标签', text: '可展开的层级标签树，支持重命名、合并、移动、图标、置顶与批量改写。' },
          { title: '搜索与主题', text: '全文搜索、标签与日期筛选、拼音首字母匹配，还能把一次搜索存成侧栏「主题」。' },
          { title: '回顾体系', text: '每日回顾、每周回顾、随机漫步、那年今日、时间胶囊与本机笔记联想。' },
          { title: '同步与账号', text: '自部署 Cloudflare 服务器、多设备同步、附件与每周逻辑备份；支持 Passkey 免密登录与个人 API Token。' },
          { title: 'macOS 桌面端', text: '原生中文菜单栏、菜单栏快捷记录（⌘⇧Space）、快捷小窗与本地 SQLite 存储。' },
          { title: '数据导入导出', text: '导入 flomo HTML / ZIP（含图片），导出 Markdown / ZIP，支持按标签导出与冲突处理台。' },
          { title: '更多细节', text: '语音便签、移动端 PWA、本地 30 条版本历史、设置弹窗与字体字号调节。' },
        ],
      },
      {
        title: '变更',
        items: [
          { title: '「纸 · 墨 · 金」视觉系统', text: '暖金琥珀色板、纸面层次、衬线标题与线性图标，主按钮收敛为墨色、金色只作点睛。' },
        ],
      },
    ],
  },
};

/** 统计一个版本在 CHANGELOG.md 里记录了多少条条目 */
export function countChangelogEntries(release: ChangelogRelease): number {
  return release.groups.reduce((n, group) => n + group.items.length, 0);
}

/** 取版本的展示摘要：已收录版本用人工提炼，新版本自动从 CHANGELOG.md 精简条目回退 */
export function digestRelease(release: ChangelogRelease): ReleaseDigest {
  const curated = CHANGELOG_DIGESTS[release.version];
  if (curated) return curated;
  return {
    tagline: release.groups.length > 0 ? `${release.groups[0]?.items[0]?.title ?? ''}` : '',
    groups: release.groups.map((group) => ({
      title: group.title,
      items: group.items.map((item) => ({ title: item.title, text: item.summary })),
    })),
  };
}
