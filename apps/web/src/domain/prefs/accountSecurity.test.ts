import { describe, expect, it } from 'vitest';
import { passwordCheck, passwordRemaining } from './accountSecurity.ts';

describe('修改密码实时校验', () => {
  it('未输入新密码时为空状态，不提示', () => {
    expect(passwordCheck('', '', 12)).toBe('empty');
    expect(passwordCheck('', 'abc', 12)).toBe('empty');
  });

  it('新密码不足 12 位时提示还差几位，确认框跟着输入前缀不误报不一致', () => {
    expect(passwordCheck('abc', '', 12)).toBe('short');
    expect(passwordCheck('abcdef', 'abc', 12)).toBe('short');
    expect(passwordRemaining('abc', 12)).toBe(9);
    expect(passwordRemaining('abcdefghijklmn', 12)).toBe(0);
  });

  it('确认框不是新密码的前缀时立即提示不一致', () => {
    expect(passwordCheck('abcdefghijkl', 'abx', 12)).toBe('mismatch');
    expect(passwordCheck('abcdefghijkl', 'abcdefghijklm', 12)).toBe('mismatch');
  });

  it('长度达标后等待确认框输完，两次一致为 match', () => {
    expect(passwordCheck('abcdefghijkl', '', 12)).toBe('waiting');
    expect(passwordCheck('abcdefghijkl', 'abcdef', 12)).toBe('waiting');
    expect(passwordCheck('abcdefghijkl', 'abcdefghijkl', 12)).toBe('match');
  });
});