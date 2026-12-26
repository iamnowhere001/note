import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8');
const lines = (rel: string): number => src(rel).replace(/\n$/, '').split('\n').length;

describe('M101-05 App.tsx 组合根模块边界', () => {
  it('App.tsx 只做组合：≤ 360 行（原 571），不再直接渲染视口视图与设置弹窗', () => {
    const app = src('../App.tsx');
    expect(lines('../App.tsx')).toBeLessThanOrEqual(360);
    expect(app).toMatch(/from '\.\/app\/useAppDerived\.ts'/);
    expect(app).toMatch(/from '\.\/app\/AppViewport\.tsx'/);
    expect(app).toMatch(/from '\.\/app\/AppOverlays\.tsx'/);
    expect(app).toMatch(/from '\.\/app\/useAppSession\.ts'/);
    expect(app).toMatch(/from '\.\/app\/useAppViewData\.ts'/);
    expect(app).not.toMatch(/<HomeView\b/);
    expect(app).not.toMatch(/<SettingsView\b/);
    expect(app).not.toMatch(/<SearchOverlay\b/);
  });

  it('抽离模块按职责独立存在且各自 ≤ 300 行', () => {
    for (const rel of ['./useAppDerived.ts', './useAppSession.ts', './useAppViewData.ts', './AppViewport.tsx', './AppOverlays.tsx']) {
      expect(lines(rel), rel).toBeLessThanOrEqual(300);
    }
    expect(src('./useAppDerived.ts')).toMatch(/export function useAppDerived/);
    expect(src('./useAppSession.ts')).toMatch(/export function useAppSession/);
    expect(src('./useAppViewData.ts')).toMatch(/export function useAppViewData/);
    expect(src('./AppViewport.tsx')).toMatch(/export function AppViewport/);
    expect(src('./AppOverlays.tsx')).toMatch(/export function AppOverlays/);
    // 依赖方向：app/ 组件只向下依赖（组件 / hooks / domain / design），不反向 import App.tsx
    for (const rel of ['./useAppDerived.ts', './useAppSession.ts', './useAppViewData.ts', './AppViewport.tsx', './AppOverlays.tsx']) {
      expect(src(rel), rel).not.toMatch(/from '\.\.\/App\.tsx'/);
    }
  });
});