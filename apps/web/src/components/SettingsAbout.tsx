/** 设置 · 关于：版本、检查更新（桌面端应用内更新 / 移动端刷新）与项目链接 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLatestVersion } from '../api/version.ts';
import {
  aboutAvailableDesktopDesc,
  aboutAvailableMobileDesc,
  aboutUpdateDownloadingDesc,
  aboutUpdateReadyDesc,
  aboutVersionLabel,
} from '../design/settingsCopy.ts';
import { COPY } from '../design/copy.ts';
import { isMobileClient, judgeUpdate, updateProgressPercent } from '../domain/about/update.ts';
import {
  checkDesktopUpdate,
  downloadDesktopUpdate,
  restartDesktopUpdate,
  useDesktopUpdate,
} from '../hooks/useDesktopUpdate.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

const REPO_URL = 'https://github.com/iamnowhere001/note';
const README_URL = `${REPO_URL}/blob/main/README.md`;

type MobileCheckState = 'idle' | 'checking' | 'latest' | 'available' | 'unknown';

interface Props {
  desktop: boolean;
  onOpenChangelog: () => void;
}

function DesktopUpdateRow() {
  const update = useDesktopUpdate();
  const version = update.version;
  const percent = updateProgressPercent(update.downloaded, update.total);
  const checking = update.phase === 'idle' || update.phase === 'checking';
  const downloading = update.phase === 'downloading';
  const ready = update.phase === 'ready';
  const failedDownload = update.phase === 'error' && update.error === 'download';

  let title: string = COPY.aboutCheckChecking;
  let desc: string | undefined;
  if (checking) {
    title = COPY.aboutCheckChecking;
  } else if (update.phase === 'latest') {
    title = COPY.aboutCheckLatest;
    desc = COPY.aboutCheckLatestDescDesktop;
  } else if (update.phase === 'available' && version) {
    title = `${COPY.aboutCheckAvailable} v${version}`;
    desc = aboutAvailableDesktopDesc(version);
  } else if (downloading && version) {
    title = `${COPY.aboutUpdateDownloading} v${version}`;
    desc = aboutUpdateDownloadingDesc(percent);
  } else if (ready && version) {
    title = COPY.aboutUpdateReady;
    desc = aboutUpdateReadyDesc(version);
  } else if (failedDownload) {
    title = COPY.aboutUpdateFailed;
    desc = COPY.aboutUpdateFailedDesc;
  } else if (update.phase === 'error') {
    title = COPY.aboutCheckUnknown;
    desc = COPY.aboutCheckUnknownDesc;
  }

  return (
    <SettingsGroup>
      <SettingsRow title={title} desc={desc}>
        {(update.phase === 'available' || failedDownload) && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void downloadDesktopUpdate()}>
            {failedDownload ? COPY.aboutUpdateRetry : COPY.aboutUpdateDownload}
          </button>
        )}
        {ready && (
          <button type="button" className="btn btn-primary btn-sm" onClick={restartDesktopUpdate}>
            {COPY.aboutUpdateRestart}
          </button>
        )}
        {!downloading && !ready && (
          <button
            type="button"
            className="btn btn-line btn-sm"
            disabled={checking}
            onClick={() => void checkDesktopUpdate(true)}
          >
            {checking ? COPY.aboutCheckCheckingButton : COPY.aboutCheckButton}
          </button>
        )}
      </SettingsRow>
    </SettingsGroup>
  );
}

export function SettingsAbout({ desktop, onOpenChangelog }: Props) {
  const mobile = isMobileClient();
  const canCheckMobile = !desktop && mobile;
  const [state, setState] = useState<MobileCheckState>(canCheckMobile ? 'checking' : 'idle');
  const [latest, setLatest] = useState('');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const checkMobile = useCallback(async () => {
    if (!canCheckMobile) return;
    setState('checking');
    const res = await fetchLatestVersion('deployed', '');
    if (!alive.current) return;
    if (!res.version) {
      setState('unknown');
      return;
    }
    setLatest(res.version);
    setState(judgeUpdate(__NOTE_VERSION__, res.version));
  }, [canCheckMobile]);

  useEffect(() => {
    if (canCheckMobile) void checkMobile();
  }, [canCheckMobile, checkMobile]);

  useEffect(() => {
    if (desktop) void checkDesktopUpdate(true);
  }, [desktop]);

  const mobileStatus =
    state === 'checking'
      ? { title: COPY.aboutCheckChecking }
      : state === 'latest'
        ? { title: COPY.aboutCheckLatest, desc: COPY.aboutCheckLatestDescMobile }
        : state === 'available'
          ? { title: `${COPY.aboutCheckAvailable} v${latest}`, desc: aboutAvailableMobileDesc(latest) }
          : state === 'unknown'
            ? { title: COPY.aboutCheckUnknown, desc: COPY.aboutCheckUnknownDesc }
            : { title: COPY.aboutCheckButton };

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
        {!desktop && !mobile && <p className="settings-footnote">{COPY.aboutWebNote}</p>}
      </div>

      {desktop && <DesktopUpdateRow />}

      {canCheckMobile && (
        <SettingsGroup>
          <SettingsRow title={mobileStatus.title} desc={mobileStatus.desc}>
            {state === 'available' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>
                {COPY.aboutRefreshNow}
              </button>
            )}
            <button
              type="button"
              className="btn btn-line btn-sm"
              disabled={state === 'checking'}
              onClick={() => void checkMobile()}
            >
              {state === 'checking' ? COPY.aboutCheckCheckingButton : COPY.aboutCheckButton}
            </button>
          </SettingsRow>
        </SettingsGroup>
      )}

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