import { describe, expect, it } from 'vitest';
import { planTagDelete, planTagDeleteNotes, planTagMove } from './tagActions.ts';

const notes = [
  { id: 'a', content: '第一条 #读书 和 #读书/认知 与 #阅读' },
  { id: 'b', content: '第二条 #读书/认知/方法 和 #Inbox' },
  { id: 'c', content: '第三条 #读书笔记 不受影响' },
  { id: 'd', content: '第四条 #阅读' },
];

describe('标签移动计划', () => {
  it('移动到父标签：改写自身与所有子孙标签，保留后缀大小写', () => {
    const res = planTagMove(
      [{ id: 'n1', content: '读 #Inbox/Sub 和 #Inbox/Sub/Deep 以及 #inbox' }, { id: 'n2', content: '#other' }],
      'inbox',
      '资料',
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.toKey).toBe('资料/inbox');
    expect(res.plan.changes).toEqual([
      {
        id: 'n1',
        before: '读 #Inbox/Sub 和 #Inbox/Sub/Deep 以及 #inbox',
        after: '读 #资料/Inbox/Sub 和 #资料/Inbox/Sub/Deep 以及 #资料/Inbox',
      },
    ]);
    expect(res.plan.movedTagCount).toBe(3);
  });

  it('移动到顶层：去掉父级前缀；目标已有同名标签标记为合并', () => {
    const res = planTagMove(
      [{ id: 'n1', content: '#a/b #a/b/c #b' }, { id: 'n2', content: '#b' }],
      'a/b',
      null,
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.toKey).toBe('b');
    expect(res.plan.toName).toBe('b');
    expect(res.plan.mergeIntoExisting).toBe(true);
    expect(res.plan.changes[0]?.after).toBe('#b #b/c #b');
  });

  it('禁止移到自身或子孙、同一位置；超过 4 层或 32 字返回 invalid', () => {
    expect(planTagMove(notes, '读书', '读书')).toEqual({ ok: false, error: 'cycle' });
    expect(planTagMove(notes, '读书', '读书/认知')).toEqual({ ok: false, error: 'cycle' });
    expect(planTagMove(notes, '读书/认知', '读书')).toEqual({ ok: false, error: 'same' });
    expect(planTagMove(notes, '读书', null)).toEqual({ ok: false, error: 'same' });
    // 把 4 层子孙的顶层标签挂到更深父级下会超过 4 层
    const deep = [{ id: 'n', content: '#a/b/c/d' }];
    expect(planTagMove(deep, 'a', 'x/y/z')).toEqual({ ok: false, error: 'invalid' });
    const long = 'x'.repeat(31);
    expect(planTagMove([{ id: 'n', content: `#${long}` }], long, '父')).toEqual({ ok: false, error: 'invalid' });
  });

  it('没有匹配笔记时返回空计划', () => {
    const res = planTagMove(notes, '不存在', '阅读');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.plan.changes).toEqual([]);
    expect(res.plan.movedTagCount).toBe(0);
  });
});

describe('标签删除计划', () => {
  it('只删自身时保留子标签与包含该前缀的其它标签', () => {
    const plan = planTagDelete(notes, '读书', false);
    expect(plan.changes.map((c) => c.id)).toEqual(['a']);
    expect(plan.changes[0]?.after).toBe('第一条  和 #读书/认知 与 #阅读');
    expect(plan.removedTagCount).toBe(1);
    expect(plan.emptied).toBe(0);
  });

  it('含子标签时删除整棵子树并统计删除后变空的笔记', () => {
    const plan = planTagDelete([...notes, { id: 'e', content: '#读书' }], '读书', true);
    expect(plan.changes.map((c) => c.id)).toEqual(['a', 'b', 'e']);
    expect(plan.changes.find((c) => c.id === 'a')?.after).toBe('第一条  和  与 #阅读');
    expect(plan.changes.find((c) => c.id === 'e')?.after).toBe('');
    expect(plan.removedTagCount).toBe(3);
    expect(plan.emptied).toBe(1);
  });

  it('大小写与全角写法按规范化 key 匹配；无匹配返回空计划', () => {
    const plan = planTagDelete([{ id: 'n', content: '#INBOX 内容' }], 'inbox', false);
    expect(plan.changes[0]?.after).toBe(' 内容');
    const empty = planTagDelete(notes, '不存在', true);
    expect(empty.changes).toEqual([]);
    expect(empty.emptied).toBe(0);
  });

  it('跳过回收站中的笔记，不改写已删除笔记', () => {
    const plan = planTagDelete([{ id: 'n', content: '#读书 内容', deletedAt: 100 }], '读书', false);
    expect(plan.changes).toEqual([]);
    expect(plan.removedTagCount).toBe(0);
  });
});

describe('标签及笔记删除计划', () => {
  it('只选精确包含该标签的未删除笔记', () => {
    const plan = planTagDeleteNotes(
      [...notes, { id: 'z', content: '#读书 已在回收站', deletedAt: 100 }],
      '读书',
      false,
    );
    expect(plan.noteIds).toEqual(['a']);
    expect(plan.removedTagCount).toBe(1);
  });

  it('含子标签时选中子孙标签下的笔记并按标签数量统计', () => {
    const plan = planTagDeleteNotes([...notes, { id: 'e', content: '#读书' }], '读书', true);
    expect(plan.noteIds).toEqual(['a', 'b', 'e']);
    expect(plan.removedTagCount).toBe(3);
  });

  it('无匹配标签时返回空计划', () => {
    const plan = planTagDeleteNotes(notes, '不存在', true);
    expect(plan.noteIds).toEqual([]);
    expect(plan.removedTagCount).toBe(0);
  });
});
