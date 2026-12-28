import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCiGate } from './release-ci.mjs';

const ciRun = (status, conclusion, url = 'https://example.test/run/1') => ({ status, conclusion, url });
const ghOf = (runs) => (args) => {
  assert.ok(args.includes('--limit'));
  return { status: 0, stdout: JSON.stringify(runs), stderr: '' };
};

test('runCiGate：同一 HEAD 任一 CI 成功即通过，不等待', () => {
  const sleeps = [];
  const verdict = runCiGate({
    headSha: 'abc',
    gh: ghOf([ciRun('completed', 'failure', 'https://x/f'), ciRun('completed', 'success', 'https://x/s')]),
    sleep: (ms) => sleeps.push(ms),
    waitSec: 180,
  });
  assert.equal(verdict.ok, true);
  assert.equal(verdict.reason, 'CI 通过');
  assert.deepEqual(sleeps, []);
});

test('runCiGate：CI 进行中时每 10 秒轮询等待直到成功', () => {
  let calls = 0;
  const sleeps = [];
  const verdict = runCiGate({
    headSha: 'abc',
    gh: () => {
      calls += 1;
      const runs = calls < 3 ? [ciRun('in_progress', '')] : [ciRun('completed', 'success')];
      return { status: 0, stdout: JSON.stringify(runs), stderr: '' };
    },
    sleep: (ms) => sleeps.push(ms),
    waitSec: 60,
    now: () => 0,
  });
  assert.equal(verdict.ok, true);
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [10000, 10000]);
});

test('runCiGate：等待超时返回 pending，不无限等待', () => {
  let clock = 0;
  const sleeps = [];
  const verdict = runCiGate({
    headSha: 'abc',
    gh: ghOf([ciRun('in_progress', '')]),
    sleep: (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    now: () => clock,
    waitSec: 25,
  });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.pending, true);
  assert.deepEqual(sleeps, [10000, 10000, 10000]);
});

test('runCiGate：全部失败时直接返回失败原因与链接，不等待', () => {
  const sleeps = [];
  const verdict = runCiGate({
    headSha: 'abc',
    gh: ghOf([ciRun('completed', 'failure', 'https://x/f')]),
    sleep: (ms) => sleeps.push(ms),
    waitSec: 60,
  });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.pending, false);
  assert.match(verdict.reason, /failure/);
  assert.match(verdict.reason, /https:\/\/x\/f/);
  assert.deepEqual(sleeps, []);
});