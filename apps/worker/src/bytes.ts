/** 单页有效载荷字节计量（M66-02 / ADR-0050 512KB 预算） */
const encoder = new TextEncoder();

export function jsonBytes(value: unknown): number {
  return encoder.encode(JSON.stringify(value)).length;
}
