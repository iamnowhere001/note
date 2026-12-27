/** 01 基本世界观并入统一的「板块脉络」模型：由 foundation.ts 派生，不再维护第二份正文。
 *  六块基石仍保留在 01 内部作为结构隐喻；02–09 一律使用同一套 SectionAtlas / 路由 / 组件。 */
import type { SectionAtlas } from '../sectionAtlas.ts';
import { FOUNDATION_GROUPS, FOUNDATION_STONES } from '../foundation.ts';

const WORLDVIEW_HANDOFFS: Record<string, string> = {
  principle: '一条第一性原理先定下「世界由叙事组织」；接下来四块设定要回答：这个叙事场里，回报、时代、边界与未来各长什么样。',
  world: '把世界的四块设定看清之后，问题自然落到最后一块：站在这样的世界里、能改写剧本的那个人是谁。',
};

export const WORLDVIEW_ATLAS: SectionAtlas = {
  sectionId: 'worldview',
  ordinal: '01',
  name: '基本世界观',
  title: '基本世界观：先看清世界的底层设定',
  lead: '这六讲不是六个工具，而是所有工具脚下的那块地。后面的 93 讲，都从这六条设定里长出来：先站稳，再看远。',
  thesis: '先有世界观，才能谈方法论。',
  thesisNote: '——《现代思维工具课》发刊词',
  groups: FOUNDATION_GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    hint: group.hint,
    toolIds: FOUNDATION_STONES.filter((stone) => stone.tier === group.key).map((stone) => stone.toolId),
    handoff: WORLDVIEW_HANDOFFS[group.key],
  })),
  tools: FOUNDATION_STONES.map((stone) => ({
    toolId: stone.toolId,
    name: stone.name,
    role: stone.role,
    question: stone.question,
    oneLine: stone.oneLine,
    reading: stone.reading,
    overturns: stone.overturns,
    misread: stone.misread,
    lever: stone.lever,
    ask: stone.ask,
  })),
  questions: FOUNDATION_STONES.map((stone) => stone.toolId),
  close: '地基不是背下来的，是拿来对齐的。哪一块卡住了，就点回它的原文。',
};