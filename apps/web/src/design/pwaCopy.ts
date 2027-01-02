/**
 * 添加到主屏的浏览器引导步骤（M199-01）：iOS Safari / macOS Safari / App 内置浏览器没有安装事件，
 * 只能给出可照做的手动步骤。仅设置 › 通用（懒加载）引用，不并入首屏 COPY。
 */
export const PWA_INSTALL_GUIDE = {
  stepsLabel: '添加到主屏的步骤',
  /** iOS / iPadOS：Safari 与第三方浏览器共用系统分享菜单 */
  ios: [
    '点浏览器里的「分享」按钮（方框带向上箭头）',
    '在菜单里选「添加到主屏幕」',
    '点右上角「添加」，主屏上就会出现 note 图标',
  ],
  /** macOS Safari 17 及以上：把网页存成程序坞里的独立应用 */
  safari: ['点菜单栏的「文件」', '选「添加到程序坞…」', '点「添加」，之后从程序坞或启动台打开 note'],
} as const;
