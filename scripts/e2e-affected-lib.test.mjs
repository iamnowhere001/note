import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectAffectedSpecs } from './e2e-affected-lib.mjs';

const ALL = [
  'critical-path.spec.ts',
  'a11y.spec.ts',
  'docs-editor.spec.ts',
  'docs-export.spec.ts',
  'experience.spec.ts',
  'rich-editor.spec.ts',
  'llm-annotation.spec.ts',
  'settings-llm.spec.ts',
  'stats.spec.ts',
  'weekly-page.spec.ts',
  'visual.spec.ts',
  'sync-simplify.spec.ts',
  'cross-browser.spec.ts',
  'trash.spec.ts',
];

test('selectAffectedSpecs：docs 改动命中 docs 规则 + 经验回归 + 冒烟', () => {
  const r = selectAffectedSpecs({ changedPaths: ['apps/web/src/domain/docs/editor.ts'], allSpecs: ALL });
  assert.ok(r.specs.includes('docs-editor.spec.ts'));
  assert.ok(r.specs.includes('experience.spec.ts'));
  assert.ok(r.specs.includes('critical-path.spec.ts'));
  assert.ok(r.specs.includes('a11y.spec.ts'));
  assert.equal(r.unmapped.length, 0);
  assert.equal(r.broad, false);
  assert.match(r.reasons['docs-editor.spec.ts'].join(), /docs:/);
});

test('selectAffectedSpecs：改动 spec 自身必中，忽略文档路径，未映射源码提示且保留冒烟', () => {
  const self = selectAffectedSpecs({ changedPaths: ['e2e/trash.spec.ts', 'docs/README.md'], allSpecs: ALL });
  assert.ok(self.specs.includes('trash.spec.ts'));
  assert.deepEqual(self.unmapped, []);
  const unknown = selectAffectedSpecs({ changedPaths: ['apps/web/src/views/UnknownView.tsx'], allSpecs: ALL });
  assert.deepEqual(unknown.specs, ['a11y.spec.ts', 'critical-path.spec.ts']);
  assert.deepEqual(unknown.unmapped, ['apps/web/src/views/UnknownView.tsx']);
});

test('selectAffectedSpecs：共享层改动标 broad 并带出经验 / 视觉 / 同步 spec', () => {
  const r = selectAffectedSpecs({ changedPaths: ['packages/core/src/schema.ts'], allSpecs: ALL });
  assert.equal(r.broad, true);
  assert.ok(r.specs.includes('experience.spec.ts'));
  assert.ok(r.specs.includes('visual.spec.ts'));
  assert.ok(r.specs.includes('sync-simplify.spec.ts'));
  assert.ok(r.specs.includes('cross-browser.spec.ts'));
});
