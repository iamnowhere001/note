import { describe, expect, it } from 'vitest';
import { searchRecovery } from './searchRecovery.ts';

describe('搜索零结果恢复选项（searchRecovery）', () => {
  it('纯文字：没有可去掉的筛选条件，写一张沿用原文字', () => {
    expect(searchRecovery('睡眠质量')).toEqual({ relaxQuery: null, writeText: '睡眠质量' });
  });

  it('关键词 + 筛选条件：放宽为只搜关键词，写一张不带语法片段', () => {
    expect(searchRecovery('睡眠 has:image')).toEqual({ relaxQuery: '睡眠', writeText: '睡眠' });
    expect(searchRecovery('读书 is:pinned after:2026-01-01')).toEqual({ relaxQuery: '读书', writeText: '读书' });
  });

  it('只有筛选条件：既不能放宽也不能写，交给清空', () => {
    expect(searchRecovery('has:image')).toEqual({ relaxQuery: null, writeText: null });
    expect(searchRecovery('is:pinned before:2026-02-01')).toEqual({ relaxQuery: null, writeText: null });
  });

  it('只有标签：写一张保留这个标签，但不提供只留关键词的放宽', () => {
    expect(searchRecovery('#不存在的标签')).toEqual({ relaxQuery: null, writeText: '#不存在的标签' });
  });

  it('标签 + 关键词：放宽去掉标签只留关键词，写一张保留两者', () => {
    expect(searchRecovery('#读书 卡片笔记')).toEqual({ relaxQuery: '卡片笔记', writeText: '#读书 卡片笔记' });
  });

  it('多余空白折叠成一个空格；日期筛选写法不对也不当成关键词', () => {
    expect(searchRecovery('  卡片   笔记  ')).toEqual({ relaxQuery: null, writeText: '卡片 笔记' });
    expect(searchRecovery('卡片 after:不是日期')).toEqual({ relaxQuery: null, writeText: '卡片' });
  });

  it('空查询没有任何恢复选项', () => {
    expect(searchRecovery('   ')).toEqual({ relaxQuery: null, writeText: null });
  });
});
