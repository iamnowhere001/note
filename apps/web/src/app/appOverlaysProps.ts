import { COPY } from '../design/copy.ts';
import { searchLocalDocs } from '../store/localSearch.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import type { useAppDerived } from './useAppDerived.ts';
import type { useNoteActions } from '../hooks/useNoteActions.ts';
import type { useTagActions } from '../hooks/useTagActions.ts';
import type { useTopics } from '../hooks/useTopics.ts';
import type { useAppSession } from './useAppSession.ts';
import type { AppOverlaysProps } from './AppOverlays.tsx';

type Derived = ReturnType<typeof useAppDerived>;
type NoteActions = ReturnType<typeof useNoteActions>;
type TagActions = ReturnType<typeof useTagActions>;
type TopicState = ReturnType<typeof useTopics>;
type SyncView = ReturnType<typeof useAppSession>['syncView'];
type SettingsProps = NonNullable<AppOverlaysProps['settings']>;
type HistoryProps = NonNullable<AppOverlaysProps['history']>;

export interface AppOverlaysOptions {
  settingsOpen: boolean;
  theme: SettingsProps['theme'];
  font: SettingsProps['font'];
  setFont: SettingsProps['onFont'];
  isDesktop: boolean;
  platform: SettingsProps['platform'];
  tags: Derived['tags'];
  dataSummary: Derived['dataSummary'];
  notes: Derived['notes'];
  visible: Derived['visible'];
  now: number;
  store: WebNoteStore;
  version: number;
  refresh: () => void;
  onRestore: NoteActions['onRestore'];
  onDeleteForever: NoteActions['onDeleteForever'];
  onEmptyTrash: NoteActions['onEmptyTrash'];
  onTag: NoteActions['onTag'];
  searchOpen: boolean;
  closeSettings: () => void;
  syncView: SyncView;
  pending: number;
  settingsCb: SettingsProps['cb'];
  tagActions: TagActions;
  tagTree: Derived['tagTree'];
  actions: AppOverlaysProps['related']['actions'];
  historyNoteId: string | null;
  navigate: (hash: string) => void;
  searchLocal: AppOverlaysProps['search']['search'];
  setSearchOpen: (open: boolean) => void;
  setSharePrefill: (text: string | null) => void;
  topicState: TopicState;
  historyNote: HistoryProps['note'] | null;
  historyEntries: HistoryProps['entries'];
  historyLoading: HistoryProps['loading'];
  onEdit: NoteActions['onEdit'];
  setHistoryNoteId: (id: string | null) => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  toast: AppOverlaysProps['toast'];
  setToast: (toast: AppOverlaysProps['toast']) => void;
  onAddTagMany: NoteActions['onAddTagMany'];
  createNote: NoteActions['createNote'];
}

/** 浮层 props 组装（纯函数）：设置弹窗、标签弹窗、相关笔记、标签建议、搜索、历史版本与 Toast */
export function buildAppOverlaysProps({
  settingsOpen,
  theme,
  font,
  setFont,
  isDesktop,
  platform,
  tags,
  dataSummary,
  notes,
  visible,
  now,
  store,
  version,
  refresh,
  onRestore,
  onDeleteForever,
  onEmptyTrash,
  onTag,
  searchOpen,
  closeSettings,
  syncView,
  pending,
  settingsCb,
  tagActions,
  tagTree,
  actions,
  historyNoteId,
  navigate,
  searchLocal,
  setSearchOpen,
  setSharePrefill,
  topicState,
  historyNote,
  historyEntries,
  historyLoading,
  onEdit,
  setHistoryNoteId,
  showToast,
  toast,
  setToast,
  onAddTagMany,
  createNote,
}: AppOverlaysOptions): AppOverlaysProps {
  return {
    settings: settingsOpen
      ? {
          theme,
          font,
          onFont: setFont,
          desktop: isDesktop,
          platform,
          tags,
          summary: dataSummary,
          notes,
          trash: { now, store, version, onRestore, onDeleteForever, onEmptyTrash, onTag, refresh },
          paused: searchOpen,
          onClose: closeSettings,
          sync: { ...syncView, pending },
          cb: settingsCb,
        }
      : null,
    tagDialog: tagActions.dialog
      ? {
          request: tagActions.dialog,
          nodes: tagTree,
          notes: visible,
          onClose: tagActions.onClose,
          onEditSubmit: tagActions.onEditSubmit,
          onMoveSubmit: tagActions.onMoveSubmit,
          onDeleteSubmit: tagActions.onDeleteSubmit,
          onDeleteNotesSubmit: tagActions.onDeleteNotesSubmit,
        }
      : null,
    related: {
      notes: visible,
      now,
      actions,
      paused: historyNoteId !== null || searchOpen,
      onLocate: (id) => navigate(`#/note/${encodeURIComponent(id)}`),
    },
    tagSuggest: {
      notes: visible,
      tags: tags.map((t) => t.name),
      onAddTag: (id, name) => onAddTagMany([id], name),
    },
    search: {
      open: searchOpen,
      search: searchLocal,
      searchDocs: (query) => searchLocalDocs(store, query),
      onOpenDoc: (kbId, docId) => navigate(`#/docs/${encodeURIComponent(kbId)}/${encodeURIComponent(docId)}`),
      initialQuery: '',
      tags,
      notes: visible,
      topics: topicState.topics,
      now,
      onSaveSearch: (name, query) => {
        const res = topicState.saveTopic(name, query);
        if (res.ok && res.id) navigate(`#/topic/${encodeURIComponent(res.id)}`);
        return res;
      },
      onClose: () => setSearchOpen(false),
      onOpenNote: (id) => navigate(`#/note/${encodeURIComponent(id)}`),
      onCreateFromQuery: (text) => {
        setSharePrefill(text);
        navigate('#/');
      },
      onCreateNote: (content) => createNote(content),
    },
    history: historyNote
      ? {
          note: historyNote,
          entries: historyEntries,
          loading: historyLoading,
          onRestore: (content) => {
            onEdit(historyNote.id, content);
            setHistoryNoteId(null);
            showToast(COPY.historyRestored);
          },
          onClose: () => setHistoryNoteId(null),
        }
      : null,
    toast,
    onDismissToast: () => setToast(null),
  };
}
