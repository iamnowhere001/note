import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  countImportant,
  countRawPx,
  countRawSelects,
  findBareControls,
  ratchetViolations,
} from './style-budget-lib.mjs';

test('零散 px 计数：0/1/2px 豁免，注释里的 px 不算', () => {
  const css = `
    /* padding: 13px; 注释不算 */
    .a { padding: 3px 16px; border: 1px solid var(--line); gap: 2px; border-radius: 14px; }
    .b { margin: -6px; max-width: 760px; }
  `;
  // 3px / 16px / 14px / 6px / 760px = 5
  assert.equal(countRawPx(css), 5);
});

test('零散 px 计数：小数与嵌套函数里的 px 也计入', () => {
  assert.equal(countRawPx('.a { block-size: 10.5px; width: calc(100% - 24px); }'), 2);
});

test('!important 计数', () => {
  const css = '.a { color: red !important; }\n.b { outline: none !important; outline-offset: 0 !important; }';
  assert.equal(countImportant(css), 3);
  assert.equal(countImportant('.a { color: red; }'), 0);
});

test('!important 计数：字符串与注释里出现不算', () => {
  const tsx = 'const hint = "不要用 !important";\n/* !important */\n.a { color: red; }';
  assert.equal(countImportant(tsx), 0);
});

test('裸控件：无 className 的 button 与 select 被识别，带类名的与多行箭头函数标签不误报', () => {
  const src = `
    <button type="button" onClick={() => setOpen(!open)}>点我</button>
    <button
      type="button"
      className="btn btn-primary"
      onClick={() => save()}
    >保存</button>
    <select value={v} onChange={(e) => setV(e.target.value)}><option>a</option></select>
    <select className="field" value={v} onChange={(e) => setV(e.target.value)} />
  `;
  const bare = findBareControls(src);
  assert.deepEqual(bare.map((b) => b.tag), ['button', 'select']);
});

test('原生 select 计数：含带 className 的手写 select（是否允许由棘轮基线决定）', () => {
  const src = `
    <select className="field" aria-label="a"><option>1</option></select>
    <select aria-label="b" onChange={(e) => setV(e.target.value)} />
    <SelectField value={v} onChange={setV} ariaLabel="c" />
  `;
  assert.equal(countRawSelects(src), 2);
});

test('棘轮只许减不许增：未登记文件基线为 0，超基线报违规，持平与下降通过', () => {
  const allow = { 'a.css': 3, 'b.css': 2 };
  const violations = ratchetViolations({ 'a.css': 4, 'b.css': 2, 'new.css': 1, 'c.css': 0 }, allow);
  assert.deepEqual(
    violations.map((v) => [v.file, v.count, v.allowed]),
    [
      ['a.css', 4, 3],
      ['new.css', 1, 0],
    ],
  );
  assert.equal(ratchetViolations({ 'a.css': 2, 'b.css': 1 }, allow).length, 0);
});