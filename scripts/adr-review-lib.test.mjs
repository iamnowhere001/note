import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isReviewDue, parseAdrMeta, reviewFlags } from './adr-review-lib.mjs';

test('parseAdrMeta 解析状态 / 复审 / 保护字段（兼容两种状态行写法）', () => {
  const a = parseAdrMeta(
    '# ADR-0007 · 示例\n状态：采纳（2026-12-19）\n复审：2027-03（触发：协议 v4）\n保护：packages/sync/, apps/worker/src/\n',
  );
  assert.equal(a.status, '采纳');
  assert.deepEqual(a.review, { ym: '2027-03', trigger: '协议 v4' });
  assert.deepEqual(a.protect, ['packages/sync/', 'apps/worker/src/']);
  const b = parseAdrMeta('# 0040 · 旧写法\n- 日期：2026-12-24\n- 状态：已采纳\n');
  assert.equal(b.status, '采纳');
  assert.equal(b.review, null);
  assert.deepEqual(b.protect, []);
  assert.equal(parseAdrMeta('# x\n状态：废弃（被 ADR-0099 取代）\n').status, '废弃');
  assert.equal(parseAdrMeta('# x\n状态：提议\n').status, '提议');
});

test('isReviewDue 与 reviewFlags 分类缺复审 / 到期 / 90 天未改 / 保护文件热点', () => {
  assert.equal(isReviewDue({ ym: '2026-12' }, '2026-12'), true);
  assert.equal(isReviewDue({ ym: '2027-03' }, '2026-12'), false);
  const missing = parseAdrMeta('# x\n状态：采纳\n');
  assert.deepEqual(reviewFlags({ meta: missing, currentYm: '2026-12', untouchedDays: 10, protectedTouches30d: 0 }), [
    '缺复审日期',
  ]);
  const due = parseAdrMeta('# x\n状态：采纳\n复审：2026-12（触发：任意）\n保护：packages/sync/\n');
  assert.deepEqual(reviewFlags({ meta: due, currentYm: '2026-12', untouchedDays: 120, protectedTouches30d: 7 }), [
    '复审到期',
    '保护文件近 30 天改动 7 次',
    '90 天未触碰',
  ]);
  const fresh = parseAdrMeta('# x\n状态：采纳\n复审：2027-06\n');
  assert.deepEqual(reviewFlags({ meta: fresh, currentYm: '2026-12', untouchedDays: 5, protectedTouches30d: 0 }), []);
});
