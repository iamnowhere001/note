import { describe, expect, it } from 'vitest';
import {
  initialUpdateState,
  judgeUpdate,
  toUpdateErrorCode,
  updateEtaSeconds,
  updateProgressPercent,
  updateReducer,
  type DesktopUpdateAction,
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

function run(state: DesktopUpdateState, ...actions: DesktopUpdateAction[]): DesktopUpdateState {
  return actions.reduce(updateReducer, state);
}

const found = { currentVersion: '0.1.0', version: '0.2.0', notes: '新功能', publishedAt: 1790000000 };

function availableState(): DesktopUpdateState {
  return run(initialUpdateState(), { type: 'check-start' }, { type: 'check-found', info: found, at: 1000 });
}

function downloadingState(at = 5000): DesktopUpdateState {
  return run(availableState(), { type: 'download-start', at });
}

describe('桌面端应用内更新状态机：检查', () => {
  it('无更新 → latest；有更新 → available 并带更新说明与发布时间', () => {
    const checking = updateReducer(initialUpdateState(), { type: 'check-start' });
    expect(checking.phase).toBe('checking');
    expect(updateReducer(checking, { type: 'check-none', at: 2000 })).toMatchObject({
      phase: 'latest',
      version: null,
      checkedAt: 2000,
    });
    expect(updateReducer(checking, { type: 'check-found', info: found, at: 2000 })).toMatchObject({
      phase: 'available',
      version: '0.2.0',
      notes: '新功能',
      publishedAt: 1790000000,
      dismissed: false,
      checkedAt: 2000,
    });
  });

  it('检查失败带错误分类并记录检查时间', () => {
    const checking = updateReducer(initialUpdateState(), { type: 'check-start' });
    expect(updateReducer(checking, { type: 'check-error', code: 'network', at: 3000 })).toMatchObject({
      phase: 'error',
      error: { stage: 'check', code: 'network' },
      version: null,
      checkedAt: 3000,
    });
    expect(updateReducer(checking, { type: 'check-error', at: 3000 }).error).toEqual({
      stage: 'check',
      code: 'unknown',
    });
  });

  it('已是 available 时重新检查不清空版本；复查失败回退 available 保留可下载版本', () => {
    const available = availableState();
    const rechecking = updateReducer(available, { type: 'check-start' });
    expect(rechecking).toMatchObject({ phase: 'checking', version: '0.2.0', notes: '新功能', publishedAt: 1790000000 });
    const failedBack = updateReducer(rechecking, { type: 'check-error', code: 'network', at: 4000 });
    expect(failedBack).toMatchObject({
      phase: 'available',
      version: '0.2.0',
      error: null,
      checkedAt: 4000,
    });
  });

  it('检查中/下载中/安装中/已就绪都不被重新检查覆盖', () => {
    const checking = run(initialUpdateState(), { type: 'check-start' });
    expect(updateReducer(checking, { type: 'check-start' })).toBe(checking);
    const downloading = downloadingState();
    expect(updateReducer(downloading, { type: 'check-start' })).toBe(downloading);
    const installing = updateReducer(downloading, { type: 'install-start' });
    expect(updateReducer(installing, { type: 'check-start' })).toBe(installing);
    const ready = updateReducer(installing, { type: 'download-done' });
    expect(updateReducer(ready, { type: 'check-start' })).toBe(ready);
    expect(updateReducer(ready, { type: 'check-found', info: { currentVersion: '0.2.0', version: '0.3.0' }, at: 1 })).toBe(ready);
  });
});

describe('桌面端应用内更新状态机：下载与安装', () => {
  it('进度只在 downloading 阶段累积，总大小未知沿用旧值，回退的进度事件被忽略', () => {
    const available = availableState();
    expect(updateReducer(available, { type: 'download-progress', downloaded: 10, total: 20, at: 1 })).toBe(available);
    const downloading = updateReducer(available, { type: 'download-start', at: 0 });
    expect(downloading).toMatchObject({ phase: 'downloading', downloaded: 0, total: null, error: null, cancelling: false });
    const half = updateReducer(downloading, { type: 'download-progress', downloaded: 50, total: 100, at: 1000 });
    expect(half).toMatchObject({ downloaded: 50, total: 100 });
    const unknownTotal = updateReducer(half, { type: 'download-progress', downloaded: 70, total: null, at: 2000 });
    expect(unknownTotal).toMatchObject({ downloaded: 70, total: 100 });
    const stale = updateReducer(unknownTotal, { type: 'download-progress', downloaded: 10, total: 100, at: 3000 });
    expect(stale.downloaded).toBe(70);
  });

  it('平滑速度与剩余时间：首采样取瞬时速度，后续按 35% 权重平滑', () => {
    const started = downloadingState(0);
    const first = updateReducer(started, { type: 'download-progress', downloaded: 1000, total: 10000, at: 1000 });
    expect(first.speedBps).toBeCloseTo(1000);
    const second = updateReducer(first, { type: 'download-progress', downloaded: 3000, total: 10000, at: 2000 });
    expect(second.speedBps).toBeCloseTo(1350);
    expect(updateEtaSeconds(second.downloaded, second.total, second.speedBps)).toBe(6);
    const noSample = updateReducer(started, { type: 'download-progress', downloaded: 100, total: 1000, at: 0 });
    expect(noSample.speedBps).toBeNull();
  });

  it('下载完成先进入 installing，再进入 ready；未收到 installing 事件也能直接完成', () => {
    const downloading = downloadingState();
    const installing = updateReducer(downloading, { type: 'install-start' });
    expect(installing).toMatchObject({ phase: 'installing', speedBps: null });
    expect(updateReducer(installing, { type: 'download-done' })).toMatchObject({
      phase: 'ready',
      version: '0.2.0',
      downloaded: 0,
      error: null,
      dismissed: false,
    });
    const withTotal = updateReducer(
      updateReducer(downloading, { type: 'download-progress', downloaded: 80, total: 100, at: 6000 }),
      { type: 'download-done' },
    );
    expect(withTotal).toMatchObject({ phase: 'ready', downloaded: 100 });
    // 重试下载时后端重新检查清单并装上了更新的版本：就绪版本号以后端返回为准
    expect(updateReducer(downloading, { type: 'download-done', version: '0.2.1' })).toMatchObject({
      phase: 'ready',
      version: '0.2.1',
    });
  });

  it('下载/安装失败保留版本号与错误分类，可重试；失败会重新显示被收起的横幅', () => {
    const downloading = updateReducer(downloadingState(), { type: 'dismiss' });
    const failed = updateReducer(downloading, { type: 'download-error', code: 'signature' });
    expect(failed).toMatchObject({
      phase: 'error',
      error: { stage: 'download', code: 'signature' },
      version: '0.2.0',
      dismissed: false,
      cancelling: false,
    });
    const retried = updateReducer(failed, { type: 'download-start', at: 7000 });
    expect(retried).toMatchObject({ phase: 'downloading', error: null, version: '0.2.0', downloaded: 0 });
    const installing = updateReducer(downloadingState(), { type: 'install-start' });
    expect(updateReducer(installing, { type: 'download-error', code: 'permission' })).toMatchObject({
      phase: 'error',
      error: { stage: 'download', code: 'permission' },
      version: '0.2.0',
    });
  });

  it('下载中可后台收起，完成后重新显示横幅', () => {
    const downloading = updateReducer(downloadingState(), { type: 'dismiss' });
    expect(downloading).toMatchObject({ phase: 'downloading', dismissed: true });
    expect(updateReducer(downloading, { type: 'download-done' })).toMatchObject({ phase: 'ready', dismissed: false });
  });

  it('取消下载：请求取消后等待后端确认，取消成功回到 available 并清零进度', () => {
    const downloading = downloadingState();
    const cancelling = updateReducer(downloading, { type: 'cancel-request' });
    expect(cancelling.cancelling).toBe(true);
    expect(updateReducer(cancelling, { type: 'cancel-request' })).toBe(cancelling);
    expect(updateReducer(cancelling, { type: 'cancel-reset' })).toMatchObject({ phase: 'downloading', cancelling: false });
    const cancelled = updateReducer(
      updateReducer(downloading, { type: 'download-progress', downloaded: 40, total: 100, at: 6000 }),
      { type: 'download-cancelled' },
    );
    expect(cancelled).toMatchObject({
      phase: 'available',
      version: '0.2.0',
      downloaded: 0,
      total: null,
      speedBps: null,
      error: null,
      cancelling: false,
    });
    const installing = updateReducer(downloading, { type: 'install-start' });
    expect(updateReducer(installing, { type: 'cancel-request' })).toBe(installing);
  });

  it('下载前发现远端已无新版本：回到 latest 而不是误报已就绪', () => {
    const outcome = updateReducer(downloadingState(), { type: 'download-up-to-date', at: 9000 });
    expect(outcome).toMatchObject({
      phase: 'latest',
      version: null,
      notes: null,
      publishedAt: null,
      downloaded: 0,
      error: null,
      checkedAt: 9000,
    });
  });
});

describe('桌面端应用内更新状态机：提示与确认', () => {
  it('点「稍后」只隐藏横幅，不改阶段', () => {
    const available = availableState();
    expect(updateReducer(available, { type: 'dismiss' })).toMatchObject({ phase: 'available', dismissed: true });
  });

  it('重启后的「已更新」确认：检测到后显示，点知道了清空，且不影响更新阶段', () => {
    const notice = { version: '0.2.0', from: '0.1.0', notes: '新功能' };
    const withNotice = updateReducer(initialUpdateState(), { type: 'installed-detected', notice });
    expect(withNotice.installed).toEqual(notice);
    expect(withNotice.phase).toBe('idle');
    expect(updateReducer(withNotice, { type: 'installed-dismiss' }).installed).toBeNull();
    // 又发现更新的版本时，旧的「已更新到」确认自动过期
    const nextCheck = run(
      withNotice,
      { type: 'check-start' },
      { type: 'check-found', info: { currentVersion: '0.2.0', version: '0.3.0' }, at: 1 },
    );
    expect(nextCheck).toMatchObject({ phase: 'available', version: '0.3.0', installed: null });
  });
});

describe('进度与错误码的纯函数', () => {
  it('进度百分比：总大小未知返回 null，按整数向下取整并夹紧到 0–100', () => {
    expect(updateProgressPercent(50, 200)).toBe(25);
    expect(updateProgressPercent(1, 3)).toBe(33);
    expect(updateProgressPercent(300, 200)).toBe(100);
    expect(updateProgressPercent(-5, 200)).toBe(0);
    expect(updateProgressPercent(50, null)).toBeNull();
    expect(updateProgressPercent(50, 0)).toBeNull();
  });

  it('剩余时间：未知总大小/速度或超过 1 小时返回 null，剩余为 0 返回 0', () => {
    expect(updateEtaSeconds(50, 100, 25)).toBe(2);
    expect(updateEtaSeconds(100, 100, 25)).toBe(0);
    expect(updateEtaSeconds(0, 100, 0)).toBeNull();
    expect(updateEtaSeconds(0, null, 25)).toBeNull();
    expect(updateEtaSeconds(0, 100, null)).toBeNull();
    expect(updateEtaSeconds(0, 100, 0.001)).toBeNull();
  });

  it('错误码收敛：后端错误对象、字符串与未知值都能得到安全的枚举值', () => {
    expect(toUpdateErrorCode({ code: 'permission', detail: 'denied' })).toBe('permission');
    expect(toUpdateErrorCode('network')).toBe('network');
    expect(toUpdateErrorCode(new Error('boom'))).toBe('unknown');
    expect(toUpdateErrorCode({ code: 'something-new' })).toBe('unknown');
    expect(toUpdateErrorCode(null)).toBe('unknown');
  });
});