/** 设置 › 关于 · Android 更新行（M185-05）：GitHub 最新 Release 比版本 → 「去下载」经 open_url 打开浏览器 */
import { COPY, androidAvailableDesc } from '../../design/copy.ts';
import { NETWORK_COPY } from '../../design/networkCopy.ts';
import { openExternalUrl } from '../../app/externalLink.ts';
import { checkAndroidUpdate, useAndroidUpdate } from '../../hooks/useAndroidUpdate.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

export function SettingsAndroidUpdate({ autoCheck }: { autoCheck: boolean }) {
  const update = useAndroidUpdate();
  const { phase, latest } = update;
  const idlePaused = phase === 'idle' && !autoCheck;
  const checking = (phase === 'idle' && autoCheck) || phase === 'checking';

  let title: string = COPY.aboutCheckButton;
  let desc: string | undefined;
  if (idlePaused) {
    desc = NETWORK_COPY.aboutCheckOffDesc;
  } else if (checking) {
    title = COPY.aboutCheckChecking;
  } else if (phase === 'latest' && latest) {
    title = COPY.aboutCheckLatest;
    desc = COPY.aboutCheckLatestDescDesktop;
  } else if (phase === 'available' && latest) {
    title = `${COPY.aboutCheckAvailable} v${latest.version}`;
    desc = androidAvailableDesc(latest.version);
  } else if (phase === 'unknown') {
    title = COPY.aboutCheckUnknown;
    desc = COPY.aboutCheckUnknownDesc;
  }

  return (
    <SettingsGroup>
      <SettingsRow title={title} desc={desc}>
        {phase === 'available' && latest && (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openExternalUrl(latest.url)}>
            {COPY.androidUpdateDownload}
          </button>
        )}
        {(checking || idlePaused || phase === 'latest' || phase === 'available' || phase === 'unknown') && (
          <button
            type="button"
            className="btn btn-line btn-sm"
            disabled={checking}
            onClick={() => void checkAndroidUpdate(true)}
          >
            {checking ? COPY.aboutCheckCheckingButton : COPY.aboutCheckButton}
          </button>
        )}
      </SettingsRow>
    </SettingsGroup>
  );
}
