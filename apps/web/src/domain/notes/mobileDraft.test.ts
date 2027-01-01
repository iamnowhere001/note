import { describe, expect, it } from 'vitest';
import { MOBILE_DRAFT_PREFIX, mobileDraftPreview } from './mobileDraft.ts';
import { mobileDockDraftPreview } from '../../design/copy.ts';

describe('手机输入坞草稿摘要（M185-04）', () => {
  it('无草稿或只有默认标签种子时返回空串', () => {
    expect(mobileDraftPreview('main', undefined, () => null)).toBe('');
    expect(mobileDraftPreview('main', undefined, () => '   ')).toBe('');
    expect(mobileDraftPreview('tag:reading', 'reading', () => '#reading')).toBe('');
  });

  it('取首行并截到 24 字，带「继续写：」前缀；标签页默认标签行不计入摘要', () => {
    const text = '今天在项目里把离线同步的退避逻辑又捋了一遍，发现指数退避上限可以再调一调';
    const read = (key: string) => (key === `${MOBILE_DRAFT_PREFIX}main` ? text : null);
    const preview = mobileDraftPreview('main', undefined, read);
    expect(preview.startsWith('继续写：今天在项目里')).toBe(true);
    expect(preview.endsWith('…')).toBe(true);
    expect(preview.replace('继续写：', '')).toHaveLength(25);
    expect(mobileDockDraftPreview('短句\n第二行')).toBe('继续写：短句 第二行');
    const tagPreview = mobileDraftPreview('tag:reading', 'reading', () => '#reading\n读到一半的想法');
    expect(tagPreview).toBe('继续写：读到一半的想法');
  });
});
