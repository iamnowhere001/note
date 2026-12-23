import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseTags, uuidv7 } from '@note/core';
import { SyncEngine, type SyncTransport } from '@note/sync';
import { buildSettingsCallbacks } from '../../app/settingsActions.ts';
import { LocalStorageNoteStore } from '../../store/store.ts';
import {
  contentHash,
  flomoDedupeKey,
  parseFlomoSource,
  planFlomoImport,
  type FlomoParseResult,
} from './flomo.ts';
import { parseFlomoDate, parseFlomoHtml } from './flomo-parse.ts';
import { readZipAsync } from './zip.ts';

const SAMPLE_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>flomo</title><style>.memo{color:red}</style></head>
<body>
<div class="memo" data-id="m1">
  <div class="time">2024-03-05 08:15:03</div>
  <div class="content">
    <p>早上绕湖跑了 5 公里 &amp; 看了樱花<br>第二行 &quot;引用&quot;</p>
    <p><span class="tag">#跑步</span><span class="tag">#生活/晨间</span></p>
  </div>
  <div class="files"><img src="file/2024-03-05/a.png"></div>
</div>
<div class="memo">
  <div class="time">2024-03-05 21:40:12</div>
  <div class="content">
    <p>读了一篇<a href="https://example.com/post">文章</a></p>
    <ul><li>要点一</li><li>要点二</li></ul>
    <p>链接 https://example.com/raw</p>
  </div>
</div>
</body></html>`;

const enc = new TextEncoder();

function makeZip(files: Array<{ path: string; text?: string; bytes?: Uint8Array; deflate?: boolean }>): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.path, 'utf8');
    const raw: Buffer = f.bytes ? Buffer.from(f.bytes) : Buffer.from(f.text ?? '', 'utf8');
    const method = f.deflate ? 8 : 0;
    const data: Buffer = f.deflate ? deflateRawSync(raw) : raw;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, eocd]));
}

function memo(time: string, contentHtml: string, extra = ''): string {
  return `<div class="memo"><div class="time">${time}</div><div class="content">${contentHtml}</div>${extra}</div>`;
}

describe('flomo 时间与正文解析', () => {
  it('解析 flomo 时间文本为本地时间戳，拒绝非法日期', () => {
    expect(parseFlomoDate('2024-03-05 08:15:03')).toBe(new Date(2024, 2, 5, 8, 15, 3).getTime());
    expect(parseFlomoDate(' 2024-03-05 08:15 ')).toBe(new Date(2024, 2, 5, 8, 15, 0).getTime());
    expect(parseFlomoDate('2024-02-30 00:00:00')).toBeNull();
    expect(parseFlomoDate('2024-13-01 00:00:00')).toBeNull();
    expect(parseFlomoDate('bad')).toBeNull();
  });

  it('解析卡片：段落/换行/实体/标签/链接/列表转纯文本，收集图片引用，标签可被 parseTags 识别', () => {
    const result = parseFlomoHtml(SAMPLE_HTML);
    expect(result.containers).toBe(2);
    expect(result.skipped).toEqual([]);
    expect(result.imageCount).toBe(1);
    expect(result.cards).toHaveLength(2);
    const first = result.cards[0]!;
    expect(first.createdAt).toBe(new Date(2024, 2, 5, 8, 15, 3).getTime());
    expect(first.content).toBe(
      '早上绕湖跑了 5 公里 & 看了樱花\n第二行 "引用"\n\n#跑步 #生活/晨间',
    );
    expect(first.images).toEqual([{ src: 'file/2024-03-05/a.png', path: null }]);
    expect(parseTags(first.content).map((t) => t.name)).toEqual(['跑步', '生活/晨间']);
    const second = result.cards[1]!;
    expect(second.content).toBe(
      '读了一篇文章 (https://example.com/post)\n\n- 要点一\n- 要点二\n\n链接 https://example.com/raw',
    );
    expect(second.images).toEqual([]);
  });

  it('传入图片解析器时把 src 映射到归档路径；远程地址与 data URL 不解析', () => {
    const html = [
      memo('2024-03-05 08:00:00', '<p>正文</p><div class="files"><img src="file/a.png"><img src="https://cdn.example.com/x.png"></div>'),
    ].join('');
    const result = parseFlomoHtml(html, (src) => (src.startsWith('file/') ? `archive/${src}` : null));
    expect(result.imageCount).toBe(2);
    expect(result.cards[0]!.images).toEqual([
      { src: 'file/a.png', path: 'archive/file/a.png' },
      { src: 'https://cdn.example.com/x.png', path: null },
    ]);
  });

  it('结构不匹配或非法条目只跳过并记录原因，不中断其他条目', () => {
    const html = [
      memo('2024-01-01 10:00:00', '<p>正常</p>'),
      memo('bad-time', '<p>坏时间</p>'),
      memo('2024-01-02 10:00:00', '<p>   </p>'),
      '<div class="memo"><div class="time">2024-01-03 10:00:00</div></div>',
      memo('2024-01-04 10:00:00', `<p>${'长'.repeat(10001)}</p>`),
    ].join('');
    const result = parseFlomoHtml(html);
    expect(result.cards.map((c) => c.content)).toEqual(['正常']);
    expect(result.skipped.map((s) => s.reason)).toEqual([
      '时间格式无法识别',
      '内容为空',
      '找不到正文',
      '超过 10000 字上限',
    ]);
  });

  it('没有 div.memo 的 HTML 在导入时抛出中文错误', async () => {
    await expect(parseFlomoSource('<html><body><div class="other">x</div></body></html>')).rejects.toThrow(
      '这不是 flomo 导出的 HTML 文件',
    );
  });
});

describe('flomo ZIP 读取与解析', () => {
  it('支持 deflate 压缩 ZIP 与多个 HTML 文件，按相对 HTML 目录解析图片字节', async () => {
    const zip = makeZip([
      { path: 'flomo/2024.html', text: memo('2024-03-05 08:00:00', '<p>第一条</p><img src="file/a.png">'), deflate: true },
      { path: 'flomo/2025.html', text: memo('2025-01-01 09:00:00', '<p>第二条</p>'), deflate: true },
      { path: 'flomo/file/a.png', bytes: new Uint8Array([1, 2, 3, 4]) },
      { path: 'flomo/__MACOSX/._2024.html', text: memo('2020-01-01 00:00:00', '<p>不应解析</p>') },
    ]);
    const files = await readZipAsync(zip);
    expect(files.map((f) => f.path)).toEqual([
      'flomo/2024.html',
      'flomo/2025.html',
      'flomo/file/a.png',
      'flomo/__MACOSX/._2024.html',
    ]);
    const parsed = await parseFlomoSource(zip);
    expect(parsed.htmlFiles).toBe(2);
    expect(parsed.cards.map((c) => c.content)).toEqual(['第一条', '第二条']);
    expect(parsed.imageCount).toBe(1);
    expect(parsed.cards[0]!.images).toEqual([{ src: 'file/a.png', path: 'flomo/file/a.png' }]);
    expect([...parsed.imageFiles.keys()]).toEqual(['flomo/file/a.png']);
    expect([...(parsed.imageFiles.get('flomo/file/a.png') ?? [])]).toEqual([1, 2, 3, 4]);
    const preview = planFlomoImport(parsed, []);
    expect(preview.readyImages).toBe(1);
    expect(preview.ignoredImages).toBe(0);
    expect(preview.newCards[0]!.assets.map((a) => a.path)).toEqual(['flomo/file/a.png']);
  });

  it('图片路径解析：./、URL 编码、唯一同名回退；远程地址与缺失文件计入未导入', async () => {
    const html = [
      memo('2024-03-05 08:00:00', '<p>一</p><img src="./pics/%E5%9B%BE.png">'),
      memo('2024-03-06 08:00:00', '<p>二</p><img src="nested/deep/b.png">'),
      memo('2024-03-07 08:00:00', '<p>三</p><img src="https://cdn.example.com/remote.png"><img src="file/missing.png">'),
    ].join('');
    const zip = makeZip([
      { path: 'export/index.html', text: html, deflate: true },
      { path: 'export/pics/图.png', bytes: new Uint8Array([9, 8, 7]) },
      { path: 'other/deep/b.png', bytes: new Uint8Array([6, 5]) },
    ]);
    const parsed = await parseFlomoSource(zip);
    expect(parsed.imageCount).toBe(4);
    expect(parsed.cards.map((c) => c.images.map((i) => i.path))).toEqual([
      ['export/pics/图.png'],
      ['other/deep/b.png'],
      [null, null],
    ]);
    const preview = planFlomoImport(parsed, []);
    expect(preview.readyImages).toBe(2);
    expect(preview.ignoredImages).toBe(2);
  });

  it('单卡图片最多随卡片导入 9 张，超出计数到未导入', async () => {
    const imgs = Array.from({ length: 11 }, (_, i) => `<img src="img/${i}.png">`).join('');
    const zip = makeZip([
      { path: 'export/index.html', text: memo('2024-03-05 08:00:00', `<p>多图</p>${imgs}`), deflate: true },
      ...Array.from({ length: 11 }, (_, i) => ({ path: `export/img/${i}.png`, bytes: new Uint8Array([i, 1, 2]) })),
    ]);
    const parsed = await parseFlomoSource(zip);
    const preview = planFlomoImport(parsed, []);
    expect(preview.newCards).toHaveLength(1);
    expect(preview.newCards[0]!.assets).toHaveLength(9);
    expect(preview.readyImages).toBe(9);
    expect(preview.ignoredImages).toBe(2);
  });

  it('ZIP 无 HTML 或损坏时抛出中文错误', async () => {
    const noHtml = makeZip([{ path: 'readme.txt', text: 'hi', deflate: true }]);
    await expect(parseFlomoSource(noHtml)).rejects.toThrow('压缩包里找不到 HTML 文件');
    await expect(parseFlomoSource(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).rejects.toThrow(
      '不是有效的 ZIP 文件',
    );
  });
});

describe('flomo 去重与导入预览计划', () => {
  function parsed(cards: Array<[string, string]>): FlomoParseResult {
    return {
      cards: cards.map(([time, content]) => {
        const createdAt = parseFlomoDate(time)!;
        return { createdAt, dateText: time, content, images: [] };
      }),
      skipped: [],
      imageFiles: new Map(),
      imageCount: 0,
      htmlFiles: 1,
    };
  }

  it('按创建时间 + 内容哈希去重：本地已有（含回收站）、同批重复、同内容不同时间', () => {
    const existing = [
      { createdAt: new Date(2024, 2, 5, 8, 15, 3).getTime(), content: '已有卡片' },
      { createdAt: new Date(2024, 2, 5, 8, 15, 3).getTime(), content: '已删除卡片' },
    ];
    const p = parsed([
      ['2024-03-05 08:15:03', '已有卡片'],
      ['2024-03-05 08:15:03', '已删除卡片'],
      ['2024-03-05 09:00:00', '新卡片'],
      ['2024-03-05 09:00:00', '新卡片'],
      ['2024-03-06 09:00:00', '新卡片'],
    ]);
    const preview = planFlomoImport(p, existing);
    expect(preview.parsedCount).toBe(5);
    expect(preview.duplicateCount).toBe(3);
    expect(preview.newCards.map((c) => `${c.dateText} ${c.content}`)).toEqual([
      '2024-03-05 09:00:00 新卡片',
      '2024-03-06 09:00:00 新卡片',
    ]);
    expect(flomoDedupeKey(1, ' a\r\nb ')).toBe(flomoDedupeKey(1, 'a\nb'));
    expect(contentHash('abc')).toHaveLength(16);
  });
});

describe('设置页 flomo 导入回调', () => {
  it('预览 → 确认导入：保留原始 createdAt、写入 dirty 卡片并触发刷新与同步', async () => {
    const store = new LocalStorageNoteStore(`test.flomo.${Math.random()}`);
    const transport: SyncTransport = {
      push: async () => ({ status: 200, body: { results: [], cursor: 0, limits: { push: 3, pull: 50 } } }),
      pull: async () => ({
        status: 200,
        body: { changes: [], nextCursor: 0, hasMore: false, minCursor: 0, limits: { push: 3, pull: 50 } },
      }),
      snapshot: async () => ({
        status: 200,
        body: { notes: [], setting: null, nextAfter: null, snapshotCursor: 0, hasMore: false, limits: { push: 3, pull: 50 } },
      }),
    };
    const engine = new SyncEngine({ store, transport, deviceId: 'device-1', newId: () => uuidv7() });
    let refreshed = 0;
    let scheduled = 0;
    const toasts: string[] = [];
    const cb = buildSettingsCallbacks({
      store,
      engine,
      baseUrlRef: { current: '' },
      setBaseUrl: () => {},
      setSyncEnabled: () => {},
      refreshSession: async () => null,
      setEmail: () => {},
      setDevices: () => {},
      setProtocolTooOld: () => {},
      setSyncError: () => {},
      setLastSyncAt: () => {},
      setTheme: () => {},
      runSync: async () => {},
      refresh: () => {
        refreshed += 1;
      },
      scheduleSync: () => {
        scheduled += 1;
      },
      showToast: (message) => {
        toasts.push(message);
      },
      backupNow: () => {},
      refreshBackups: () => {},
      clearImageCache: async () => 0,
      onStoreSwitch: () => {},
    });

    const preview = await cb.previewFlomoImport(enc.encode(SAMPLE_HTML));
    expect(preview.newCards).toHaveLength(2);
    expect(preview.duplicateCount).toBe(0);
    expect(preview.readyImages).toBe(0);
    expect(preview.ignoredImages).toBe(1);
    const progress: Array<[number, number]> = [];
    const imported = await cb.importFlomo(preview, (done, total) => progress.push([done, total]));
    expect(imported).toBe(2);
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ]);
    const notes = store.listNotes().sort((a, b) => a.createdAt - b.createdAt);
    expect(notes.map((n) => n.content)).toEqual([
      '早上绕湖跑了 5 公里 & 看了樱花\n第二行 "引用"\n\n#跑步 #生活/晨间',
      '读了一篇文章 (https://example.com/post)\n\n- 要点一\n- 要点二\n\n链接 https://example.com/raw',
    ]);
    expect(notes[0]!.createdAt).toBe(new Date(2024, 2, 5, 8, 15, 3).getTime());
    expect(notes[0]!.clientCreatedAt).toBe(notes[0]!.createdAt);
    expect(notes.every((n) => n.dirty && n.serverRev === 0 && n.neverSynced)).toBe(true);
    expect(refreshed).toBe(1);
    expect(scheduled).toBe(1);
    expect(toasts).toEqual(['已导入 2 张卡片']);

    const again = await cb.previewFlomoImport(enc.encode(SAMPLE_HTML));
    expect(again.newCards).toHaveLength(0);
    expect(again.duplicateCount).toBe(2);
  });
});
