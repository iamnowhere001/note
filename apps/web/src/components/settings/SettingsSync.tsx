/** 设置 · 同步：云同步开关（默认关，关闭时零网络请求）→ 未连接连接向导 / 已连接状态页 */
import { COPY } from '../../design/copy.ts';
import type { SettingsPlatform } from '../../design/platformCopy.ts';
import type { SettingsCallbacks, SyncUiState } from '../../types.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';
import { ConnectSync } from './SettingsSyncConnect.tsx';
import { ConnectedSync } from './SettingsSyncConnected.tsx';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
  platform: SettingsPlatform;
  /** 已连接页「账号与安全」滚动到页内的账号与安全区 */
  onOpenAccount?: () => void;
}

export function SettingsSync({ sync, cb, desktop, platform, onOpenAccount }: Props) {
  const enabled = sync.syncEnabled;
  const android = platform === 'android';
  return (
    <>
      <SettingsGroup note={COPY.syncBetaNote}>
        <SettingsRow
          title={
            <span className="settings-server-title">
              <span>{COPY.syncCloudTitle}</span>
              <span className="pill">{COPY.syncBetaPill}</span>
            </span>
          }
          desc={COPY.syncCloudDesc}
        >
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={COPY.syncSwitchLabel}
            className="switch"
            onClick={() => cb.setSyncEnabled(!enabled)}
          >
            <span className="switch-knob" aria-hidden="true" />
          </button>
        </SettingsRow>
      </SettingsGroup>

      {!enabled ? (
        <SettingsGroup label={COPY.syncModeGroup}>
          <SettingsRow title={COPY.syncOffTitle} desc={COPY.syncOffDesc} />
        </SettingsGroup>
      ) : !sync.sessionChecked ? (
        <p className="settings-loading" role="status">
          {COPY.syncCheckingSession}
        </p>
      ) : sync.email ? (
        <ConnectedSync sync={sync} cb={cb} desktop={desktop} android={android} onOpenAccount={onOpenAccount} />
      ) : (
        <ConnectSync sync={sync} cb={cb} desktop={desktop} android={android} />
      )}
    </>
  );
}
