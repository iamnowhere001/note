import { describe, expect, it } from 'vitest';
import { parseReleaseNotes } from './releaseNotes.ts';

describe('更新说明解析', () => {
  it('从 CHANGELOG 段落里提取条目：去掉标题、加粗与行内代码标记', () => {
    const notes = `### Added
- **M23-01 macOS 更新体验**：下载支持取消与速度估算。
- 修复未知总大小时的进度条。

### Fixed
- 重启前落盘窗口位置。`;
    expect(parseReleaseNotes(notes)).toEqual([
      'M23-01 macOS 更新体验：下载支持取消与速度估算。',
      '修复未知总大小时的进度条。',
      '重启前落盘窗口位置。',
    ]);
  });

  it('没有列表条目时退化为普通文本行（兼容旧版一行说明）', () => {
    expect(parseReleaseNotes('Note v0.2.0')).toEqual(['Note v0.2.0']);
  });

  it('空值、纯标题与空白返回空数组', () => {
    expect(parseReleaseNotes(null)).toEqual([]);
    expect(parseReleaseNotes(undefined)).toEqual([]);
    expect(parseReleaseNotes('')).toEqual([]);
    expect(parseReleaseNotes('# Changelog\n\n### Added')).toEqual([]);
  });

  it('每条截断到 140 字符，最多保留 12 条', () => {
    const long = `- ${'长'.repeat(200)}`;
    const parsedLong = parseReleaseNotes(long);
    expect(parsedLong).toHaveLength(1);
    expect([...parsedLong[0]!]).toHaveLength(141);
    expect(parsedLong[0]!.endsWith('…')).toBe(true);

    const many = Array.from({ length: 20 }, (_, i) => `- 第 ${i + 1} 条`).join('\n');
    const parsedMany = parseReleaseNotes(many);
    expect(parsedMany).toHaveLength(12);
    expect(parsedMany[0]).toBe('第 1 条');
    expect(parsedMany[11]).toBe('第 12 条');
  });

  it('缩进的子条目也按独立条目解析，连续空白折叠为一个空格', () => {
    const notes = '- 主条目\n  - 子条目   带  多余空格';
    expect(parseReleaseNotes(notes)).toEqual(['主条目', '子条目 带 多余空格']);
  });
});