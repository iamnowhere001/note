/** 快捷键键帽（M85-01）：同组键相邻、等价键用「或」分隔；读屏用展开全名（role=img + aria-label）。 */
import { COPY } from '../../design/copy.ts';

interface Props {
  chords: readonly (readonly string[])[];
  /** 读屏名称（如 'Command + K' / 'Ctrl + F'） */
  spoken: string;
  /** 外层控件已提供可读名称时只做装饰（如单选预设） */
  decorative?: boolean;
}

export function ShortcutKeycaps({ chords, spoken, decorative = false }: Props) {
  return (
    <span
      className="sc-keys"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : spoken}
      aria-hidden={decorative || undefined}
    >
      {chords.map((chord, ci) => (
        <span key={`${ci}-${chord.join('+')}`} className="sc-chord">
          {ci > 0 && (
            <span className="sc-or" aria-hidden="true">
              {COPY.scKeysOr}
            </span>
          )}
          {chord.map((key, ki) => (
            <kbd key={`${ki}-${key}`} className="kbd sc-key">
              {key}
            </kbd>
          ))}
        </span>
      ))}
    </span>
  );
}