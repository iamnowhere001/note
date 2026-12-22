/** 设置 · 同步与设备：云同步开关（默认关，关闭时零网络请求）→ 未连接连接向导 / 已连接状态页 */
import { COPY } from '../design/copy.ts';
import type { SettingsCallbacks, SyncUiState } from '../types.ts';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';
import { ConnectSync } from './SettingsSyncConnect.tsx';
import { ConnectedSync } from './SettingsSyncConnected.tsx';

interface Props {
  sync: SyncUiState;
  cb: SettingsCallbacks;
  desktop: boolean;
  /** 已连接页「修改密码」跳到账号与安全分类 */
  onOpenAccount?: () => void;
}

export function SettingsSync({ sync, cb, desktop, onOpenAccount }: Props) {
  const enabled = sync.syncEnabled;
  return (
    <>
      <SettingsGroup label={COPY.syncCloudGroup}>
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
      <p className="settings-footnote">{COPY.syncBetaNote}</p>

      {!enabled ? (
        <SettingsGroup label={COPY.syncModeGroup}>
          <SettingsRow title={COPY.syncOffTitle} desc={COPY.syncOffDesc} />
        </SettingsGroup>
      ) : !sync.sessionChecked ? (
        <p className="settings-loading" role="status">
          {COPY.syncCheckingSession}
        </p>
      ) : sync.email ? (
        <ConnectedSync sync={sync} cb={cb} desktop={desktop} onOpenAccount={onOpenAccount} />
      ) : (
        <ConnectSync sync={sync} cb={cb} desktop={desktop} />
      )}
    </>
  );
}