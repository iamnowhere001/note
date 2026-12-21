/** 设置页通用基元：分组卡、标签行、开关、下拉与分段控件（观感见 styles.css「设置页」） */
import type { ReactNode } from 'react';
import { IconChevron } from './Icon.tsx';

interface GroupProps {
  label?: string;
  footnote?: ReactNode;
  children: ReactNode;
}

export function SettingsGroup({ label, footnote, children }: GroupProps) {
  return (
    <section className="settings-group">
      {label && <h2 className="settings-group-label">{label}</h2>}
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
  children?: ReactNode;
}

export function SettingsRow({ title, desc, stack = false, danger = false, children }: RowProps) {
  const cls = `settings-row${stack ? ' is-stack' : ''}${danger ? ' is-danger' : ''}`;
  return (
    <div className={cls}>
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
