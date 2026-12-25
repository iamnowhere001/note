/** 应用统一图标选择器（ADR-0053 / M79-01）：标签 / 知识库 / 文档共用同一份 48 个预设白名单，显示为彩色方块图形。 */
import { DOC_ICONS } from '@note/core';
import { PresetIcon } from './PresetIcon.tsx';

interface Props<T extends string> {
  value: T | null;
  onChange: (icon: T | null) => void;
  label: string;
  noneLabel: string;
  noneGlyph?: string;
}

export function IconPicker<T extends string>({ value, onChange, label, noneLabel, noneGlyph = '—' }: Props<T>) {
  return (
    <div className="icon-grid" role="group" aria-label={label}>
      <button
        type="button"
        className="icon-option"
        aria-pressed={value === null}
        aria-label={noneLabel}
        title={noneLabel}
        onClick={() => onChange(null)}
      >
        {noneGlyph}
      </button>
      {DOC_ICONS.map((preset) => (
        <button
          key={preset}
          type="button"
          className="icon-option"
          aria-pressed={value === preset}
          aria-label={preset}
          title={preset}
          onClick={() => onChange(preset as T)}
        >
          <PresetIcon icon={preset} size={24} />
        </button>
      ))}
    </div>
  );
}
