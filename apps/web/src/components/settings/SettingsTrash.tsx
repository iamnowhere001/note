/** 设置 › 数据 › 回收站（M176-01）：删掉的笔记、知识库与文档共用一处回收；恢复 / 彻底删除 / 清空都在这里 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isSealed } from '@note/core';
import { COPY, trashClearConfirmText, trashDaysLeftText, trashLedgerText } from '../../design/copy.ts';
import { formatUnlockDate } from '../../domain/notes/capsules.ts';
import { trashStatus } from '../../domain/notes/trash.ts';
import { formatDateTimeSec, formatFullDate, type NoteView } from '../../domain/notes/view.ts';
import { trashDocsCounts } from '../../domain/docs/trashView.ts';
import { purgeTrashDocs } from '../../domain/docs/purgeActions.ts';
import { useDocsSnapshot } from '../../hooks/useDocsStore.ts';
import { MemoCard } from '../notes/MemoCard.tsx';
import { TrashMenu } from '../notes/TrashMenu.tsx';
import { TrashDocs } from '../docs/TrashDocs.tsx';
import { IconInfo, IconLock, IconMore, IconTrash } from '../icons/Icon.tsx';
import type { WebNoteStore } from '../../store/web-store.ts';

interface Props {
  notes: readonly NoteView[];
  now: number;
  store: WebNoteStore;
  version: number;
  onRestore: (id: string) => void;
  onDeleteForever: (id: string) => void;
  onEmptyTrash: (ids: string[]) => void;
  onTag: (name: string) => void;
  refresh?: () => void;
}

interface SealedProps {
  note: NoteView;
  now: number;
  onRestore: (id: string) => void;
  onDeleteForever: (id: string) => void;
}

/** 封存中的时间胶囊：同样支持「…」菜单（恢复 / 彻底删除）与删除时间、到期倒计时 */
function SealedTrashCard({ note, now, onRestore, onDeleteForever }: SealedProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const trash = trashStatus(note.deletedAt, now);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [menuOpen]);

  useEffect(() => {
    if (confirmDelete) cancelRef.current?.focus({ preventScroll: true });
  }, [confirmDelete]);

  const focusMore = useCallback(() => {
    window.requestAnimationFrame(() => moreRef.current?.focus({ preventScroll: true }));
  }, []);

  return (
    <li className="memo-item">
      <div className="flex items-center justify-between gap-2">
        <div className="memo-meta">
          {note.deletedAt !== null && (
            <time
              className="tabular trash-deleted-at"
              dateTime={new Date(note.deletedAt).toISOString()}
              title={formatFullDate(note.deletedAt)}
            >
              {COPY.trashDeletedPrefix} {formatDateTimeSec(note.deletedAt)}
            </time>
          )}
          {trash && (
            <span className={`trash-expiry${!trash.expired && trash.daysLeft <= 1 ? ' is-soon' : ''}`}>
              {trash.expired ? COPY.trashExpired : trashDaysLeftText(trash.daysLeft)}
            </span>
          )}
        </div>
        {!confirmDelete && (
          <div ref={wrapRef} className="relative flex items-center gap-0.5">
            <button
              ref={moreRef}
              type="button"
              className="memo-more"
              aria-label={COPY.trashMenuLabel}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <IconMore size={17} />
            </button>
            {menuOpen && (
              <TrashMenu
                onRestore={() => {
                  setMenuOpen(false);
                  onRestore(note.id);
                }}
                onDeleteForever={() => {
                  setMenuOpen(false);
                  setConfirmDelete(true);
                }}
                onClose={() => {
                  setMenuOpen(false);
                  focusMore();
                }}
              />
            )}
          </div>
        )}
      </div>
      {confirmDelete && (
        <div
          className="trash-confirm"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setConfirmDelete(false);
              focusMore();
            }
          }}
        >
          <span role="alert" className="trash-confirm-text">
            {COPY.confirmDeleteForever}
          </span>
          <span className="trash-confirm-actions">
            <button
              ref={cancelRef}
              type="button"
              className="memo-act"
              onClick={() => {
                setConfirmDelete(false);
                focusMore();
              }}
            >
              {COPY.cancel}
            </button>
            <button
              type="button"
              className="memo-act is-danger trash-confirm-danger"
              onClick={() => {
                setConfirmDelete(false);
                onDeleteForever(note.id);
              }}
            >
              {COPY.confirmDeleteYes}
            </button>
          </span>
        </div>
      )}
      <div className="mt-2 flex items-center gap-2 text-[13.5px] text-[var(--ink)]">
        <IconLock size={15} />
        {COPY.trashCapsuleLocked}
      </div>
      <p className="mt-1.5 text-[12px] text-[var(--ink-muted)]">
        {COPY.capsulesUnlockAt} {formatUnlockDate(note.unlockAt ?? 0)}
      </p>
    </li>
  );
}

export function SettingsTrash({
  notes,
  now,
  store,
  version,
  onRestore,
  onDeleteForever,
  onEmptyTrash,
  onTag,
  refresh,
}: Props) {
  const trashed = useMemo(
    () => notes.filter((n) => n.deletedAt !== null).sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0)),
    [notes],
  );
  const snap = useDocsSnapshot(store, version);
  const docsCount = useMemo(() => trashDocsCounts(snap.kbs, snap.docs), [snap]);
  const total = trashed.length + docsCount.docs + docsCount.kbs;

  const [confirmClear, setConfirmClear] = useState(false);
  const clearTriggerRef = useRef<HTMLButtonElement>(null);
  const clearCancelRef = useRef<HTMLButtonElement>(null);
  const ids = useMemo(() => trashed.map((n) => n.id), [trashed]);

  useEffect(() => {
    if (confirmClear) clearCancelRef.current?.focus({ preventScroll: true });
  }, [confirmClear]);
  // 清空或恢复后全部变空：确认条自动收起，避免对着空回收站还显示「确认清空」
  useEffect(() => {
    if (confirmClear && total === 0) setConfirmClear(false);
  }, [confirmClear, total]);

  const cancelClear = () => {
    setConfirmClear(false);
    window.requestAnimationFrame(() => clearTriggerRef.current?.focus({ preventScroll: true }));
  };

  if (total === 0) {
    return (
      <div className="trash-view">
        <div className="trash-empty">
          <span className="trash-empty-mark" aria-hidden="true">
            <IconTrash size={20} />
          </span>
          <p className="empty-state">{COPY.trashEmpty}</p>
          <p className="empty-state-hint">{COPY.trashEmptyHint}</p>
        </div>
      </div>
    );
  }

  const clearAll = () => {
    setConfirmClear(false);
    if (ids.length > 0) onEmptyTrash(ids);
    if (docsCount.docs > 0 || docsCount.kbs > 0) {
      purgeTrashDocs(store);
    }
    refresh?.();
  };

  return (
    <div className="trash-view">
      <div className="trash-bar">
        <p className="trash-bar-count">
          {trashLedgerText({ notes: trashed.length, docs: docsCount.docs, kbs: docsCount.kbs })}
        </p>
        <button
          ref={clearTriggerRef}
          type="button"
          className="btn btn-text trash-clear-trigger"
          aria-expanded={confirmClear}
          onClick={() => setConfirmClear(true)}
        >
          <IconTrash size={14} />
          {COPY.trashClear}
        </button>
      </div>

      {confirmClear && total > 0 && (
        <div
          className="trash-clear-bar"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              cancelClear();
            }
          }}
        >
          <IconInfo size={15} />
          <span role="alert" className="trash-clear-bar-text">
            {trashClearConfirmText({ notes: trashed.length, docs: docsCount.docs, kbs: docsCount.kbs })}
          </span>
          <span className="trash-clear-bar-actions">
            <button ref={clearCancelRef} type="button" className="btn btn-line btn-sm" onClick={cancelClear}>
              {COPY.trashClearCancel}
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={clearAll}>
              {COPY.trashClearYes}
            </button>
          </span>
        </div>
      )}

      {trashed.length > 0 && (
        <section className="trash-group" aria-label={COPY.trashNotesSection}>
          <div className="settings-group-head">
            <h2 className="settings-group-label">{COPY.trashNotesSection}</h2>
          </div>
          <ul className="memo-list trash-notes">
            {trashed.map((n) =>
              isSealed(n, now) ? (
                <SealedTrashCard
                  key={n.id}
                  note={n}
                  now={now}
                  onRestore={onRestore}
                  onDeleteForever={onDeleteForever}
                />
              ) : (
                <MemoCard
                  key={n.id}
                  note={n}
                  now={now}
                  trashMode
                  onPin={() => undefined}
                  onEdit={() => undefined}
                  onDelete={() => undefined}
                  onTag={onTag}
                  onRestore={onRestore}
                  onDeleteForever={onDeleteForever}
                />
              ),
            )}
          </ul>
        </section>
      )}
      <TrashDocs store={store} version={version} now={now} onRefresh={refresh} />
    </div>
  );
}
