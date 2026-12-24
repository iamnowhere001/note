import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BUDGET_ENTRY, budgetFiles, forbiddenEntryKeys, sumGzipBytes } from './budget-lib.mjs';

const manifestSample = {
  [BUDGET_ENTRY]: {
    file: 'assets/index-entry.js',
    isEntry: true,
    imports: ['_shared.js'],
    css: ['assets/index-entry.css'],
    assets: ['assets/worker.js'],
    dynamicImports: ['src/views/LazyView.tsx'],
  },
  '_shared.js': { file: 'chunks/shared.js' },
  '_views.css': { file: 'assets/views-lazy.css' },
  'src/views/LazyView.tsx': {
    file: 'chunks/LazyView.js',
    isDynamicEntry: true,
    imports: [BUDGET_ENTRY, '_shared.js'],
    css: ['assets/views-lazy.css'],
  },
};

test('首屏只统计入口静态闭包（入口 js/css、静态 imports、启动 worker），懒加载分块单列', () => {
  const split = budgetFiles(manifestSample);
  assert.deepEqual(split.js.sort(), ['assets/index-entry.js', 'assets/worker.js', 'chunks/shared.js']);
  assert.deepEqual(split.css, ['assets/index-entry.css']);
  assert.deepEqual(split.lazyJs, ['chunks/LazyView.js']);
  assert.deepEqual(split.lazyCss, ['assets/views-lazy.css']);
});

test('动态分块反向 import 入口不会重复计入或漏掉懒加载产物', () => {
  const split = budgetFiles(manifestSample);
  assert.equal(new Set(split.js).size, split.js.length);
  assert.equal(split.js.includes('chunks/LazyView.js'), false);
  assert.equal(split.lazyJs.includes('chunks/shared.js'), false);
});

test('manifest 缺少入口时给出可定位的错误', () => {
  assert.throws(() => budgetFiles({}), /manifest 缺少入口 index\.html/);
});

test('sumGzipBytes 按文件求和 gzip 字节数，缺产物时报错并带文件名', () => {
  const dir = mkdtempSync(join(tmpdir(), 'note-budget-'));
  try {
    writeFileSync(join(dir, 'a.js'), 'const a = 1;\n');
    writeFileSync(join(dir, 'b.js'), 'const b = 2;\n');
    const single = sumGzipBytes(dir, ['a.js']);
    assert.ok(single > 0);
    assert.ok(sumGzipBytes(dir, ['a.js', 'b.js']) > single);
    assert.throws(() => sumGzipBytes(dir, ['missing.js']), /找不到构建产物 missing\.js/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('入口静态闭包不含按需文档视图/渲染器（命中即报）', () => {
  expectOk();
});
function expectOk() {
  const clean = {
    [BUDGET_ENTRY]: { file: 'assets/index.js', imports: ['_shared.js'] },
    '_shared.js': { file: 'chunks/shared.js' },
    'src/views/DocsView.tsx': { file: 'chunks/DocsView.js', isDynamicEntry: true, imports: ['_shared.js'] },
    'src/components/docs/parse.ts': { file: 'chunks/parse.js', isDynamicEntry: true },
  };
  assert.deepEqual(forbiddenEntryKeys(clean), []);
  const dirty = {
    [BUDGET_ENTRY]: { file: 'assets/index.js', imports: ['src/components/docs/parse.ts'] },
    'src/components/docs/parse.ts': { file: 'chunks/parse.js' },
  };
  assert.deepEqual(forbiddenEntryKeys(dirty), ['src/components/docs/parse.ts']);
}
