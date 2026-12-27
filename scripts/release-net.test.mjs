import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyProxyEnv,
  isTransientNetworkError,
  parseScutilProxy,
  resolveProxyEnv,
  runRetry,
} from './release-net.mjs';

const SCUTIL_PROXY = [
  '<dictionary> {',
  '  HTTPEnable : 1',
  '  HTTPPort : 7890',
  '  HTTPProxy : 127.0.0.1',
  '  HTTPSEnable : 1',
  '  HTTPSPort : 7890',
  '  HTTPSProxy : 127.0.0.1',
  '}',
].join('\n');

const fakeScutil = () => ({ status: 0, stdout: SCUTIL_PROXY });

test('parseScutilProxy：解析 macOS 系统代理，未启用或缺省返回 null', () => {
  assert.equal(parseScutilProxy(SCUTIL_PROXY), 'http://127.0.0.1:7890');
  assert.equal(parseScutilProxy('HTTPEnable : 1\nHTTPProxy : 127.0.0.1\nHTTPPort : 7891'), 'http://127.0.0.1:7891');
  assert.equal(parseScutilProxy('HTTPEnable : 0\nHTTPProxy : 127.0.0.1\nHTTPPort : 7890'), null);
  assert.equal(parseScutilProxy('HTTPEnable : 1'), null);
  assert.equal(parseScutilProxy(''), null);
});

test('resolveProxyEnv：环境变量优先，否则回退 macOS 系统代理', () => {
  assert.deepEqual(resolveProxyEnv({ HTTPS_PROXY: 'http://127.0.0.1:8888/' }, { platform: 'darwin', scutil: fakeScutil }), {
    url: 'http://127.0.0.1:8888',
    source: 'HTTPS_PROXY',
  });
  assert.deepEqual(resolveProxyEnv({ http_proxy: 'http://127.0.0.1:7891' }, { platform: 'darwin', scutil: fakeScutil }), {
    url: 'http://127.0.0.1:7891',
    source: 'http_proxy',
  });
  assert.deepEqual(resolveProxyEnv({}, { platform: 'darwin', scutil: fakeScutil }), {
    url: 'http://127.0.0.1:7890',
    source: 'macOS 系统代理',
  });
  assert.equal(resolveProxyEnv({}, { platform: 'linux', scutil: fakeScutil }), null);
  assert.equal(resolveProxyEnv({}, { platform: 'darwin', scutil: () => ({ status: 1, stdout: '' }) }), null);
});

test('applyProxyEnv：注入代理变量并保留已有 NO_PROXY 与本地地址直连', () => {
  const env = { NO_PROXY: 'example.local' };
  const found = applyProxyEnv(env, { platform: 'darwin', scutil: fakeScutil });
  assert.equal(found.url, 'http://127.0.0.1:7890');
  assert.equal(env.HTTPS_PROXY, 'http://127.0.0.1:7890');
  assert.equal(env.HTTP_PROXY, 'http://127.0.0.1:7890');
  assert.equal(env.https_proxy, 'http://127.0.0.1:7890');
  assert.equal(env.NODE_USE_ENV_PROXY, '1');
  for (const host of ['example.local', 'localhost', '127.0.0.1', '::1']) {
    assert.ok(env.NO_PROXY.split(',').includes(host), `NO_PROXY 应包含 ${host}`);
  }

  const preset = { HTTPS_PROXY: 'http://10.0.0.1:3128' };
  applyProxyEnv(preset, { platform: 'darwin', scutil: fakeScutil });
  assert.equal(preset.HTTPS_PROXY, 'http://10.0.0.1:3128');
  assert.equal(preset.HTTP_PROXY, 'http://10.0.0.1:3128');

  assert.equal(applyProxyEnv({}, { platform: 'linux' }), null);
});

test('isTransientNetworkError：识别网络抖动，不误伤 404 与脚本逻辑错误', () => {
  for (const text of [
    'curl: (52) Empty reply from server',
    'curl: (28) Failed to connect to github.com port 443 after 75006 ms: Could not connect to server',
    'error: RPC failed; HTTP 408 curl 22 The requested URL returned error: 408',
    'fatal: the remote end hung up unexpectedly',
    'This operation was aborted',
    'connect ETIMEDOUT 140.82.113.4:443',
    'gh: HTTP 502: Bad Gateway',
  ]) {
    assert.equal(isTransientNetworkError(text), true, `应判为瞬时网络错误：${text}`);
  }
  for (const text of ['gh: Not Found (HTTP 404)', 'ReferenceError: tag is not defined', 'Commit message invalid', '', null]) {
    assert.equal(isTransientNetworkError(text), false, `不应判为瞬时网络错误：${text}`);
  }
});

test('runRetry：瞬时网络失败按线性退避重试，逻辑错误立即返回，次数用尽返回最后失败', () => {
  const sleeps = [];
  let attempts = 0;
  const flaky = () => {
    attempts += 1;
    if (attempts === 1) return { error: { code: 'ETIMEDOUT', message: 'spawnSync git ETIMEDOUT' }, status: null, stdout: '', stderr: '' };
    return { status: 0, stdout: 'ok\n', stderr: '' };
  };
  const recovered = runRetry('git', ['push'], { attempts: 3, delayMs: 10, timeoutMs: 100, sleep: (ms) => sleeps.push(ms), spawn: flaky });
  assert.equal(recovered.status, 0);
  assert.equal(recovered.attempts, 2);
  assert.equal(recovered.stdout, 'ok\n');
  assert.deepEqual(sleeps, [10]);

  let logicCalls = 0;
  const logic = runRetry('gh', ['api', 'x'], {
    attempts: 3,
    delayMs: 10,
    sleep: (ms) => sleeps.push(ms),
    spawn: () => {
      logicCalls += 1;
      return { status: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' };
    },
  });
  assert.equal(logic.status, 1);
  assert.equal(logic.attempts, 1);
  assert.equal(logicCalls, 1);

  const exhaustedSleeps = [];
  const exhausted = runRetry('git', ['push'], {
    attempts: 3,
    delayMs: 10,
    sleep: (ms) => exhaustedSleeps.push(ms),
    spawn: () => ({ status: 1, stdout: '', stderr: 'curl: (52) Empty reply from server' }),
  });
  assert.equal(exhausted.status, 1);
  assert.equal(exhausted.attempts, 3);
  assert.deepEqual(exhaustedSleeps, [10, 20]);
});