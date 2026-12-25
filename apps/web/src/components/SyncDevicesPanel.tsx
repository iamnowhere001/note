/** 设置 · 同步与设备：设备会话列表（当前置顶 · 最近活跃 · 行内确认撤销 · 骨架加载）；添加新设备收在同一分组头，配对链接在列表上方展开 */
import { useState, type ReactNode } from 'react';
import type { DeviceInfo } from '../api/api.ts';
import { deviceIdOf } from '../api/api.ts';
import { COPY } from '../design/copy.ts';
import {
  devicePlatformLabel,
  deviceSeenLabel,
  syncRevokeConfirm,
  syncRevokeCurrentConfirm,
} from '../design/settingsCopy.ts';
import { orderDevices } from '../domain/prefs/deviceOrder.ts';
import { useNow } from '../hooks/useNow.ts';
import { IconMonitor, IconSync } from './Icon.tsx';
import { SettingsGroup, SettingsLoadError, SettingsRow } from './SettingsPrimitives.tsx';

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

function DeviceSkeleton() {
  return (
    <div className="settings-skeleton" role="status">
      <span className="sr-only">{COPY.syncDevicesLoading}</span>
      {[0, 1].map((i) => (
        <div key={i} className="settings-skeleton-row" aria-hidden="true">
          <span className="settings-skeleton-line is-title" />
          <span className="settings-skeleton-line is-desc" />
        </div>
      ))}
    </div>
  );
}

export function SyncDevicesPanel({ label, devices, loading, error, onRefresh, onRevoke, extraAction, banner }: Props) {
  const currentDeviceId = deviceIdOf();
  const now = useNow();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const ordered = orderDevices(devices, currentDeviceId);

  const refresh = () => {
    setConfirmId(null);
    onRefresh();
  };

  const confirmRevoke = async (device: DeviceInfo) => {
    setRevokingId(device.id);
    try {
      await onRevoke(device);
    } finally {
      setRevokingId(null);
      setConfirmId(null);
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
      {error && <SettingsLoadError message={COPY.settingsActionFailed} retryLabel={COPY.settingsRetry} onRetry={refresh} />}
      {ordered.length === 0 ? (
        error ? null : loading ? (
          <DeviceSkeleton />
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
          const busy = revokingId === d.id;
          const seen = deviceSeenLabel(d.last_seen_at, now);
          return (
            <SettingsRow
              key={d.id}
              stack={confirming}
              className="settings-device-row"
              title={
                <span className={`settings-device${d.revoked_at ? ' is-revoked' : ''}`}>
                  <span className="settings-device-badge" aria-hidden="true">
                    <IconMonitor size={15} />
                  </span>
                  <span className="settings-device-name">{d.name}</span>
                  <span className="settings-device-platform">· {devicePlatformLabel(d.platform)}</span>
                  <span className="settings-device-meta">{seen}</span>
                  {isCurrent && <span className="pill">{COPY.syncDeviceCurrent}</span>}
                  {d.revoked_at && <span className="pill is-muted">{COPY.syncDeviceRevoked}</span>}
                </span>
              }
              onKeyDown={
                confirming
                  ? (e) => {
                      if (e.key !== 'Escape') return;
                      e.stopPropagation();
                      if (!busy) setConfirmId(null);
                    }
                  : undefined
              }
            >
              {d.revoked_at ? undefined : confirming ? (
                <div className="settings-revoke">
                  <span className="settings-revoke-text" role="status">
                    {isCurrent ? syncRevokeCurrentConfirm(d.name) : syncRevokeConfirm(d.name)}
                  </span>
                  <div className="settings-deploy-actions">
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={revokingId !== null}
                      onClick={() => void confirmRevoke(d)}
                      autoFocus
                    >
                      {busy && <IconSync size={14} className="sync-spin" />}
                      {busy ? COPY.deviceRevoking : COPY.deviceRevokeConfirm}
                    </button>
                    <button
                      type="button"
                      className="btn btn-text btn-sm"
                      disabled={revokingId !== null}
                      onClick={() => setConfirmId(null)}
                    >
                      {COPY.cancel}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-line btn-sm"
                  disabled={revokingId !== null}
                  onClick={() => setConfirmId(d.id)}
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
