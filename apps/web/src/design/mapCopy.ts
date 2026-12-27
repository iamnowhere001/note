/** 认知地图专属文案与模板（M43-01 / ADR-0028；并入 COPY，避免 copy.ts 触达 600 行红线）。 */
export const MAP_COPY = {
  navCognitiveMap: '认知地图',
  mapWindowLabel: '时间窗',
  mapWindowAll: '全部',
  mapWindowD90: '近 90 天',
  mapWindowYear: '今年',
  mapStageKicker: '你的认知地形',
  mapStageLabel: '认知地形图',
  mapBadgeLocal: '本机推演',
  mapBadgeAi: 'AI 解读',
  mapLegendNode: '金点 · 一片高地',
  mapLegendLine: '细线 · 高地牵引',
  mapLegendContour: '等高线 · 笔记密度',
  mapCanvasHint: '拖动平移 · 滚轮缩放 · 点金点看这一片',
  mapCanvasHintCoarse: '单指拖动 · 双指缩放 · 点金点看这一片',
  mapZoomIn: '放大',
  mapZoomOut: '缩小',
  mapZoomReset: '看清全图',
  mapZoomControls: '地图缩放',
  mapExport: '保存地形图',
  mapExportTitle: '我的认知地图',
  mapExportFooter: '由 note 在本机生成 · 不联网、不上传',
  mapEmptyTitle: '地形还没有隆起',
  mapEmptyDesc: '写下第一条笔记，这里会慢慢长出一片高地。',
  mapEmptyAction: '去写一条',
  mapPanelReadingTitle: '地形解读',
  mapPanelOverview: '地形总览',
  mapStatNotes: '已汇入',
  mapStatNotesUnit: '条笔记',
  mapStatRegions: '认知高地',
  mapStatRegionsUnit: '片',
  mapStatEdges: '高地牵引',
  mapStatEdgesUnit: '条',
  mapStatOldest: '最早落笔',
  mapStatOldestUnit: '天前',
  mapStatOldestToday: '今天',
  mapHighlightsTitle: '地形之最',
  mapHighlightLargest: '最大高地',
  mapHighlightOldest: '最早落笔',
  mapHighlightRecent: '最近隆起',
  mapHighlightStrongest: '牵引最紧',
  mapRegionListTitle: '高地一览',
  mapRegionListLabel: '认知高地列表',
  mapRegionOpenDetail: '查看高地详情',
  mapPeerSwitch: '切换查看',
  mapBackOverview: '全部高地',
  mapRegionTagKicker: '标签高地',
  mapRegionClusterKicker: '内容高地',
  mapRegionResidualKicker: '零星随记',
  mapRegionCluesTitle: '线索词',
  mapRegionPeersTitle: '相连的高地',
  mapRegionSamplesTitle: '代表笔记',
  mapRegionSamplesNote: '按与这片高地中心的相近程度挑出三条。',
  mapWalkFromRegion: '从这里开始漫步',
  mapOpenTag: '看这个标签',
  mapRegionFallow: '荒高地',
  mapRegionFallowHint: '近 30 天没有新笔记',
  mapFallowNote: '这片高地近 30 天没有新笔记，是一块安静的荒高地——适合重新翻开，或从这里走一程。',
  mapScopeReview: '把这片当今天的回顾范围',
  mapScopeReviewDone: '已是今天的回顾范围',
  mapNoteOpen: '在时间线查看这条笔记',
  mapFootnote: '开启 AI 增强后，可点「用 AI 解读」，让 AI 为高地命名并写下更贴合你的地形解读。',
  mapEdgePrefix: '牵引',
  mapNoPeer: '暂时独立成岛',
  mapDetailLabel: '高地详情',
  mapWalkEntry: '去漫步',
} as const;

/** 页面副题：N 条笔记，正在长成 K 片认知高地 */
export function mapSubtitle(total: number, regionCount: number): string {
  if (total <= 0) return '每一条笔记，都在塑造你的认知地形';
  return `${total} 条笔记，正在长成 ${regionCount} 片认知高地 · 每一条笔记，都在塑造你的认知地形`;
}

/** 节点标签最多展示的字素上限（超出加省略号；完整名称留给 aria-label 与详情标题） */
export function shortMapName(name: string, max = 10): string {
  const chars = [...name];
  if (chars.length <= max) return name;
  return `${chars.slice(0, Math.max(1, max - 1)).join('')}…`;
}

/** 地图节点读屏名 */
export function mapNodeAria(name: string, count: number, selected: boolean): string {
  return `${name}，${count} 条笔记${selected ? '，已选中' : ''}`;
}

/** 地形解读里最强牵引不涉及最大高地时的说法 */
export function mapReadingEdgePair(a: string, b: string, percent: number): string {
  return `牵引最明显的是「${a}」和「${b}」（${percent}%）。`;
}

/** 总览「地形之最」：牵引最紧的一对高地 */
export function mapEdgePairName(a: string, b: string): string {
  return `${a} ↔ ${b}`;
}

export function mapEdgePairMeta(percent: number): string {
  return `牵引 ${percent}%`;
}

/** 高地一览行：近 30 天新增小签 */
export function mapRegionRiseLabel(recent: number): string {
  return `近 30 天 +${recent}`;
}

/** 地形导出副题与日期行 */
export function mapExportSubtitle(total: number, regionCount: number): string {
  return `${total} 条笔记 · ${regionCount} 片认知高地`;
}

export function mapExportDate(now: number): string {
  const d = new Date(now);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `生成于 ${d.getFullYear()}-${mm}-${dd}`;
}

/** 高地行：N 条 · 占 X% */
export function mapRegionLine(count: number, sharePercent: number): string {
  return `${count} 条 · 占 ${sharePercent}%`;
}

/** 高地事实胶囊：条数 / 占比 / 最早 / 近 30 天 */
export function mapRegionFacts(count: number, sharePercent: number, ageDays: number, recent: number): string {
  const oldest = ageDays <= 0 ? '最早一条是今天写的' : `最早一条写于 ${ageDays} 天前`;
  const tail = recent > 0 ? ` · 近 30 天 +${recent}` : '';
  return `${count} 条笔记 · 占 ${sharePercent}% · ${oldest}${tail}`;
}

/** 节点选中时的条数小签 */
export function mapNodeCount(count: number): string {
  return `${count} 条`;
}

/** 牵引强度：与设置页「相似 N%」同一把 0–100 的尺，不叫概率 */
export function mapEdgeLabel(percent: number): string {
  return `牵引 ${percent}%`;
}

/** 代表笔记日期简写：同年只写月日 */
export function mapNoteDate(ts: number, now: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() === new Date(now).getFullYear() ? `${mm}-${dd}` : `${d.getFullYear()}-${mm}-${dd}`;
}

/* ---------- 本机推演的地形解读（后续可由大模型写回缓存替换） ---------- */

export function mapReadingSingle(name: string, count: number, recent: number): string {
  const tail = recent > 0 ? `其中 ${recent} 条写在最近 30 天，还在往上长。` : '继续写，它会慢慢连出新的起伏。';
  return `你的 ${count} 条笔记目前聚成一片高地「${name}」。${tail}`;
}

export function mapReadingLead(total: number, regionCount: number, name: string, count: number, sharePercent: number): string {
  return `你的 ${total} 条笔记汇成了 ${regionCount} 片高地，最大的一片是「${name}」，有 ${count} 条，占 ${sharePercent}%。`;
}

export function mapReadingEdge(peerName: string, percent: number): string {
  return `高地之间牵引最明显的是它和「${peerName}」（${percent}%）。`;
}

export function mapReadingSolo(): string {
  return '各片高地之间还没有明显的牵引，继续写，它们会慢慢连起来。';
}

export function mapReadingRecent(name: string, recent: number): string {
  return `最近 30 天，「${name}」又新添了 ${recent} 条，正在隆起。`;
}

export function mapRegionTagIntro(tagName: string, count: number, ageDays: number, recent: number): string {
  const t = ageDays <= 0 ? '今天刚起了第一笔' : `最早一条写于 ${ageDays} 天前`;
  const r = recent > 0 ? `，最近 30 天又添了 ${recent} 条` : '';
  return `以 #${tagName} 为线索，这里聚起了 ${count} 条笔记，${t}${r}。`;
}

export function mapRegionClusterIntro(count: number, ageDays: number, recent: number): string {
  const t = ageDays <= 0 ? '今天刚写下第一条' : `最早一条写于 ${ageDays} 天前`;
  const r = recent > 0 ? `，最近 30 天又添了 ${recent} 条` : '';
  return `这些没有打标签的笔记，因为写着相近的事聚成一片，共 ${count} 条，${t}${r}。`;
}

export function mapRegionResidualIntro(count: number): string {
  return `这里收着 ${count} 条还看不出明确主题的笔记，写着写着，也许会连成新的高地。`;
}

export function mapRegionPeerSentence(peerName: string, percent: number): string {
  return `它和「${peerName}」之间的牵引最明显（${percent}%）。`;
}

export function mapRegionSoloSentence(): string {
  return '它暂时独立成岛，和其他高地之间还没有明显的牵引。';
}

export function mapPeerClueText(sharedTags: readonly string[], clues: readonly string[]): string {
  const parts: string[] = [];
  if (sharedTags.length > 0) parts.push(`共写 #${sharedTags.join(' #')}`);
  if (clues.length > 0) parts.push(`都写到「${clues.join('」「')}」`);
  return parts.join(' · ') || '内容相近';
}

export function mapPeerAria(peerName: string, percent: number, clue: string): string {
  return `切换到「${peerName}」，${mapEdgeLabel(percent)}，${clue}`;
}

export function mapWalkFromRegionAria(regionName: string): string {
  return `从「${regionName}」这片高地开始循迹漫步`;
}

/** 大模型请求模板（仅供 mapInsight.ts 的 buildMapPrompt 使用；本版本不发送任何请求） */
export const MAP_AI_PROMPT = {
  system:
    '你是一位克制、敏锐的认知教练。根据用户的笔记认知地图（高地 id、现有名称、笔记数、线索词、相连关系与少量代表笔记摘录），为每片高地拟一个不超过 8 个字、更贴近用户自己的名字，写一段 80 字以内的中文地形解读，并另给 2 条「可以接着写」的短建议（每条不超过 30 个字，具体、可执行，指向接下来可以继续写的方向，不重复解读里的话；信息不足时可省去 next 或给空数组）。只依据给出的信息，不编造事实，不评判，不说“作为 AI”。只输出 JSON：{"names":{"高地 id":"名字"},"reading":"解读","next":["接着写一","接着写二"]}。',
  regionsLabel: '高地',
  edgesLabel: '牵引',
  samplesLabel: '代表笔记',
  countSuffix: '条',
  clueLabel: '线索',
  snippetMax: 80,
} as const;
/** 地图解读 2.0「可以接着写」：块标题与复制反馈（M104-10） */
export const MAP_NEXT_COPY = {
  title: '可以接着写',
  copy: '复制',
  copied: '已复制',
  itemTitle: '复制这一条',
  hint: '点一下复制，贴到今天的卡片里接着写。',
} as const;

/** 设为回顾范围后的就地确认（R7 收尾） */
export function mapScopeNote(tagName: string): string {
  return `今天回顾只从 #${tagName} 里挑，可在设置 › 回顾里改回。`;
}

/** 地图解读首次发送预览与失败重试（M131-01） */
export const MAP_AI_NOTICE_COPY = {
  groupLabel: '发送前确认',
  send: '发送并解读',
  cancel: '取消',
  retry: '再试一次',
} as const;

export function mapAiPreviewTitle(providerLabel: string, model: string): string {
  return `会发送给 ${providerLabel}（${model}）· 地形解读：`;
}

export function mapAiPreviewBody(summary: { regions: number; samples: number; chars: number }): string {
  const samples = summary.samples > 0 ? `${summary.samples} 段代表摘录` : '不含摘录';
  return `高地 ${summary.regions} 片的名称与线索、${samples}（约 ${summary.chars} 字）与高地之间的连线`;
}
