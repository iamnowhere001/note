import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseChangelog, summarizeDetail } from './changelog.ts';
import { CHANGELOG_DIGESTS, digestRelease } from './changelogDigest.ts';

const DEV_WORDING = /pnpm|verify|e2e|单测|测试|快照|首屏|红线|守卫|axe|M\d+-\d+|\.tsx?\b|\.css\b/i;

describe('更新日志摘要（CHANGELOG.md → 面向用户的版本亮点）', () => {
  it('每个已发布版本都有提炼摘要：一句主题 + 少量短亮点，不出现开发备注', () => {
    const markdown = readFileSync(new URL('../../../../../CHANGELOG.md', import.meta.url), 'utf8');
    const released = parseChangelog(markdown).filter((r) => !r.unreleased && r.version);
    expect(released.length).toBeGreaterThan(0);
    for (const release of released) {
      const digest = CHANGELOG_DIGESTS[release.version];
      expect(digest, `missing digest for ${release.version}`).toBeTruthy();
      expect(digest!.tagline.length).toBeGreaterThan(4);
      const items = digest!.groups.flatMap((g) => g.items);
      expect(items.length).toBeGreaterThan(0);
      expect(items.length).toBeLessThanOrEqual(12);
      for (const item of items) {
        expect(item.title.trim().length).toBeGreaterThan(0);
        expect(item.text.length).toBeLessThanOrEqual(72);
        expect(DEV_WORDING.test(`${item.title}${item.text}`), `${release.version} ${item.title}`).toBe(false);
      }
    }
  });

  it('未收录的新版本自动回退为从 CHANGELOG.md 精简的条目', () => {
    const [release] = parseChangelog(
      '## [9.9.9] - 2027-01-01\n\n### Added\n\n- **新的本机搜索体验**：完成：新增 `localSearch` 引擎；验证：`pnpm verify` 全绿；偏差：无。\n',
    );
    const digest = digestRelease(release!);
    expect(digest.groups[0]?.title).toBe('新增');
    expect(digest.groups[0]?.items[0]?.title).toBe('新的本机搜索体验');
    expect(digest.groups[0]?.items[0]?.text).toBe('新增 localSearch 引擎');
  });

  it('未收录的新版本不带亮点时给出空说明', () => {
    const [release] = parseChangelog('## [0.0.1] - 2027-01-01\n\n### Added\n\n- **甲**：\n- **乙**：说明\n');
    const digest = digestRelease(release!);
    expect(digest.groups[0]?.items.map((it) => it.text)).toEqual(['', '说明']);
    expect(summarizeDetail('')).toBe('');
  });
});
