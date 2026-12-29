import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCliArgs, resolveRoute, summarizeAudit } from './ui-audit-lib.mjs';

test('resolveRoute 支持别名与原始 #/ 路径，未知返回 null', () => {
  assert.equal(resolveRoute('home'), '#/');
  assert.equal(resolveRoute('trash'), '#/trash');
  assert.equal(resolveRoute('#/tags/生活'), '#/tags/生活');
  assert.equal(resolveRoute('nope'), null);
  assert.equal(resolveRoute(''), null);
});

test('summarizeAudit 错误（axe serious/critical、横向溢出）与提示（命中区、动画）分级', () => {
  const clean = summarizeAudit({
    axe: [{ id: 'x', impact: 'moderate', nodes: 2 }],
    overflow: 0,
    smallTargets: 0,
    animations: 0,
  });
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.errors, []);
  assert.deepEqual(clean.warnings, []);
  const dirty = summarizeAudit({
    axe: [
      { id: 'color-contrast', impact: 'serious', nodes: 3 },
      { id: 'label', impact: 'critical', nodes: 1 },
    ],
    overflow: 12,
    smallTargets: 4,
    animations: 2,
  });
  assert.equal(dirty.ok, false);
  assert.equal(dirty.errors.length, 3);
  assert.match(dirty.errors.join('|'), /color-contrast.*3 处/);
  assert.match(dirty.errors.join('|'), /横向溢出 12px/);
  assert.match(dirty.warnings.join('|'), /命中区 < 44px：4 个/);
  assert.match(dirty.warnings.join('|'), /2 个动画在跑/);
});

test('parseCliArgs：默认 home，--list 只打印，未知路由单列', () => {
  assert.deepEqual(parseCliArgs([]), { listOnly: false, routes: [{ name: 'home', route: '#/' }], unknown: [] });
  const r = parseCliArgs(['home', 'trash', 'bad', '--list']);
  assert.equal(r.listOnly, true);
  assert.deepEqual(
    r.routes.map((x) => x.name),
    ['home', 'trash'],
  );
  assert.deepEqual(r.unknown, ['bad']);
});
