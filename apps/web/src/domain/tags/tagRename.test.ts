import { describe, expect, it } from 'vitest';
import { normalizeTagTarget, parseComposerTagInput, planTagRename } from './tagRename.ts';

const notes = [
  { id: 'a', content: '第一条 #读书/认知 和 #灵感' },
  { id: 'b', content: '第二条 #读书/认知/方法 不受影响' },
  { id: 'c', content: '第三条 #灵感' },
  { id: 'd', content: '第四条 #阅读' },
];

describe('标签重命名 / 合并计划', () => {
  it('只改写精确匹配的标签，保留其它标签与原文', () => {
    const res = planTagRename(notes, '读书/认知', '学习');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.changes).toEqual([{ id: 'a', before: notes[0]!.content, after: '第一条 #学习 和 #灵感' }]);
    expect(res.plan.mergeIntoExisting).toBe(false);
    expect(res.plan.toName).toBe('学习');
  });

  it('目标标签已存在时标记为合并', () => {
    const res = planTagRename(notes, '灵感', '阅读');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.mergeIntoExisting).toBe(true);
    expect(res.plan.changes.map((c) => c.id)).toEqual(['a', 'c']);
    expect(res.plan.changes[0]?.after).toBe('第一条 #读书/认知 和 #阅读');
  });

  it('去掉目标前面的 # 与空白；空、非法、同名返回错误', () => {
    expect(normalizeTagTarget('  ##读书 ')).toBe('读书');
    expect(planTagRename(notes, '灵感', '  ')).toEqual({ ok: false, error: 'empty' });
    expect(planTagRename(notes, '灵感', '带 空格')).toEqual({ ok: false, error: 'invalid' });
    expect(planTagRename(notes, '灵感', '#灵感')).toEqual({ ok: false, error: 'same' });
  });

  it('没有匹配卡片时返回空计划', () => {
    const res = planTagRename(notes, '不存在', '新标签');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.changes).toEqual([]);
  });
});

describe('输入台可编辑标签输入', () => {
  it('去掉前导 # 与空白后返回合法标签名', () => {
    expect(parseComposerTagInput('  #得到/电子书/跨越不可能 ')).toEqual({ ok: true, name: '得到/电子书/跨越不可能' });
  });

  it('空输入与非法标签名分别报错', () => {
    expect(parseComposerTagInput('   ')).toEqual({ ok: false, error: 'empty' });
    expect(parseComposerTagInput('#')).toEqual({ ok: false, error: 'empty' });
    expect(parseComposerTagInput('带 空格')).toEqual({ ok: false, error: 'invalid' });
    expect(parseComposerTagInput('a/b/c/d/e')).toEqual({ ok: false, error: 'invalid' });
  });
});
