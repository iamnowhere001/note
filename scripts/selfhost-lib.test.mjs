import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLACEHOLDER_DB_ID,
  findD1IdByName,
  formatDoctorTable,
  generateSetupToken,
  isAlreadyExistsError,
  isRealDatabaseId,
  mergeEnv,
  migrationsPendingCount,
  parseBookmark,
  parseD1ListOutput,
  parseDeployUrl,
  parseEnvFile,
  parseProcedureVersion,
  parseSelfhostConfig,
  renderEnvFile,
  renderSelfhostConfig,
  summarizeDoctor,
} from './selfhost-lib.mjs';

test('renderSelfhostConfig 生成的配置可被解析回同一组值，且不含真实账号资源 ID', () => {
  const text = renderSelfhostConfig({ databaseId: '11111111-2222-3333-4444-555555555555' });
  const parsed = parseSelfhostConfig(text);
  assert.equal(parsed.workerName, 'note');
  assert.equal(parsed.databaseId, '11111111-2222-3333-4444-555555555555');
  assert.equal(parsed.databaseName, 'note-db');
  assert.match(text, /run_worker_first = \["\/", "\/api\/\*", "\/setup", "\/pair"\]/);
  assert.match(text, /\[version_metadata\]/);
  assert.ok(!text.includes('r2_buckets'));
  assert.match(text, /migrations_dir = "migrations"/);
  assert.ok(!text.includes('REPLACE_WITH'));
});

test('isRealDatabaseId 拒绝占位值与空值', () => {
  assert.equal(isRealDatabaseId(PLACEHOLDER_DB_ID), false);
  assert.equal(isRealDatabaseId(''), false);
  assert.equal(isRealDatabaseId(null), false);
  assert.equal(isRealDatabaseId('11111111-2222-3333-4444-555555555555'), true);
});

test('parseD1ListOutput 兼容 JSON 数组、result 包裹与纯文本表格', () => {
  const id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  assert.deepEqual(parseD1ListOutput(JSON.stringify([{ uuid: id, name: 'note-db' }])), [{ id, name: 'note-db' }]);
  assert.deepEqual(parseD1ListOutput(JSON.stringify({ result: [{ id, name: 'note-db' }] })), [{ id, name: 'note-db' }]);
  assert.deepEqual(parseD1ListOutput(`${id}  note-db  active`), [{ id, name: 'note-db' }]);
  assert.deepEqual(parseD1ListOutput('not json'), []);
  assert.equal(findD1IdByName(JSON.stringify([{ uuid: id, name: 'note-db' }]), 'note-db'), id);
  assert.equal(findD1IdByName(JSON.stringify([{ uuid: id, name: 'other' }]), 'note-db'), null);
});

test('幂等判定与输出解析', () => {
  assert.equal(isAlreadyExistsError('A database with that name already exists'), true);
  assert.equal(isAlreadyExistsError('code: 10004'), true);
  assert.equal(isAlreadyExistsError('network timeout'), false);
  assert.equal(parseDeployUrl('Uploaded\nPublished https://note.example.workers.dev (1.2 sec)'), 'https://note.example.workers.dev');
  assert.equal(parseDeployUrl('no url here'), null);
  assert.equal(parseBookmark('{"bookmark":"abc123def456"}'), 'abc123def456');
  assert.equal(parseBookmark('bookmark: xyz987uvw654'), 'xyz987uvw654');
  assert.equal(
    parseBookmark("⚠️ The current bookmark is '0000032f-00000000-0000514e-5e370ad009a84500f31211d7bc2b085b'"),
    '0000032f-00000000-0000514e-5e370ad009a84500f31211d7bc2b085b',
  );
  assert.equal(parseBookmark('none'), null);
  assert.equal(parseProcedureVersion('export const PROTOCOL = 1;'), 1);
  assert.equal(parseProcedureVersion('nope'), null);
  assert.equal(migrationsPendingCount('No migrations to apply!'), 0);
  assert.equal(migrationsPendingCount('│ 0002_backups.sql │ not yet applied │'), 1);
});

test('env 文件读写保留已有键并覆盖更新键', () => {
  const existing = parseEnvFile('# 注释\nSETUP_TOKEN=old\nWORKER_URL=https://a.workers.dev\n');
  assert.deepEqual(existing, { SETUP_TOKEN: 'old', WORKER_URL: 'https://a.workers.dev' });
  const merged = mergeEnv(existing, { SETUP_TOKEN: 'new', D1_DATABASE_ID: 'id' });
  const text = renderEnvFile(merged);
  assert.deepEqual(parseEnvFile(text), {
    SETUP_TOKEN: 'new',
    WORKER_URL: 'https://a.workers.dev',
    D1_DATABASE_ID: 'id',
  });
  assert.notEqual(generateSetupToken(), generateSetupToken());
  assert.ok(generateSetupToken().length >= 24);
});

test('summarizeDoctor：任一 fail 退出码 1；只有 warn 退出码 0', () => {
  assert.equal(summarizeDoctor([{ status: 'pass' }, { status: 'warn' }]).exitCode, 0);
  assert.equal(summarizeDoctor([{ status: 'pass' }, { status: 'warn' }]).verdict, 'warn');
  const bad = summarizeDoctor([{ status: 'pass' }, { status: 'fail' }]);
  assert.equal(bad.exitCode, 1);
  assert.equal(bad.counts.fail, 1);
  assert.match(
    formatDoctorTable([{ name: '配置', status: 'pass', detail: 'ok' }]),
    /\[PASS\] 配置：ok/,
  );
});