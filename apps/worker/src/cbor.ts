/**
 * 最小 CBOR 解码器（M7-04 Passkey / ADR-0013）：只覆盖 WebAuthn 认证器数据与 COSE 公钥用到的确定性长度类型。
 * 零依赖，纯函数；输入截断或类型不受支持时返回 null，由调用方按校验失败处理。
 */
export type CborValue = number | string | Uint8Array | boolean | null | CborValue[] | Map<string | number, CborValue>;

export interface CborDecoded {
  value: CborValue;
  next: number;
}

function readLength(bytes: Uint8Array, offset: number, info: number): { len: number; next: number } | null {
  if (info < 24) return { len: info, next: offset };
  const want = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : info === 27 ? 8 : -1;
  if (want < 0 || offset + want > bytes.length) return null;
  let len = 0;
  for (let i = 0; i < want; i += 1) len = len * 256 + bytes[offset + i]!;
  return { len, next: offset + want };
}

const utf8 = new TextDecoder('utf-8', { fatal: true });

export function decodeCbor(bytes: Uint8Array, offset = 0, depth = 0): CborDecoded | null {
  if (depth > 16 || offset >= bytes.length) return null;
  const initial = bytes[offset]!;
  const major = initial >> 5;
  const info = initial & 0x1f;
  if (major === 7) {
    if (info === 20) return { value: false, next: offset + 1 };
    if (info === 21) return { value: true, next: offset + 1 };
    if (info === 22 || info === 23) return { value: null, next: offset + 1 };
    return null;
  }
  const head = readLength(bytes, offset + 1, info);
  if (!head) return null;
  const { len, next } = head;

  if (major === 0) return { value: len, next };
  if (major === 1) return { value: -1 - len, next };
  if (major === 2) {
    if (next + len > bytes.length) return null;
    return { value: bytes.slice(next, next + len), next: next + len };
  }
  if (major === 3) {
    if (next + len > bytes.length) return null;
    try {
      return { value: utf8.decode(bytes.slice(next, next + len)), next: next + len };
    } catch {
      return null;
    }
  }
  if (major === 4) {
    const arr: CborValue[] = [];
    let pos = next;
    for (let i = 0; i < len; i += 1) {
      const item = decodeCbor(bytes, pos, depth + 1);
      if (!item) return null;
      arr.push(item.value);
      pos = item.next;
    }
    return { value: arr, next: pos };
  }
  if (major === 5) {
    const map = new Map<string | number, CborValue>();
    let pos = next;
    for (let i = 0; i < len; i += 1) {
      const key = decodeCbor(bytes, pos, depth + 1);
      if (!key || (typeof key.value !== 'string' && typeof key.value !== 'number')) return null;
      const val = decodeCbor(bytes, key.next, depth + 1);
      if (!val) return null;
      map.set(key.value, val.value);
      pos = val.next;
    }
    return { value: map, next: pos };
  }
  if (major === 6) {
    // tag：跳过标签号，返回其包裹的内容
    return decodeCbor(bytes, next, depth + 1);
  }
  return null;
}