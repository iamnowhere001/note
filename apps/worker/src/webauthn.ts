/**
 * WebAuthn（Passkey）服务端校验（M7-04 / ADR-0013）：零新增依赖，CBOR 解码 + WebCrypto P-256 验签。
 * 只接受 `fmt=none` 的 attestation（不校验设备证明链，用户是在已登录状态下登记自己的 Passkey）。
 * 所有输入都按不可信字节处理：返回 `{ ok: false, reason }` 而不是抛异常。
 */
import { decodeCbor, type CborValue } from './cbor.ts';
import { base64UrlDecode, base64UrlEncode, bytesEqual, sha256Hex } from './util.ts';

export interface PublicKeyJwk {
  x: string;
  y: string;
}

export interface ParsedAuthData {
  rpIdHash: Uint8Array;
  flags: number;
  signCount: number;
  credId: Uint8Array | null;
  publicKey: PublicKeyJwk | null;
}

const FLAG_UP = 0x01;
const FLAG_AT = 0x40;
const utf8 = new TextDecoder('utf-8', { fatal: true });

function readU32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
}

/** 解析 COSE_Key（EC2 / P-256 / ES256）：kty=2、alg=-7、crv=1，x/y 各 32 字节 */
export function parseCoseKey(bytes: Uint8Array): PublicKeyJwk | null {
  const decoded = decodeCbor(bytes);
  if (!decoded || !(decoded.value instanceof Map)) return null;
  const map = decoded.value;
  const kty = map.get(1);
  const alg = map.get(3);
  const crv = map.get(-1);
  const x = map.get(-2);
  const y = map.get(-3);
  if (kty !== 2 || alg !== -7 || crv !== 1) return null;
  if (!(x instanceof Uint8Array) || x.length !== 32 || !(y instanceof Uint8Array) || y.length !== 32) return null;
  return { x: base64UrlEncode(x), y: base64UrlEncode(y) };
}

export function parseAuthData(bytes: Uint8Array): ParsedAuthData | null {
  if (bytes.length < 37) return null;
  const rpIdHash = bytes.slice(0, 32);
  const flags = bytes[32]!;
  const signCount = readU32(bytes, 33);
  if ((flags & FLAG_AT) === 0) return { rpIdHash, flags, signCount, credId: null, publicKey: null };
  if (bytes.length < 55) return null;
  const credIdLen = (bytes[53]! << 8) | bytes[54]!;
  const credStart = 55;
  const credEnd = credStart + credIdLen;
  if (credIdLen < 16 || credIdLen > 1023 || credEnd >= bytes.length) return null;
  const credId = bytes.slice(credStart, credEnd);
  const publicKey = parseCoseKey(bytes.slice(credEnd));
  if (!publicKey) return null;
  return { rpIdHash, flags, signCount, credId, publicKey };
}

export function parseAttestationObject(bytes: Uint8Array): { fmt: string; authData: Uint8Array } | null {
  const decoded = decodeCbor(bytes);
  if (!decoded || !(decoded.value instanceof Map)) return null;
  const fmt = decoded.value.get('fmt') as CborValue;
  const authData = decoded.value.get('authData');
  if (typeof fmt !== 'string' || !(authData instanceof Uint8Array)) return null;
  return { fmt, authData };
}

export interface ClientData {
  type: string;
  challenge: string;
  origin: string;
}

/** 读取 clientDataJSON（注册/登录校验与挑战提取共用） */
export function readClientData(bytes: Uint8Array): ClientData | null {
  return parseClientData(bytes);
}

function parseClientData(bytes: Uint8Array): ClientData | null {
  try {
    const raw: unknown = JSON.parse(utf8.decode(bytes));
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    if (typeof obj.type !== 'string' || typeof obj.challenge !== 'string' || typeof obj.origin !== 'string') return null;
    return { type: obj.type, challenge: obj.challenge, origin: obj.origin };
  } catch {
    return null;
  }
}

/** DER（ASN.1 SEQUENCE of 2 INTEGER）→ WebCrypto ECDSA 需要的 r||s（各 32 字节） */
export function derEcdsaToRaw(der: Uint8Array): Uint8Array | null {
  if (der.length < 8 || der[0] !== 0x30) return null;
  let pos = 1;
  let seqLen = der[pos++]!;
  if (seqLen & 0x80) {
    const n = seqLen & 0x7f;
    if (n !== 1 || pos >= der.length) return null;
    seqLen = der[pos++]!;
  }
  if (pos + seqLen !== der.length) return null;
  const readInt = (): Uint8Array | null => {
    if (der[pos++] !== 0x02) return null;
    const len = der[pos++]!;
    if (len === 0 || len > 33 || pos + len > der.length) return null;
    let v = der.slice(pos, pos + len);
    pos += len;
    while (v.length > 1 && v[0] === 0) v = v.slice(1);
    if (v.length > 32) return null;
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = readInt();
  if (!r) return null;
  const s = readInt();
  if (!s || pos !== der.length) return null;
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

export interface RegistrationInput {
  clientDataJSON: Uint8Array;
  attestationObject: Uint8Array;
  challenge: string;
  rpId: string;
  origins: readonly string[];
}

export type RegistrationResult =
  | { ok: true; credentialId: string; publicKey: PublicKeyJwk; signCount: number }
  | { ok: false; reason: string };

export async function verifyRegistration(input: RegistrationInput): Promise<RegistrationResult> {
  const client = parseClientData(input.clientDataJSON);
  if (!client) return { ok: false, reason: '客户端数据无法解析' };
  if (client.type !== 'webauthn.create') return { ok: false, reason: '客户端数据类型不符' };
  if (client.challenge !== input.challenge) return { ok: false, reason: '挑战不匹配' };
  if (!input.origins.includes(client.origin)) return { ok: false, reason: '来源不匹配' };

  const att = parseAttestationObject(input.attestationObject);
  if (!att) return { ok: false, reason: '认证器数据无法解析' };
  if (att.fmt !== 'none') return { ok: false, reason: '不支持带证明链的认证器' };
  const auth = parseAuthData(att.authData);
  if (!auth) return { ok: false, reason: '认证器数据结构不合法' };
  const expectedRp = await sha256Hex(input.rpId);
  let expected: Uint8Array;
  try {
    expected = Uint8Array.from(expectedRp.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
  } catch {
    return { ok: false, reason: '依赖 RP ID 计算失败' };
  }
  if (!bytesEqual(auth.rpIdHash, expected)) return { ok: false, reason: 'RP ID 不匹配' };
  if ((auth.flags & FLAG_UP) === 0) return { ok: false, reason: '用户未完成验证' };
  if ((auth.flags & FLAG_AT) === 0 || !auth.credId || !auth.publicKey) return { ok: false, reason: '缺少凭证公钥' };
  return {
    ok: true,
    credentialId: base64UrlEncode(auth.credId),
    publicKey: auth.publicKey,
    signCount: auth.signCount,
  };
}

export interface AssertionInput {
  clientDataJSON: Uint8Array;
  authenticatorData: Uint8Array;
  signature: Uint8Array;
  publicKey: PublicKeyJwk;
  storedSignCount: number;
  challenge: string;
  rpId: string;
  origins: readonly string[];
}

export type AssertionResult = { ok: true; newSignCount: number } | { ok: false; reason: string };

export async function verifyAssertion(input: AssertionInput): Promise<AssertionResult> {
  const client = parseClientData(input.clientDataJSON);
  if (!client) return { ok: false, reason: '客户端数据无法解析' };
  if (client.type !== 'webauthn.get') return { ok: false, reason: '客户端数据类型不符' };
  if (client.challenge !== input.challenge) return { ok: false, reason: '挑战不匹配' };
  if (!input.origins.includes(client.origin)) return { ok: false, reason: '来源不匹配' };

  const auth = parseAuthData(input.authenticatorData);
  if (!auth) return { ok: false, reason: '认证器数据结构不合法' };
  const expectedHex = await sha256Hex(input.rpId);
  const expected = new Uint8Array(expectedHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
  if (!bytesEqual(auth.rpIdHash, expected)) return { ok: false, reason: 'RP ID 不匹配' };
  if ((auth.flags & FLAG_UP) === 0) return { ok: false, reason: '用户未完成验证' };
  // 已登记计数非 0 时要求单调递增；同步型 Passkey 恒为 0（允许 0→0）
  if (input.storedSignCount > 0 && auth.signCount <= input.storedSignCount) {
    return { ok: false, reason: '签名计数器未递增' };
  }
  const rawSig = derEcdsaToRaw(input.signature);
  if (!rawSig) return { ok: false, reason: '签名格式不合法' };

  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', x: input.publicKey.x, y: input.publicKey.y, ext: true },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
  } catch {
    return { ok: false, reason: '公钥无法导入' };
  }
  const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', input.clientDataJSON as unknown as ArrayBuffer));
  const signed = new Uint8Array(input.authenticatorData.length + clientHash.length);
  signed.set(input.authenticatorData, 0);
  signed.set(clientHash, input.authenticatorData.length);
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    rawSig as unknown as ArrayBuffer,
    signed as unknown as ArrayBuffer,
  );
  if (!valid) return { ok: false, reason: '签名校验失败' };
  return { ok: true, newSignCount: auth.signCount };
}

/** 把 base64url 字符串安全解码（空串视为无效） */
export function decodeB64(value: unknown): Uint8Array | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  return base64UrlDecode(value);
}