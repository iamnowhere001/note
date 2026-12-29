/**
 * 偏差账本（治理方案 G3）的纯函数：本地 `.metrics/deviations.json` 的读写口径。
 * close-card 在 --force 收尾（未勾验收 / 缺 L 产物）时自动记账；
 * 清零用 `pnpm close-card --clear-deviation <卡ID> --note "<处理说明>"`；
 * 未清零条目 ≥ 2（连续 2 卡未勾）时，下一张卡的 close-card 拒绝收尾（先清零或转成已知缺口卡）。
 */

export const LEDGER_VERSION = 1;
export const BLOCK_THRESHOLD = 2;

export function emptyLedger() {
  return { version: LEDGER_VERSION, items: [] };
}

/** 容忍缺失 / 坏数据：只保留带 card 字段的条目 */
export function normalizeLedger(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return emptyLedger();
  const items = raw.items
    .filter((it) => it && typeof it === 'object' && typeof it.card === 'string')
    .map((it) => ({
      card: it.card,
      date: typeof it.date === 'string' ? it.date : '',
      kind: typeof it.kind === 'string' ? it.kind : 'unchecked',
      items: Array.isArray(it.items) ? it.items.map(String) : [],
      cleared: Boolean(it.cleared),
      clearedAt: typeof it.clearedAt === 'string' ? it.clearedAt : '',
      clearNote: typeof it.clearNote === 'string' ? it.clearNote : '',
    }));
  return { version: LEDGER_VERSION, items };
}

/** 记一笔偏差（同一张卡 + 同一 kind 幂等） */
export function addDeviation(ledger, { card, date, kind = 'unchecked', items = [] }) {
  const next = normalizeLedger(ledger);
  if (next.items.some((it) => it.card === card && it.kind === kind)) return { ledger: next, added: false };
  const entry = { card, date, kind, items: items.map(String), cleared: false, clearedAt: '', clearNote: '' };
  return { ledger: { version: LEDGER_VERSION, items: [...next.items, entry] }, added: true };
}

/** 清零某张卡的全部未清零偏差（需带处理说明；已清零的不重复改） */
export function clearDeviation(ledger, card, { note, date }) {
  const next = normalizeLedger(ledger);
  let changed = false;
  const items = next.items.map((it) => {
    if (it.card !== card || it.cleared) return it;
    changed = true;
    return { ...it, cleared: true, clearedAt: date, clearNote: String(note ?? '').trim() };
  });
  return { ledger: { version: LEDGER_VERSION, items }, changed };
}

export function pendingDeviations(ledger) {
  return normalizeLedger(ledger).items.filter((it) => !it.cleared);
}

/** 收尾前门：未清零偏差 ≥ BLOCK_THRESHOLD 时返回 blocked 与待清零清单 */
export function evaluateDeviationBlock(ledger) {
  const pending = pendingDeviations(ledger);
  return { blocked: pending.length >= BLOCK_THRESHOLD, pending };
}