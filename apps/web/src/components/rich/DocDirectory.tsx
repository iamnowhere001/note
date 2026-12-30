/** 文档目录上下文（M172-01）：卡片里的 doc: 回链据此判断文档是否仍在，已删除的文档降级为纯文本。 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';

/** docId → 所属知识库 id（仅含未删除文档） */
export type DocDirectory = ReadonlyMap<string, string>;

const DocDirectoryContext = createContext<DocDirectory | null>(null);

/** 从未删除文档构建目录（App 组合根在 store/version 变化时调用） */
export function createDocDirectory(
  docs: readonly { id: string; kbId: string; deletedAt: number | null }[],
): DocDirectory {
  const map = new Map<string, string>();
  for (const d of docs) {
    if (d.deletedAt === null) map.set(d.id, d.kbId);
  }
  return map;
}

interface DocSource {
  listDocs: () => readonly { id: string; kbId: string; deletedAt: number | null }[];
}

/** 组合根使用的文档目录作用域：store / version 变化时重建目录，供卡片里的 doc: 回链判断文档是否存在 */
export function DocDirectoryScope({
  store,
  version,
  children,
}: {
  store: DocSource;
  version: number;
  children: ReactNode;
}) {
  const value = useMemo(() => createDocDirectory(store.listDocs()), [store, version]);
  return <DocDirectoryContext.Provider value={value}>{children}</DocDirectoryContext.Provider>;
}

/** null 表示当前不在文档目录上下文内（例如独立渲染的测试），此时文档回链按可点击处理 */
export function useDocDirectory(): DocDirectory | null {
  return useContext(DocDirectoryContext);
}
