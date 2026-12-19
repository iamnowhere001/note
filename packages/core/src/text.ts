/** 文本度量：按字素（grapheme）计字数（v3.0 §3.3） */

const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });

export function graphemeLength(text: string): number {
  let n = 0;
  for (const _ of segmenter.segment(text)) n += 1;
  return n;
}

export const SOFT_LENGTH_HINT = 2000;
export const HARD_LENGTH_LIMIT = 10000;
