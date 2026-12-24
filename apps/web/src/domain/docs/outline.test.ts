import { describe, expect, it } from 'vitest';
import { pickActiveHeading, pickHeadingTarget, type OutlineEntry } from './outline.ts';

const toc: OutlineEntry[] = [
  { id: 'intro', depth: 1, text: '引言' },
  { id: 'install', depth: 2, text: '安装' },
  { id: 'use', depth: 2, text: '使用' },
];

describe('标题锚点目标', () => {
  it('命中返回 id，未知 slug 或空返回 null', () => {
    expect(pickHeadingTarget(toc, 'install')).toBe('install');
    expect(pickHeadingTarget(toc, 'missing')).toBeNull();
    expect(pickHeadingTarget(toc, null)).toBeNull();
    expect(pickHeadingTarget([], 'x')).toBeNull();
  });
});

describe('大纲滚动高亮', () => {
  it('选最后一个已越过顶部偏移的标题', () => {
    expect(pickActiveHeading(toc, [-200, 160, 400], 120)).toBe('intro');
    expect(pickActiveHeading(toc, [-400, -10, 160], 120)).toBe('install');
    expect(pickActiveHeading(toc, [-500, -200, 60], 120)).toBe('use');
  });

  it('还没滚到任何标题时高亮第一个；空大纲返回 null', () => {
    expect(pickActiveHeading(toc, [200, 400, 600], 120)).toBe('intro');
    expect(pickActiveHeading([], [], 120)).toBeNull();
  });

  it('缺失位置的标题跳过，不影响已命中项', () => {
    expect(pickActiveHeading(toc, [-10, null, 400], 120)).toBe('intro');
  });
});
