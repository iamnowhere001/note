/** 首启轻提示专属文案（本机一次性提示，不引导多步流程、不写用户数据） */
export const FIRST_RUN_COPY = {
  hintLabel: '首次使用提示',
  dismiss: '知道了',
} as const;

/** 一行轻提示：告诉新用户现在写、怎么发、以后去哪找（快捷键随平台） */
export function firstRunHintText(modifier: string): string {
  return `直接写下第一句：Enter 换行，${modifier} Enter 记下。以后按 ${modifier} K 随时找回。`;
}
