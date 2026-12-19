import { describe, expect, it } from 'vitest';
import { isValidSaltB64, parseKdf, validateAuthParams } from './authParams.ts';

const SALT = btoa('0123456789abcdef');

describe('客户端 KDF 参数上界校验', () => {
  it('接受合法的 argon2id 参数与 16 字节盐', () => {
    const res = validateAuthParams({ salt: SALT, kdf: '{"alg":"argon2id","m":65536,"t":3,"p":1}' });
    expect(res).toEqual({ salt: SALT, kdf: { alg: 'argon2id', m: 65536, t: 3, p: 1 } });
    expect(validateAuthParams({ salt: SALT, kdf: { alg: 'argon2id', m: 131072, t: 10, p: 4 } })).not.toBeNull();
  });

  it('拒绝非 argon2id、内存/迭代/并行度超上界或非法类型', () => {
    expect(parseKdf({ alg: 'pbkdf2', m: 65536, t: 3, p: 1 })).toBeNull();
    expect(parseKdf({ alg: 'argon2id', m: 131073, t: 3, p: 1 })).toBeNull();
    expect(parseKdf({ alg: 'argon2id', m: 65536, t: 11, p: 1 })).toBeNull();
    expect(parseKdf({ alg: 'argon2id', m: 65536, t: 3, p: 5 })).toBeNull();
    expect(parseKdf({ alg: 'argon2id', m: 0, t: 3, p: 1 })).toBeNull();
    expect(parseKdf('not json')).toBeNull();
    expect(parseKdf(null)).toBeNull();
    expect(parseKdf({ alg: 'argon2id', m: 65536.5, t: 3, p: 1 })).toBeNull();
  });

  it('拒绝非 16 字节或非法 Base64 的盐', () => {
    expect(isValidSaltB64(SALT)).toBe(true);
    expect(isValidSaltB64(btoa('short'))).toBe(false);
    expect(isValidSaltB64(btoa('0123456789abcdefX'))).toBe(false);
    expect(isValidSaltB64('***')).toBe(false);
    expect(validateAuthParams({ salt: btoa('short'), kdf: { alg: 'argon2id', m: 65536, t: 3, p: 1 } })).toBeNull();
  });
});
