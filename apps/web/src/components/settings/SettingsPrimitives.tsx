/** 设置页通用基元：分组卡、标签行、开关、下拉与分段控件（观感见 styles.css「设置页」） */
import { useRef, useState, type DragEvent, type KeyboardEventHandler, type ReactNode } from 'react';
import { COPY } from '../../design/copy.ts';
import { IconSync } from '../icons/Icon.tsx';

export { SelectField } from '../ui/SelectField.tsx';

interface GroupProps {
  label?: string;
  /** 标题右侧的一句灰色提示（如「校样台 · 不写缓存、不动笔记」） */
  hint?: ReactNode;
  /** 分组标题右侧的轻量操作（如刷新设备列表） */
  action?: ReactNode;
  footnote?: ReactNode;
  /** 贴在卡片底部的小字说明（与卡片同一张纸，不再悬浮在分组之间） */
  note?: ReactNode;
  children: ReactNode;
}

export function SettingsGroup({ label, hint, action, footnote, note, children }: GroupProps) {
  return (
    <section className="settings-group">
      {(label || hint || action) && (
        <div className="settings-group-head">
          {label && <h2 className="settings-group-label">{label}</h2>}
          {hint && <span className="settings-group-hint">{hint}</span>}
          {action}
        </div>
      )}
      <div className="settings-card">
        {children}
        {note && <p className="settings-card-note">{note}</p>}
      </div>
      {footnote && <p className="settings-footnote">{footnote}</p>}
    </section>
  );
}

interface RowProps {
  title: ReactNode;
  desc?: ReactNode;
  /** 宽控件（输入框、分段控件）：窄屏下折到标签下方 */
  stack?: boolean;
  danger?: boolean;
  /** 行内交互（如行内确认的 Esc 取消）需要拦截冒泡时使用 */
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  /** 追加语义类（如窄屏才折行的 is-mobile-stack） */
  className?: string;
  /** 行标识（快捷键速查用于命中高亮与滚动定位）：写到 data-shortcut-row */
  rowId?: string;
  /** 把文件拖入整行时触发（导入备份 / flomo 包）；键盘与按钮入口保持不变 */
  drop?: { onFile: (file: File) => void; hint: string; disabled?: boolean };
  children?: ReactNode;
}

export function SettingsRow({ title, desc, stack = false, danger = false, onKeyDown, className, rowId, drop, children }: RowProps) {
  const [dropping, setDropping] = useState(false);
  const dragDepth = useRef(0);
  const dropActive = drop !== undefined && !drop.disabled;
  const hasFiles = (e: DragEvent<HTMLDivElement>): boolean => Array.from(e.dataTransfer.types).includes('Files');
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!dropActive || !hasFiles(e)) return;
    e.preventDefault();
    dragDepth.current += 1;
    setDropping(true);
  };
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!dropActive || !hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const handleDragLeave = () => {
    if (!dropActive) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDropping(false);
  };
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!dropActive) return;
    e.preventDefault();
    dragDepth.current = 0;
    setDropping(false);
    const file = e.dataTransfer.files?.[0];
    if (file && drop) drop.onFile(file);
  };
  const cls = `settings-row${stack ? ' is-stack' : ''}${danger ? ' is-danger' : ''}${dropping ? ' is-dropping' : ''}${className ? ` ${className}` : ''}`;
  return (
    <div
      className={cls}
      data-shortcut-row={rowId}
      onKeyDown={onKeyDown}
      onDragEnter={drop ? handleDragEnter : undefined}
      onDragOver={drop ? handleDragOver : undefined}
      onDragLeave={drop ? handleDragLeave : undefined}
      onDrop={drop ? handleDrop : undefined}
    >
      <div className="settings-row-main">
        <div className="settings-row-title">{title}</div>
        {desc !== undefined && desc !== null && <div className="settings-row-desc">{desc}</div>}
      </div>
      {children !== undefined && children !== null && <div className="settings-row-control">{children}</div>}
      {dropping && drop && (
        <span className="settings-drop-hint" aria-hidden="true">
          {drop.hint}
        </span>
      )}
    </div>
  );
}

export function SettingsLoadError({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="settings-empty flex flex-wrap items-center justify-between gap-2" role="alert">
      <span className="settings-inline-error">{message}</span>
      {onRetry && retryLabel && (
        <button type="button" className="settings-link" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}

/** 远程列表加载骨架：两行柔光占位，读屏由 label 说明正在读取什么 */
export function SettingsSkeleton({ label, rows = 2 }: { label: string; rows?: number }) {
  return (
    <div className="settings-skeleton" role="status">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="settings-skeleton-row" aria-hidden="true">
          <span className="settings-skeleton-line is-title" />
          <span className="settings-skeleton-line is-desc" />
        </div>
      ))}
    </div>
  );
}

interface InlineConfirmProps {
  text: string;
  confirmLabel: string;
  busyLabel: string;
  busy?: boolean;
  /** 危险操作（删除账号）：确认块带淡红底，默认焦点落在「取消」 */
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** 行内二次确认：Esc 取消且不关闭外层设置弹窗；取消后由调用方把焦点还给触发按钮 */
export function SettingsInlineConfirm({
  text,
  confirmLabel,
  busyLabel,
  busy = false,
  danger = false,
  onConfirm,
  onCancel,
}: InlineConfirmProps) {
  const cancelFirst = danger;
  return (
    <div
      className={`settings-revoke${danger ? ' is-danger' : ''}`}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        if (!busy) onCancel();
      }}
    >
      <span className="settings-revoke-text" role="status">
        {text}
      </span>
      <div className="settings-deploy-actions">
        {cancelFirst && (
          <button type="button" className="btn btn-text btn-sm" disabled={busy} onClick={onCancel} autoFocus>
            {COPY.cancel}
          </button>
        )}
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={busy}
          onClick={onConfirm}
          autoFocus={!cancelFirst}
        >
          {busy && <IconSync size={14} className="sync-spin" />}
          {busy ? busyLabel : confirmLabel}
        </button>
        {!cancelFirst && (
          <button type="button" className="btn btn-text btn-sm" disabled={busy} onClick={onCancel}>
            {COPY.cancel}
          </button>
        )}
      </div>
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-knob" aria-hidden="true" />
    </button>
  );
}

interface SegmentedProps<T extends string | number> {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function Segmented<T extends string | number>({ value, options, onChange, ariaLabel }: SegmentedProps<T>) {
  return (
    <div className="seg" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          className="seg-btn"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
