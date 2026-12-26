/** 设置 › 智能 · 本机能力与「试一试」专属文案（并入 copy.ts；ADR-0055）
 *  只写用户能看懂的产品语言：不堆「256 维」技术参数，不把「不联网」重复多遍，也不硬编码假时间冒充真实笔记。 */
import { parseTags } from '@note/core';
export const SMART_COPY = {
  smartCapGroup: '本机能力',
  smartRelatedLabel: '想起另一条',
  smartRelatedDesc: '笔记底部的「想起另一条」按正文找出内容相近的旧笔记，共同标签与书名会优先参考。',
  smartWalkLabel: '沿途一问',
  smartWalkDesc: '随机漫步每一步下方的一句提示：从共享线索、写下的时间或笔记本身出发，换一句，换一个角度。',
  smartMapLabel: '认知地图与学习桥接',
  smartMapDesc: '地图的地形与高地命名、思维工具与学习 · 九讲的旧卡桥接，进入对应页面时在本机即时推演。',
  smartMapBadge: '本机推演',
  smartLocalFootnote: '以上能力在本机即时计算：参考共同标签、书名与词组相近程度，不下载模型、不联网，也不改写笔记或自动打标签。',

  smartDemoGroup: '本机试一试',
  smartDemoModeLabel: '试算来源',
  smartDemoModeSample: '示例',
  smartDemoModeCustom: '写一句',
  smartDemoModeMine: '我的笔记',
  smartDemoPickerLabel: '示例主题',
  smartDemoTargetLabel: '当作一条新笔记',
  smartDemoCustomLabel: '输入一句话，看它在本机示例笔记里想起谁',
  smartDemoCustomPlaceholder: '写下一句想法，例如：重读以前写下的笔记，常有新发现',
  smartDemoCustomEmpty: '写一句或粘贴一段想法，结果会即时出现在下面；只读试算，不会存成笔记。',
  smartDemoMineLabel: '我最近的一条笔记',
  smartDemoMineHint: '拿你最近写下的一条，在其余笔记里找相近内容；只在本机读，不改动也不上传。',
  smartDemoMineNeedMoreTitle: '再写几条，就能看到它们之间的联想了',
  smartDemoMineNeedMoreDesc: '「我的笔记」试算需要至少 2 条已写下的笔记；现在可以先用「示例」或「写一句」体验。',
  smartDemoResultLabel: '会想起',
  smartDemoResultEmpty: '这里没有足够相近的笔记。试试换个词，或换个说法再写一句。',
  smartDemoMineEmpty: '最近这条暂时没想起其它笔记：和其它笔记的词句或标签还不够相近。',
  smartDemoOffTitle: '「想起另一条」已关闭',
  smartDemoOffDesc: '笔记底部不再显示入口，也不再做联想计算。',
  smartDemoTurnOn: '重新开启',
  smartClueWordTitle: '两条笔记里都写到了这段文字',
  smartClueSharedLabel: '共同线索',
  smartClueTagTitlePrefix: '共同标签 #',
  smartSimilarityLabelPrefix: '相近',
  smartDemoFootnote: '试算只在当前页面内存里运行，不会写入或改动你的任何笔记。',
} as const;

/** 本地智能示例：只用于设置页「示例」模式，走与真实笔记相同的本机向量与排序 */
export const SMART_DEMO_CARDS = [
  { id: 'demo-reading', content: '读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。', when: '3 天前', createdAt: 5 },
  { id: 'demo-product', content: '想法：本地优先意味着点发送就落库，不等网络。', when: '5 天前', createdAt: 4 },
  { id: 'demo-life-east', content: '东湖绿道骑了一圈，傍晚的风比早上更舒服。', when: '上周', createdAt: 3 },
  { id: 'demo-life-weekend', content: '周末去东湖骑车，风很好，顺手记了一条。', when: '上月', createdAt: 2 },
  { id: 'demo-thought', content: '重读旧笔记时，才发现很多想法早就写过。', when: '上月', createdAt: 1 },
] as const;

export const SMART_DEMO_SAMPLES = [
  { id: 'reading', label: '读书', text: '愿意回头重读旧笔记，才算真正读懂一本书。' },
  { id: 'product', label: '产品', text: '本地优先意味着点发送就先落库，不等网络。' },
  { id: 'life', label: '生活', text: '周末去东湖绿道骑车，傍晚的风很舒服。' },
] as const;

export type SmartDemoSampleId = (typeof SMART_DEMO_SAMPLES)[number]['id'];

function clampPercent(percent: number): number {
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return Math.min(100, Math.round(percent));
}

/** 相似度展示：直接接收 relatedPercent 校准后的 0–100 刻度，如「相近 43%」 */
export function smartSimilarityLabel(percent: number): string {
  return `${SMART_COPY.smartSimilarityLabelPrefix} ${clampPercent(percent)}%`;
}

/** 相似度进度条宽度（0–100 刻度）：极小正值保留 6% 可见宽度，0 为空 */
export function smartSimilarityWidth(percent: number): number {
  const pct = clampPercent(percent);
  return pct > 0 ? Math.max(6, pct) : 0;
}

/** 「我的笔记」候选池规模提示 */
export function smartMineMeta(when: string, poolSize: number): string {
  return `${when} · 在其余 ${poolSize} 条笔记里找`;
}

/** 读屏播报：试算得到的结果条数 */
export function smartHitCountLabel(count: number): string {
  return `找到 ${Math.max(0, count)} 条相近笔记`;
}

/** 去掉 #标签 与多余空白后的正文摘要（共同标签单独以标签胶囊展示，不在正文里重复刷屏） */
export function smartBodyExcerpt(content: string, maxChars = 96): string {
  const tags = parseTags(content);
  let body = content;
  for (let i = tags.length - 1; i >= 0; i -= 1) {
    const t = tags[i]!;
    body = `${body.slice(0, t.start)} ${body.slice(t.end)}`;
  }
  const clean = body.replace(/\s+/g, ' ').trim();
  const chars = Array.from(clean);
  return chars.length > maxChars ? `${chars.slice(0, maxChars).join('')}…` : clean;
}
