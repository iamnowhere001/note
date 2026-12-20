/** 设置 · 更新日志：按版本折叠的变更列表（构建时把仓库根 CHANGELOG.md 复制为 /changelog.md，打开本页时才读取） */
import { useEffect, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { parseChangelog, type ChangelogRelease } from '../domain/about/changelog.ts';
import { IconChevron } from './Icon.tsx';
import { SettingsGroup } from './SettingsPrimitives.tsx';

function releaseKey(release: ChangelogRelease): string {
  return release.unreleased ? 'unreleased' : release.version;
}

export function SettingsChangelog() {
  const [releases, setReleases] = useState<ChangelogRelease[] | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let alive = true;
    void fetch('/changelog.md', { cache: 'no-store' })
      .then((res) => (res.ok ? res.text() : ''))
      .catch(() => '')
      .then((text) => {
        if (!alive) return;
        const parsed = parseChangelog(text);
        setReleases(parsed);
        const first = parsed[0];
        if (first) setOpen({ [releaseKey(first)]: true });
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <SettingsGroup label={COPY.changelogGroup} footnote={COPY.changelogFootnote}>
      {releases === null ? (
        <div className="settings-empty">{COPY.changelogLoading}</div>
      ) : releases.length === 0 ? (
        <div className="settings-empty">{COPY.changelogEmpty}</div>
      ) : (
        <div>
          {releases.map((release) => {
            const key = releaseKey(release);
            const expanded = open[key] === true;
            const panelId = `changelog-panel-${key}`;
            const isCurrent = !release.unreleased && release.version === __NOTE_VERSION__;
            return (
              <div key={key} className={`changelog-item${expanded ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className="changelog-head"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setOpen((prev) => ({ ...prev, [key]: !expanded }))}
                >
                  <IconChevron size={14} className="changelog-chevron" />
                  <span className="changelog-version">
                    {release.unreleased ? COPY.changelogUnreleased : release.version}
                  </span>
                  {release.date && <span className="changelog-date">{release.date}</span>}
                  {isCurrent && <span className="pill">{COPY.changelogCurrent}</span>}
                  {release.unreleased && <span className="pill is-muted">{COPY.changelogDevBadge}</span>}
                </button>
                {expanded && (
                  <div id={panelId} className="changelog-body">
                    {release.groups.map((group) => (
                      <div key={group.title} className="changelog-group">
                        <div className="changelog-group-title">{group.title}</div>
                        <ul className="changelog-list">
                          {group.items.map((item, i) => (
                            <li key={i} className="changelog-li">
                              <span className="changelog-li-title">{item.title}</span>
                              {item.detail && <p className="changelog-li-detail">{item.detail}</p>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SettingsGroup>
  );
}