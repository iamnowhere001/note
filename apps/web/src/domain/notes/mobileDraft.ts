/** Android 底部输入坞的草稿摘要（M185-04）：读 `note.draft.<key>`，去掉仅有的默认标签行后取首行摘要 */
import { mobileDockDraftPreview } from '../../design/copy.ts';
import { escapeRichText, richToPlain } from '../rich/richText.ts';

export const MOBILE_DRAFT_PREFIX = 'note.draft.';

export function mobileDraftPreview(
  draftKey: string,
  defaultTag: string | undefined,
  read: (key: string) => string | null,
): string {
  const raw = read(MOBILE_DRAFT_PREFIX + draftKey);
  if (!raw) return '';
  const seed = defaultTag ? escapeRichText(`#${defaultTag}`) : '';
  if (seed && raw.trim() === seed.trim()) return '';
  let plain = richToPlain(raw);
  if (defaultTag) {
    const lines = plain.split('\n');
    if (lines[0]?.trim() === `#${defaultTag}`) plain = lines.slice(1).join('\n');
  }
  if (plain.trim().length === 0 && !raw.trim().startsWith(seed || '\u0000')) return '';
  return mobileDockDraftPreview(plain);
}
