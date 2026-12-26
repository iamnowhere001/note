/** 语音便签（M7-06 / ADR-0014）：快捷小窗按住说话 → macOS 系统听写（本机识别）→ 纯文本笔记；note 不录、不存音频 */
import { isMacDesktop } from '../app/desktop.ts';
import { isTauri, tauriInvoke } from '../app/tauri.ts';

const VOICE_PREF_KEY = 'note.capture.voice';

export interface VoiceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): VoiceStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 语音便签开关（默认开启；关闭后小窗不显示「按住说话」，其余不变） */
export function readVoiceEnabled(storage: VoiceStorage | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(VOICE_PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function writeVoiceEnabled(enabled: boolean, storage: VoiceStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(VOICE_PREF_KEY, enabled ? 'on' : 'off');
  } catch {
    // 存储不可用时保持默认开启
  }
}

/** 只有 macOS 桌面端有系统听写桥（Windows 不提供入口，Web 端没有快捷小窗）；Windows 快捷小窗与设置不渲染语音便签 */
export function dictationAvailable(): boolean {
  return isTauri() && isMacDesktop();
}

export interface DictationStartResult {
  ok: boolean;
  started: boolean;
}

/** 让桌面壳尝试启动 macOS 系统听写；未授权/找不到菜单项返回 { ok:false } 或 { ok:true, started:false }，由界面给出快捷键提示 */
export async function startSystemDictation(): Promise<DictationStartResult> {
  if (!isTauri()) return { ok: false, started: false };
  try {
    const outcome = await tauriInvoke<string>('dictation_control', { mode: 'start' });
    return { ok: outcome === 'started', started: outcome === 'started' };
  } catch {
    return { ok: false, started: false };
  }
}

/** 松开时尝试结束系统听写；没启动过或已自动结束都安静忽略 */
export async function stopSystemDictation(): Promise<void> {
  if (!isTauri()) return;
  try {
    await tauriInvoke('dictation_control', { mode: 'stop' });
  } catch {
    // 忽略：系统听写也会在静音后自行结束
  }
}
