/**
 * Android 壳安全区桥（M185-02）：`MainActivity` 在 edge-to-edge 下把 `systemBars | displayCutout` 与 `ime`
 * 换算成 CSS px，写入 html 行内 CSS 变量（`--inset-top/right/bottom/left`、`--kb-h`，M186-01 起只增量写变化项），同时暴露
 * `window.__noteInsets.get()` 供页面重载 / 旋转后回填。Web、PWA 与桌面端没有该桥，CSS 默认回退 `env(safe-area-inset-*)`。
 */

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
  /** 输入法高度（`--kb-h`，C2 输入面板顶起用） */
  kb: number;
}

export interface CssStyleTarget {
  setProperty(property: string, value: string): void;
  removeProperty(property: string): void;
}

interface NativeInsetsBridge {
  get?: () => string;
}

declare global {
  interface Window {
    /** Android 原生注入的 insets 桥（Kotlin `InsetsBridge`）；非 Android 壳为 undefined */
    __noteInsets?: NativeInsetsBridge;
  }
}

/** CSS 变量与 insets 字段的映射；与 `MainActivity.pushInsets` 写入的变量名保持一致 */
export const SAFE_AREA_VARS: ReadonlyArray<readonly [cssVar: string, key: keyof SafeAreaInsets]> = [
  ['--inset-top', 'top'],
  ['--inset-right', 'right'],
  ['--inset-bottom', 'bottom'],
  ['--inset-left', 'left'],
  ['--kb-h', 'kb'],
];

const FIELDS: ReadonlyArray<keyof SafeAreaInsets> = ['top', 'right', 'bottom', 'left', 'kb'];

function normalize(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  if (n <= 0) return 0;
  // 保留两位小数，避免 3.333333 这类浮点噪声进 CSS
  return Math.round(n * 100) / 100;
}

/** 解析原生桥返回的 JSON；缺字段 / 非数值返回 null，负值按 0 处理 */
export function parseInsets(raw: string): SafeAreaInsets | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  const result = {} as SafeAreaInsets;
  for (const key of FIELDS) {
    if (!(key in record)) return null;
    const value = normalize(record[key]);
    if (value === null) return null;
    result[key] = value;
  }
  return result;
}

/** insets → CSS 自定义属性键值表 */
export function insetsToCssVars(insets: SafeAreaInsets): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [cssVar, key] of SAFE_AREA_VARS) vars[cssVar] = `${insets[key]}px`;
  return vars;
}

/** 从原生桥读取当前 insets；无桥或读取失败返回 null（调用方回退 env()） */
export function readNativeInsets(
  bridge: NativeInsetsBridge | undefined = typeof window === 'undefined' ? undefined : window.__noteInsets,
): SafeAreaInsets | null {
  if (!bridge || typeof bridge.get !== 'function') return null;
  try {
    const raw = bridge.get();
    return typeof raw === 'string' ? parseInsets(raw) : null;
  } catch {
    return null;
  }
}

/**
 * 把 insets 写入 html 根元素（`null` 表示清除覆盖，交回 CSS 默认值）。
 * 目标样式可注入便于单测；浏览器环境缺省取 `document.documentElement.style`。
 */
export function applySafeArea(
  insets: SafeAreaInsets | null,
  target: CssStyleTarget | null = defaultStyleTarget(),
): void {
  if (!target) return;
  if (!insets) {
    for (const [cssVar] of SAFE_AREA_VARS) target.removeProperty(cssVar);
    return;
  }
  for (const [cssVar, key] of SAFE_AREA_VARS) target.setProperty(cssVar, `${insets[key]}px`);
}

function defaultStyleTarget(): CssStyleTarget | null {
  if (typeof document === 'undefined') return null;
  const root = document.documentElement as HTMLElement | null;
  return root ? root.style : null;
}

/** 读取桥值并写回 CSS 变量；桥缺失时清空覆盖（回退 CSS 里的 env() 默认值） */
export function syncSafeArea(): void {
  applySafeArea(readNativeInsets());
}

/** 页面启动时调用：同步一次并订阅旋转 / 切回前台；非 Android 壳为空操作。
 *  M186-01：原生只增量写变化变量并按帧合并，不再广播 note:insets 触发整组回读重写。 */
export function initSafeArea(): void {
  if (typeof window === 'undefined') return;
  syncSafeArea();
  if (!window.__noteInsets || typeof window.addEventListener !== 'function') return;
  window.addEventListener('resize', syncSafeArea);
  window.addEventListener('orientationchange', syncSafeArea);
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncSafeArea();
    });
  }
}
