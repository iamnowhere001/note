/** 文档路由分发（M67-01）：把 docs 路由参数交给懒加载的 DocsView，避免 App.tsx 继续膨胀。 */
import type { Route } from './router.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import { DocsView } from './lazyViews.ts';

interface Props {
  store: WebNoteStore;
  version: number;
  route: Route;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  onNavigate: (hash: string) => void;
  refresh: () => void;
  createNote: (content: string) => string;
}

export function DocsRoute({ store, version, route, showToast, onNavigate, refresh, createNote }: Props) {
  return (
    <DocsView
      store={store}
      version={version}
      kbId={route.docsKbId ?? null}
      docId={route.docsDocId ?? null}
      heading={route.docsHeading ?? null}
      docsToc={route.docsToc ?? false}
      showToast={showToast}
      onNavigate={onNavigate}
      refresh={refresh}
      createNote={createNote}
    />
  );
}
