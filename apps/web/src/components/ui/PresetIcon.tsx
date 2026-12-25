/** 预设图标（M79-01）：把 DOC_ICONS 的 emoji 预设显示为语雀风彩色圆角方块 + 白色矢量图形；存储值仍是 emoji。 */
import { presetGlyph } from './presetGlyphs.ts';

interface Props {
  icon: string;
  size?: number;
  className?: string;
}

export function PresetIcon({ icon, size = 20, className }: Props) {
  const glyph = presetGlyph(icon);
  return (
    <span
      className={`preset-icon preset-icon--${glyph.tone}${className ? ` ${className}` : ''}`}
      style={{ fontSize: size }}
      aria-hidden="true"
    >
      <svg
        width="62%"
        height="62%"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {(glyph.paths ?? []).map((d) => (
          <path key={d} d={d} />
        ))}
        {(glyph.circles ?? []).map(([cx, cy, r]) => (
          <circle key={`${cx}-${cy}-${r}`} cx={cx} cy={cy} r={r} />
        ))}
      </svg>
    </span>
  );
}
