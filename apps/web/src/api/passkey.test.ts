import { describe, expect, it } from 'vitest';
import { passkeySupported } from './passkey.ts';

describe('Passkey 可用性探测（M7-04）', () => {
  it('没有浏览器的环境（Node / 桌面 WebView）回退密码登录：passkeySupported 为 false', () => {
    expect(passkeySupported()).toBe(false);
  });
});
