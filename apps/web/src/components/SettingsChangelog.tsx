/** 设置 · 更新日志：版本笔记 + 亮点摘要 + 可展开的 CHANGELOG 完整条目（构建时把仓库根 CHANGELOG.md 复制为 /changelog.md，打开本页时才读取） */
import { useEffect, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { CHANGELOG_COPY, changelogMoreLabel } from '../design/changelogCopy.ts';
import { parseChangelog, type ChangelogRelease } from '../domain/about/changelog.ts';
import { countChangelogEntries, digestRelease } from '../domain/about/changelogDigest.ts';
import { IconChevron } from './Icon.tsx';
import { SettingsGroup, SettingsLoadError } from './SettingsPrimitives.tsx';

function dateLabel(date: string | null): string {
  return date ? date.replaceAll('-', '.') : '';
}

export function SettingsChangelog() {
  const [releases, setReleases] = useState<ChangelogRelease[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [fullOpen, setFullOpen] = useState<Record<string, boolean>>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    setReleases(null);
    void fetch('/changelog.md', { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('changelog fetch failed');
        return res.text();
      })
      .then((text) => {
        if (!alive) return;
        // 只展示已发布版本：未发布段是开发中的待发内容，不属于「每个版本带来了什么」
        const parsed = parseChangelog(text).filter((r) => !r.unreleased && r.version);
        setReleases(parsed);
        setOpenKey(parsed[0]?.version ?? null);
      })
      .catch(() => {
        if (!alive) return;
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  if (failed || releases === null || releases.length === 0) {
    return (
      <SettingsGroup label={COPY.changelogGroup} footnote={COPY.changelogFootnote}>
        {failed ? (
          <SettingsLoadError
            message={COPY.settingsLoadFailed}
            retryLabel={COPY.settingsRetry}
            onRetry={() => setAttempt((n) => n + 1)}
          />
        ) : releases === null ? (
          <div className="settings-empty">{COPY.changelogLoading}</div>
        ) : (
          <div className="settings-empty">{COPY.changelogEmpty}</div>
        )}
      </SettingsGroup>
    );
  }

  return (
    <section className="settings-group changelog">
      <div className="settings-group-head">
        <h2 className="settings-group-label">{COPY.changelogGroup}</h2>
      </div>
      <div className="changelog-stack">
        {releases.map((release) => {
          const digest = digestRelease(release);
          const entryCount = countChangelogEntries(release);
          const expanded = openKey === release.version;
          const isCurrent = release.version === __NOTE_VERSION__;
          const showFull = fullOpen[release.version] === true;
          const panelId = `changelog-panel-${release.version}`;
          const rawId = `changelog-raw-${release.version}`;
          return (
            <article
              key={release.version}
              className={`changelog-card${expanded ? ' is-open' : ''}${isCurrent ? ' is-current' : ''}`}
            >
              <button
                type="button"
                className="changelog-toggle"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setOpenKey(expanded ? null : release.version)}
              >
                <span className="changelog-head-main">
                  <span className="changelog-title-row">
                    <span className="changelog-version">
                      <span className="changelog-v">v</span>
                      {release.version}
                    </span>
                    {release.date && <span className="changelog-date">{dateLabel(release.date)}</span>}
                    {isCurrent && <span className="pill changelog-current">{COPY.changelogCurrent}</span>}
                  </span>
                  {digest.tagline && <span className="changelog-tagline">{digest.tagline}</span>}
                </span>
                <span className="changelog-chevron" aria-hidden="true">
                  <IconChevron size={15} />
                </span>
              </button>
              {expanded && (
                <div id={panelId} className="changelog-body">
                  {digest.groups.map((group) => (
                    <section key={group.title} className="changelog-section">
                      <h3 className="changelog-section-title">{group.title}</h3>
                      <ul className="changelog-entries">
                        {group.items.map((item, i) => (
                          <li key={i} className="changelog-entry">
                            <span className="changelog-entry-title">{item.title}</span>
                            {item.text && <p className="changelog-entry-text">{item.text}</p>}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                  {entryCount > 0 && (
                    <div className="changelog-raw-wrap">
                      <button
                        type="button"
                        className="changelog-more"
                        aria-expanded={showFull}
                        aria-controls={rawId}
                        onClick={() => setFullOpen((prev) => ({ ...prev, [release.version]: !showFull }))}
                      >
                        <IconChevron size={12} className="changelog-more-chevron" />
                        {showFull ? CHANGELOG_COPY.moreClose : changelogMoreLabel(entryCount)}
                      </button>
                      {showFull && (
                        <div id={rawId} className="changelog-raw">
                          {release.groups.map((group) => (
                            <div key={group.title} className="changelog-raw-group">
                              <div className="changelog-raw-group-title">{group.title}</div>
                              <ul>
                                {group.items.map((item, i) => {
                                  const text = item.summary || item.detail;
                                  return (
                                    <li key={i} className="changelog-raw-item">
                                      <span className="changelog-raw-item-title">{item.title}</span>
                                      {text && <p className="changelog-raw-item-text">{text}</p>}
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      <p className="settings-footnote">{COPY.changelogFootnote}</p>
    </section>
  );
}
