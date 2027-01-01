import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReleaseRemote } from './release-remote.mjs';

const VERSION = '0.2.2';
const TAG = `v${VERSION}`;
const MAC_ASSETS = [
  `note-${VERSION}-macos-arm64.dmg`,
  `note-${VERSION}-macos-arm64.dmg.sha256`,
  `note-${VERSION}-macos-arm64.app.tar.gz`,
  `note-${VERSION}-macos-arm64.app.tar.gz.sha256`,
  `note-${VERSION}-macos-arm64.app.tar.gz.sig`,
  'latest.json',
];
const WIN_ASSETS = [
  `note-${VERSION}-windows-x64-setup.exe`,
  `note-${VERSION}-windows-x64-setup.exe.sig`,
  `note-${VERSION}-windows-x64-setup.exe.sha256`,
];
const ANDROID_ASSETS = [`Note_${VERSION}_arm64-v8a.apk`, 'SHA256SUMS.txt'];
const MANIFEST = {
  version: VERSION,
  platforms: {
    'darwin-aarch64': {
      signature: 'sig-mac',
      url: `https://github.com/o/r/releases/download/${TAG}/note-${VERSION}-macos-arm64.app.tar.gz`,
    },
    'windows-x86_64': {
      signature: 'sig-win',
      url: `https://github.com/o/r/releases/download/${TAG}/note-${VERSION}-windows-x64-setup.exe`,
    },
  },
};

function makeRelease(names, over = {}) {
  return {
    draft: true,
    created_at: '2026-12-27T00:00:00Z',
    assets: names.map((name, i) => ({ name, id: 1000 + i })),
    ...over,
  };
}

function harness(gh, { timeoutMin = 20, androidTimeoutMin = 30 } = {}) {
  const logs = [];
  const sleeps = [];
  const fail = (msg) => {
    throw new Error(msg);
  };
  const remote = createReleaseRemote({
    repo: 'o/r',
    tag: TAG,
    version: VERSION,
    gh,
    git: () => ({ status: 0, stdout: 'abc123\n', stderr: '' }),
    sleep: (ms) => sleeps.push(ms),
    now: () => Date.parse('2026-12-27T00:05:00Z'),
    log: (m) => logs.push(m),
    fail,
    timeoutMin,
    androidTimeoutMin,
  });
  return { remote, logs, sleeps };
}

test('verifyDraft：草稿缺 macOS 产物时报错，已正式发布时跳过不覆盖', () => {
  const missing = harness((args) => {
    assert.match(args[1], /releases\/tags\/v0\.2\.2$/);
    return { status: 0, stdout: JSON.stringify(makeRelease(MAC_ASSETS.slice(1))), stderr: '' };
  });
  assert.throws(() => missing.remote.verifyDraft(), /缺少 macOS 产物：.*note-0\.2\.2-macos-arm64\.dmg/);

  const published = harness(() => ({
    status: 0,
    stdout: JSON.stringify(makeRelease(MAC_ASSETS, { draft: false })),
    stderr: '',
  }));
  published.remote.verifyDraft();
  assert.ok(published.logs.some((l) => l.includes('已是正式发布状态')));
});

test('waitWindows：无运行记录时 workflow_dispatch，轮询到成功并核对双平台产物', () => {
  let release = makeRelease(MAC_ASSETS);
  let runs = [];
  let polls = 0;
  let dispatched = 0;
  const gh = (args) => {
    if (args[0] === 'api' && args[1].includes('/releases/tags/'))
      return { status: 0, stdout: JSON.stringify(release), stderr: '' };
    if (args[0] === 'api' && args[1].includes('/actions/workflows/windows-desktop.yml/runs')) {
      return { status: 0, stdout: JSON.stringify({ workflow_runs: runs }), stderr: '' };
    }
    if (args[0] === 'workflow' && args[1] === 'run') {
      dispatched += 1;
      assert.ok(args.includes(`tag=${TAG}`));
      assert.ok(args.includes('upload_to_release=true'));
      runs = [
        {
          id: 7,
          run_number: 7,
          status: 'queued',
          conclusion: '',
          created_at: '2026-12-27T00:05:01Z',
          html_url: 'https://x/run/7',
        },
      ];
      return { status: 0, stdout: '', stderr: '' };
    }
    if (args[0] === 'api' && args[1] === 'repos/o/r/actions/runs/7') {
      polls += 1;
      if (polls === 1) return { status: 0, stdout: JSON.stringify({ ...runs[0], status: 'in_progress' }), stderr: '' };
      release = makeRelease([...MAC_ASSETS, ...WIN_ASSETS]);
      return {
        status: 0,
        stdout: JSON.stringify({ ...runs[0], status: 'completed', conclusion: 'success' }),
        stderr: '',
      };
    }
    throw new Error(`unexpected gh args: ${args.join(' ')}`);
  };
  const { remote, logs, sleeps } = harness(gh);
  remote.waitWindows();
  assert.equal(dispatched, 1);
  assert.equal(polls, 2);
  assert.ok(sleeps.includes(10000), 'Windows 构建轮询间隔应为 10s');
  assert.ok(!sleeps.includes(15000), '不应再使用 15s 轮询');
  assert.ok(logs.some((l) => l.includes('已触发 Windows 构建 #7')));
  assert.ok(logs.some((l) => l.includes('9 个产物') || l.includes('现有 9 个产物')));
});

test('waitWindows：连续两次超时直接报错并提示 --from windows，不触发 dispatch', () => {
  let calls = 0;
  const gh = (args) => {
    calls += 1;
    if (args[0] === 'api' && args[1].includes('/releases/tags/')) {
      return { status: 0, stdout: JSON.stringify(makeRelease(MAC_ASSETS)), stderr: '' };
    }
    if (args[0] === 'api' && args[1].includes('/actions/workflows/windows-desktop.yml/runs')) {
      return {
        status: 0,
        stdout: JSON.stringify({
          workflow_runs: [
            {
              id: 9,
              run_number: 9,
              status: 'in_progress',
              conclusion: '',
              created_at: '2026-12-27T00:01:00Z',
              html_url: 'https://x/run/9',
            },
          ],
        }),
        stderr: '',
      };
    }
    throw new Error(`unexpected gh args: ${args.join(' ')}`);
  };
  // now 是固定值 → deadline 立刻到期，走超时分支
  const { remote } = harness(gh, { timeoutMin: 0 });
  assert.throws(() => remote.waitWindows(), /等待 Windows 构建超时.*pnpm release --from windows/s);
  assert.equal(calls, 2);
});

test('promote：缺 Windows 产物拒绝转正；齐全且清单通过后转正为 Latest', () => {
  const incomplete = harness(() => ({
    status: 0,
    stdout: JSON.stringify(makeRelease(MAC_ASSETS)),
    stderr: '',
  }));
  assert.throws(() => incomplete.remote.promote(), /还不能转正，缺少产物/);

  let release = makeRelease([...MAC_ASSETS, ...WIN_ASSETS, ...ANDROID_ASSETS]);
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    if (args[0] === 'api' && args[1].includes('/releases/tags/'))
      return { status: 0, stdout: JSON.stringify(release), stderr: '' };
    if (args[0] === 'api' && args[1].includes('/releases/assets/'))
      return { status: 0, stdout: JSON.stringify(MANIFEST), stderr: '' };
    if (args[0] === 'release' && args[1] === 'edit') {
      assert.ok(args.includes('--draft=false'));
      assert.ok(args.includes('--latest'));
      release = { ...release, draft: false };
      return { status: 0, stdout: '', stderr: '' };
    }
    if (args[0] === 'api' && args[1] === 'repos/o/r/releases/latest') {
      return { status: 0, stdout: JSON.stringify({ tag_name: TAG }), stderr: '' };
    }
    throw new Error(`unexpected gh args: ${args.join(' ')}`);
  };
  const { remote, logs } = harness(gh);
  remote.promote();
  assert.ok(calls.some((a) => a[0] === 'release' && a[1] === 'edit'));
  assert.ok(logs.some((l) => l.includes('草稿已转正为 Latest')));
  assert.ok(logs.some((l) => l.includes('latest.json 含 darwin-aarch64 与 windows-x86_64')));
});

test('promote：缺 Android 产物拒绝转正并提示 --from android', () => {
  const incomplete = harness(() => ({
    status: 0,
    stdout: JSON.stringify(makeRelease([...MAC_ASSETS, ...WIN_ASSETS])),
    stderr: '',
  }));
  assert.throws(
    () => incomplete.remote.promote(),
    /缺少产物：Note_0\.2\.2_arm64-v8a\.apk、SHA256SUMS\.txt.*--from android/s,
  );
});

test('promote：latest.json 双平台核验失败时拒绝转正，不调用 release edit', () => {
  const release = makeRelease([...MAC_ASSETS, ...WIN_ASSETS, ...ANDROID_ASSETS]);
  let edited = false;
  const gh = (args) => {
    if (args[0] === 'api' && args[1].includes('/releases/tags/'))
      return { status: 0, stdout: JSON.stringify(release), stderr: '' };
    if (args[0] === 'api' && args[1].includes('/releases/assets/')) {
      return {
        status: 0,
        stdout: JSON.stringify({
          version: VERSION,
          platforms: { 'darwin-aarch64': MANIFEST.platforms['darwin-aarch64'] },
        }),
        stderr: '',
      };
    }
    if (args[0] === 'release' && args[1] === 'edit') edited = true;
    return { status: 0, stdout: '{}', stderr: '' };
  };
  const { remote } = harness(gh);
  assert.throws(() => remote.promote(), /latest\.json 双平台核验失败/);
  assert.equal(edited, false);
});
test('waitAndroid：触发 android.yml（release 签名 + 上传），完成后核对三平台 11 个产物', () => {
  let release = makeRelease([...MAC_ASSETS, ...WIN_ASSETS]);
  let runs = [];
  let polls = 0;
  let dispatched = 0;
  const gh = (args) => {
    if (args[0] === 'api' && args[1].includes('/releases/tags/'))
      return { status: 0, stdout: JSON.stringify(release), stderr: '' };
    if (args[0] === 'api' && args[1].includes('/actions/workflows/android.yml/runs')) {
      return { status: 0, stdout: JSON.stringify({ workflow_runs: runs }), stderr: '' };
    }
    if (args[0] === 'workflow' && args[1] === 'run') {
      dispatched += 1;
      assert.equal(args[2], 'android.yml');
      assert.ok(args.includes(`tag=${TAG}`));
      assert.ok(args.includes('build_type=release'));
      assert.ok(args.includes('upload_to_release=true'));
      runs = [
        {
          id: 8,
          run_number: 8,
          status: 'queued',
          conclusion: '',
          created_at: '2026-12-27T00:05:01Z',
          html_url: 'https://x/run/8',
        },
      ];
      return { status: 0, stdout: '', stderr: '' };
    }
    if (args[0] === 'api' && args[1] === 'repos/o/r/actions/runs/8') {
      polls += 1;
      if (polls === 1) return { status: 0, stdout: JSON.stringify({ ...runs[0], status: 'in_progress' }), stderr: '' };
      release = makeRelease([...MAC_ASSETS, ...WIN_ASSETS, ...ANDROID_ASSETS]);
      return {
        status: 0,
        stdout: JSON.stringify({ ...runs[0], status: 'completed', conclusion: 'success' }),
        stderr: '',
      };
    }
    throw new Error(`unexpected gh args: ${args.join(' ')}`);
  };
  const { remote, logs } = harness(gh);
  remote.waitAndroid();
  assert.equal(dispatched, 1);
  assert.equal(polls, 2);
  assert.ok(logs.some((l) => l.includes('已触发 Android 构建 #8')));
  assert.ok(logs.some((l) => l.includes('Android 产物已上传') && l.includes('11 个产物')));
});

test('waitAndroid：已含 Android 产物时跳过触发；超时提示 --from android', () => {
  const complete = harness(() => ({
    status: 0,
    stdout: JSON.stringify(makeRelease([...MAC_ASSETS, ...WIN_ASSETS, ...ANDROID_ASSETS])),
    stderr: '',
  }));
  complete.remote.waitAndroid();
  assert.ok(complete.logs.some((l) => l.includes('跳过 Android 构建')));

  const timeout = harness(
    (args) => {
      if (args[0] === 'api' && args[1].includes('/releases/tags/'))
        return { status: 0, stdout: JSON.stringify(makeRelease([...MAC_ASSETS, ...WIN_ASSETS])), stderr: '' };
      if (args[0] === 'api' && args[1].includes('/actions/workflows/android.yml/runs')) {
        return {
          status: 0,
          stdout: JSON.stringify({
            workflow_runs: [
              {
                id: 10,
                run_number: 10,
                status: 'in_progress',
                conclusion: '',
                created_at: '2026-12-27T00:01:00Z',
                html_url: 'https://x/run/10',
              },
            ],
          }),
          stderr: '',
        };
      }
      throw new Error(`unexpected gh args: ${args.join(' ')}`);
    },
    { androidTimeoutMin: 0 },
  );
  assert.throws(() => timeout.remote.waitAndroid(), /等待 Android 构建超时.*pnpm release --from android/s);
});

test('verifyDraft：草稿不在 tags 接口（404）时回退发布列表按 tag 核对', () => {
  const gh = (args) => {
    if (args[0] === 'api' && args[1].includes('/releases/tags/')) {
      return { status: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' };
    }
    if (args[0] === 'api' && args[1].includes('/releases?per_page=')) {
      const releases = [
        makeRelease([], { draft: true, tag_name: TAG }),
        makeRelease(MAC_ASSETS, { draft: true, tag_name: TAG }),
        makeRelease(MAC_ASSETS, { draft: false, tag_name: 'v0.2.1' }),
      ];
      return { status: 0, stdout: JSON.stringify(releases), stderr: '' };
    }
    throw new Error(`unexpected gh args: ${args.join(' ')}`);
  };
  const { remote, logs } = harness(gh);
  remote.verifyDraft();
  assert.ok(logs.some((l) => l.includes('草稿 Release') && l.includes('6 个 macOS 产物齐全')));
});
