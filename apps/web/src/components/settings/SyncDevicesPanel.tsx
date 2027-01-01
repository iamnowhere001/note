/** 设置 · 同步与设备：设备会话列表（当前置顶 · 最近活跃 · 行内确认撤销 · 骨架加载）；添加新设备收在同一分组头，配对链接在列表上方展开 */
import { useState, type ReactNode } from 'react';
import type { DeviceInfo } from '../../api/api.ts';
import { deviceIdOf } from '../../api/api.ts';
import { COPY } from '../../design/copy.ts';
import {
  deviceMetaLabel,
  deviceSeenLabel,
  syncRevokeConfirm,
  syncRevokeCurrentConfirm,
} from '../../design/settingsCopy.ts';
import { deviceKindOf, orderDevices } from '../../domain/prefs/deviceOrder.ts';
import { useInlineConfirm } from '../../hooks/useInlineConfirm.ts';
import { useNow } from '../../hooks/useNow.ts';
import { IconMonitor, IconPhone, IconSync } from '../icons/Icon.tsx';
import { IconGlobe } from '../icons/IconGlobe.tsx';
import {
  SettingsGroup,
  SettingsInlineConfirm,
  SettingsLoadError,
  SettingsRow,
  SettingsSkeleton,
} from './SettingsPrimitives.tsx';

interface Props {
  label?: string;
  devices: DeviceInfo[];
  loading: boolean;
  error: boolean;
  onRefresh: () => void;
  onRevoke: (device: DeviceInfo) => Promise<boolean>;
  /** 分组头的额外操作（如「添加新设备」） */
  extraAction?: ReactNode;
  /** 卡片顶部展开条（配对链接 / 生成失败提示） */
  banner?: ReactNode;
}

export function SyncDevicesPanel({ label, devices, loading, error, onRefresh, onRevoke, extraAction, banner }: Props) {
  const currentDeviceId = deviceIdOf();
  const now = useNow();
  const { confirmId, request, cancel, close, bindTrigger } = useInlineConfirm();
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const ordered = orderDevices(devices, currentDeviceId);

  const refresh = () => {
    close();
    onRefresh();
  };

  const confirmRevoke = async (device: DeviceInfo) => {
    setRevokingId(device.id);
    try {
      await onRevoke(device);
    } finally {
      setRevokingId(null);
      close();
    }
  };

  return (
    <SettingsGroup
      label={label ?? COPY.syncDevicesGroup}
      action={
        <div className="settings-group-actions">
          {extraAction}
          <button
            type="button"
            className="settings-icon-btn"
            aria-label={COPY.devicesRefresh}
            title={COPY.devicesRefresh}
            onClick={refresh}
            disabled={loading}
          >
            <IconSync size={14} className={loading ? 'sync-spin' : undefined} />
          </button>
        </div>
      }
    >
      {banner}
      {error && (
        <SettingsLoadError message={COPY.settingsActionFailed} retryLabel={COPY.settingsRetry} onRetry={refresh} />
      )}
      {ordered.length === 0 ? (
        error ? null : loading ? (
          <SettingsSkeleton label={COPY.syncDevicesLoading} />
        ) : (
          <div className="settings-empty flex flex-wrap items-center justify-between gap-2">
            <span>{COPY.syncDevicesEmpty}</span>
            <button type="button" className="settings-link" onClick={refresh}>
              {COPY.settingsRetry}
            </button>
          </div>
        )
      ) : (
        ordered.map((d) => {
          const isCurrent = d.id === currentDeviceId && !d.revoked_at;
          const confirming = confirmId === d.id;
          const seen = deviceSeenLabel(d.last_seen_at, now);
          const meta = deviceMetaLabel(d.name, d.platform, seen);
          const kind = deviceKindOf(d.platform);
          const DeviceIcon = kind === 'web' ? IconGlobe : kind === 'phone' ? IconPhone : IconMonitor;
          return (
            <SettingsRow
              key={d.id}
              stack={confirming}
              className="settings-device-row"
              title={
                <span
                  className={`settings-device${d.revoked_at ? ' is-revoked' : ''}${isCurrent ? ' is-current' : ''}`}
                >
                  <span className="settings-device-badge" aria-hidden="true">
                    <DeviceIcon size={16} />
                  </span>
                  <span className="settings-device-body">
                    <span className="settings-device-head">
                      <span className="settings-device-name">{d.name}</span>
                      {isCurrent && <span className="pill">{COPY.syncDeviceCurrent}</span>}
                      {d.revoked_at && <span className="pill is-muted">{COPY.syncDeviceRevoked}</span>}
                    </span>
                    <span className="settings-device-meta">{meta}</span>
                  </span>
                </span>
              }
            >
              {d.revoked_at ? undefined : confirming ? (
                <SettingsInlineConfirm
                  text={isCurrent ? syncRevokeCurrentConfirm(d.name) : syncRevokeConfirm(d.name)}
                  confirmLabel={COPY.deviceRevokeConfirm}
                  busyLabel={COPY.deviceRevoking}
                  busy={revokingId !== null}
                  onConfirm={() => void confirmRevoke(d)}
                  onCancel={() => cancel(d.id)}
                />
              ) : (
                <button
                  ref={bindTrigger(d.id)}
                  type="button"
                  className="btn btn-text btn-sm settings-device-remove"
                  disabled={revokingId !== null}
                  onClick={() => request(d.id)}
                >
                  {COPY.revokeDevice}
                </button>
              )}
            </SettingsRow>
          );
        })
      )}
    </SettingsGroup>
  );
}
