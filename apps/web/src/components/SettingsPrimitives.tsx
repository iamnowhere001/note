/** 设置页通用基元：分组卡、标签行、开关、下拉与分段控件（观感见 styles.css「设置页」） */
import type { KeyboardEventHandler, ReactNode } from 'react';
import { COPY } from '../design/copy.ts';
import { IconChevron, IconSync } from './Icon.tsx';

interface GroupProps {
  label?: string;
  /** 分组标题右侧的轻量操作（如刷新设备列表） */
  action?: ReactNode;
  footnote?: ReactNode;
  children: ReactNode;
}

export function SettingsGroup({ label, action, footnote, children }: GroupProps) {
  return (
    <section className="settings-group">
      {(label || action) && (
        <div className="settings-group-head">
          {label ? <h2 className="settings-group-label">{label}</h2> : <span />}
          {action}
        </div>
      )}
      <div className="settings-card">{children}</div>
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
  children?: ReactNode;
}

export function SettingsRow({ title, desc, stack = false, danger = false, onKeyDown, className, children }: RowProps) {
  const cls = `settings-row${stack ? ' is-stack' : ''}${danger ? ' is-danger' : ''}${className ? ` ${className}` : ''}`;
  return (
    <div className={cls} onKeyDown={onKeyDown}>
      <div className="settings-row-main">
        <div className="settings-row-title">{title}</div>
        {desc !== undefined && desc !== null && <div className="settings-row-desc">{desc}</div>}
      </div>
      {children !== undefined && children !== null && <div className="settings-row-control">{children}</div>}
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
}

export function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={() => onChange(!checked)}
    >
      <span className="switch-knob" aria-hidden="true" />
    </button>
  );
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  children: ReactNode;
}

export function SelectField({ value, onChange, ariaLabel, children }: SelectProps) {
  return (
    <span className="select-wrap">
      <select aria-label={ariaLabel} className="field field-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <IconChevron size={13} className="select-chevron" />
    </span>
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
