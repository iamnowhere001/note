import { describe, expect, it } from 'vitest';
import { NETWORK_COPY } from './networkCopy.ts';

describe('网络与隐私文案', () => {
  it('所有条目非空，且不出现成功类提示与技术错误码', () => {
    const banned = ['保存成功', '同步成功', '已同步到云端', '记录成功'];
    for (const text of Object.values(NETWORK_COPY)) {
      expect(text.trim().length).toBeGreaterThan(0);
      for (const word of banned) expect(text.includes(word), `${word} in ${text}`).toBe(false);
      expect(/\b(ERR_[A-Z_]+|E_[A-Z_]{2,}|[45]\d\d)\b/.test(text), `technical wording: ${text}`).toBe(false);
    }
  });

  it('如实说明：不使用统计、不上传崩溃报告、代理跟随系统、网页版刷新即最新', () => {
    expect(NETWORK_COPY.settingsSecNetwork).toBe('网络与隐私');
    expect(NETWORK_COPY.privacyStatsBadge).toBe('不收集');
    expect(NETWORK_COPY.privacyCrashBadge).toBe('不发送');
    expect(NETWORK_COPY.proxyBadge).toBe('跟随系统');
    expect(NETWORK_COPY.autoUpdateBadgeWeb).toBe('刷新即最新');
  });
});