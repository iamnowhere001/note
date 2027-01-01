/** Android 触感反馈（M185-04）：仅 Android 壳且设置开启时调 `haptic` 命令，其他平台与失败都安静忽略 */
import { readHapticsEnabled } from '../domain/prefs/androidPrefs.ts';
import { runtimeCapabilities } from './runtime.ts';
import { tauriInvoke } from './tauri.ts';

export type HapticKind = 'impact' | 'selection' | 'warning';

export function haptic(kind: HapticKind): void {
  if (!runtimeCapabilities().androidShell || !readHapticsEnabled()) return;
  void tauriInvoke('haptic', { kind }).catch(() => undefined);
}
