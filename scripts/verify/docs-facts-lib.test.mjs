import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adrNumbers, checkAdrFacts, checkBudgetClaims, checkDocSizes, checkLiveDocBudget, checkTaskIndex, LIVE_DOC_LIMITS } from './docs-facts-lib.mjs';

test('adrNumbers 从文件名提取编号并升序', () => {
  assert.deepEqual(adrNumbers(['0037-b.md', '0001-a.md', 'docs/adr/0002-c.md', 'README.md']), [1, 2, 37]);
});

test('checkAdrFacts 校验连续性、overview 链接与范围声明', () => {
  const ok = checkAdrFacts({
    adrNums: [1, 2],
    overview: '| [0001](../adr/0001-a.md) | x |\n| [0002](../adr/0002-b.md) | y |',
    docsIndex: '`adr/0001-*.md` … `adr/0002-*.md`（2 篇）',
    roadmap: 'ADR-0001–0002',
  });
  assert.deepEqual(ok, []);
  const bad = checkAdrFacts({
    adrNums: [1, 3],
    overview: '| [0001](../adr/0001-a.md) |',
    docsIndex: '`adr/0001-*.md` … `adr/0002-*.md`（2 篇）',
    roadmap: 'ADR-0001–0030',
  });
  const text = bad.join('\n');
  assert.match(text, /编号不连续/);
  assert.match(text, /缺少 ADR-0003/);
  assert.match(text, /docs\/README\.md 的 ADR 范围/);
  assert.match(text, /ROADMAP\.md 写 ADR-0001–0030/);
});

test('checkTaskIndex 校验索引与文件一一对应、活区上限 3 张', () => {
  const indexText = [
    '| [M0-05](M0-05-x.md) | 进行中 | 进行中 |',
    '| [M1-01](archive/M1-01-y.md) | 已完成 | 已完成 |',
  ].join('\n');
  assert.deepEqual(checkTaskIndex({ indexText, rootCards: ['M0-05-x.md'], archiveCards: ['M1-01-y.md'] }), []);
  const bad = checkTaskIndex({
    indexText: '| [M1-01](M1-01-y.md) | 已完成 | 已完成 |',
    rootCards: ['M0-05-x.md', 'M0-06-a.md', 'M0-07-b.md', 'M0-08-c.md'],
    archiveCards: ['M1-01-y.md'],
  });
  const text = bad.join('\n');
  assert.match(text, /未登记/);
  assert.match(text, /实际归档文件是 archive\/M1-01-y\.md/);
  assert.match(text, /活区任务卡 4 张 > 3/);
});

test('checkBudgetClaims 只在文档写死数字且与实测不符时报错', () => {
  const actual = { js: 199.5, css: 14.9 };
  assert.deepEqual(checkBudgetClaims({ 'a.md': '首屏 JS 199.5KB / CSS 14.9KB（预算 200 / 15）' }, actual), []);
  assert.deepEqual(checkBudgetClaims({ 'a.md': '首屏预算 JS ≤ 200KB / CSS ≤ 15KB' }, actual), []);
  assert.match(
    checkBudgetClaims({ 'a.md': '首屏 JS 181.4KB / CSS 15.0KB' }, actual).join('\n'),
    /实测 199\.5KB \/ 14\.9KB/,
  );
  assert.deepEqual(checkBudgetClaims({ 'a.md': '首屏 JS 181.4KB / CSS 15.0KB' }, null), []);
});

test('checkDocSizes 按目录上限检查并跳过任务卡与 ADR', () => {
  const errors = checkDocSizes({
    'docs/design/a.md': 521,
    'docs/architecture/b.md': 450,
    'docs/ROADMAP.md': 201,
    'docs/tasks/archive/M0-01-x.md': 999,
    'docs/adr/0001-a.md': 999,
  });
  const text = errors.join('\n');
  assert.match(text, /docs\/design\/a\.md 521 行 > 520/);
  assert.doesNotMatch(text, /architecture\/b\.md/);
  assert.match(text, /docs\/ROADMAP\.md 201 行 > 200/);
  assert.doesNotMatch(text, /tasks|adr/);
});

test('checkLiveDocBudget 统计活文档总量：排除任务卡 / ADR，超行数或文件数报错', () => {
  const live = LIVE_DOC_LIMITS.lines;
  const ok = checkLiveDocBudget({
    'docs/README.md': live,
    'docs/tasks/README.md': 9999,
    'docs/tasks/archive/M1-01-x.md': 9999,
    'docs/adr/0001-a.md': 9999,
    'docs/tasks/M101-06-x.md': 9999,
  });
  assert.deepEqual(ok, []);
  const overLines = checkLiveDocBudget({ 'docs/README.md': live + 1 });
  assert.match(overLines.join('\n'), new RegExp(`活文档 ${live + 1} 行 > ${live} 行预算`));
  const files = {};
  for (let i = 0; i <= LIVE_DOC_LIMITS.files; i += 1) files[`docs/design/d${i}.md`] = 1;
  const overFiles = checkLiveDocBudget(files);
  assert.match(overFiles.join('\n'), new RegExp(`活文档 ${LIVE_DOC_LIMITS.files + 1} 个 > ${LIVE_DOC_LIMITS.files} 个预算`));
});
