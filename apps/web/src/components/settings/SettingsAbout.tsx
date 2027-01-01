/** 设置 · 关于：版本、检查更新（桌面端应用内更新 / 移动端刷新）与项目链接 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { fetchLatestVersion } from '../../api/version.ts';
import { NETWORK_COPY } from '../../design/networkCopy.ts';
import { CLIENT_DOWNLOAD_URL, PLATFORM_COPY, isWebPlatform, type SettingsPlatform } from '../../design/platformCopy.ts';
import { readAutoCheckUpdates } from '../../domain/prefs/networkPrefs.ts';
import { useAutoCheckUpdates } from '../../hooks/useNetworkPrefs.ts';
import {
  aboutAvailableDesktopDesc,
  aboutAvailableMobileDesc,
  aboutLastChecked,
  aboutPublishedAt,
  aboutUpdateDownloadingDesc,
  aboutUpdateDownloadingTitle,
  aboutUpdateInstallingTitle,
  aboutUpdateReadyDesc,
  aboutVersionLabel,
} from '../../design/settingsCopy.ts';
import {
  COPY,
  updateErrorDesc,
  updateNotesMore,
  updateProgressAria,
  updateProgressSummary,
} from '../../design/copy.ts';
import { parseReleaseNotes } from '../../domain/about/releaseNotes.ts';
import { isMobileClient, judgeUpdate, updateEtaSeconds, updateProgressPercent } from '../../domain/about/update.ts';
import {
  cancelDesktopUpdate,
  checkDesktopUpdate,
  downloadDesktopUpdate,
  restartDesktopUpdate,
  useDesktopUpdate,
} from '../../hooks/useDesktopUpdate.ts';
import { checkAndroidUpdate } from '../../hooks/useAndroidUpdate.ts';
import { openExternalUrl } from '../../app/externalLink.ts';
import { SettingsAndroidUpdate } from './SettingsAndroidUpdate.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

const REPO_URL = 'https://github.com/iamnowhere001/note';
const SITE_URL = 'https://note-site-13x.pages.dev/';
/** 更新说明默认折叠展示的条数 */
const NOTES_PREVIEW_COUNT = 3;

const trackStyle: CSSProperties = {
  height: 4,
  marginTop: 8,
  borderRadius: 999,
  background: 'var(--line-soft)',
  overflow: 'hidden',
};

const notesBoxStyle: CSSProperties = {
  padding: '12px 18px 14px',
};

const notesListStyle: CSSProperties = {
  margin: 0,
  paddingLeft: 18,
  listStyleType: 'disc',
  fontSize: 12.5,
  lineHeight: 1.7,
  color: 'var(--ink-muted)',
};

function progressBarStyle(percent: number | null, indeterminate = false): CSSProperties {
  return {
    display: 'block',
    height: '100%',
    borderRadius: 999,
    background: 'var(--accent)',
    width: `${percent ?? 100}%`,
    opacity: percent === null || indeterminate ? 0.35 : 1,
    transition: 'width 160ms var(--ease)',
  };
}

type MobileCheckState = 'idle' | 'checking' | 'latest' | 'available' | 'unknown';

interface Props {
  desktop: boolean;
  /** 当前运行环境：网页版才展示下载客户端引导 */
  platform: SettingsPlatform;
}

function DesktopUpdateRow({ autoCheck }: { autoCheck: boolean }) {
  const update = useDesktopUpdate();
  const [showAllNotes, setShowAllNotes] = useState(false);
  const { phase, version } = update;
  // 自动检查关闭且尚未手动检查时停在 idle：不显示「正在检查」，按钮可点手动检查
  const idlePaused = phase === 'idle' && !autoCheck;
  const checking = (phase === 'idle' && autoCheck) || phase === 'checking';
  const downloading = phase === 'downloading';
  const installing = phase === 'installing';
  const ready = phase === 'ready';
  const failedDownload = phase === 'error' && update.error?.stage === 'download';
  const failedCheck = phase === 'error' && update.error?.stage === 'check';
  const errorCode = update.error?.code ?? 'unknown';
  const percent = updateProgressPercent(update.downloaded, update.total);
  const etaSeconds = updateEtaSeconds(update.downloaded, update.total, update.speedBps);
  const progressText = updateProgressSummary(percent, update.downloaded, update.total, update.speedBps, etaSeconds);
  const hasProgress = update.downloaded > 0 || update.total !== null;
  const notes = parseReleaseNotes(update.notes);
  const showNotes =
    version !== null &&
    notes.length > 0 &&
    (phase === 'available' || downloading || installing || ready || failedDownload);

  let title: string = COPY.aboutCheckChecking;
  let desc: string | undefined;
  if (idlePaused) {
    title = COPY.aboutCheckButton;
    desc = NETWORK_COPY.aboutCheckOffDesc;
  } else if (checking) {
    title = COPY.aboutCheckChecking;
  } else if (phase === 'latest') {
    title = COPY.aboutCheckLatest;
    const lastChecked = update.checkedAt !== null ? aboutLastChecked(update.checkedAt, Date.now()) : '';
    desc = lastChecked ? `${COPY.aboutCheckLatestDescDesktop} ${lastChecked}` : COPY.aboutCheckLatestDescDesktop;
  } else if (phase === 'available' && version) {
    title = `${COPY.aboutCheckAvailable} v${version}`;
    const published = update.publishedAt !== null ? aboutPublishedAt(update.publishedAt) : '';
    desc = published ? `${aboutAvailableDesktopDesc(version)} ${published}` : aboutAvailableDesktopDesc(version);
  } else if (downloading && version) {
    title = aboutUpdateDownloadingTitle(version);
    desc = update.cancelling ? COPY.updateCancelling : hasProgress ? progressText : aboutUpdateDownloadingDesc(null);
  } else if (installing && version) {
    title = aboutUpdateInstallingTitle(version);
    desc = COPY.updateInstallingDesc;
  } else if (ready && version) {
    title = COPY.aboutUpdateReady;
    desc = aboutUpdateReadyDesc(version);
  } else if (failedDownload) {
    title = COPY.aboutUpdateFailed;
    desc = updateErrorDesc('download', errorCode);
  } else if (failedCheck) {
    title = COPY.aboutCheckUnknown;
    desc = updateErrorDesc('check', errorCode);
  }

  const rowDesc =
    (downloading || installing) && desc !== undefined ? (
      <>
        <span>{desc}</span>
        <div
          role={installing ? undefined : 'progressbar'}
          aria-hidden={installing ? true : undefined}
          aria-label={installing ? undefined : title}
          aria-valuemin={installing ? undefined : 0}
          aria-valuemax={installing ? undefined : 100}
          aria-valuenow={installing ? undefined : (percent ?? undefined)}
          aria-valuetext={installing ? undefined : updateProgressAria(percent, update.downloaded, update.total)}
          style={trackStyle}
        >
          <span style={progressBarStyle(percent, installing)} />
        </div>
      </>
    ) : (
      desc
    );

  return (
    <>
      <SettingsGroup>
        <SettingsRow title={title} desc={rowDesc}>
          {phase === 'available' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void downloadDesktopUpdate()}>
              {COPY.aboutUpdateDownload}
            </button>
          )}
          {failedDownload && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void downloadDesktopUpdate()}>
              {COPY.aboutUpdateRetry}
            </button>
          )}
          {downloading && (
            <button
              type="button"
              className="btn btn-line btn-sm"
              disabled={update.cancelling}
              onClick={cancelDesktopUpdate}
            >
              {update.cancelling ? COPY.updateCancelling : COPY.updateCancel}
            </button>
          )}
          {ready && (
            <button type="button" className="btn btn-primary btn-sm" onClick={restartDesktopUpdate}>
              {COPY.aboutUpdateRestart}
            </button>
          )}
          {(checking || idlePaused || phase === 'latest' || phase === 'available' || failedDownload || failedCheck) && (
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

      {showNotes && (
        <SettingsGroup label={COPY.updateNotesTitle}>
          <div style={notesBoxStyle}>
            <ul style={notesListStyle}>
              {(showAllNotes ? notes : notes.slice(0, NOTES_PREVIEW_COUNT)).map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
            {notes.length > NOTES_PREVIEW_COUNT && (
              <button
                type="button"
                className="settings-link"
                aria-expanded={showAllNotes}
                style={{ marginTop: 6 }}
                onClick={() => setShowAllNotes((value) => !value)}
              >
                {showAllNotes ? COPY.updateNotesCollapse : updateNotesMore(notes.length - NOTES_PREVIEW_COUNT)}
              </button>
            )}
          </div>
        </SettingsGroup>
      )}
    </>
  );
}

export function SettingsAbout({ desktop, platform }: Props) {
  const mobile = isMobileClient();
  const web = isWebPlatform(platform);
  const android = platform === 'android';
  // Android 壳走独立 APK 更新（C3 GitHub Release 横幅），既不显示桌面应用内更新也不走 PWA 刷新
  const showDesktopUpdate = desktop && !android;
  const canCheckMobile = !desktop && mobile && !android;
  const autoCheck = useAutoCheckUpdates();
  const [state, setState] = useState<MobileCheckState>(canCheckMobile && readAutoCheckUpdates() ? 'checking' : 'idle');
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

  // 关闭「自动检查更新」后，打开关于页不再自动请求更新源；手动「检查更新」按钮不受限制
  useEffect(() => {
    if (canCheckMobile && autoCheck) void checkMobile();
  }, [canCheckMobile, checkMobile, autoCheck]);

  // 打开设置页只在尚未检查过（idle）时补一次检查；已有结果时保留现状，由按钮手动复查，避免每次打开都请求更新源
  useEffect(() => {
    if (showDesktopUpdate && autoCheck) void checkDesktopUpdate();
  }, [showDesktopUpdate, autoCheck]);

  // Android 壳：打开关于页时若自动检查开启且尚未查过则补查一次（启动检查由 useAndroidUpdateStartup 负责）
  useEffect(() => {
    if (android && autoCheck) void checkAndroidUpdate();
  }, [android, autoCheck]);

  // Android WebView 里 target=_blank 不会拉起系统浏览器：改走 open_url（仅 https）
  const externalLink = (url: string) =>
    android
      ? {
          href: url,
          onClick: (event: ReactMouseEvent<HTMLAnchorElement>) => {
            event.preventDefault();
            openExternalUrl(url);
          },
        }
      : { href: url, target: '_blank', rel: 'noreferrer' };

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
        <div className="settings-about-version">{aboutVersionLabel(__NOTE_VERSION__, platform)}</div>
        <p className="settings-about-tagline">{COPY.aboutTagline}</p>
      </div>

      {showDesktopUpdate && <DesktopUpdateRow autoCheck={autoCheck} />}

      {android && <SettingsAndroidUpdate autoCheck={autoCheck} />}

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

      {web && !mobile && (
        <SettingsGroup label={PLATFORM_COPY.clientGroup}>
          <SettingsRow title={PLATFORM_COPY.aboutClientTitle} desc={PLATFORM_COPY.aboutClientDesc}>
            <a className="btn btn-primary btn-sm" href={CLIENT_DOWNLOAD_URL} target="_blank" rel="noreferrer">
              {PLATFORM_COPY.aboutClientAction}
            </a>
          </SettingsRow>
        </SettingsGroup>
      )}

      <SettingsGroup label={COPY.aboutLinksGroup}>
        <SettingsRow title={COPY.aboutSiteTitle} desc={COPY.aboutSiteDesc}>
          <a className="btn btn-line btn-sm" {...externalLink(SITE_URL)}>
            {COPY.aboutOpen}
          </a>
        </SettingsRow>
        <SettingsRow title={COPY.aboutHomepageTitle} desc={COPY.aboutHomepageDesc}>
          <a className="btn btn-line btn-sm" {...externalLink(REPO_URL)}>
            {COPY.aboutOpen}
          </a>
        </SettingsRow>
      </SettingsGroup>
    </>
  );
}
