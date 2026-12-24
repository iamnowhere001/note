import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LOCAL_MIGRATIONS } from '@note/db';

const rustSource = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../rust/src/migrations.rs'),
  'utf8',
);

function extractRaw(name: string): string {
  const re = new RegExp(`pub const ${name}: &str = r#"([\\s\\S]*?)"#;`);
  const match = rustSource.match(re);
  if (!match) throw new Error(`migrations.rs 中找不到 ${name}`);
  return match[1] as string;
}

const norm = (sql: string): string => sql.replace(/\s+/gu, ' ').trim();

describe('Rust 与 TS 本地 schema SQL 一致（同一份 LOCAL_MIGRATIONS）', () => {
  it('LOCAL_V1–V9 与 @note/db 的迁移逐条对应', () => {
    expect(norm(extractRaw('LOCAL_V1'))).toBe(norm(LOCAL_MIGRATIONS[0]!.sql));
    expect(norm(extractRaw('LOCAL_V2'))).toBe(norm(LOCAL_MIGRATIONS[1]!.sql));
    expect(norm(extractRaw('LOCAL_V3'))).toBe(norm(LOCAL_MIGRATIONS[2]!.sql));
    expect(norm(extractRaw('LOCAL_V4'))).toBe(norm(LOCAL_MIGRATIONS[3]!.sql));
    expect(norm(extractRaw('LOCAL_V5'))).toBe(norm(LOCAL_MIGRATIONS[4]!.sql));
    expect(norm(extractRaw('LOCAL_V6'))).toBe(norm(LOCAL_MIGRATIONS[5]!.sql));
    expect(norm(extractRaw('LOCAL_V7'))).toBe(norm(LOCAL_MIGRATIONS[6]!.sql));
    expect(norm(extractRaw('LOCAL_V8'))).toBe(norm(LOCAL_MIGRATIONS[7]!.sql));
    expect(norm(extractRaw('LOCAL_V9'))).toBe(norm(LOCAL_MIGRATIONS[8]!.sql));
    expect(LOCAL_MIGRATIONS).toHaveLength(9);
  });
});
