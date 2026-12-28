import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  audiences,
  chapterVisualMeta,
  chapters,
  faqs,
  footer,
  hero,
  links,
  loopIndex,
  meta,
  nav,
  stance,
  startFootnote,
  startPaths,
  startTitle,
  thinkingBook,
  trust,
} from './site';
import releases from './releases.json';

const srcDir = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const siteDir = resolve(srcDir, '..');
const repoRoot = resolve(siteDir, '../..');
const webTokensPath = join(repoRoot, 'apps/web/src/styles/tokens.css');

function walk(dir: string, extensions: string[]): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      files.push(...walk(full, extensions));
    } else if (extensions.some((ext) => name.endsWith(ext))) {
      files.push(full);
    }
  }
  return files;
}

function cssVar(css: string, name: string): string {
  const match = new RegExp(`${name}\\s*:\\s*([^;]+);`, 'i').exec(css);
  return match?.[1]?.trim().toLowerCase() ?? '';
}

const siteCssFiles = walk(srcDir, ['.css']).filter((file) => !file.endsWith('tokens.css'));
const astroFiles = walk(srcDir, ['.astro']);
const tokensCss = readFileSync(join(srcDir, 'styles/tokens.css'), 'utf8');
const webTokensCss = readFileSync(webTokensPath, 'utf8');

describe('品牌色与样式红线', () => {
  it('核心 6 色与应用 tokens 完全一致', () => {
    const pairs: Array<[string, string]> = [
      ['--paper', '--bg'],
      ['--paper-deep', '--panel'],
      ['--ink', '--ink'],
      ['--ink-muted', '--ink-muted'],
      ['--gold', '--accent'],
      ['--night', '--map-bg'],
    ];
    for (const [siteVar, webVar] of pairs) {
      expect(cssVar(tokensCss, siteVar), `${siteVar} ↔ ${webVar}`).toBe(cssVar(webTokensCss, webVar));
    }
  });

  it('除 tokens.css 外没有裸十六进制颜色', () => {
    const hex = /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?(?:[0-9a-fA-F]{2})?\b/g;
    const offenders: string[] = [];
    for (const file of [...siteCssFiles, ...astroFiles]) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(hex)) {
        offenders.push(`${relative(siteDir, file)}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('没有 !important', () => {
    const offenders = [...siteCssFiles, ...astroFiles, join(srcDir, 'styles/tokens.css')].filter((file) =>
      readFileSync(file, 'utf8').includes('!important'),
    );
    expect(offenders.map((file) => relative(siteDir, file))).toEqual([]);
  });
});

describe('内容数据与文案', () => {
  it('五章的结构完整，视觉键与视觉元数据一一对应', () => {
    expect(chapters).toHaveLength(4);
    expect(chapters.map((chapter) => chapter.id)).toEqual([
      'chapter-capture',
      'chapter-find',
      'chapter-look',
      'chapter-write',
    ]);
    const visualKeys = chapters.map((chapter) => chapter.visualKey);
    expect(new Set(visualKeys).size).toBe(4);
    for (const key of visualKeys) {
      expect(chapterVisualMeta[key].alt.length).toBeGreaterThan(8);
      expect(chapterVisualMeta[key].caption.length).toBeGreaterThan(4);
    }
    expect(loopIndex).toMatchObject({ index: '05', verb: '守', href: '#trust' });
  });

  it('数据均为非空，FAQ 为 7 条', () => {
    expect(meta.title.length).toBeGreaterThan(8);
    expect(meta.description.length).toBeGreaterThan(20);
    expect(hero.titleLines).toHaveLength(2);
    expect(hero.metaParts.length).toBeGreaterThan(0);
    expect(stance.lines).toHaveLength(2);
    expect(stance.note.length).toBeGreaterThan(0);
    expect(stance.noteLabel.length).toBeGreaterThan(2);
    expect(stance.sign.length).toBeGreaterThan(2);
    expect(nav).toHaveLength(6);
    expect(nav.map((item) => item.href)).toContain('#thinking-tools');
    for (const chapter of chapters) {
      expect(chapter.title.length).toBeGreaterThan(3);
      expect(chapter.body.length).toBeGreaterThan(20);
      expect(chapter.proofs.length).toBeGreaterThan(0);
    }
    expect(faqs).toHaveLength(7);
    for (const faq of faqs) {
      expect(faq.question.endsWith('？') || faq.question.endsWith('?')).toBe(true);
      expect(faq.answer.length).toBeGreaterThan(6);
    }
    expect(trust.facts).toHaveLength(4);
    expect(trust.blocks).toHaveLength(2);
    expect(audiences.lead.length).toBeGreaterThan(20);
    expect(audiences.suitable.length).toBeGreaterThan(0);
    expect(audiences.notFor.length).toBeGreaterThan(0);
    expect(startPaths.map((path) => path.key)).toEqual(['web', 'desktop', 'selfhost']);
    expect(startTitle.length).toBeGreaterThan(4);
    expect(startFootnote.length).toBeGreaterThan(6);
    expect(footer.columns).toHaveLength(3);
  });

  it('别册九个板块与应用的思维工具目录逐项一致', () => {
    const catalog = JSON.parse(
      readFileSync(join(repoRoot, 'apps/web/public/tools/catalog.json'), 'utf8'),
    ) as {
      sections: Array<{ ordinal: string; name: string; count: number; blurb: string }>;
      bookends: Record<string, unknown>;
    };
    expect(thinkingBook.sections).toHaveLength(9);
    expect(thinkingBook.sections.map((section) => section.ordinal)).toEqual(
      ['01', '02', '03', '04', '05', '06', '07', '08', '09'],
    );
    expect(thinkingBook.sections.map((section) => section.ordinal)).toEqual(
      catalog.sections.map((section) => section.ordinal),
    );
    expect(thinkingBook.sections.map((section) => section.name)).toEqual(
      catalog.sections.map((section) => section.name),
    );
    expect(thinkingBook.sections.map((section) => section.count)).toEqual(
      catalog.sections.map((section) => section.count),
    );
    expect(thinkingBook.sections.map((section) => section.blurb)).toEqual(
      catalog.sections.map((section) => section.blurb),
    );
    expect(thinkingBook.sections.reduce((sum, section) => sum + section.count, 0)).toBe(99);
    expect(thinkingBook.sections[0]?.tag).toBe('地基');
    expect(thinkingBook.sections.slice(1).every((section) => section.tag === undefined)).toBe(true);
    expect(Object.keys(catalog.bookends)).toEqual(['preface', 'epilogue']);
    expect(thinkingBook.id).toBe('thinking-tools');
    expect(thinkingBook.titleLines).toHaveLength(2);
    expect(thinkingBook.body).toHaveLength(2);
    expect(thinkingBook.body.every((paragraph) => paragraph.length > 40)).toBe(true);
    expect(thinkingBook.proofs).toHaveLength(3);
    expect(thinkingBook.quote.length).toBeGreaterThan(6);
    for (const key of ['eyebrow', 'cta', 'tocLabel', 'tocMeta', 'quoteSource'] as const) {
      expect(thinkingBook[key].length).toBeGreaterThan(2);
    }
  });

  it('思维工具入口指向在线体验的思维工具页', () => {
    expect(links.toolsApp).toBe(`${links.webApp}/#/learn`);
  });

  it('版本与发布数据形态合法', () => {
    expect(releases.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(releases.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(releases.highlights.length).toBeGreaterThan(0);
    expect(releases.highlights.length).toBeLessThanOrEqual(3);
    for (const highlight of releases.highlights) {
      expect(highlight.length).toBeGreaterThan(6);
    }
    const urlValues = [
      releases.downloads.macos,
      releases.downloads.windows,
      releases.checksums.macos,
      releases.checksums.windows,
      releases.releaseUrl,
      releases.deployUrl,
    ];
    for (const value of urlValues) expect(value.startsWith('https://')).toBe(true);
    expect(releases.downloads.macos).toContain(`v${releases.version}`);
    expect(releases.downloads.windows).toContain(`v${releases.version}`);
  });

  it('所有外链都是 https，且不出现“开源”字样', () => {
    for (const value of Object.values(links)) expect(value.startsWith('https://')).toBe(true);
    const sources = [
      join(srcDir, 'data/site.ts'),
      ...astroFiles,
      ...walk(join(srcDir, 'pages'), ['.astro']),
    ];
    for (const file of sources) {
      const text = readFileSync(file, 'utf8');
      expect(text.includes('开源'), relative(siteDir, file)).toBe(false);
      expect(text.includes('example.com'), relative(siteDir, file)).toBe(false);
    }
  });

  it('webApp 只在 site.ts 的 links 中出现一次', () => {
    const hits = walk(srcDir, ['.ts', '.astro', '.json']).filter(
      (file) =>
        !file.endsWith('.test.ts') && readFileSync(file, 'utf8').includes(links.webApp),
    );
    expect(hits.map((file) => relative(siteDir, file))).toEqual(['src/data/site.ts']);
    const siteSource = readFileSync(join(srcDir, 'data/site.ts'), 'utf8');
    expect(siteSource.split(links.webApp).length - 1).toBe(1);
  });

  it('页脚外链标记为 external，站内链接不以 http 开头', () => {
    for (const column of footer.columns) {
      for (const item of column.items) {
        if (item.external) {
          expect(item.href.startsWith('https://')).toBe(true);
        } else {
          expect(item.href.startsWith('#')).toBe(true);
        }
      }
    }
  });
});

describe('纯静态边界与工程约束', () => {
  it('package.json 没有运行时依赖，脚本齐全', () => {
    const pkg = JSON.parse(readFileSync(join(siteDir, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      scripts?: Record<string, string>;
    };
    expect(pkg.dependencies ?? {}).toEqual({});
    expect(Object.keys(pkg.devDependencies ?? {})).toEqual(
      expect.arrayContaining(['astro', 'typescript', 'vitest', '@types/node']),
    );
    for (const value of Object.values(pkg.devDependencies ?? {})) {
      expect(value).toBe('catalog:');
    }
    for (const script of ['dev', 'build', 'preview', 'typecheck', 'test', 'shots', 'shots:site', 'release:sync']) {
      expect(pkg.scripts?.[script]).toBeTruthy();
    }
    expect(pkg.scripts?.typecheck).toContain('tsc --noEmit');
  });

  it('astro.config.mjs 是纯静态输出且没有 adapter / 前端框架集成', () => {
    const config = readFileSync(join(siteDir, 'astro.config.mjs'), 'utf8');
    expect(config).toContain("output: 'static'");
    expect(config).not.toContain('adapter');
    expect(config).not.toContain('react');
    expect(config).not.toContain('vue');
    expect(config).not.toContain('svelte');
    expect(config).toContain("trailingSlash: 'ignore'");
    expect(config).toContain('enabled: false');
  });

  it('客户端脚本只有 paper.ts 一个', () => {
    const scripts = walk(join(srcDir, 'scripts'), ['.ts', '.js', '.mjs']);
    expect(scripts.map((file) => relative(srcDir, file))).toEqual(['scripts/paper.ts']);
    for (const file of astroFiles) {
      const text = readFileSync(file, 'utf8');
      const scriptTags = [...text.matchAll(/<script\b[^>]*>/g)].map((match) => match[0]);
      if (file.endsWith('BaseLayout.astro')) {
        expect(scriptTags).toHaveLength(2);
        expect(scriptTags.some((tag) => tag.includes('application/ld+json'))).toBe(true);
        expect(scriptTags.some((tag) => tag.includes('../scripts/paper.ts'))).toBe(true);
      } else {
        expect(scriptTags, relative(siteDir, file)).toEqual([]);
      }
    }
  });

  it('target="_blank" 的外链都带 rel="noopener noreferrer"', () => {
    const offenders: string[] = [];
    for (const file of astroFiles) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/<a\b[\s\S]*?>/g)) {
        const tag = match[0];
        if (tag.includes('target="_blank"') && !tag.includes('rel="noopener noreferrer"')) {
          offenders.push(`${relative(siteDir, file)}: ${tag.replace(/\s+/g, ' ').slice(0, 90)}`);
        }
      }
      if (/\bonclick=|\bonload=|\bonerror=/.test(text)) {
        offenders.push(`${relative(siteDir, file)}: 出现内联事件处理器`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('public/_headers 具备 CSP 与缓存分层，robots/sitemap 为构建期输出', () => {
    const headers = readFileSync(join(siteDir, 'public/_headers'), 'utf8');
    expect(headers).toContain("default-src 'self'");
    expect(headers).toContain("object-src 'none'");
    expect(headers).toContain("frame-ancestors 'none'");
    expect(headers).toContain("script-src 'self'");
    expect(headers).toContain('max-age=31536000, immutable');
    expect(headers).toContain('max-age=0, must-revalidate');
    expect(readFileSync(join(srcDir, 'pages/robots.txt.ts'), 'utf8')).toContain('Sitemap:');
    expect(readFileSync(join(srcDir, 'pages/sitemap.xml.ts'), 'utf8')).toContain('<urlset');
  });

  it('JSON-LD 免费声明与版本数据来自 release', () => {
    const layout = readFileSync(join(srcDir, 'layouts/BaseLayout.astro'), 'utf8');
    expect(layout).toContain("'@type': 'SoftwareApplication'");
    expect(layout).toContain("price: '0'");
    expect(layout).toContain('releases.version');
    expect(layout).not.toMatch(/\blicense\b/i);
  });
});