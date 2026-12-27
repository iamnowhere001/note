import { afterEach, describe, expect, it } from 'vitest';
import { defaultStorage } from './storage.ts';

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original);
  else delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe('领域共享本机存储入口', () => {
  it('返回当前 localStorage 引用', () => {
    const fake = { getItem: () => null, setItem: () => undefined };
    Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true });
    expect(defaultStorage()).toBe(fake);
  });

  it('访问 localStorage 抛错（隐私模式 / 被禁用）时返回 null 而不抛出', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('storage denied');
      },
    });
    expect(defaultStorage()).toBeNull();
  });

  it('环境没有 localStorage 时返回 null', () => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(defaultStorage()).toBeNull();
  });
});
