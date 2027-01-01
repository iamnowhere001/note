import { describe, expect, it } from 'vitest';
import {
  ANDROID_INITIAL_CARDS,
  ANDROID_RENDER_CHUNK,
  DESKTOP_INITIAL_CARDS,
  DESKTOP_RENDER_CHUNK,
  cardRenderChunk,
  initialCardLimit,
} from './feedPaging.ts';

describe('卡片流分页（M186-01）', () => {
  it('Android 首屏 30 / 后续 45，Web 与桌面保持 60 / 60', () => {
    expect(initialCardLimit(true)).toBe(ANDROID_INITIAL_CARDS);
    expect(initialCardLimit(false)).toBe(DESKTOP_INITIAL_CARDS);
    expect(cardRenderChunk(true)).toBe(ANDROID_RENDER_CHUNK);
    expect(cardRenderChunk(false)).toBe(DESKTOP_RENDER_CHUNK);
    expect(DESKTOP_INITIAL_CARDS).toBe(60);
    expect(DESKTOP_RENDER_CHUNK).toBe(60);
    expect(ANDROID_INITIAL_CARDS).toBeLessThan(DESKTOP_INITIAL_CARDS);
    expect(ANDROID_RENDER_CHUNK).toBeGreaterThan(0);
  });
});
