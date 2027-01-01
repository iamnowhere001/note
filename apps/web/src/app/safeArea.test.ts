import { describe, expect, it, vi } from 'vitest';
import {
  applySafeArea,
  initSafeArea,
  insetsToCssVars,
  parseInsets,
  readNativeInsets,
  SAFE_AREA_VARS,
  type CssStyleTarget,
} from './safeArea.ts';

function fakeStyle(): CssStyleTarget & { props: Map<string, string> } {
  const props = new Map<string, string>();
  return {
    props,
    setProperty(property, value) {
      props.set(property, value);
    },
    removeProperty(property) {
      props.delete(property);
    },
  };
}

describe('Android 安全区 insets 桥（M185-02）', () => {
  it('解析原生桥 JSON：保留两位小数、负值按 0、缺字段或非数值返回 null', () => {
    expect(parseInsets('{"top":42,"right":0,"bottom":24.666,"left":0,"kb":-10}')).toEqual({
      top: 42,
      right: 0,
      bottom: 24.67,
      left: 0,
      kb: 0,
    });
    expect(parseInsets('not-json')).toBeNull();
    expect(parseInsets('{"top":1,"right":0,"bottom":0,"left":0}')).toBeNull();
    expect(parseInsets('{"top":"x","right":0,"bottom":0,"left":0,"kb":0}')).toBeNull();
    expect(parseInsets('null')).toBeNull();
  });

  it('insets 映射到 --inset-* 与 --kb-h 变量', () => {
    const vars = insetsToCssVars({ top: 42, right: 1, bottom: 24, left: 2, kb: 320 });
    expect(vars).toEqual({
      '--inset-top': '42px',
      '--inset-right': '1px',
      '--inset-bottom': '24px',
      '--inset-left': '2px',
      '--kb-h': '320px',
    });
    expect(SAFE_AREA_VARS).toHaveLength(5);
  });

  it('把 insets 写入样式目标；null 清空覆盖回退 CSS 默认值', () => {
    const style = fakeStyle();
    applySafeArea({ top: 42, right: 0, bottom: 24, left: 0, kb: 0 }, style);
    expect(style.props.get('--inset-top')).toBe('42px');
    expect(style.props.get('--inset-bottom')).toBe('24px');
    expect(style.props.get('--kb-h')).toBe('0px');
    applySafeArea(null, style);
    expect(style.props.size).toBe(0);
  });

  it('读取原生桥：正常返回 insets，桥缺失或抛错返回 null；Node 环境 applySafeArea 安全空操作', () => {
    expect(readNativeInsets(undefined)).toBeNull();
    expect(readNativeInsets({})).toBeNull();
    expect(readNativeInsets({ get: () => '{"top":10,"right":0,"bottom":8,"left":0,"kb":0}' })).toEqual({
      top: 10,
      right: 0,
      bottom: 8,
      left: 0,
      kb: 0,
    });
    expect(
      readNativeInsets({
        get: () => {
          throw new Error('bridge gone');
        },
      }),
    ).toBeNull();
    expect(() => applySafeArea({ top: 10, right: 0, bottom: 8, left: 0, kb: 0 }, null)).not.toThrow();
  });

  it('initSafeArea 启动回填并监听 resize/orientation，不再订阅 note:insets 全量回读（M186-01）', () => {
    const winListeners: Record<string, number> = {};
    const docListeners: Record<string, number> = {};
    const props = new Map<string, string>();
    vi.stubGlobal('window', {
      __noteInsets: { get: () => '{"top":12,"right":0,"bottom":8,"left":0,"kb":0}' },
      addEventListener: (name: string) => {
        winListeners[name] = (winListeners[name] ?? 0) + 1;
      },
    });
    vi.stubGlobal('document', {
      hidden: false,
      documentElement: {
        style: {
          setProperty: (name: string, value: string) => void props.set(name, value),
          removeProperty: (name: string) => void props.delete(name),
        },
      },
      addEventListener: (name: string) => {
        docListeners[name] = (docListeners[name] ?? 0) + 1;
      },
    });
    initSafeArea();
    expect(props.get('--inset-top')).toBe('12px');
    expect(props.get('--inset-bottom')).toBe('8px');
    expect(winListeners['note:insets']).toBeUndefined();
    expect(winListeners.resize).toBe(1);
    expect(winListeners.orientationchange).toBe(1);
    expect(docListeners.visibilitychange).toBe(1);
    vi.unstubAllGlobals();
  });
});
