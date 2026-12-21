/** 编辑器文本流 → 供 #标签 解析的扁平文本（纯逻辑，无 DOM 依赖）。
 *  contentEditable 的换行由 <br> / 块元素表达，纯文本节点直接拼接会把相邻两行粘成一行
 *  （如「#清晰思考/概率」换行「#666」变成「…概率#666」），导致行首标签漏识别；这里在换行处补 `\n`。 */

export type EditorTextToken<N> = { kind: 'text'; node: N; text: string } | { kind: 'break' };

export interface EditorTextSeg<N> {
  node: N;
  /** 该文本节点在扁平文本中的起始下标 */
  start: number;
  /** 该文本节点在扁平文本中的结束下标（不含） */
  end: number;
}

export interface FlatEditorText<N> {
  flat: string;
  segs: EditorTextSeg<N>[];
}

/** 把文本与换行事件拼成扁平文本；换行与开头/连续换行折叠，不产生空文本段 */
export function flattenEditorText<N>(tokens: EditorTextToken<N>[]): FlatEditorText<N> {
  const segs: EditorTextSeg<N>[] = [];
  let flat = '';
  for (const token of tokens) {
    if (token.kind === 'break') {
      if (flat.length > 0 && !flat.endsWith('\n')) flat += '\n';
      continue;
    }
    if (token.text.length === 0) continue;
    segs.push({ node: token.node, start: flat.length, end: flat.length + token.text.length });
    flat += token.text;
  }
  return { flat, segs };
}