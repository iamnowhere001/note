import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  androidAssetNames,
  androidVersionCode,
  parseApkBadging,
  parseApkSignature,
  parseSha256Sums,
  verifyApkAssets,
  verifyApkMetadata,
} from './android-release-lib.mjs';

const BADGING = `package: name='com.note.mobile' versionCode='2003' versionName='0.2.3' platformBuildVersionName='17' platformBuildVersionCode='37' compileSdkVersion='37' compileSdkVersionCodename='17'
sdkVersion:'26'
targetSdkVersion:'37'
uses-permission: name='android.permission.INTERNET'
uses-permission: name='android.permission.POST_NOTIFICATIONS'
native-code: 'arm64-v8a'
`;

const SIGNED = `Verifies
Verified using v1 scheme (JAR signing): false
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): false
`;

test('androidVersionCode：major*1_000_000 + minor*1_000 + patch，且拒绝非法版本与进位串号', () => {
  assert.equal(androidVersionCode('0.2.3'), 2003);
  assert.equal(androidVersionCode('1.2.3'), 1002003);
  assert.equal(androidVersionCode('0.3.0'), 3000);
  assert.equal(androidVersionCode('12.34.567'), 12034567);
  assert.throws(() => androidVersionCode('0.1000.0'), /minor \/ patch < 1000/);
  assert.throws(() => androidVersionCode('0.2.1000'), /minor \/ patch < 1000/);
  assert.throws(() => androidVersionCode('v0.2.3'), /无效版本号/);
});

test('androidAssetNames：Note_<version>_arm64-v8a.apk + SHA256SUMS.txt', () => {
  assert.deepEqual(androidAssetNames('0.2.3'), { apk: 'Note_0.2.3_arm64-v8a.apk', sha256: 'SHA256SUMS.txt' });
});

test('parseApkBadging 解析真实 aapt2 输出：包名 / 版本 / 架构 / 权限', () => {
  const parsed = parseApkBadging(BADGING);
  assert.deepEqual(parsed, {
    packageName: 'com.note.mobile',
    versionCode: 2003,
    versionName: '0.2.3',
    nativeCodes: ['arm64-v8a'],
    minSdk: 26,
    targetSdk: 37,
    permissions: ['android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS'],
  });
  assert.equal(parseApkBadging('garbage'), null);
});

test('parseApkSignature：必须 Verifies 且有 v2+ 方案；仅 v1 不算通过', () => {
  assert.deepEqual(parseApkSignature(SIGNED), { verified: true, schemes: ['v2'], strongSchemes: ['v2'] });
  const v1Only = parseApkSignature(
    'Verifies\nVerified using v1 scheme (JAR signing): true\nVerified using v2 scheme (APK Signature Scheme v2): false\n',
  );
  assert.equal(v1Only.verified, false);
  assert.deepEqual(v1Only.schemes, ['v1']);
  assert.equal(parseApkSignature('DOES NOT VERIFY').verified, false);
});

test('verifyApkMetadata：正常通过；错误包名 / 版本 / versionCode / 架构 / 签名 / 缺权限逐条报错', () => {
  const badging = parseApkBadging(BADGING);
  const signature = parseApkSignature(SIGNED);
  assert.deepEqual(verifyApkMetadata({ version: '0.2.3', badging, signature }), []);

  assert.deepEqual(verifyApkMetadata({ version: '0.2.3', badging: null, signature }), [
    '无法解析 aapt2 dump badging 输出',
  ]);
  const wrong = verifyApkMetadata({
    version: '0.2.4',
    badging,
    signature: { verified: false, schemes: ['v1'], strongSchemes: [] },
  });
  assert.ok(wrong.some((i) => i.includes('versionName 应为 0.2.4')));
  assert.ok(wrong.some((i) => i.includes('versionCode 应为 2004')));
  assert.ok(wrong.some((i) => i.includes('v2+ 签名')));

  const x86 = verifyApkMetadata({
    version: '0.2.3',
    badging: { ...badging, packageName: 'com.example', nativeCodes: ['x86_64'], permissions: [] },
    signature,
  });
  assert.ok(x86.some((i) => i.includes('包名应为 com.note.mobile')));
  assert.ok(x86.some((i) => i.includes('缺少 arm64-v8a 原生库')));
  assert.ok(x86.some((i) => i.includes('缺少 android.permission.INTERNET')));
  assert.ok(x86.some((i) => i.includes('缺少 android.permission.POST_NOTIFICATIONS')));
});

test('parseSha256Sums 与 verifyApkAssets：哈希一致通过，缺文件 / 哈希不符报错', () => {
  const hash = 'a'.repeat(64);
  const sums = `${hash}  Note_0.2.3_arm64-v8a.apk\n${'b'.repeat(64)}  other.bin\n`;
  assert.equal(parseSha256Sums(sums).get('Note_0.2.3_arm64-v8a.apk'), hash);
  assert.equal(parseSha256Sums(sums).get('other.bin'), 'b'.repeat(64));

  const names = ['Note_0.2.3_arm64-v8a.apk', 'SHA256SUMS.txt'];
  assert.deepEqual(verifyApkAssets({ version: '0.2.3', fileNames: names, sums, apkSha256: hash }), []);
  const issues = verifyApkAssets({ version: '0.2.3', fileNames: ['SHA256SUMS.txt'], sums, apkSha256: null });
  assert.ok(issues.some((i) => i.includes('缺少 APK：Note_0.2.3_arm64-v8a.apk')));
  const mismatch = verifyApkAssets({ version: '0.2.3', fileNames: names, sums, apkSha256: 'c'.repeat(64) });
  assert.ok(mismatch.some((i) => i.includes('SHA256 与 SHA256SUMS.txt 不一致')));
  const missingSums = verifyApkAssets({
    version: '0.2.3',
    fileNames: ['Note_0.2.3_arm64-v8a.apk'],
    sums: '',
    apkSha256: hash,
  });
  assert.ok(missingSums.some((i) => i.includes('缺少校验文件：SHA256SUMS.txt')));
});

test('CLI：stage / verify-assets / version-code 端到端（临时目录，不依赖 Android SDK）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'note-android-assets-'));
  try {
    const raw = join(dir, 'app-universal-release.apk');
    writeFileSync(raw, 'fake-apk-bytes');
    const out = join(dir, 'dist-apk');
    execFileSync(
      process.execPath,
      ['scripts/android-release.mjs', 'stage', '--apk', raw, '--version', '0.2.3', '--out', out],
      {
        cwd: process.cwd(),
      },
    );
    const sums = readFileSync(join(out, 'SHA256SUMS.txt'), 'utf8');
    assert.match(sums, /^[0-9a-f]{64}  Note_0\.2\.3_arm64-v8a\.apk\n$/);
    const verify = execFileSync(
      process.execPath,
      ['scripts/android-release.mjs', 'verify-assets', '--dir', out, '--version', '0.2.3'],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    assert.match(verify, /OK Note_0\.2\.3_arm64-v8a\.apk/);
    const code = execFileSync(process.execPath, ['scripts/android-release.mjs', 'version-code', '--version', '0.2.3'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    });
    assert.equal(code.trim(), '2003');
    // debug 包：命名带 -debug，哈希写进同一份 SHA256SUMS.txt
    const debugOut = join(dir, 'debug-apk');
    execFileSync(
      process.execPath,
      ['scripts/android-release.mjs', 'stage', '--apk', raw, '--version', '0.2.3', '--out', debugOut, '--debug'],
      { cwd: process.cwd() },
    );
    assert.match(readFileSync(join(debugOut, 'SHA256SUMS.txt'), 'utf8'), /Note_0\.2\.3_arm64-v8a-debug\.apk/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
