/** 设置 · 同步页内快速跳转：吸顶胶囊条，按滚动位置高亮当前分区（概览 / 设备 / 备份 / 账号与安全） */
export type SyncJumpKey = 'top' | 'devices' | 'backup' | 'account';

export const SYNC_ANCHOR_IDS: Record<Exclude<SyncJumpKey, 'top'>, string> = {
  devices: 'settings-sync-devices',
  backup: 'settings-sync-backup',
  account: 'settings-account-security',
};

export const SYNC_JUMP_ITEMS: ReadonlyArray<{ key: SyncJumpKey; label: string }> = [
  { key: 'top', label: '同步概览' },
  { key: 'devices', label: '设备' },
  { key: 'backup', label: '云端备份' },
  { key: 'account', label: '账号与安全' },
];

interface Props {
  active: SyncJumpKey;
  deviceCount?: number;
  onJump: (key: SyncJumpKey) => void;
}

export function SettingsSyncNav({ active, deviceCount = 0, onJump }: Props) {
  return (
    <nav className="settings-sync-nav" aria-label="同步页内导航">
      {SYNC_JUMP_ITEMS.map((item) => {
        const isActive = item.key === active;
        return (
          <button
            key={item.key}
            type="button"
            className={`settings-sync-nav-item${isActive ? ' is-active' : ''}`}
            aria-current={isActive ? 'location' : undefined}
            onClick={() => onJump(item.key)}
          >
            {item.label}
            {item.key === 'devices' && deviceCount > 0 && (
              <span className="settings-sync-nav-count" aria-label={`${deviceCount} 台`}>
                {deviceCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}