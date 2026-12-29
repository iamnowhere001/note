import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDeviation,
  clearDeviation,
  emptyLedger,
  evaluateDeviationBlock,
  normalizeLedger,
  pendingDeviations,
} from './deviation-ledger-lib.mjs';

test('normalizeLedger 容忍空值 / 坏数据，返回合法账本', () => {
  assert.deepEqual(normalizeLedger(null), emptyLedger());
  assert.deepEqual(normalizeLedger({ items: 'x' }), emptyLedger());
  assert.deepEqual(normalizeLedger({ version: 1, items: [{ card: 'M1-01', kind: 'unchecked' }, null, { foo: 1 }] }).items.length, 1);
});

test('addDeviation 记账并按 卡号+类型 去重', () => {
  const first = addDeviation(emptyLedger(), { card: 'M155-01', date: '2026-12-28', items: ['一条未勾'] });
  assert.equal(first.added, true);
  assert.equal(first.ledger.items.length, 1);
  assert.equal(first.ledger.items[0].cleared, false);
  const again = addDeviation(first.ledger, { card: 'M155-01', date: '2026-12-29', items: ['再来一次'] });
  assert.equal(again.added, false);
  assert.equal(again.ledger.items.length, 1);
});

test('clearDeviation 清零需带说明，重复清零幂等', () => {
  const { ledger } = addDeviation(emptyLedger(), { card: 'M155-01', date: '2026-12-28', items: ['一条未勾'] });
  const cleared = clearDeviation(ledger, 'M155-01', { note: '已转 M160-01 已知缺口卡', date: '2026-12-29' });
  assert.equal(cleared.changed, true);
  assert.equal(pendingDeviations(cleared.ledger).length, 0);
  assert.equal(cleared.ledger.items[0].clearNote, '已转 M160-01 已知缺口卡');
  assert.equal(clearDeviation(cleared.ledger, 'M155-01', { note: '重复', date: '2026-12-30' }).changed, false);
});

test('未清零偏差 ≥ 2 时阻塞下一张卡收尾，清零一项后放行', () => {
  let ledger = emptyLedger();
  ledger = addDeviation(ledger, { card: 'M1-01', date: '2026-12-27', items: ['a'] }).ledger;
  assert.equal(evaluateDeviationBlock(ledger).blocked, false);
  ledger = addDeviation(ledger, { card: 'M1-02', date: '2026-12-28', items: ['b'] }).ledger;
  const blocked = evaluateDeviationBlock(ledger);
  assert.equal(blocked.blocked, true);
  assert.deepEqual(blocked.pending.map((p) => p.card), ['M1-01', 'M1-02']);
  ledger = clearDeviation(ledger, 'M1-01', { note: '补齐', date: '2026-12-29' }).ledger;
  assert.equal(evaluateDeviationBlock(ledger).blocked, false);
});