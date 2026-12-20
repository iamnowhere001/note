import { describe, expect, it } from 'vitest';
import {
  initialUpdateState,
  judgeUpdate,
  updateProgressPercent,
  updateReducer,
  type DesktopUpdateState,
} from './update.ts';

describe('检查更新的版本比较', () => {
  it('远端版本更高时提示有新版本', () => {
    expect(judgeUpdate('0.1.0', '0.2.0')).toBe('available');
    expect(judgeUpdate('0.9.0', '0.10.0')).toBe('available');
  });

  it('相同或远端更低（如服务器还没升级）都视为已是最新', () => {
    expect(judgeUpdate('0.1.0', '0.1.0')).toBe('latest');
    expect(judgeUpdate('0.2.0', '0.1.0')).toBe('latest');
  });
});

describe('桌面端应用内更新状态机', () => {
  const found = { currentVersion: '0.1.0', version: '0.2.0', notes: '新功能' };

  it('检查：无更新 → latest；有更新 → available；检查失败 → error(check)', () => {
    const checking = updateReducer(initialUpdateState(), { type: 'check-start' });
    expect(checking.phase).toBe('checking');
    expect(updateReducer(checking, { type: 'check-none' }).phase).toBe('latest');
    const available = updateReducer(checking, { type: 'check-found', info: found });
    expect(available).toMatchObject({ phase: 'available', version: '0.2.0', notes: '新功能', dismissed: false });
    expect(updateReducer(checking, { type: 'check-error' })).toMatchObject({ phase: 'error', error: 'check' });
  });

  it('下载：进度只在 downloading 阶段累积，完成后进入 ready 并需要重启', () => {
    const available = updateReducer(updateReducer(initialUpdateState(), { type: 'check-start' }), { type: 'check-found', info: found });
    const downloading = updateReducer(available, { type: 'download-start' });
    expect(downloading).toMatchObject({ phase: 'downloading', downloaded: 0, total: null });
    const half = updateReducer(downloading, { type: 'download-progress', downloaded: 50, total: 100 });
    expect(half).toMatchObject({ downloaded: 50, total: 100 });
    const unknownTotal = updateReducer(half, { type: 'download-progress', downloaded: 70, total: null });
    expect(unknownTotal).toMatchObject({ downloaded: 70, total: 100 });
    const done = updateReducer(unknownTotal, { type: 'download-done' });
    expect(done).toMatchObject({ phase: 'ready', version: '0.2.0', downloaded: 100 });
  });

  it('下载失败保留版本号可重试；非下载阶段忽略进度与完成事件', () => {
    const available = updateReducer(updateReducer(initialUpdateState(), { type: 'check-start' }), { type: 'check-found', info: found });
    expect(updateReducer(available, { type: 'download-progress', downloaded: 10, total: 20 })).toBe(available);
    expect(updateReducer(available, { type: 'download-done' })).toBe(available);
    const failed = updateReducer(updateReducer(available, { type: 'download-start' }), { type: 'download-error' });
    expect(failed).toMatchObject({ phase: 'error', error: 'download', version: '0.2.0' });
    const retried = updateReducer(failed, { type: 'download-start' });
    expect(retried).toMatchObject({ phase: 'downloading', error: null, version: '0.2.0' });
  });

  it('已就绪时不再被重新检查覆盖；点「稍后」只隐藏横幅', () => {
    const available = updateReducer(updateReducer(initialUpdateState(), { type: 'check-start' }), { type: 'check-found', info: found });
    const ready: DesktopUpdateState = updateReducer(updateReducer(available, { type: 'download-start' }), { type: 'download-done' });
    expect(updateReducer(ready, { type: 'check-start' })).toBe(ready);
    expect(updateReducer(ready, { type: 'check-found', info: { currentVersion: '0.2.0', version: '0.3.0' } })).toBe(ready);
    expect(updateReducer(available, { type: 'dismiss' })).toMatchObject({ phase: 'available', dismissed: true });
  });

  it('进度百分比：总大小未知返回 null，按整数向下取整并夹紧到 0–100', () => {
    expect(updateProgressPercent(50, 200)).toBe(25);
    expect(updateProgressPercent(1, 3)).toBe(33);
    expect(updateProgressPercent(300, 200)).toBe(100);
    expect(updateProgressPercent(-5, 200)).toBe(0);
    expect(updateProgressPercent(50, null)).toBeNull();
    expect(updateProgressPercent(50, 0)).toBeNull();
  });
});