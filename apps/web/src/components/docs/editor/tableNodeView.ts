/** 编辑态表格节点视图（M88-05）：外套横向滚动容器并复用阅读态 `.docs-table` 样式，不改变单元格编辑与选区。 */
import type { NodeView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';

export function createTableNodeView(): NodeView {
  const wrap = document.createElement('div');
  wrap.className = 'docs-table-wrap';
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', DOCS_COPY.tableRegion);
  const table = document.createElement('table');
  table.className = 'docs-table';
  const tbody = document.createElement('tbody');
  table.appendChild(tbody);
  wrap.appendChild(table);
  return {
    dom: wrap,
    contentDOM: tbody,
    update: (next) => next.type.name === 'table',
  };
}
