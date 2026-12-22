import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cleanInline, parseChangelog, summarizeDetail } from './changelog.ts';

const SAMPLE = `# Changelog

简介段落不属于任何版本。

## [Unreleased]

### Added

- **M9-02 视觉与交互再打磨**：完成：新增 \`--sheen\` 令牌；验证：\`pnpm verify\` 全绿。
- 没有加粗标题的普通条目：保持原文。

### Changed

- **M2 同步与云（M2-01–M2-05）**：
  - **鉴权与安全边界**：Origin 白名单与 **最小权限**。
  - **同步状态机对齐**：冲突副本。

### Pending（不虚构为已完成）

- 不该出现在更新日志里的待办。

## [0.2.0] - 2026-12-18

### Fixed

- **修复搜索排序**：按相关度与时间切换。
`;

describe('更新日志解析（CHANGELOG.md → 界面版本列表）', () => {
  it('解析未发布与已发布版本，保留顺序、日期和未发布标记', () => {
    const releases = parseChangelog(SAMPLE);
    expect(releases.map((r) => [r.version, r.unreleased, r.date])).toEqual([
      ['', true, null],
      ['0.2.0', false, '2026-12-18'],
    ]);
    expect(releases[0]?.groups.map((g) => g.title)).toEqual(['新增', '变更']);
    expect(releases[1]?.groups.map((g) => g.title)).toEqual(['修复']);
  });

  it('去掉任务编号、加粗、反引号与链接记号，子条目并入说明', () => {
    const [unreleased] = parseChangelog(SAMPLE);
    const added = unreleased?.groups[0]?.items ?? [];
    expect(added[0]?.title).toBe('视觉与交互再打磨');
    expect(added[0]?.detail).toBe('完成：新增 --sheen 令牌；验证：pnpm verify 全绿。');
    expect(added[1]?.title).toBe('没有加粗标题的普通条目：保持原文。');
    expect(added[1]?.detail).toBe('');
    const changed = unreleased?.groups[1]?.items ?? [];
    expect(changed[0]?.title).toBe('同步与云（M2-01–M2-05）');
    expect(changed[0]?.detail.split('\n')).toEqual([
      '鉴权与安全边界：Origin 白名单与 最小权限。',
      '同步状态机对齐：冲突副本。',
    ]);
  });

  it('跳过 Pending 待办小节与版本之前的简介', () => {
    const releases = parseChangelog(SAMPLE);
    expect(releases[0]?.groups.some((g) => g.title === '待办')).toBe(false);
    expect(JSON.stringify(releases)).not.toContain('待办');
    expect(JSON.stringify(releases)).not.toContain('简介段落');
  });

  it('summary 去掉「完成：」前缀、验证 / 偏差备注与纯工程分句，只留面向用户的短句', () => {
    expect(summarizeDetail('完成：新增 --sheen 令牌；验证：pnpm verify 全绿。')).toBe('新增 --sheen 令牌');
    expect(summarizeDetail('完成：支持按标签导出；新增 e2e 用例与单测；偏差：无。')).toBe('支持按标签导出');
    const [unreleased] = parseChangelog(SAMPLE);
    expect(unreleased?.groups[0]?.items[0]?.summary).toBe('新增 --sheen 令牌');
    expect(unreleased?.groups[0]?.items[1]?.summary).toBe('');
  });

  it('行内 Markdown 清理：链接只留文字、反引号去掉、多余空白折叠', () => {
    expect(cleanInline('见 [ADR-0017](docs/adr/0017.md) 与 `LocalDb`  说明')).toBe('见 ADR-0017 与 LocalDb 说明');
  });

  it('仓库里的 CHANGELOG.md 可解析且每条都有非空标题', () => {
    const markdown = readFileSync(new URL('../../../../../CHANGELOG.md', import.meta.url), 'utf8');
    const releases = parseChangelog(markdown);
    expect(releases.length).toBeGreaterThan(0);
    for (const release of releases) {
      for (const group of release.groups) {
        expect(group.items.length).toBeGreaterThan(0);
        for (const item of group.items) expect(item.title.length).toBeGreaterThan(0);
      }
    }
  });
});