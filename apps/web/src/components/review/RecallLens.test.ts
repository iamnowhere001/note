import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RECALL_NAV_COPY } from '../../design/recallCopy.ts';
import { RecallLens } from './RecallLens.tsx';

const html = (view: string) => renderToStaticMarkup(createElement(RecallLens, { view }));

describe('回看台时间镜头条（ADR-0065）', () => {
  it('渲染五枚纸签（今日 / 本周 / 漫步 / 地图 / 统计），各自指向既有回看路由并带完整页名 title', () => {
    const out = html('review');
    expect(out).toContain(`aria-label="${RECALL_NAV_COPY.lensLabel}"`);
    const tabs = [...out.matchAll(/<a [^>]*href="([^"]+)"[^>]*title="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [
      m[1],
      m[2],
      m[3],
    ]);
    expect(tabs).toEqual([
      ['#/review', '每日回顾', '今日'],
      ['#/weekly', '每周回顾', '本周'],
      ['#/random', '随机漫步', '漫步'],
      ['#/map', '认知地图', '地图'],
      ['#/stats', '记录统计', '统计'],
    ]);
  });

  it('深链落在哪页就亮哪枚签：只有一项 aria-current="page" 且为选中签', () => {
    const cases: Array<[string, string]> = [
      ['review', '今日'],
      ['weekly', '本周'],
      ['random', '漫步'],
      ['map', '地图'],
      ['stats', '统计'],
    ];
    for (const [view, label] of cases) {
      const out = html(view);
      expect(out.match(/aria-current="page"/g)).toHaveLength(1);
      expect(out).toContain(`aria-current="page" title="`);
      const active = /aria-current="page"[^>]*>([^<]+)</.exec(out)?.[1];
      expect(active).toBe(label);
      expect(out.match(/class="recall-lens-tab is-active"/g)).toHaveLength(1);
    }
  });

  it('非回看页不渲染镜头条', () => {
    for (const view of ['all', 'docs', 'learn', 'trash', 'settings']) {
      expect(html(view)).toBe('');
    }
  });
});
