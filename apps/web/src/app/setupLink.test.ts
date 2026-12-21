import { describe, expect, it } from 'vitest';
import { buildSetupLink, parseSetupHash } from './setupLink.ts';

describe('部署连接链接（#setup=令牌）', () => {
  it('解析并解码令牌；非法或空的链接返回 null', () => {
    expect(parseSetupHash('#setup=note_setup_abc-123')).toBe('note_setup_abc-123');
    expect(parseSetupHash('#setup=note_setup_a%2Bb')).toBe('note_setup_a+b');
    expect(parseSetupHash('#setup=')).toBeNull();
    expect(parseSetupHash('#/settings')).toBeNull();
    expect(parseSetupHash('#setup=%E0%A4%A')).toBeNull();
  });

  it('生成连接链接：去掉末尾斜杠并编码令牌', () => {
    expect(buildSetupLink('https://note.alice.workers.dev/', 'a+b/c')).toBe('https://note.alice.workers.dev/#setup=a%2Bb%2Fc');
  });
});
