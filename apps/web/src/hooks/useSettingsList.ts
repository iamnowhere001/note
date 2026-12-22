/** 设置页远程列表通用加载：登录态面板的加载 / 失败 / 重试与刷新，避免 Passkey 与 API Token 各写一份 */
import { useCallback, useEffect, useState } from 'react';

export type SettingsListStatus = 'loading' | 'ready' | 'failed';

export function useSettingsList<T>(
  baseUrl: string,
  fetcher: (baseUrl: string) => Promise<T[]>,
  enabled = true,
) {
  const [items, setItems] = useState<T[]>([]);
  const [status, setStatus] = useState<SettingsListStatus>('loading');
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!enabled || !baseUrl) {
      setStatus('ready');
      return;
    }
    let alive = true;
    setStatus('loading');
    void fetcher(baseUrl)
      .then((list) => {
        if (!alive) return;
        setItems(list);
        setStatus('ready');
      })
      .catch(() => {
        if (!alive) return;
        setItems([]);
        setStatus('failed');
      });
    return () => {
      alive = false;
    };
  }, [baseUrl, enabled, fetcher, tick]);

  return { items, setItems, status, reload };
}
