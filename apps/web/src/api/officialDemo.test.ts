import { describe, expect, it } from 'vitest';
import { isOfficialDemoUrl } from './officialDemo.ts';

describe('官方体验站识别（M197-01）', () => {
  it('只识别官方 workers.dev 域名（含子路径与尾斜杠）', () => {
    expect(isOfficialDemoUrl('https://note.quiet-b42a0e04.workers.dev')).toBe(true);
    expect(isOfficialDemoUrl('https://note.quiet-b42a0e04.workers.dev/')).toBe(true);
    expect(isOfficialDemoUrl('https://note.quiet-b42a0e04.workers.dev/pair')).toBe(true);
  });

  it('自部署地址、非法地址与空值不识别', () => {
    expect(isOfficialDemoUrl('https://note.example.workers.dev')).toBe(false);
    expect(isOfficialDemoUrl('http://localhost:8787')).toBe(false);
    expect(isOfficialDemoUrl('')).toBe(false);
    expect(isOfficialDemoUrl('not a url')).toBe(false);
  });
});
