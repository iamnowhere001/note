/** 认知地图的线索词抽取与排序（M43-01）：纯函数，本机确定性计算。 */
import { richToPlain } from '../rich/richText.ts';
import { splitCardTags } from '../notes/view.ts';

const CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/g;
const WORD = /[a-z][a-z0-9]{1,}/g;

/** 不当作线索词的中文高频双字与英文虚词（空格分隔的英文表，避免与 import 守卫误匹配） */
const STOP_TERMS = new Set<string>([
  '我们', '你们', '他们', '这个', '那个', '这些', '那些', '就是', '不是', '可以', '没有', '什么', '因为', '所以',
  '如果', '但是', '然后', '还是', '已经', '现在', '时候', '东西', '事情', '问题', '感觉', '觉得', '知道', '发现',
  '其实', '可能', '应该', '需要', '今天', '昨天', '明天', '自己', '这样', '那样', '比较', '非常', '一直', '开始',
  '结束', '同时', '或者', '以及', '之后', '之前', '以后', '以前', '起来', '出来', '下来', '一些', '一点', '一下',
  '一种', '一样', '不要', '不能', '不会', '只是', '只有', '还有', '而且', '并且', '虽然', '不过', '当然', '真的',
  '一个', '比如', '接着', '最后', '首先', '其次', '另外', '此外', '总之', '反正', '即使', '无论', '这是', '那是',
  '的时', '的话', '为什么', '怎么样', '是不是', '有没有', '能不能', '会不会', '有没', '么样', '是可', '不是',
  ...`the and for with this that from are was were not but you have has had its can will would should could they
  them there here what when where which who how why all any one two out our your his her she him too very just also
  into over than then now new old get got use used using about more most some such only other like make made does
  did done been being because while after before between through during without within again once both each few many
  much own same so if or as at by in of on to up it is be do no my me we us an`.split(/\s+/),
]);

const FRAGMENT_START = /^[的了着吗呢吧啊呀嘛哦嗯把被就也都很不没会要能可这那哪谁我你他她它们个些种样么已在才只最更太将一上下至得又还再]/u;
const FRAGMENT_END = /[的了着吗呢吧啊呀嘛哦嗯把被就也都很不没会要能可这那哪谁我你他她它们个些种样么已在才只最更太将得又还再去]$/u;
const ASCII_TOKEN = /^[a-z0-9]{10,}$/;

/** 长随机串 / 原始 ID / 链接 slug 不应成为线索词（正常英文单词保留） */
function isOpaqueToken(term: string): boolean {
  if (!ASCII_TOKEN.test(term)) return false;
  if (/\d/.test(term)) return true;
  if (term.length >= 16) return true;
  return term.length >= 10 && /^[0-9a-f]+$/.test(term);
}

export function isStopTerm(term: string): boolean {
  return term.length < 2 || /^\d+$/.test(term) || STOP_TERMS.has(term) || isOpaqueToken(term);
}

function isFragment(term: string): boolean {
  if (FRAGMENT_START.test(term) || FRAGMENT_END.test(term)) return true;
  return false;
}

/** 单张笔记可解释的线索词：CJK 二元组 + 英文/数字词（去重、去虚词、去纯数字） */
export function extractTerms(plain: string): string[] {
  const norm = plain.normalize('NFKC').toLowerCase();
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (term: string) => {
    if (isStopTerm(term) || seen.has(term)) return;
    seen.add(term);
    out.push(term);
  };
  for (const m of norm.matchAll(CJK_RUN)) {
    const run = m[0];
    for (let i = 0; i + 1 < run.length; i += 1) add(run.slice(i, i + 2));
  }
  for (const m of norm.matchAll(WORD)) add(m[0]);
  return out;
}

export function addTermCounts(target: Map<string, number>, terms: readonly string[]): void {
  for (const term of terms) target.set(term, (target.get(term) ?? 0) + 1);
}

/** 从区域与全局文档频次里挑出最具区辨度的线索词（去重叠二元链、限条数） */
export function pickClues(
  regionTerms: ReadonlyMap<string, number>,
  globalTerms: ReadonlyMap<string, number>,
  regionCount: number,
  totalNotes: number,
  excluded: ReadonlySet<string>,
  limit: number,
): string[] {
  const collect = (minCount: number): string[] => {
    const ranked = [...regionTerms.entries()]
      .filter(([term, count]) => count >= minCount && !excluded.has(term) && !isStopTerm(term) && !isFragment(term))
      .map(([term, count]) => {
        const global = globalTerms.get(term) ?? count;
        const repeat = regionCount >= 2 && count === 1 ? 0.6 : 1;
        const score =
          (count / Math.max(1, regionCount)) * Math.log(2 + totalNotes / (global + 1)) * (0.6 + Math.min(1, count / 3) * 0.4) * repeat;
        return { term, score };
      })
      .sort((a, b) => b.score - a.score || b.term.length - a.term.length || a.term.localeCompare(b.term, 'zh-CN'));
    const kept: string[] = [];
    for (const { term } of ranked) {
      if (kept.length >= limit) break;
      if (kept.some((k) => k.includes(term) || term.includes(k) || k[k.length - 1] === term[0] || term[term.length - 1] === k[0])) continue;
      kept.push(term);
    }
    return kept;
  };
  // 有 3 张以上笔记时只用反复出现的词，避免一次性跨词边界的碎片盖过主题；
  // 一个复现词都没有（短记录/长尾高地）再回落到全部低频词，不让线索栏空掉
  if (regionCount < 3) return collect(1);
  const repeated = collect(2);
  return repeated.length >= 1 ? repeated : collect(1);
}

/** 两张笔记正文的共享线索词（测试与小提示用，复用同一套抽取规则） */
export function sharedMapTerms(a: string, b: string, limit = 3): string[] {
  const setB = new Set(extractTerms(richToPlain(splitCardTags(b).body)));
  const out: string[] = [];
  for (const term of extractTerms(richToPlain(splitCardTags(a).body))) {
    if (setB.has(term) && !out.includes(term)) out.push(term);
    if (out.length >= limit) break;
  }
  return out;
}