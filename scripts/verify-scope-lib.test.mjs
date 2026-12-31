import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_STEPS, selectVerifyScope } from './verify-scope-lib.mjs';

test('selectVerifyScope：空 diff 一律全量，不裁剪', () => {
  const r = selectVerifyScope({ changedPaths: [] });
  assert.equal(r.forceFull, true);
  assert.deepEqual(r.steps, ALL_STEPS);
  assert.deepEqual(r.skipped, {});
  assert.match(r.reason, /全量/);
});

test('selectVerifyScope：文档改动只跑 guards + docs-facts，不跑代码与 Rust 门', () => {
  const r = selectVerifyScope({ changedPaths: ['docs/architecture/task-execution-flow.md', 'AGENTS.md'] });
  assert.equal(r.forceFull, false);
  assert.deepEqual(r.steps, ['verify:guards', 'test:docs-facts']);
  assert.ok(!r.steps.includes('check'));
  assert.ok(!r.steps.includes('test:desktop'));
  assert.ok(!r.steps.includes('test:contract'));
  assert.ok(!r.steps.includes('test:sync'));
  assert.ok(!r.steps.includes('verify:budget'));
});

test('selectVerifyScope：纯样式改动不跑 test:desktop / test:contract / test:sync / coverage', () => {
  const r = selectVerifyScope({ changedPaths: ['apps/web/src/styles/home.css'] });
  assert.equal(r.forceFull, false);
  assert.ok(r.steps.includes('check'));
  assert.ok(r.steps.includes('build'));
  assert.ok(r.steps.includes('verify:budget'));
  assert.ok(!r.steps.includes('test:desktop'));
  assert.ok(!r.steps.includes('test:contract'));
  assert.ok(!r.steps.includes('test:sync'));
  assert.ok(!r.steps.includes('test:coverage'));
  assert.equal(r.skipped['test:desktop'], '与本次改动无关');
});

test('selectVerifyScope：core 改动触发 sync / contract / coverage / build / budget', () => {
  const r = selectVerifyScope({ changedPaths: ['packages/core/src/tags.ts'] });
  assert.equal(r.forceFull, false);
  for (const step of ['check', 'test:sync', 'test:contract', 'test:coverage', 'build', 'verify:budget']) {
    assert.ok(r.steps.includes(step), `应包含 ${step}`);
  }
  assert.ok(!r.steps.includes('test:desktop'));
  assert.ok(!r.steps.includes('test:selfhost'));
});

test('selectVerifyScope：local-db 改动触发 contract 与 desktop，worker 改动触发 sync', () => {
  const local = selectVerifyScope({ changedPaths: ['packages/local-db/src/local-db.ts'] });
  assert.ok(local.steps.includes('test:contract'));
  assert.ok(local.steps.includes('test:desktop'));
  const worker = selectVerifyScope({ changedPaths: ['apps/worker/src/index.ts'] });
  assert.ok(worker.steps.includes('test:sync'));
  assert.ok(worker.steps.includes('check'));
  assert.ok(!worker.steps.includes('test:desktop'));
});

test('selectVerifyScope：e2e 改动只留 guards（E2E 由 test:e2e 单独跑）', () => {
  const r = selectVerifyScope({ changedPaths: ['e2e/trash.spec.ts'] });
  assert.equal(r.forceFull, false);
  assert.deepEqual(r.steps, ['verify:guards']);
});

test('selectVerifyScope：根配置与未映射路径 → 全量（保守）', () => {
  const cfg = selectVerifyScope({ changedPaths: ['package.json'] });
  assert.equal(cfg.forceFull, true);
  assert.deepEqual(cfg.steps, ALL_STEPS);
  const unknown = selectVerifyScope({ changedPaths: ['tools/data.bin'] });
  assert.equal(unknown.forceFull, true);
  assert.deepEqual(unknown.unmapped, ['tools/data.bin']);
  assert.match(unknown.reason, /未映射路径/);
});

test('selectVerifyScope：静态资源改动只触发 build + budget，不跑 Rust / 同步门', () => {
  const r = selectVerifyScope({ changedPaths: ['apps/web/public/logo.png'] });
  assert.equal(r.forceFull, false);
  assert.deepEqual(r.steps, ['verify:guards', 'build', 'verify:budget']);
});

test('selectVerifyScope：脚本改动只触发对应测试组', () => {
  const r = selectVerifyScope({ changedPaths: ['scripts/close-card-lib.mjs', 'scripts/verify-scope-lib.mjs'] });
  assert.equal(r.forceFull, false);
  assert.ok(r.steps.includes('test:close-card'));
  assert.ok(r.steps.includes('test:verify'));
  assert.ok(r.steps.includes('check'));
  assert.ok(!r.steps.includes('test:selfhost'));
  assert.ok(!r.steps.includes('test:sync'));
});
