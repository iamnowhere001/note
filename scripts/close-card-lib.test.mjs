import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendCardTail,
  parseChecklist,
  pointIndexToArchive,
  rewriteLinksForArchive,
  updateIndexStatus,
  upsertChangelog,
  validateChangelogLine,
  parseTier,
  validateTierArtifacts,
  evaluateGate,
  hasBigCardNote,
  parseDeclaredScale,
  validateBigCardArtifacts,
} from './close-card-lib.mjs';

test('parseChecklist 区分已勾与未勾的验收项', () => {
  const card = ['- [x] 第一条', '- [ ] 第二条', '- [X] 第三条', '- [ ]   第四条  ', '普通行'].join('\n');
  const { checked, unchecked } = parseChecklist(card);
  assert.equal(checked, 2);
  assert.deepEqual(unchecked, ['第二条', '第四条']);
});

test('validateChangelogLine 只接受用户语言的一句话（≤ 2 行）', () => {
  assert.equal(validateChangelogLine('设置里可以按标签导出 Markdown，导出前可预览范围。'), null);
  assert.equal(validateChangelogLine('导入前先预览内容与校验结果。\n支持覆盖或合并两种方式。'), null);
  assert.match(validateChangelogLine(''), /缺少/);
  assert.match(validateChangelogLine('pnpm verify 全绿，新增 16 例单测'), /命令|测试术语/);
  assert.match(validateChangelogLine('新增 backupImport.ts 与 ADR-0040'), /内部编号|文件路径/);
  assert.match(validateChangelogLine('偏差：未整仓提交'), /工程日志用语/);
  assert.match(validateChangelogLine('三行\n两行\n一行'), /最多 2 行/);
  assert.match(validateChangelogLine('字'.repeat(161)), /≤ 160/);
  assert.match(validateChangelogLine('- 列表符号开头'), /列表符号/);
});

test('appendCardTail 追加尾注、清掉占位符且重复执行幂等', () => {
  const card = '# M1-01 · 标签\n\n## 验收标准\n- [x] 一条\n\n## 实际改动与偏差\n\n（完成后追加 ≤ 3 行）\n';
  const once = appendCardTail(card, '完成：加了标签补全');
  assert.equal(once.changed, true);
  assert.match(once.content, /## 实际改动与偏差\n\n完成：加了标签补全\n$/);
  assert.doesNotMatch(once.content, /完成后追加/);
  const twice = appendCardTail(once.content, '完成：加了标签补全');
  assert.equal(twice.changed, false);
});

test('appendCardTail 在 --force 且存在未勾项时自动记偏差', () => {
  const card = '# M1-02 · 某卡\n\n## 实际改动与偏差\n\n（完成后追加）\n';
  const out = appendCardTail(card, '完成：主体已做', { force: true, uncheckedCount: 2 });
  assert.match(out.content, /完成：主体已做\n偏差：验收未勾 2 项/);
});

test('updateIndexStatus 把进行中改为已完成并保留既有括注', () => {
  const index = [
    '| [M1-01](M1-01-x.md) | 标签 | 进行中 |',
    '| [M1-02](M1-02-x.md) | 同步 | 已完成（R2 来源未实跑） |',
  ].join('\n');
  const a = updateIndexStatus(index, 'M1-01', {});
  assert.match(a.content, /\| 已完成 \|/);
  const b = updateIndexStatus(index, 'M1-02', {});
  assert.match(b.content, /已完成（R2 来源未实跑）/);
  assert.equal(b.content, index);
  const c = updateIndexStatus(index, 'M1-01', { override: '已完成（验收未勾 2 项）' });
  assert.match(c.content, /\| 已完成（验收未勾 2 项） \|/);
});

test('upsertChangelog 在 Unreleased 的 Added 下插入条目且幂等', () => {
  const src = '# Changelog\n\n## [Unreleased]\n\n### Changed\n\n- 旧条目\n\n## [0.1.0] - 2026-12-20\n\n### Added\n\n- 历史\n';
  const first = upsertChangelog(src, { id: 'M9-01', title: '某能力', line: '可以按标签导出了。' });
  assert.match(first.content, /## \[Unreleased\]\n\n### Added\n\n- \*\*某能力\*\*：可以按标签导出了。\n\n### Changed/);
  assert.match(first.content, /## \[0\.1\.0\] - 2026-12-20\n\n### Added\n\n- 历史/);
  const again = upsertChangelog(first.content, { id: 'M9-01', title: '某能力', line: '可以按标签导出了。' });
  assert.equal(again.content, first.content);
  assert.match(again.note, /已有该卡条目/);
});

test('upsertChangelog 忽略引用中反引号提到的 ## [Unreleased]', () => {
  const src = '# Changelog\n\n> 写作规则：`## [Unreleased]` 只写用户可感知的变化。\n\n## [Unreleased]\n\n### Changed\n\n- 旧条目\n\n## [0.1.0] - 2026-12-20\n';
  const out = upsertChangelog(src, { id: 'M9-03', title: '某能力', line: '一句话。' });
  assert.match(out.content, /> 写作规则：`## \[Unreleased\]` 只写用户可感知的变化。\n\n## \[Unreleased\]\n\n### Added\n\n- \*\*某能力\*\*：一句话。\n\n### Changed/);
});

test('upsertChangelog 在缺少 Added 段时新建', () => {
  const src = '# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-12-20\n';
  const out = upsertChangelog(src, { id: 'M9-02', title: '能力', line: '一句话。' });
  assert.match(out.content, /## \[Unreleased\]\n\n### Added\n\n- \*\*能力\*\*：一句话。\n/);
});

test('parseTier 识别档位，validateTierArtifacts 只拦截缺少拆解或证据的 L 档', () => {
  assert.equal(parseTier('# x\n档位：L\n'), 'L');
  assert.equal(parseTier('# x\n档位：M\n'), 'M');
  assert.equal(parseTier('# x\n'), null);
  assert.equal(validateTierArtifacts('# x\n档位：M\n'), null);

  const emptyL = [
    '# M1-01 · 复杂卡',
    '档位：L',
    '',
    '## 拆解与依赖（L 档必填）',
    '',
    '| 步 | 子目标 | 涉及文件 | 本步验证 | 依赖 |',
    '|---|---|---|---|---|',
    '| 1 | <单一子目标> | <路径> | <测试> | — |',
    '',
    '## 验收证据（L 档必填）',
    '',
    '- <验收项 → 证据>',
    '',
  ].join('\n');
  assert.match(validateTierArtifacts(emptyL) ?? '', /拆解与依赖/);

  const noEvidence = emptyL.replace('| 1 | <单一子目标> | <路径> | <测试> | — |', '| 1 | 加索引 | a.ts | 单测通过 | — |');
  assert.match(validateTierArtifacts(noEvidence) ?? '', /验收证据/);

  const filled = noEvidence.replace('- <验收项 → 证据>', '- 边界单测：空输入返回 null');
  assert.equal(validateTierArtifacts(filled), null);
});

test('归档时链接多退一层、索引链接改到 archive/', () => {
  const card = '上游：[视觉](../design/visual-system.md) 与 [ADR](../adr/0033-x.md)';
  assert.equal(rewriteLinksForArchive(card), '上游：[视觉](../../design/visual-system.md) 与 [ADR](../../adr/0033-x.md)');
  const index = '| [M9-01](M9-01-x.md) | 某卡 | 已完成 |\n| [M9-02](M9-02-y.md) | 另一张 | 进行中 |';
  const out = pointIndexToArchive(index, 'M9-01', 'M9-01-x.md');
  assert.equal(out.changed, true);
  assert.match(out.content, /\| \[M9-01\]\(archive\/M9-01-x\.md\) \| 某卡 \| 已完成 \|/);
  assert.match(out.content, /\| \[M9-02\]\(M9-02-y\.md\) \| 另一张 \| 进行中 \|/);
  assert.equal(pointIndexToArchive(out.content, 'M9-01', 'M9-01-x.md').changed, false);
});

test('evaluateGate 对 M/L 卡做证据门硬校验：缺失 / 过期 / 未过都拦截，白名单命中才放行', () => {
  assert.equal(evaluateGate({ tier: 'S', gate: null, head: 'aaa' }).status, 'skip');
  const missing = evaluateGate({ tier: 'M', gate: null, head: 'aaa' });
  assert.equal(missing.status, 'missing');
  assert.equal(missing.blocking, true);
  assert.match(missing.warning, /verify:full/);
  const ok = evaluateGate({ tier: 'L', gate: { head: 'aaa', ok: true }, head: 'aaa' });
  assert.equal(ok.status, 'ok');
  assert.equal(ok.blocking, false);
  assert.equal(ok.warning, null);
  const stale = evaluateGate({ tier: 'M', gate: { head: 'old1234', ok: true }, head: 'new5678' });
  assert.equal(stale.status, 'stale');
  assert.equal(stale.blocking, true);
  assert.match(stale.warning, /重跑 pnpm verify:full/);
  const failed = evaluateGate({ tier: 'M', gate: { head: 'aaa', ok: false, failedSteps: ['test:e2e'], failedCases: ['chromium e2e/experience.spec.ts:36:3'] }, head: 'aaa' });
  assert.equal(failed.status, 'failed');
  assert.equal(failed.blocking, true);
  assert.deepEqual(failed.unwhitelisted, ['chromium e2e/experience.spec.ts:36:3']);
  assert.match(failed.warning, /未通过/);
  assert.match(failed.warning, /experience\.spec\.ts:36/);

  // 白名单命中（未过期）→ 放行
  const whitelisted = evaluateGate({
    tier: 'M',
    gate: { head: 'aaa', ok: false, failedSteps: ['test:e2e'], failedCases: ['chromium e2e/experience.spec.ts:36:3'] },
    head: 'aaa',
    whitelist: [{ case: 'experience.spec.ts:36', card: 'M155-01', expires: '2027-02-01' }],
    today: '2027-01-02',
  });
  assert.equal(whitelisted.status, 'whitelisted');
  assert.equal(whitelisted.blocking, false);
  assert.match(whitelisted.warning, /白名单/);

  // 白名单过期 → 不再放行
  const expired = evaluateGate({
    tier: 'M',
    gate: { head: 'aaa', ok: false, failedSteps: ['test:e2e'], failedCases: ['chromium e2e/experience.spec.ts:36:3'] },
    head: 'aaa',
    whitelist: [{ case: 'experience.spec.ts:36', card: 'M155-01', expires: '2026-12-31' }],
    today: '2027-01-02',
  });
  assert.equal(expired.status, 'failed');
  assert.equal(expired.blocking, true);

  // 非 E2E 步骤失败不可用白名单豁免
  const verifyFail = evaluateGate({
    tier: 'L',
    gate: { head: 'aaa', ok: false, failedSteps: ['verify'], failedCases: [] },
    head: 'aaa',
    whitelist: [{ case: 'anything', card: 'M1-01', expires: '2099-01-01' }],
    today: '2027-01-02',
  });
  assert.equal(verifyFail.status, 'failed');
  assert.equal(verifyFail.blocking, true);
});

test('大卡说明：声明超阈值缺「## 规模说明」或字段为占位时拒绝，三段齐全放行', () => {
  const small = '# M1-01 · 小卡\n档位：M\n\n## 规模 / 风险\n约 8 文件 / 200 行；风险：无\n';
  assert.deepEqual(parseDeclaredScale(small), { files: 8, lines: 200 });
  assert.equal(validateBigCardArtifacts(small), null);
  assert.equal(hasBigCardNote(small), false);

  const bigMissing = small.replace('约 8 文件 / 200 行', '约 30 文件 / 2000 行');
  const missing = validateBigCardArtifacts(bigMissing);
  assert.match(missing, /规模说明/);

  const bigPlaceholder = `${bigMissing}\n## 规模说明\n- 为何不拆：<理由>\n- 回滚顺序：先回滚 B 再 A\n- 每步验证：单测 + verify\n`;
  assert.match(validateBigCardArtifacts(bigPlaceholder), /为何不拆/);
  assert.equal(hasBigCardNote(bigPlaceholder), false);

  const boldLabels = `${bigMissing}\n## 规模说明\n- **为何不拆**：粒度一致\n- **回滚顺序**：整体 revert\n- **每步验证**：单测 + verify\n`;
  assert.equal(validateBigCardArtifacts(boldLabels), null);
  assert.equal(hasBigCardNote(boldLabels), true);

  const bigOk = `${bigMissing}\n## 规模说明\n- 为何不拆：同一张表与同步协议需一起改，拆开会破坏中间态\n- 回滚顺序：先撤 3 再撤 2\n- 每步验证：每步单测 + pnpm check\n`;
  assert.equal(validateBigCardArtifacts(bigOk), null);
  assert.equal(hasBigCardNote(bigOk), true);

  const smallWithNote = `${small}\n## 规模说明\n- 为何不拆：<待填>\n- 回滚顺序：—\n- 每步验证：—\n`;
  assert.ok(validateBigCardArtifacts(smallWithNote), '写了规模说明但没填完整也要拒绝');
});
