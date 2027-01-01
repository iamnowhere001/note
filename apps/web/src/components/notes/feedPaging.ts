/** 卡片流渐进挂载分页（M186-01）：Android 壳首屏只需 30 张，减少首帧 React 提交与 DOM 创建；Web / 桌面维持 60。 */
export const DESKTOP_INITIAL_CARDS = 60;
export const DESKTOP_RENDER_CHUNK = 60;
export const ANDROID_INITIAL_CARDS = 30;
export const ANDROID_RENDER_CHUNK = 45;

export function initialCardLimit(android: boolean): number {
  return android ? ANDROID_INITIAL_CARDS : DESKTOP_INITIAL_CARDS;
}

export function cardRenderChunk(android: boolean): number {
  return android ? ANDROID_RENDER_CHUNK : DESKTOP_RENDER_CHUNK;
}
