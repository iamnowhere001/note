/** 浏览器侧 Passkey（WebAuthn）流程（M7-04 / ADR-0013）：只做 base64url 转换与 navigator.credentials 调用，校验全部在 Worker */
import {
  passkeyLoginOptions,
  passkeyLoginVerify,
  passkeyRegisterOptions,
  passkeyRegisterVerify,
  type AuthResult,
  type PasskeyCredentialDescriptor,
} from './api.ts';
import { isTauri } from '../app/tauri.ts';

function b64urlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  const bin = atob(input.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** 浏览器 WebAuthn 可用性：桌面端（Tauri WebView）与不支持 PublicKeyCredential 的浏览器返回 false，退回密码登录 */
export function passkeySupported(): boolean {
  try {
    return (
      !isTauri() &&
      typeof window !== 'undefined' &&
      typeof (window as unknown as { PublicKeyCredential?: unknown }).PublicKeyCredential !== 'undefined' &&
      typeof navigator.credentials?.create === 'function' &&
      typeof navigator.credentials?.get === 'function'
    );
  } catch {
    return false;
  }
}

function descriptors(list: PasskeyCredentialDescriptor[]): PublicKeyCredentialDescriptor[] {
  return list.map((c) => ({
    id: b64urlToBytes(c.id),
    type: 'public-key',
    ...(c.transports && c.transports.length > 0 ? { transports: c.transports as AuthenticatorTransport[] } : {}),
  }));
}

function webauthnError(err: unknown): { message: string; cancelled?: boolean } {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'AbortError') return { cancelled: true, message: '已取消或超时，请重试。' };
  if (name === 'InvalidStateError') return { message: '这个设备上已经登记过该 Passkey。' };
  return { message: 'Passkey 操作没有完成，请重试或改用密码登录。' };
}

export interface PasskeyAddResult {
  ok: boolean;
  message?: string;
  /** 用户取消或系统验证超时：不是错误，面板按普通提示展示 */
  cancelled?: boolean;
}

export async function addPasskey(baseUrl: string, name: string): Promise<PasskeyAddResult> {
  if (!passkeySupported()) return { ok: false, message: '当前环境不支持 Passkey，请用密码登录。' };
  try {
    const opts = await passkeyRegisterOptions(baseUrl);
    if ('error' in opts) return { ok: false, message: opts.message };
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: b64urlToBytes(opts.challenge),
        rp: { id: opts.rpId, name: opts.rpName },
        user: { id: b64urlToBytes(opts.user.id), name: opts.user.name, displayName: opts.user.displayName },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
        excludeCredentials: descriptors(opts.excludeCredentials),
        attestation: 'none',
        timeout: opts.timeout,
      },
    })) as PublicKeyCredential | null;
    if (!cred) return { ok: false, cancelled: true, message: '已取消或超时，请重试。' };
    const response = cred.response as AuthenticatorAttestationResponse;
    const transports = typeof response.getTransports === 'function' ? response.getTransports() : [];
    return await passkeyRegisterVerify(baseUrl, {
      id: cred.id,
      clientDataJSON: bytesToB64url(response.clientDataJSON),
      attestationObject: bytesToB64url(response.attestationObject),
      name: name.trim() || '我的 Passkey',
      transports,
    });
  } catch (err) {
    return { ok: false, ...webauthnError(err) };
  }
}

export async function signInWithPasskey(baseUrl: string): Promise<AuthResult & { email?: string }> {
  if (!passkeySupported()) return { ok: false, status: 0, message: '当前浏览器不支持 Passkey，请用密码登录。' };
  try {
    const optsRes = await passkeyLoginOptions(baseUrl);
    if (!optsRes.ok) return { ok: false, status: 404, message: optsRes.message };
    const opts = optsRes.options;
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge: b64urlToBytes(opts.challenge),
        rpId: opts.rpId,
        allowCredentials: descriptors(opts.allowCredentials),
        userVerification: opts.userVerification === 'required' ? 'required' : 'preferred',
        timeout: opts.timeout,
      },
    })) as PublicKeyCredential | null;
    if (!cred) return { ok: false, status: 0, message: '已取消或超时，请重试。' };
    const response = cred.response as AuthenticatorAssertionResponse;
    return await passkeyLoginVerify(baseUrl, {
      id: cred.id,
      clientDataJSON: bytesToB64url(response.clientDataJSON),
      authenticatorData: bytesToB64url(response.authenticatorData),
      signature: bytesToB64url(response.signature),
      ...(response.userHandle ? { userHandle: bytesToB64url(response.userHandle) } : {}),
    });
  } catch (err) {
    return { ok: false, status: 0, message: webauthnError(err).message };
  }
}
