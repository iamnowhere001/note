import { describe, expect, it } from 'vitest';
import { parsePairLink } from './pairLink.ts';

describe('一次性配对链接解析', () => {
  it('解析完整链接里的服务器地址与令牌', () => {
    expect(parsePairLink('https://note.alice.workers.dev/pair#note_pair_abc-123')).toEqual({
      baseUrl: 'https://note.alice.workers.dev',
      token: 'note_pair_abc-123',
    });
    expect(parsePairLink('  http://127.0.0.1:8787/pair/#note_pair_x%2By ')).toEqual({
      baseUrl: 'http://127.0.0.1:8787',
      token: 'note_pair_x+y',
    });
  });

  it('只粘贴令牌时沿用已保存的服务器地址', () => {
    expect(parsePairLink('note_pair_onlytoken')).toEqual({ baseUrl: '', token: 'note_pair_onlytoken' });
  });

  it('拒绝普通地址、错误路径、空令牌与非 http 链接', () => {
    expect(parsePairLink('')).toBeNull();
    expect(parsePairLink('https://note.alice.workers.dev/#/settings')).toBeNull();
    expect(parsePairLink('https://note.alice.workers.dev/pair')).toBeNull();
    expect(parsePairLink('https://note.alice.workers.dev/pair#')).toBeNull();
    expect(parsePairLink('https://note.alice.workers.dev/pair#setup=abc')).toBeNull();
    expect(parsePairLink('https://note.alice.workers.dev/pair#note_pair_')).toBeNull();
    expect(parsePairLink('javascript:alert(1)//pair#note_pair_abc')).toBeNull();
    expect(parsePairLink('note_pair_')).toBeNull();
  });
});
