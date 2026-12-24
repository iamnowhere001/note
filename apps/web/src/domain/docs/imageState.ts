/** 附件/外链图片加载状态机（M67-02）：三态 + 是否可重试。 */

export type ImagePhase = 'loading' | 'ready' | 'error' | 'blocked';

export interface ImageLoadInput {
  url: string | null;
  error: string | null;
  blocked: boolean;
}

export function imagePhase(input: ImageLoadInput): ImagePhase {
  if (input.url) return 'ready';
  if (input.error) return 'error';
  if (input.blocked) return 'blocked';
  return 'loading';
}

/** 失败与「未自动加载」都可以点击重试/单独加载 */
export function imageRetryable(phase: ImagePhase): boolean {
  return phase === 'error' || phase === 'blocked';
}
