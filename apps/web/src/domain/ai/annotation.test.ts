import { describe, expect, it } from 'vitest';
import { annotLensSuffix, annotPreviewTitle } from '../../design/annotationCopy.ts';
import {
  ANNOTATION_CACHE_MAX,
  ANNOTATION_CACHE_PREFIX,
  ANNOTATION_CONTENT_MAX,
  ANNOTATION_NOTICE_KEY,
  ANNOTATION_PAIR_CACHE_PREFIX,
  ANNOTATION_PAIR_MAX,
  ANNOTATION_PREV_MAX,
  ANNOTATION_TEXT_MAX,
  annotationCacheKey,
  annotationKeyFor,
  annotationNoticeSeen,
  annotationSendSummary,
  clipPairContent,
  isAnnotationInputEligible,
  isPairAnnotationInput,
  pairAnnotationCacheKey,
  readAnnotationForInput,
  removeAnnotationForInput,
  writeAnnotationForInput,
  buildAnnotationPrompt,
  clampAnnotationText,
  clipAnnotationContent,
  hashText,
  isAnnotationEligible,
  looksLikeQuestion,
  markAnnotationNoticeSeen,
  parseAnnotationReply,
  readAnnotation,
  removeAnnotation,
  removeAnnotationsForNote,
  writeAnnotation,
  type AnnotationInput,
  type AnnotationStorage,
} from './annotation.ts';

// 测试辅助：仅在本地列出所有注解缓存键，不参与生产逻辑
function annotateCacheKeys(storage: AnnotationStorage): string[] {
  const keys: string[] = [];
  if (typeof storage.key !== 'function' || typeof storage.length !== 'number') return keys;
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key === null) continue;
    if (key.startsWith(ANNOTATION_CACHE_PREFIX)) keys.push(key);
  }
  return keys;
}

function memStorage(initial: Record<string, string> = {}): AnnotationStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function input(extra: Partial<AnnotationInput> = {}): AnnotationInput {
  return {
    noteId: 'n1',
    content: '今天的笔记正文，写下一个判断。',
    ageDays: 3,
    sharedClues: [],
    sharedTags: [],
    prevContent: null,
    ...extra,
  };
}

describe('大模型批注内核：输出契约、沉默与问句校验（ADR-0033）', () => {
  it('只接受一句问句：去思考块、首行、列表符号、引号与「批注：」前缀；陈述/夸奖/建议判为 invalid_output', () => {
    expect(parseAnnotationReply('<think>先想想</think>\n- 「这句反过来也成立吗？」\n第二行解释', 'demo-model')).toEqual({
      status: 'ok',
      text: '这句反过来也成立吗？',
      model: 'demo-model',
    });
    expect(parseAnnotationReply('批注：这里的「应该」是谁定的？')).toEqual({
      status: 'ok',
      text: '这里的「应该」是谁定的？',
      model: null,
    });
    expect(parseAnnotationReply('你的意思是说「应该」两个字需要具体化吗')).toMatchObject({ status: 'ok' });
    expect(parseAnnotationReply('这段写得很有洞察力。')).toEqual({ status: 'error', code: 'invalid_output' });
    expect(parseAnnotationReply('建议你补充一个例子并总结为三点。')).toEqual({ status: 'error', code: 'invalid_output' });
    expect(parseAnnotationReply('   \n  ')).toEqual({ status: 'error', code: 'invalid_output' });
    expect(looksLikeQuestion('这句话是否站得住？')).toBe(true);
    expect(looksLikeQuestion('为什么是这样')).toBe(true);
    expect(looksLikeQuestion('你在说教育的意义。')).toBe(false);
  });

  it('沉默哨兵：整行只有「无 / 没有 / NONE」；沉默不是错误，也不写缓存', () => {
    expect(parseAnnotationReply('无')).toEqual({ status: 'silence' });
    expect(parseAnnotationReply('无。')).toEqual({ status: 'silence' });
    expect(parseAnnotationReply('NONE')).toEqual({ status: 'silence' });
    expect(parseAnnotationReply('<think>想想</think>\n没有')).toEqual({ status: 'silence' });
    expect(parseAnnotationReply('没有办法回答这个问题？')).toMatchObject({ status: 'ok' });
  });

  it('限长：超过 60 字优先截到最后一个问号/句号，找不到才硬截', () => {
    const long = `${'这是一句很长很长的铺陈'.repeat(4)}，到底算不算数？${'后面还有解释'.repeat(10)}`;
    const clipped = clampAnnotationText(long);
    expect(clipped.length).toBeLessThanOrEqual(ANNOTATION_TEXT_MAX);
    expect(clipped.endsWith('？')).toBe(true);
    expect(clampAnnotationText('长'.repeat(100))).toHaveLength(ANNOTATION_TEXT_MAX);
    expect(clampAnnotationText('  简短问句？  ')).toBe('简短问句？');
  });
});

describe('大模型批注内核：最小片段与请求模板 v2', () => {
  it('当前笔记 ≤ 1200 字原样；超过时取前 800 + 中略 + 后 400，总长不超过 1200', () => {
    const short = '短笔记正文';
    expect(clipAnnotationContent(`  ${short}  `)).toBe(short);
    const long = `${'甲'.repeat(900)}${'乙'.repeat(900)}`;
    const clipped = clipAnnotationContent(long);
    expect(clipped.length).toBe(ANNOTATION_CONTENT_MAX);
    expect(clipped.startsWith('甲'.repeat(800))).toBe(true);
    expect(clipped).toContain('中略');
    expect(clipped.endsWith('乙'.repeat(100))).toBe(true);
  });

  it('请求模板只含限定片段：笔记 + 可选的上一条（≤240）、线索（≤3+3）与上一句批注（≤60）', () => {
    const prompt = buildAnnotationPrompt(
      input({
        content: '笔记正文',
        ageDays: 37,
        prevContent: `${'上'.repeat(300)}尾`,
        sharedClues: ['上下文', '第二', '第三', '第四'],
        sharedTags: ['产品', '读书', '设计', '多余'],
        previousAnnotation: '上一句问法？',
      }),
    );
    expect(prompt.system).toContain('只做一件事：提问');
    expect(prompt.system).toContain('只输出一个字：无');
    expect(prompt.user).toContain('笔记（写于 37 天前）：');
    expect(prompt.user).toContain('笔记正文');
    expect(prompt.user).toContain('上一条笔记');
    expect(prompt.user).toContain('上'.repeat(ANNOTATION_PREV_MAX));
    expect(prompt.user).not.toContain('尾');
    expect(prompt.user).toContain('「上下文」、「第二」、「第三」');
    expect(prompt.user).not.toContain('「第四」');
    expect(prompt.user).toContain('#产品、#读书、#设计');
    expect(prompt.user).not.toContain('#多余');
    expect(prompt.user).toContain('上一句批注');
    expect(prompt.user).toContain('「上一句问法？」');
    const bare = buildAnnotationPrompt(input({ ageDays: 0 }));
    expect(bare.user).toContain('笔记（今天写下）：');
    expect(bare.user).not.toContain('上一条');
    expect(bare.user).not.toContain('共享线索');
    expect(bare.user).not.toContain('上一句批注');
    const long = buildAnnotationPrompt(input({ content: `${'长'.repeat(2000)}` }));
    expect(long.user).not.toContain('长'.repeat(ANNOTATION_CONTENT_MAX + 1));
  });

  it('发送预览概要统计截断后的字数、上一条与线索数；去空白不足 8 字不显示入口', () => {
    expect(annotationSendSummary(input({ content: ' 短正文，七个字以内。 ', sharedClues: ['a'], sharedTags: ['b', 'c'] }))).toEqual({
      chars: 10,
      hasPrev: false,
      clues: 3,
    });
    expect(annotationSendSummary(input({ content: 'x'.repeat(1500), prevContent: '上一条' }))).toEqual({
      chars: ANNOTATION_CONTENT_MAX,
      hasPrev: true,
      clues: 0,
    });
    expect(isAnnotationEligible('短句')).toBe(false);
    expect(isAnnotationEligible('   \n  短句  ')).toBe(false);
    expect(isAnnotationEligible('这条笔记足够长到值得批注了。')).toBe(true);
  });
});

describe('大模型批注内核：对读批注（M56-01 · 只读类、双卡各 ≤800、独立缓存）', () => {
  it('对读提示词只允许「对读」类：两条卡各 ≤800 字 + 共同标签（≤3）+ 相关度，不带 sharedClues/上一条', () => {
    const prompt = buildAnnotationPrompt(
      input({
        content: `${'甲'.repeat(900)}尾`,
        ageDays: 5,
        sharedClues: ['不该出现'],
        prevContent: '不该出现的前一条',
        sharedTags: ['读书', '设计', '多余', '第四'],
        pairNoteId: 'n2',
        pairContent: `${'乙'.repeat(900)}尾`,
        pairRelation: 68.4,
        previousAnnotation: '上一句对读？',
      }),
    );
    expect(prompt.system).toContain('只做「对读」');
    expect(prompt.system).toContain('只输出一个字：无');
    expect(prompt.system).not.toContain('【追问】');
    expect(prompt.system).not.toContain('【具体化】');
    expect(prompt.system).not.toContain('【反证】');
    expect(prompt.user).toContain('笔记（写于 5 天前）：');
    expect(prompt.user).toContain('另一条笔记（只作对读参考，不发送它的其它信息）：');
    expect(prompt.user).toContain('甲'.repeat(ANNOTATION_PAIR_MAX));
    expect(prompt.user).not.toContain('甲'.repeat(ANNOTATION_PAIR_MAX + 1));
    expect(prompt.user).toContain('乙'.repeat(ANNOTATION_PAIR_MAX));
    expect(prompt.user).not.toContain('乙'.repeat(ANNOTATION_PAIR_MAX + 1));
    expect(prompt.user).not.toContain('尾');
    expect(prompt.user).toContain('共同标签：#读书、#设计、#多余');
    expect(prompt.user).not.toContain('#第四');
    expect(prompt.user).toContain('相关度：68%');
    expect(prompt.user).toContain('上一句批注');
    expect(prompt.user).toContain('「上一句对读？」');
    expect(prompt.user).not.toContain('上一条笔记');
    expect(prompt.user).not.toContain('不该出现');

    const bare = buildAnnotationPrompt(
      input({ pairNoteId: 'n2', pairContent: '相关卡正文', pairRelation: null }),
    );
    expect(bare.user).not.toContain('共同标签');
    expect(bare.user).not.toContain('相关度');
    expect(bare.user).not.toContain('上一句批注');
  });

  it('对读摘要统计两条卡截断字数、共同标签数与相关度；两条卡都要 ≥8 字才可批注', () => {
    const pair = input({
      content: '甲'.repeat(900),
      sharedClues: ['不计数'],
      sharedTags: ['读书', '设计'],
      pairNoteId: 'n2',
      pairContent: '乙'.repeat(900),
      pairRelation: 68.4,
    });
    expect(isPairAnnotationInput(pair)).toBe(true);
    expect(isPairAnnotationInput(input({ pairNoteId: 'n1', pairContent: '同卡不算对读' }))).toBe(false);
    expect(annotationSendSummary(pair)).toEqual({
      chars: ANNOTATION_PAIR_MAX,
      hasPrev: false,
      clues: 2,
      pairChars: ANNOTATION_PAIR_MAX,
      relation: 68,
    });
    expect(clipPairContent(`  ${'长'.repeat(820)}  `)).toHaveLength(ANNOTATION_PAIR_MAX);
    expect(isAnnotationInputEligible(pair)).toBe(true);
    expect(isAnnotationInputEligible({ ...pair, pairContent: '太短' })).toBe(false);
    expect(isAnnotationInputEligible({ ...pair, content: '太短' })).toBe(false);
  });

  it('对读缓存与单卡缓存互不覆盖：换相关卡/换任一卡正文即失配；单条清除只动当前这对', () => {
    const s = memStorage();
    const single = input({ noteId: 'n1', content: '正文一' });
    const pairA = input({ noteId: 'n1', content: '正文一', pairNoteId: 'n2', pairContent: '相关正文二', pairRelation: 70 });
    const pairB = input({ noteId: 'n1', content: '正文一', pairNoteId: 'n3', pairContent: '相关正文三', pairRelation: 60 });
    expect(annotationKeyFor(pairA)).toBe(pairAnnotationCacheKey('n1', '正文一', 'n2', '相关正文二'));
    expect(annotationKeyFor(pairA).startsWith(ANNOTATION_PAIR_CACHE_PREFIX)).toBe(true);
    writeAnnotationForInput(single, { text: '单卡问题？', at: 1 }, s);
    writeAnnotationForInput(pairA, { text: '对读问题甲？', at: 2 }, s);
    writeAnnotationForInput(pairB, { text: '对读问题乙？', at: 3 }, s);
    expect(readAnnotation('n1', '正文一', s)).toMatchObject({ text: '单卡问题？' });
    expect(readAnnotationForInput(pairA, s)).toMatchObject({ text: '对读问题甲？' });
    expect(readAnnotationForInput(pairB, s)).toMatchObject({ text: '对读问题乙？' });
    expect(annotateCacheKeys(s)).toHaveLength(3);

    // 换相关卡正文 / 换本卡正文都读不到旧对读
    expect(readAnnotationForInput({ ...pairA, pairContent: '相关正文二改了' }, s)).toBeNull();
    expect(readAnnotationForInput({ ...pairA, content: '正文一改了' }, s)).toBeNull();
    writeAnnotationForInput({ ...pairA, content: '正文一改了' }, { text: '新对读问题？', at: 4 }, s);
    expect(readAnnotationForInput(pairA, s)).toBeNull();
    expect(readAnnotationForInput({ ...pairA, content: '正文一改了' }, s)).toMatchObject({ text: '新对读问题？' });
    // 改写单卡也不动对读槽位，反之亦然
    writeAnnotation('n1', '正文一改', { text: '单卡新问？', at: 5 }, s);
    expect(readAnnotationForInput(pairB, s)).not.toBeNull();
    expect(readAnnotationForInput({ ...pairA, content: '正文一改了' }, s)).not.toBeNull();

    expect(removeAnnotationForInput({ ...pairA, content: '正文一改了' }, s)).toBe(true);
    expect(readAnnotationForInput({ ...pairA, content: '正文一改了' }, s)).toBeNull();
    expect(readAnnotationForInput(pairB, s)).not.toBeNull();
    expect(readAnnotationForInput(single, s)).toBeNull();
    expect(readAnnotation('n1', '正文一改', s)).toMatchObject({ text: '单卡新问？' });
  });

  it('删除笔记时清掉本卡单卡批注，以及本卡作为任一侧的全部对读批注', () => {
    const s = memStorage();
    const owned = input({ noteId: 'n1', content: '正文一', pairNoteId: 'n2', pairContent: '正文二' });
    const referenced = input({ noteId: 'n3', content: '正文三', pairNoteId: 'n1', pairContent: '正文一' });
    const other = input({ noteId: 'n4', content: '正文四', pairNoteId: 'n5', pairContent: '正文五' });
    writeAnnotation('n1', '正文一', { text: '单卡问题？', at: 1 }, s);
    writeAnnotationForInput(owned, { text: '对读问题一？', at: 2 }, s);
    writeAnnotationForInput(referenced, { text: '对读问题二？', at: 3 }, s);
    writeAnnotationForInput(other, { text: '对读问题三？', at: 4 }, s);
    expect(annotateCacheKeys(s)).toHaveLength(4);
    expect(removeAnnotationsForNote('n1', s)).toBe(3);
    expect(annotateCacheKeys(s)).toHaveLength(1);
    expect(readAnnotationForInput(other, s)).toMatchObject({ text: '对读问题三？' });
  });
});

describe('大模型批注内核：缓存 v3（提示词版本、同卡清理、100 条淘汰与单条清除）', () => {
  it('缓存键含视角、正文哈希与提示词版本前缀；正文变化读不到旧批注', () => {
    expect(ANNOTATION_CACHE_PREFIX).toBe('note.annot.v3.');
    expect(annotationCacheKey('n1', '正文一')).toBe(`${ANNOTATION_CACHE_PREFIX}n1.ask.0.${hashText('正文一').toString(36)}`);
    expect(annotationCacheKey('n1', '正文一')).not.toBe(annotationCacheKey('n1', '正文二'));
    const s = memStorage();
    writeAnnotation('n1', '正文一', { text: '这句能不能反过来写？', model: ' demo-llm ', at: 7 }, s);
    expect(readAnnotation('n1', '正文一', s)).toEqual({ text: '这句能不能反过来写？', model: 'demo-llm', at: 7 });
    expect(readAnnotation('n1', '正文二', s)).toBeNull();
  });

  it('读取校验：空白、超长、非问句、坏 JSON 与存储异常一律返回 null', () => {
    const key = annotationCacheKey('n1', '正文一');
    expect(readAnnotation('n1', '正文一', memStorage({ [key]: '{"text":"   "}' }))).toBeNull();
    expect(readAnnotation('n1', '正文一', memStorage({ [key]: 'not-json' }))).toBeNull();
    expect(readAnnotation('n1', '正文一', memStorage({ [key]: JSON.stringify({ text: 3 }) }))).toBeNull();
    expect(readAnnotation('n1', '正文一', memStorage({ [key]: JSON.stringify({ text: '长'.repeat(61) }) }))).toBeNull();
    expect(readAnnotation('n1', '正文一', memStorage({ [key]: JSON.stringify({ text: '这是一句陈述。' }) }))).toBeNull();
    const broken: AnnotationStorage = {
      getItem: () => {
        throw new Error('denied');
      },
    };
    expect(readAnnotation('n1', '正文一', broken)).toBeNull();
  });

  it('写入校验：空/超长/非问句拒绝写入；存储异常仍返回本次批注；同一条卡只保留最新正文的批注', () => {
    const s = memStorage();
    expect(writeAnnotation('n1', '正文一', { text: '   ' }, s)).toBeNull();
    expect(writeAnnotation('n1', '正文一', { text: '长'.repeat(61) }, s)).toBeNull();
    expect(writeAnnotation('n1', '正文一', { text: '这是建议。' }, s)).toBeNull();
    const first = writeAnnotation('n1', '正文一', { text: ' 这句换个角度呢？ ', model: ' demo-llm ', at: 7 }, s);
    expect(first).toEqual({ text: '这句换个角度呢？', model: 'demo-llm', at: 7 });
    expect(JSON.parse(s.data.get(annotationCacheKey('n1', '正文一')) ?? '{}')).toEqual({
      text: '这句换个角度呢？',
      at: 7,
      model: 'demo-llm',
    });
    writeAnnotation('n1', '正文二', { text: '换了正文以后的新问题？', at: 8 }, s);
    expect(readAnnotation('n1', '正文一', s)).toBeNull();
    expect(readAnnotation('n1', '正文二', s)).toMatchObject({ text: '换了正文以后的新问题？', at: 8 });
    expect(annotateCacheKeys(s)).toHaveLength(1);
    const broken: AnnotationStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(writeAnnotation('n1', '正文一', { text: '仍可展示吗？' }, broken)).toEqual({ text: '仍可展示吗？', at: expect.any(Number) });
  });

  it('全局最多 100 条：超出时按 at 淘汰最旧；单条清除与按笔记清除只动对应键', () => {
    const s = memStorage();
    for (let i = 0; i < ANNOTATION_CACHE_MAX; i += 1) {
      writeAnnotation(`note-${i}`, '同样的正文', { text: `第 ${i} 个问题成立吗？`, at: i + 1 }, s);
    }
    expect(annotateCacheKeys(s)).toHaveLength(ANNOTATION_CACHE_MAX);
    writeAnnotation('note-new', '同样的正文', { text: '最新的一条问题成立吗？', at: 9999 }, s);
    expect(annotateCacheKeys(s)).toHaveLength(ANNOTATION_CACHE_MAX);
    expect(readAnnotation('note-0', '同样的正文', s)).toBeNull();
    expect(readAnnotation('note-1', '同样的正文', s)).not.toBeNull();
    expect(readAnnotation('note-new', '同样的正文', s)).toMatchObject({ text: '最新的一条问题成立吗？' });

    writeAnnotation('keep', '正文甲', { text: '保留的问题甲？', at: 1 }, s);
    writeAnnotation('keep', '正文乙', { text: '保留的问题乙？', at: 2 }, s);
    expect(readAnnotation('keep', '正文甲', s)).toBeNull();
    expect(readAnnotation('keep', '正文乙', s)).not.toBeNull();
    expect(removeAnnotation('keep', '正文乙', s)).toBe(true);
    expect(readAnnotation('keep', '正文乙', s)).toBeNull();
    expect(removeAnnotation('keep', '正文乙', s)).toBe(false);

    writeAnnotation('gone', '正文一', { text: '要被清掉的问题一？', at: 1 }, s);
    writeAnnotation('gone', '正文二', { text: '要被清掉的问题二？', at: 2 }, s);
    // 同卡换正文时旧哈希已在写入时清掉，因此只剩最新一条
    expect(removeAnnotationsForNote('gone', s)).toBe(1);
    expect(readAnnotation('gone', '正文一', s)).toBeNull();
    expect(readAnnotation('gone', '正文二', s)).toBeNull();
    // 其它笔记不受按卡清除影响
    expect(readAnnotation('note-2', '同样的正文', s)).not.toBeNull();
  });

  it('首次发送预览每台设备只拦一次：未确认时未记录，记录后为真；存储异常安全回落', () => {
    const s = memStorage();
    expect(annotationNoticeSeen(s)).toBe(false);
    markAnnotationNoticeSeen(s);
    expect(s.data.get(ANNOTATION_NOTICE_KEY)).toBe('1');
    expect(annotationNoticeSeen(s)).toBe(true);
    const broken: AnnotationStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(annotationNoticeSeen(broken)).toBe(false);
    expect(() => markAnnotationNoticeSeen(broken)).not.toThrow();
  });

  it('单卡批注缓存键并入边线索（R6）：同卡不同来路互不串批注，无线索时保持旧键', () => {
    const s = memStorage();
    const plain = { noteId: 'n1', content: '正文一', ageDays: 3 };
    const viaTag = { ...plain, sharedTags: ['读书'] };
    const viaClue = { ...plain, sharedClues: ['反馈'] };
    expect(annotationKeyFor(plain)).toBe(annotationCacheKey('n1', '正文一'));
    expect(annotationKeyFor(viaTag)).not.toBe(annotationKeyFor(plain));
    expect(annotationKeyFor(viaTag)).not.toBe(annotationKeyFor(viaClue));
    writeAnnotationForInput(plain, { text: '无来路？', at: 1 }, s);
    writeAnnotationForInput(viaTag, { text: '从标签来？', at: 2 }, s);
    writeAnnotationForInput(viaClue, { text: '从线索来？', at: 3 }, s);
    expect(readAnnotationForInput(viaTag, s)).toMatchObject({ text: '从标签来？' });
    expect(readAnnotationForInput(viaClue, s)).toMatchObject({ text: '从线索来？' });
    expect(readAnnotationForInput(plain, s)).toMatchObject({ text: '无来路？' });
  });
});

describe('大模型批注内核：视角（M104-05 / ADR-0033 补记）', () => {
  it('四个视角各自拼进 system 取向段：提问沿用基础提示词，盲点/行动/连接各不相同', () => {
    const base = buildAnnotationPrompt(input({ noteId: 'n1', content: '正文一' }));
    const ask = buildAnnotationPrompt({ ...input({ noteId: 'n1', content: '正文一' }), lens: 'ask' });
    expect(base.system).toBe(ask.system);
    for (const lens of ['blindspot', 'action', 'connect'] as const) {
      const prompt = buildAnnotationPrompt({ ...input({ noteId: 'n1', content: '正文一' }), lens });
      expect(prompt.system).not.toBe(base.system);
      expect(prompt.system.startsWith(base.system)).toBe(true);
      expect(prompt.system).toContain('只输出一句不超过 45 个字的问题');
    }
    const blind = buildAnnotationPrompt({ ...input({ noteId: 'n1', content: '正文一' }), lens: 'blindspot' });
    const action = buildAnnotationPrompt({ ...input({ noteId: 'n1', content: '正文一' }), lens: 'action' });
    const connect = buildAnnotationPrompt({ ...input({ noteId: 'n1', content: '正文一' }), lens: 'connect' });
    expect(new Set([blind.system, action.system, connect.system]).size).toBe(3);
    expect(blind.system).toContain('视角是「盲点」');
    expect(action.system).toContain('视角是「行动」');
    expect(connect.system).toContain('视角是「连接」');
    // 对读忽略视角，固定按对读提示词
    const pair = buildAnnotationPrompt({
      ...input({ noteId: 'n1', content: '正文一', pairNoteId: 'n2', pairContent: '相关正文二', pairRelation: 70 }),
      lens: 'action',
    });
    expect(pair.system).not.toContain('视角是「行动」');
    expect(pair.system).toContain('只做「对读」');
  });

  it('视角参与缓存键：同卡不同视角各占一槽、互不清除；换回已缓存视角直接命中', () => {
    const s = memStorage();
    const askInput = input({ noteId: 'n1', content: '正文一' });
    const blindInput = { ...askInput, lens: 'blindspot' as const };
    const actionInput = { ...askInput, lens: 'action' as const };
    expect(annotationKeyFor(askInput)).not.toBe(annotationKeyFor(blindInput));
    expect(annotationKeyFor(blindInput)).not.toBe(annotationKeyFor(actionInput));
    // 非法视角回落 ask，键不变
    expect(annotationKeyFor({ ...askInput, lens: 'bogus' as never })).toBe(annotationKeyFor(askInput));
    // 对读忽略视角
    const pair = input({ noteId: 'n1', content: '正文一', pairNoteId: 'n2', pairContent: '相关正文二' });
    expect(annotationKeyFor({ ...pair, lens: 'blindspot' })).toBe(annotationKeyFor(pair));

    writeAnnotationForInput(askInput, { text: '提问视角的问题？', at: 1 }, s);
    writeAnnotationForInput(blindInput, { text: '盲点视角的问题？', at: 2 }, s);
    writeAnnotationForInput(actionInput, { text: '行动视角的问题？', at: 3 }, s);
    expect(readAnnotationForInput(askInput, s)).toMatchObject({ text: '提问视角的问题？' });
    expect(readAnnotationForInput(blindInput, s)).toMatchObject({ text: '盲点视角的问题？' });
    expect(readAnnotationForInput(actionInput, s)).toMatchObject({ text: '行动视角的问题？' });
    // 同视角换正文只清该视角的旧正文，不动其它视角
    writeAnnotationForInput({ ...blindInput, content: '正文一改' }, { text: '盲点新问题？', at: 4 }, s);
    expect(readAnnotationForInput(blindInput, s)).toBeNull();
    expect(readAnnotationForInput({ ...blindInput, content: '正文一改' }, s)).toMatchObject({ text: '盲点新问题？' });
    expect(readAnnotationForInput(askInput, s)).not.toBeNull();
    expect(readAnnotationForInput(actionInput, s)).not.toBeNull();
    expect(readAnnotation('n1', '正文一', s)).toMatchObject({ text: '提问视角的问题？' });
    expect(removeAnnotationsForNote('n1', s)).toBe(3);
  });

  it('视角输出仍守「一句 ≤45 字问句」契约：视角只改取向，不改变拒收与截断规则', () => {
    expect(parseAnnotationReply('盲点：这个前提真的成立吗？', ' demo-model ')).toEqual({
      status: 'ok',
      text: '盲点：这个前提真的成立吗？',
      model: 'demo-model',
    });
    expect(parseAnnotationReply('你可以每天早起半小时试试。', 'demo-model')).toEqual({
      status: 'error',
      code: 'invalid_output',
    });
    expect(parseAnnotationReply('这是一个很长很长'.repeat(8), 'demo-model')).toMatchObject({ status: 'error' });
  });

  it('预览标题带视角后缀：默认提问不变，其余视角追加「 · 盲点视角」', () => {
    expect(annotPreviewTitle('DeepSeek', 'deepseek-flash')).toBe('会发送给 DeepSeek（deepseek-flash）：');
    expect(annotPreviewTitle('DeepSeek', 'deepseek-flash', annotLensSuffix('ask'))).toBe(
      '会发送给 DeepSeek（deepseek-flash）：',
    );
    expect(annotPreviewTitle('DeepSeek', 'deepseek-flash', annotLensSuffix('blindspot'))).toBe(
      '会发送给 DeepSeek（deepseek-flash） · 盲点视角：',
    );
    expect(annotLensSuffix('action')).toBe(' · 行动视角');
    expect(annotLensSuffix('connect')).toBe(' · 连接视角');
  });
});
