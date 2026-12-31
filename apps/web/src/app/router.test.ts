import { describe, expect, it } from 'vitest';
import type { NavKey } from './router.ts';
import {
  categoryHash,
  dateHash,
  docsDocHash,
  docsKbHash,
  parseHash,
  remountKeyOf,
  viewKeyOf,
  weeklyHash,
} from './router.ts';

const plain = (view: NavKey) => ({
  view,
  tagKey: null,
  focusId: null,
  topicId: null,
  dateKey: null,
  weekKey: null,
  categoryKey: null,
  learnId: null,
});

describe('hash 路由解析', () => {
  it('识别各视图与带编码的标签 / 主题 / 定位笔记', () => {
    expect(parseHash('')).toEqual(plain('all'));
    expect(parseHash('#/review')).toEqual(plain('review'));
    expect(parseHash('#/weekly')).toEqual(plain('weekly'));
    expect(parseHash('#/conflicts')).toEqual(plain('conflicts'));
    expect(parseHash('#/settings')).toEqual(plain('settings'));
    // 旧深链 #/trash 并入设置弹窗（SettingsView 按 hash 落到回收站分区）
    expect(parseHash('#/trash')).toEqual(plain('settings'));
    expect(parseHash('#/trash?from=home')).toEqual(plain('settings'));
    expect(parseHash('#/capsules')).toEqual(plain('capsules'));
    expect(parseHash('#/onthisday')).toEqual(plain('onthisday'));
    expect(parseHash('#/tags/%E5%B7%A5%E4%BD%9C%2F%E8%AE%B0%E5%BD%95')).toEqual({
      ...plain('tag'),
      tagKey: '工作/记录',
    });
    expect(parseHash('#/note/abc-123')).toEqual({ ...plain('all'), focusId: 'abc-123' });
    expect(parseHash('#/topic/topic-1')).toEqual({ ...plain('topic'), topicId: 'topic-1' });
    expect(parseHash('#/topic/%E4%B8%BB%E9%A2%98%201')).toEqual({
      ...plain('topic'),
      topicId: '主题 1',
    });
  });

  it('分类筛选路由：无标签 / 有图片 / 有链接进入全部笔记并筛选，非法键回落全部', () => {
    expect(parseHash(categoryHash('untagged'))).toEqual({ ...plain('all'), categoryKey: 'untagged' });
    expect(parseHash('#/category/has-image')).toEqual({ ...plain('all'), categoryKey: 'has-image' });
    expect(parseHash('#/category/has-link')).toEqual({ ...plain('all'), categoryKey: 'has-link' });
    expect(parseHash('#/category/has-video')).toEqual(plain('all'));
    expect(parseHash('#/category/')).toEqual(plain('all'));
    expect(categoryHash('has-link')).toBe('#/category/has-link');
  });

  it('热力日期路由：合法日期进入全部笔记并按日筛选，非法日期回落全部', () => {
    expect(parseHash(dateHash('2026-12-21'))).toEqual({ ...plain('all'), dateKey: '2026-12-21' });
    expect(parseHash('#/date/2026-02-30')).toEqual(plain('all'));
    expect(parseHash('#/date/2026-2-3')).toEqual(plain('all'));
    expect(parseHash('#/date/today')).toEqual(plain('all'));
  });

  it('非法百分号编码不抛异常（否则首屏渲染/路由切换会白屏）', () => {
    expect(() => parseHash('#/tags/%E0%A4%A')).not.toThrow();
    expect(parseHash('#/tags/%E0%A4%A')).toEqual({
      ...plain('tag'),
      tagKey: '%E0%A4%A',
    });
    expect(parseHash('#/note/%zz')).toEqual({ ...plain('all'), focusId: '%zz' });
    expect(parseHash('#/topic/%zz')).toEqual({ ...plain('topic'), topicId: '%zz' });
    expect(parseHash('#/date/%zz')).toEqual(plain('all'));
  });

  it('空主题 id 回落到时间线', () => {
    expect(parseHash('#/topic/')).toEqual(plain('all'));
  });

  it('认知地图是一级视图：#/map 与旧深链 #/random/map 都进入地图，随机漫步仍独立', () => {
    expect(parseHash('#/map')).toEqual(plain('map'));
    expect(parseHash('#/map/')).toEqual(plain('map'));
    expect(parseHash('#/random/map')).toEqual(plain('map'));
    expect(parseHash('#/random')).toEqual(plain('random'));
  });

  it('学习路由：地图、体检与讲次深链，非法编码不抛异常', () => {
    expect(parseHash('#/learn')).toEqual(plain('learn'));
    expect(parseHash('#/learn/')).toEqual(plain('learn'));
    expect(parseHash('#/learn/check')).toEqual({ ...plain('learn'), learnId: 'check' });
    expect(parseHash('#/learn/icap')).toEqual({ ...plain('learn'), learnId: 'icap' });
    expect(parseHash('#/learn/%zz')).toEqual({ ...plain('learn'), learnId: '%zz' });
    expect(() => parseHash('#/learn/%E0%A4%A')).not.toThrow();
  });

  it('视图切换 key：筛选与各类深链独立，非全部笔记时不带残留筛选', () => {
    expect(viewKeyOf(plain('all'))).toBe('all');
    expect(viewKeyOf({ ...plain('all'), dateKey: '2026-12-21', categoryKey: 'untagged' })).toBe('date:2026-12-21');
    expect(viewKeyOf({ ...plain('all'), categoryKey: 'has-image' })).toBe('category:has-image');
    expect(viewKeyOf({ ...plain('tag'), tagKey: '工作/记录' })).toBe('tag:工作/记录');
    expect(viewKeyOf({ ...plain('topic'), topicId: 't1' })).toBe('topic:t1');
    expect(viewKeyOf(plain('weekly'))).toBe('weekly:current');
    expect(viewKeyOf({ ...plain('weekly'), weekKey: '2026-12-14' })).toBe('weekly:2026-12-14');
    expect(viewKeyOf(plain('learn'))).toBe('learn:map');
    expect(viewKeyOf({ ...plain('learn'), learnId: 'check' })).toBe('learn:check');
    expect(viewKeyOf({ ...plain('review'), dateKey: '2026-12-21', categoryKey: 'untagged' })).toBe('review');
  });

  it('视图重挂 key：首页日期 / 分类与标签↔标签归并（不重挂），其余沿用视图切换 key（M184-01）', () => {
    expect(remountKeyOf(plain('all'))).toBe('all');
    expect(remountKeyOf({ ...plain('all'), dateKey: '2026-12-21' })).toBe('all');
    expect(remountKeyOf({ ...plain('all'), categoryKey: 'has-link' })).toBe('all');
    expect(remountKeyOf({ ...plain('tag'), tagKey: '读书' })).toBe('tag');
    expect(remountKeyOf({ ...plain('tag'), tagKey: '工作/记录' })).toBe('tag');
    expect(remountKeyOf(plain('stats'))).toBe('stats');
    expect(remountKeyOf({ ...plain('weekly'), weekKey: '2026-12-14' })).toBe('weekly:2026-12-14');
    expect(remountKeyOf({ ...plain('learn'), learnId: 'check' })).toBe('learn:check');
    expect(remountKeyOf({ ...plain('docs'), docsKbId: 'kb1', docsDocId: 'd1' })).toBe('docs:kb1:d1');
  });

  it('每周回顾周路由：任意该周日期归一化到周一，非法或未来格式回落本周', () => {
    expect(parseHash('#/weekly/2026-12-17')).toEqual({ ...plain('weekly'), weekKey: '2026-12-14' });
    expect(parseHash('#/weekly/2026-12-14')).toEqual({ ...plain('weekly'), weekKey: '2026-12-14' });
    expect(parseHash('#/weekly/2026-02-30')).toEqual(plain('weekly'));
    expect(parseHash('#/weekly/abc')).toEqual(plain('weekly'));
    expect(parseHash('#/weekly/')).toEqual(plain('weekly'));
    expect(weeklyHash('2026-12-17')).toBe('#/weekly/2026-12-14');
    expect(weeklyHash(null)).toBe('#/weekly');
    expect(weeklyHash('bad')).toBe('#/weekly');
  });

  it('知识库文档路由：总览、知识库页、目录、文档与标题锚点，非法编码不抛异常', () => {
    expect(parseHash('#/docs')).toEqual(plain('docs'));
    expect(parseHash('#/docs/')).toEqual(plain('docs'));
    expect(parseHash('#/docs/kb1')).toEqual({ ...plain('docs'), docsKbId: 'kb1', docsDocId: null, docsHeading: null });
    expect(parseHash('#/docs/kb1/toc')).toEqual({
      ...plain('docs'),
      docsKbId: 'kb1',
      docsDocId: null,
      docsHeading: null,
      docsToc: true,
    });
    expect(parseHash('#/docs/kb1/doc1')).toEqual({
      ...plain('docs'),
      docsKbId: 'kb1',
      docsDocId: 'doc1',
      docsHeading: null,
    });
    expect(parseHash('#/docs/kb1/doc1/%E7%AC%AC%E4%B8%80%E8%8A%82')).toEqual({
      ...plain('docs'),
      docsKbId: 'kb1',
      docsDocId: 'doc1',
      docsHeading: '第一节',
    });
    expect(parseHash('#/docs/%zz/%zz')).toEqual({
      ...plain('docs'),
      docsKbId: '%zz',
      docsDocId: '%zz',
      docsHeading: null,
    });
    expect(viewKeyOf({ ...plain('docs'), docsKbId: 'kb1', docsDocId: 'd1' })).toBe('docs:kb1:d1');
    expect(viewKeyOf(plain('docs'))).toBe('docs:overview');
    expect(viewKeyOf({ ...plain('docs'), docsKbId: 'kb1' })).toBe('docs:kb1:home');
    expect(viewKeyOf({ ...plain('docs'), docsKbId: 'kb1', docsToc: true })).toBe('docs:kb1:toc');
    expect(docsKbHash('kb1')).toBe('#/docs/kb1');
    expect(docsKbHash('kb1', 'toc')).toBe('#/docs/kb1/toc');
    expect(docsDocHash('kb1', 'd1')).toBe('#/docs/kb1/d1');
    expect(docsDocHash('kb1', 'd1', '第一节')).toBe('#/docs/kb1/d1/%E7%AC%AC%E4%B8%80%E8%8A%82');
    expect(parseHash(docsDocHash('kb1', 'd1', '第一节')).docsHeading).toBe('第一节');
  });
});

describe('文档回链直达路由 #/doc/<id>', () => {
  it('解析为 docs 视图且不带知识库 id，视图键独立', () => {
    const route = parseHash('#/doc/d-123');
    expect(route.view).toBe('docs');
    expect(route.docsKbId).toBeNull();
    expect(route.docsDocId).toBe('d-123');
    expect(viewKeyOf(route)).toBe('docs:doc:d-123');
    expect(parseHash('#/doc/%E4%B8%AD%E6%96%87').docsDocId).toBe('中文');
    expect(parseHash('#/doc/').view).toBe('all');
    expect(viewKeyOf(parseHash('#/docs'))).toBe('docs:overview');
  });
});
