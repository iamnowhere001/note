/** 段落聚焦纯逻辑（M68-04）：当前块之外的顶层块变淡；选中/滚动时暂停。 */
import { contrastRatio } from '../../design/tokens.ts';

/** 当前顶层块索引：选区起点在文档第 0 层时返回其子节点索引，否则 -1 */
export function currentBlockIndex(totalBlocks: number, childIndex: number): number {
  if (totalBlocks <= 0) return -1;
  if (!Number.isInteger(childIndex) || childIndex < 0 || childIndex >= totalBlocks) return -1;
  return childIndex;
}

/** 需要变淡的顶层块索引列表；关闭、暂停或空文档时为空 */
export function dimmedBlockIndices(totalBlocks: number, currentIndex: number, active: boolean, paused: boolean): number[] {
  if (!active || paused || totalBlocks <= 0) return [];
  const out: number[] = [];
  for (let i = 0; i < totalBlocks; i += 1) {
    if (i !== currentIndex) out.push(i);
  }
  return out;
}

/** 弱色令牌在任何纸面底色上都要保持 ≥4.5:1（供测试/运行时断言引用） */
export function dimMeetsContrast(fg: string, bg: string): boolean {
  return contrastRatio(fg, bg) >= 4.5;
}
