import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyCardType, hasCostLine, parseCostLine, summarizeCost } from './cost-ledger-lib.mjs';

test('parseCostLine 解析合法成本行，占位符或缺项返回 null', () => {
  assert.deepEqual(parseCostLine('档位：M\n成本自报：轮次 4 / 返工 1 / 模型 强\n'), {
    turns: 4,
    rework: 1,
    model: '强',
  });
  assert.deepEqual(parseCostLine('成本自报: 轮次 2／返工 0／模型 便宜'), { turns: 2, rework: 0, model: '便宜' });
  assert.equal(parseCostLine('成本自报：轮次 <总轮次> / 返工 <返工轮次> / 模型 <强 / 中 / 便宜>'), null);
  assert.equal(parseCostLine('成本自报：轮次 3 / 模型 中'), null);
  assert.equal(hasCostLine('无'), false);
});

test('classifyCardType 按标题关键词归类，未知归其他', () => {
  assert.equal(classifyCardType('UI 体验机检骨架'), 'UI/样式');
  assert.equal(classifyCardType('任务卡成本自报台账'), '工程流程/脚本');
  assert.equal(classifyCardType('大模型批注优化'), 'AI/回顾');
  assert.equal(classifyCardType('同步冲突修复'), '数据/同步');
  assert.equal(classifyCardType('README 改版'), '文档/内容');
  assert.equal(classifyCardType('杂项'), '其他');
});

test('summarizeCost 只算有成本行的卡，按总轮次取最贵 3 类', () => {
  const rows = [
    { id: 'M1-01', title: 'UI 一', cost: { turns: 5, rework: 2, model: '强' } },
    { id: 'M1-02', title: 'UI 二', cost: { turns: 4, rework: 0, model: '中' } },
    { id: 'M1-03', title: '脚本一', cost: { turns: 6, rework: 1, model: '强' } },
    { id: 'M1-04', title: '文档一', cost: { turns: 3, rework: 0, model: '便宜' } },
    { id: 'M1-05', title: 'AI 一', cost: { turns: 2, rework: 0, model: '中' } },
    { id: 'M1-06', title: '无成本行' },
  ];
  const s = summarizeCost(rows);
  assert.equal(s.recorded, 5);
  assert.equal(s.missing, 1);
  assert.equal(s.avgTurns, 4);
  assert.equal(s.totalRework, 3);
  assert.deepEqual(
    s.topTypes.map((g) => g.type),
    ['UI/样式', '工程流程/脚本', '文档/内容'],
  );
  assert.deepEqual(s.topTypes[0], { type: 'UI/样式', cards: 2, turns: 9, rework: 2 });
});
