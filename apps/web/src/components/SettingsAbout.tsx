/** 设置 · 关于：版本、检查更新（仅桌面端与移动端）与项目链接 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLatestVersion } from '../api/version.ts';
import { aboutAvailableDesktopDesc, aboutAvailableMobileDesc, aboutVersionLabel } from '../design/settingsCopy.ts';
import { COPY } from '../design/copy.ts';
import { isMobileClient, judgeUpdate } from '../domain/about/update.ts';
import type { SyncUiState } from '../types.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

const REPO_URL = 'https://github.com/iamnowhere001/note';
const README_URL = `${REPO_URL}/blob/main/README.md`;

type CheckState = 'idle' | 'checking' | 'latest' | 'available' | 'unknown' | 'no-server';

interface Props {
  desktop: boolean;
  sync: SyncUiState;
  onOpenChangelog: () => void;
}

function statusCopy(state: CheckState, mobile: boolean, latest: string): { title: string; desc?: string } {
  switch (state) {
    case 'checking':
      return { title: COPY.aboutCheckChecking };
    case 'latest':
      return { title: COPY.aboutCheckLatest, desc: mobile ? COPY.aboutCheckLatestDescMobile : COPY.aboutCheckLatestDescDesktop };
    case 'available':
      return {
        title: `${COPY.aboutCheckAvailable} v${latest}`,
        desc: mobile ? aboutAvailableMobileDesc(latest) : aboutAvailableDesktopDesc(latest),
      };
    case 'unknown':
      return { title: COPY.aboutCheckUnknown, desc: COPY.aboutCheckUnknownDesc };
    case 'no-server':
      return { title: COPY.aboutCheckNoServer, desc: COPY.aboutCheckNoServerDesc };
    default:
      return { title: COPY.aboutCheckButton };
  }
}

export function SettingsAbout({ desktop, sync, onOpenChangelog }: Props) {
  const mobile = isMobileClient();
  const canCheck = desktop || mobile;
  const [state, setState] = useState<CheckState>(canCheck ? 'checking' : 'idle');
  const [latest, setLatest] = useState('');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    if (!canCheck) return;
    setState('checking');
    const res = desktop
      ? await fetchLatestVersion('server', sync.baseUrl)
      : await fetchLatestVersion('deployed', '');
    if (!alive.current) return;
    if (!res.version) {
      setState(res.reason === 'no-server' ? 'no-server' : 'unknown');
      return;
    }
    setLatest(res.version);
    setState(judgeUpdate(__NOTE_VERSION__, res.version));
  }, [canCheck, desktop, sync.baseUrl]);

  useEffect(() => {
    if (canCheck) void check();
  }, [canCheck, check]);

  const status = statusCopy(state, mobile, latest);

  return (
    <>
      <div className="settings-about">
        <img className="settings-about-icon" src="/icons/icon-192.png" alt="" width={72} height={72} />
        <div className="settings-about-name">
          {COPY.appName}
          <span className="settings-about-dot">.</span>
        </div>
        <div className="settings-about-version">{aboutVersionLabel(__NOTE_VERSION__)}</div>
        <p className="settings-about-tagline">{COPY.aboutTagline}</p>
        {!canCheck && <p className="settings-footnote">{COPY.aboutWebNote}</p>}
      </div>

      {canCheck ? (
        <SettingsGroup>
          <SettingsRow title={status.title} desc={status.desc}>
            {state === 'available' && mobile && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
                {COPY.aboutRefreshNow}
              </button>
            )}
            {state === 'available' && desktop && (
              <a className="btn btn-line btn-sm" href={REPO_URL} target="_blank" rel="noreferrer">
                {COPY.aboutGoHomepage}
              </a>
            )}
            <button
              type="button"
              className="btn btn-line btn-sm"
              disabled={state === 'checking'}
              onClick={() => void check()}
            >
              {state === 'checking' ? COPY.aboutCheckCheckingButton : COPY.aboutCheckButton}
            </button>
          </SettingsRow>
        </SettingsGroup>
      ) : null}

      <SettingsGroup label={COPY.aboutLinksGroup}>
        <SettingsRow title={COPY.aboutChangelogTitle} desc={COPY.aboutChangelogDesc}>
          <button type="button" className="btn btn-line btn-sm" onClick={onOpenChangelog}>
            {COPY.aboutChangelogOpen}
          </button>
        </SettingsRow>
        <SettingsRow title={COPY.aboutGuideTitle} desc={COPY.aboutGuideDesc}>
          <a className="btn btn-line btn-sm" href={README_URL} target="_blank" rel="noreferrer">
            {COPY.aboutOpen}
          </a>
        </SettingsRow>
        <SettingsRow title={COPY.aboutHomepageTitle} desc={COPY.aboutHomepageDesc}>
          <a className="btn btn-line btn-sm" href={REPO_URL} target="_blank" rel="noreferrer">
            {COPY.aboutOpen}
          </a>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}