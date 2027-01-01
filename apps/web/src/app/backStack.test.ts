import { afterEach, describe, expect, it } from 'vitest';
import {
  BACK_PRIORITY,
  activeBackHandlers,
  clearBackHandlers,
  handleBack,
  installBackHandler,
  registerBackHandler,
} from './backStack.ts';

afterEach(() => clearBackHandlers());

describe('Android 返回键分级栈（M185-04）', () => {
  it('空栈返回 exit；注册后先收紧优先级最高的层，收完再 exit', () => {
    expect(handleBack()).toBe('exit');
    const closed: string[] = [];
    registerBackHandler('route', BACK_PRIORITY.route, () => closed.push('route'));
    registerBackHandler('drawer', BACK_PRIORITY.drawer, () => closed.push('drawer'));
    registerBackHandler('sheet', BACK_PRIORITY.sheet, () => closed.push('sheet'));
    expect(activeBackHandlers()).toEqual(['sheet', 'drawer', 'route']);
    expect(handleBack()).toBe('handled');
    expect(closed).toEqual(['sheet']);
  });

  it('返回层收起后注销，再按下一层：面板 → 弹层 → 抽屉 → 编辑 → 子路由 → 首页退出', () => {
    const closed: string[] = [];
    const offs: Array<() => void> = [];
    const add = (id: string, priority: number) => {
      const off = registerBackHandler(id, priority, () => {
        closed.push(id);
        off();
      });
      offs.push(off);
    };
    add('route', BACK_PRIORITY.route);
    add('edit', BACK_PRIORITY.edit);
    add('drawer', BACK_PRIORITY.drawer);
    add('search', BACK_PRIORITY.overlay);
    add('sheet', BACK_PRIORITY.sheet);
    expect([handleBack(), handleBack(), handleBack(), handleBack(), handleBack(), handleBack()]).toEqual([
      'handled',
      'handled',
      'handled',
      'handled',
      'handled',
      'exit',
    ]);
    expect(closed).toEqual(['sheet', 'search', 'drawer', 'edit', 'route']);
  });

  it('重复注册同 id 覆盖旧处理者；注销旧函数不会误删新处理者', () => {
    const closed: string[] = [];
    const offOld = registerBackHandler('sheet', BACK_PRIORITY.sheet, () => closed.push('old'));
    const offNew = registerBackHandler('sheet', BACK_PRIORITY.sheet, () => closed.push('new'));
    offOld();
    expect(handleBack()).toBe('handled');
    expect(closed).toEqual(['new']);
    offNew();
    expect(handleBack()).toBe('exit');
  });

  it('挂载到 window.__noteHandleBack 并在清理时移除', () => {
    const target = {} as Window;
    const cleanup = installBackHandler(target);
    expect(target.__noteHandleBack?.()).toBe('exit');
    cleanup();
    expect(target.__noteHandleBack).toBeUndefined();
  });
});
