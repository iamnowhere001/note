import { describe, expect, it } from 'vitest';
import {
  DOCS_IMAGE_LIMITS,
  attachmentImageMarkdown,
  base64ToBytes,
  dataImageToFile,
  extractAttachmentIds,
  extractDataImages,
  planImageBatch,
} from './assets.ts';

function file(name: string, size: number, type = 'image/png') {
  return { name, size, type };
}

describe('文档图片附件规则（M68-03）', () => {
  it('从正文按首次出现顺序去重提取 attachment id，忽略非 attachment 引用', () => {
    const md = '![a](attachment:id-1)\n\n![b](https://x/y.png)\n\n![c](attachment:id-2) 与 [链接](attachment:id-1)';
    expect(extractAttachmentIds(md)).toEqual(['id-1', 'id-2']);
    expect(extractAttachmentIds('无图')).toEqual([]);
  });

  it('单张 >10MB、非图片、超 20 张、超 20MB、超 30 附件名额都会被拒绝并给出原因', () => {
    expect(DOCS_IMAGE_LIMITS.maxSingleBytes).toBe(10 * 1024 * 1024);
    const huge = planImageBatch([file('huge.png', DOCS_IMAGE_LIMITS.maxSingleBytes + 1)], 0);
    expect(huge.accepted).toEqual([]);
    expect(huge.rejected[0]?.reason).toBe('too_large');

    const html = planImageBatch([file('x.txt', 10, 'text/plain')], 0);
    expect(html.rejected[0]?.reason).toBe('not_image');

    const many = Array.from({ length: 21 }, (_, i) => file(`p${i}.png`, 100));
    const manyPlan = planImageBatch(many, 0);
    expect(manyPlan.accepted).toHaveLength(20);
    expect(manyPlan.rejected).toEqual([{ file: many[20], reason: 'too_many' }]);

    const heavy = Array.from({ length: 5 }, (_, i) => file(`b${i}.png`, 4.5 * 1024 * 1024));
    const heavyPlan = planImageBatch(heavy, 0);
    expect(heavyPlan.accepted).toHaveLength(4);
    expect(heavyPlan.rejected[0]?.reason).toBe('total_too_large');

    const room = planImageBatch([file('a.png', 10), file('b.png', 10)], 29);
    expect(room.accepted).toHaveLength(1);
    expect(room.rejected[0]?.reason).toBe('attachment_limit');
  });

  it('生成 Markdown 图片引用并清理 alt 中的方括号与换行', () => {
    expect(attachmentImageMarkdown('abc-1', '图 [1]\n说明')).toBe('![图 1 说明](attachment:abc-1)');
    expect(attachmentImageMarkdown('abc-1', '  ')).toBe('![图片](attachment:abc-1)');
  });

  it('提取 HTML 中 data: 图片并转回 File；其余 HTML 保留', () => {
    const html = '<p>前<img alt="x" src="data:image/png;base64,iVBORw0KGgo=">后</p>';
    const { images, rest } = extractDataImages(html);
    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({ mime: 'image/png', name: '粘贴图片-1' });
    expect(rest).toBe('<p>前后</p>');
    expect([...base64ToBytes(images[0]!.base64)].length).toBe(8);
    const f = dataImageToFile(images[0]!);
    expect(f.name).toBe('粘贴图片-1');
    expect(f.type).toBe('image/png');
  });
});
