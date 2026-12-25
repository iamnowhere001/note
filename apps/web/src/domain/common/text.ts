/** 领域层共享文本工具：确定性哈希与按码点截断。 */

/** FNV-1a 32 位：缓存键、确定性轮换与布局抖动共用（零依赖、跨端稳定） */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 按 Unicode 码点截断；超出上限时追加省略号，不拆开代理对 */
export function truncate(text: string, max: number): string {
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : text;
}
