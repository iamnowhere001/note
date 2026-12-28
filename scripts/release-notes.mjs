/**
 * GitHub Release 中英双语说明的读取与校验（被 scripts/release-flow.mjs 与单测共用）：
 *   - 中文段取 CHANGELOG 该版本段（或 bump 预演里的归档 notes）
 *   - 英文段取仓库根 release-notes/v<version>.en.md
 * 返回 { ok, file, issues, content, zhCount, enCount }；不写盘、不联网。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildBilingualReleaseNotes, extractVersionNotes, releaseNotesTranslationPath } from './release-lib.mjs';

export function resolveReleaseNotes({ root, version, zhSection = null }) {
  const relPath = releaseNotesTranslationPath(version);
  const full = join(root, relPath);
  const issues = [];
  let zh = zhSection;
  if (!zh) zh = extractVersionNotes(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), version);
  if (!zh) issues.push(`CHANGELOG.md 缺少 [${version}] 版本段（发布说明「中文」段取自这里）`);
  if (!existsSync(full)) {
    issues.push(
      `缺少英文发布说明 ${relPath}（按 CHANGELOG 的 v${version} 条目逐条翻译为 \`- **Topic** description\`，格式见 docs/release.md「GitHub Release 中英双语说明」）`,
    );
  }
  if (issues.length) return { ok: false, file: relPath, issues };
  const built = buildBilingualReleaseNotes({ zhSection: zh, enSource: readFileSync(full, 'utf8') });
  return { ...built, file: relPath };
}