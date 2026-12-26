/**
 * 笔记「…」菜单里的大模型批注入口（ADR-0033 · M55-01，懒加载）：
 * 只在总开关已打开且正文够长时出现；有当前正文缓存时文案为「查看批注」，否则「请它批注」。
 * 独立成异步块，避免把批注内核与缓存读取带进首屏。
 */
import { COPY } from '../../design/copy.ts';
import { isAnnotationEligible, readAnnotation } from '../../domain/ai/annotation.ts';
import { useLlmTaskReady } from '../../hooks/useLlm.ts';
import { IconSparkles } from '../icons/Icon.tsx';

interface Props {
  noteId: string;
  content: string;
  onPick: () => void;
}

export function AnnotationMenuItem({ noteId, content, onPick }: Props) {
  const llmReady = useLlmTaskReady('annotation.single');
  if (!llmReady || !isAnnotationEligible(content)) return null;
  const cached = readAnnotation(noteId, content) !== null;
  return (
    <button type="button" role="menuitem" className="memo-menu-item" onClick={onPick}>
      <IconSparkles size={15} />
      {cached ? COPY.annotView : COPY.annotAsk}
    </button>
  );
}