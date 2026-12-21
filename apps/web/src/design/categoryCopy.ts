/** 「全部笔记」侧栏分类筛选专属文案（并入 COPY，避免 copy.ts 触达 600 行红线） */
export const CATEGORY_COPY = {
  categoryUntagged: '无标签',
  categoryImage: '有图片',
  categoryLink: '有链接',
  categoryExpand: '展开分类',
  categoryCollapse: '收起分类',
  categoryFilterLabel: '分类筛选',
  categoryFilterClear: '清除筛选',
  categoryEmpty: '这个分类下还没有笔记。',
  categoryEmptyHint: '换个分类看看，或回到全部笔记。',
  categoryBack: '回到全部笔记',
} as const;

/** 侧栏分类筛选标题（与路由键一一对应） */
export function categoryLabel(key: 'untagged' | 'has-image' | 'has-link'): string {
  if (key === 'untagged') return CATEGORY_COPY.categoryUntagged;
  return key === 'has-image' ? CATEGORY_COPY.categoryImage : CATEGORY_COPY.categoryLink;
}
