/** 设置 › 智能 · AI 可见性文案（M175-01）：顶部状态卡三态、一次性试用引导、花费估算与月提醒。 */
export const AI_VISIBILITY_COPY = {
  statusCardLabel: 'AI 增强状态',
  statusTitle: 'AI 增强',
  stateUnconfigured: '未配置',
  stateOff: '已配置 · 未开启',
  stateOn: '已就绪',
  descUnconfigured: '配好服务商与 API Key，就能在卡片菜单批注、在回顾里问一句。默认关闭，密钥只存这台设备。',
  descOff: '配置已经填好，打开「启用 AI 增强」的开关就能用了。',
  actionConfigure: '去配置',
  actionEnable: '去开启',
  guideDismiss: '知道了',
  guideTitle: '试一次',
  guideDesc: '在卡片菜单点「批注」，或在每日 / 每周回顾里点「问一句」。',
  budgetTitle: '花费估算与月提醒',
  budgetDesc: '按你填的单价估算本月花费，不内置价格表、不联网；到了提醒线只在这里提示，不打断使用。',
  priceLabel: '单价（元 / 百万 tokens）',
  pricePlaceholder: '留空不估算',
  alertLabel: '月提醒线（次）',
  alertPlaceholder: '留空不提醒',
  usageZero: '本月还没有用量',
  usageTokensUnit: 'tokens',
  usageApproxPrefix: '约 ',
  costEstimatePrefix: '本月估算 ',
  costUnderMin: '不到 ¥0.01',
  tokensMissingNote: 'tokens 未提供',
  budgetNoPrice: '填一个单价，就能估算本月大概花了多少',
  budgetNoTokens: '本月还没有返回 tokens 的用量，算不出金额',
  budgetAlertBelow: (runs: number, threshold: number) => `本月已用 ${runs} 次 · 月提醒线 ${threshold} 次`,
} as const;

function groupedInt(value: number): string {
  const n = Math.max(0, Math.floor(value));
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 本月用量一句话：`本月 3 次 · 约 1,200 tokens`；没有 tokens 时只写次数，0 次写「本月还没有用量」 */
export function aiMonthUsageText(runs: number, tokens: number): string {
  if (runs <= 0) return AI_VISIBILITY_COPY.usageZero;
  if (tokens > 0)
    return `本月 ${groupedInt(runs)} 次 · ${AI_VISIBILITY_COPY.usageApproxPrefix}${groupedInt(tokens)} ${AI_VISIBILITY_COPY.usageTokensUnit}`;
  return `本月 ${groupedInt(runs)} 次`;
}

/** 估算金额：小于 1 分写「不到 ¥0.01」；1 元以下保留两位；100 元以上取整，避免制造精确感 */
export function aiCostText(costYuan: number | null): string | null {
  if (costYuan === null || !Number.isFinite(costYuan) || costYuan <= 0) return null;
  if (costYuan < 0.01) return AI_VISIBILITY_COPY.costUnderMin;
  if (costYuan < 100) return `¥${costYuan.toFixed(2)}`;
  return `¥${groupedInt(Math.round(costYuan))}`;
}

/** 月用量软提醒一句：只在达到 / 超过自设提醒线时出现 */
export function aiAlertText(runs: number, threshold: number): string {
  return `本月已用 ${groupedInt(runs)} 次，到了你设的提醒线（${groupedInt(threshold)} 次）`;
}
