/** 线性图标：1.75px 描边、currentColor，无外部依赖（控制首屏体积与视觉统一） */
interface IconProps {
  size?: number;
  className?: string;
}

export function base(size: number) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
}

export function IconList({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 6.5h16M4 12h16M4 17.5h10" />
    </svg>
  );
}

export function IconBook({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M12 6.5C10 5 7.5 4.5 4 4.5v14c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2v-14c-3.5 0-6 .5-8 2Z" />
      <path d="M12 6.5v14" />
    </svg>
  );
}

/** 灯：学习（一盏灯，照亮问题） */
export function IconLearn({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M8.5 4.5h7l2.5 7h-12l2.5-7Z" />
      <path d="M12 11.5V17M9 17h6M10 20h4" />
      <path d="M4.2 9.2 2.6 8.4M19.8 9.2 21.4 8.4" />
    </svg>
  );
}

export function IconCalendar({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </svg>
  );
}

export function IconShuffle({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M3 17h3.5c4.5 0 6.5-10 11-10H21" />
      <path d="M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5" />
    </svg>
  );
}

/** 罗盘：随机漫步的封面与小结（一枚指针，不设终点） */
export function IconCompass({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M15.6 8.4 13.4 13.4 8.4 15.6 10.6 10.6Z" />
    </svg>
  );
}


/** 折叠地图：认知地图（几片高地折成一页地形） */
export function IconMap({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" />
      <path d="M9 4.5v13M15 6.5v13" />
      <circle cx="12" cy="10.6" r="1.35" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** 轨迹：循迹步法（两枚节点，由一条弯线相连） */
export function IconRoute({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="6" cy="18" r="2.2" />
      <circle cx="18" cy="6" r="2.2" />
      <path d="M8.2 17.2c4.6-.6 1.6-6.2 4-8.4 1-1 2.2-1.4 3.6-1.4" />
    </svg>
  );
}

export function IconChart({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M5 20v-8M12 20V5M19 20v-5M3 20h18" />
    </svg>
  );
}

export function IconTrash({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5.5M14 11v5.5" />
    </svg>
  );
}

export function IconSliders({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 7h9M17.5 7H20M4 17h2.5M11 17h9" />
      <circle cx="15" cy="7" r="2.2" />
      <circle cx="8.5" cy="17" r="2.2" />
    </svg>
  );
}

export function IconSearch({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

export function IconMenu({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M5 9h14M5 15h14" />
    </svg>
  );
}

export function IconPin({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M9 4h6l-1 5.5 3 2.8V14H7v-1.7l3-2.8L9 4ZM12 14v6" />
    </svg>
  );
}

/** 排序：一上一下两支箭头（标签页「排序方式」菜单） */
export function IconSort({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M8 5v14M5 8l3-3 3 3M16 19V5M13 16l3 3 3-3" />
    </svg>
  );
}

/** 圆圈勾选：多选笔记 */
export function IconCheckCircle({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="m8.4 12.2 2.5 2.5 4.7-5" />
    </svg>
  );
}

/** 向下箭头落入托盘：导出 */
export function IconDownload({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M12 4v10M8 10.5l4 4 4-4M5 19.5h14" />
    </svg>
  );
}

export function IconMore({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="5" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconEdit({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4.5 19.5h4L19 9a2.12 2.12 0 0 0-3-3L5.5 16.5v3Z" />
      <path d="m14.5 7.5 2.5 2.5" />
    </svg>
  );
}

export function IconMove({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h4l2 2h7A1.5 1.5 0 0 1 20 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-10Z" />
      <path d="M8.5 13.5h7M13 11l2.5 2.5L13 16" />
    </svg>
  );
}

/** 标签：多选批量添加标签 */
export function IconTag({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 5.5v6.2l7.8 7.8 7.2-7.2L11.2 4.5H5.5A1.5 1.5 0 0 0 4 6v-.5ZM8.2 8.8h.01" />
    </svg>
  );
}

export function IconCopy({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
      <path d="M15.5 8.5V6.5A2 2 0 0 0 13.5 4.5h-7A2 2 0 0 0 4.5 6.5v7a2 2 0 0 0 2 2h2" />
    </svg>
  );
}

export function IconLink({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M10.5 13.5a4 4 0 0 0 5.66 0l2.83-2.83a4 4 0 0 0-5.66-5.66l-1.5 1.5" />
      <path d="M13.5 10.5a4 4 0 0 0-5.66 0l-2.83 2.83a4 4 0 0 0 5.66 5.66l1.5-1.5" />
    </svg>
  );
}

export function IconSync({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M20 11a8 8 0 0 0-14.3-4.3L4 8.5M4 4.5v4h4" />
      <path d="M4 13a8 8 0 0 0 14.3 4.3L20 15.5M20 19.5v-4h-4" />
    </svg>
  );
}

export function IconClose({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function IconChevron({ size = 12, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/** 实心小三角：标签树展开指示（默认朝下，折叠态由样式旋转 -90° 朝右） */
export function IconCaret({ size = 8, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" className={className} aria-hidden="true">
      <path d="M1.5 2.5h5L4 6.2z" fill="currentColor" stroke="currentColor" strokeWidth="0.8" strokeLinejoin="round" />
    </svg>
  );
}

export function IconCheck({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function IconCloud({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M7.5 18.5h9.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6 9.5a4.5 4.5 0 0 0 1.5 9Z" />
    </svg>
  );
}

/** 斜线划过的云：仅本机 / 未连接云端（同步状态图标） */
export function IconCloudOff({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M7.5 18.5h9.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6 9.5a4.5 4.5 0 0 0 1.5 9Z" />
      <path d="M4.5 4.5l15 15" />
    </svg>
  );
}

export function IconArchive({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="4" y="5" width="16" height="4" rx="1.2" />
      <path d="M5.5 9v9A1.5 1.5 0 0 0 7 19.5h10a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4" />
    </svg>
  );
}

export function IconKeyboard({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="3.5" y="6.5" width="17" height="11" rx="2.2" />
      <path d="M7 10h.01M10.5 10h.01M14 10h.01M17 10h.01M8 14h8" />
    </svg>
  );
}

export function IconShield({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M12 4 5.5 6.5v5c0 3.8 2.7 6.7 6.5 8 3.8-1.3 6.5-4.2 6.5-8v-5L12 4Z" />
      <path d="m9.2 12 2 2 3.6-3.8" />
    </svg>
  );
}

export function IconLock({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="5.5" y="10.5" width="13" height="9" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </svg>
  );
}

export function IconMonitor({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="4" y="5" width="16" height="11" rx="2" />
      <path d="M9 20h6M12 16v4" />
    </svg>
  );
}

/** 眼睛：显示密码 */
export function IconEye({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M2.8 12c2-3.6 5.2-5.5 9.2-5.5s7.2 1.9 9.2 5.5c-2 3.6-5.2 5.5-9.2 5.5s-7.2-1.9-9.2-5.5Z" />
      <circle cx="12" cy="12" r="2.6" />
    </svg>
  );
}

/** 划掉的眼睛：隐藏密码 */
export function IconEyeOff({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 4.5 20 19.5" />
      <path d="M9.9 6.7c.7-.1 1.4-.2 2.1-.2 4 0 7.2 1.9 9.2 5.5-1 1.8-2.5 3.2-4.3 4.1" />
      <path d="M6.7 8.3C4.9 9.3 3.6 10.6 2.8 12c2 3.6 5.2 5.5 9.2 5.5 1.2 0 2.3-.2 3.4-.5" />
      <path d="M10.2 10.2a2.6 2.6 0 0 0 3.6 3.6" />
    </svg>
  );
}

export function IconImage({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.25" />
      <path d="m4.5 16.5 4.2-4.2a1.4 1.4 0 0 1 2 0l3 3 1.6-1.6a1.4 1.4 0 0 1 2 0l3.2 3.2" />
    </svg>
  );
}

export function IconDatabase({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <ellipse cx="12" cy="5.5" rx="7" ry="2.8" />
      <path d="M5 5.5v6.2c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8V5.5" />
      <path d="M5 11.7v6.2c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8v-6.2" />
    </svg>
  );
}

export function IconArrowLeft({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function IconArrowRight({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** 向上箭头：应用更新入口（有新版 / 下载中 / 重启以升级） */
export function IconArrowUp({ size = 14, className }: IconProps) {
  return <svg {...base(size)} className={className} strokeWidth={2.2}><path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" /></svg>;
}

export function IconHome({ size = 15, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1Z" />
    </svg>
  );
}

export function IconSend({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M20.5 3.5 10.5 13.5M20.5 3.5l-6.2 17-3.8-7-7-3.8 17-6.2Z" />
    </svg>
  );
}

export function IconSpark({ size = 12, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M12 3c.6 4.6 3.4 7.4 8 8-4.6.6-7.4 3.4-8 8-.6-4.6-3.4-7.4-8-8 4.6-.6 7.4-3.4 8-8Z" />
    </svg>
  );
}

export function IconSparkles({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M11 3c.5 4 2.5 6 6.5 6.5-4 .5-6 2.5-6.5 6.5-.5-4-2.5-6-6.5-6.5C8.5 9 10.5 7 11 3Z" />
      <path d="M18.5 15.5c.25 1.7 1.05 2.5 2.75 2.75-1.7.25-2.5 1.05-2.75 2.75-.25-1.7-1.05-2.5-2.75-2.75 1.7-.25 2.5-1.05 2.75-2.75Z" />
    </svg>
  );
}

export function IconInfo({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8v.2" />
    </svg>
  );
}

export function IconRestore({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.5" />
      <path d="M4 4.5v4h4" />
    </svg>
  );
}

export function IconHistory({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.5" />
      <path d="M4 4.5v4h4M12 8v4l2.5 1.5" />
    </svg>
  );
}

/* ---------- 富文本编辑与 @提及 ---------- */

export function IconBold({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} strokeWidth={2.1}>
      <path d="M8 5.5h4.5a3.2 3.2 0 0 1 0 6.4H8zM8 11.9h5.4a3.3 3.3 0 0 1 0 6.6H8z" />
    </svg>
  );
}

export function IconUnderline({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M7.5 5.5v6a4.5 4.5 0 0 0 9 0v-6M6 19.5h12" />
    </svg>
  );
}

export function IconStrike({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M16.4 8.3c-.6-1.7-2.2-2.8-4.4-2.8-2.3 0-3.9 1.2-3.9 3 0 1.1.5 1.9 1.7 2.5M7.6 15.7c.6 1.8 2.3 2.8 4.5 2.8 2.3 0 4-1.2 4-3 0-.9-.3-1.6-1-2.1M4.5 12h15" />
    </svg>
  );
}

export function IconBulletList({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
      <circle cx="4.5" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="17.5" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconOrderedList({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M10 6.5h10M10 12h10M10 17.5h10" />
      <path d="M4 4.8 5.1 4v3.4M3.7 7.4h2.7M3.7 11.2c.2-.5.6-.8 1.2-.8.6 0 1 .3 1 .8 0 .6-.5 1-1.4 1.9h1.6M3.7 16.2c.2-.4.6-.6 1.1-.6.6 0 1 .3 1 .8 0 .4-.3.7-.7.8.5.1.8.4.8.9 0 .6-.5 1-1.1 1-.5 0-.9-.2-1.2-.6" strokeWidth={1.35} />
    </svg>
  );
}

/** 分割线（独占一行的 `---`） */
export function IconDivider({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 12h16M7.5 7.5h9M7.5 16.5h9" />
    </svg>
  );
}

export function IconFormat({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="m4.5 18 4.2-12h1.2l4.2 12M6.2 14h6" />
      <path d="M15.4 13.2c.4-.8 1.1-1.2 2-1.2 1.3 0 2 .8 2 2.1V18M19.4 15.6c-1.8 0-3 .5-3 1.5 0 .7.5 1.1 1.3 1.1.9 0 1.7-.6 1.7-1.6Z" />
    </svg>
  );
}

export function IconAt({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M15.2 12v1.3a2.2 2.2 0 0 0 4.4 0V12a7.6 7.6 0 1 0-3 6.1" />
    </svg>
  );
}

/** 六点拖动把手（标签排序弹窗） */
export function IconGrip({ size = 14, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" className={className} aria-hidden="true">
      <g fill="currentColor">
        <circle cx="5" cy="3.5" r="1.15" />
        <circle cx="9" cy="3.5" r="1.15" />
        <circle cx="5" cy="7" r="1.15" />
        <circle cx="9" cy="7" r="1.15" />
        <circle cx="5" cy="10.5" r="1.15" />
        <circle cx="9" cy="10.5" r="1.15" />
      </g>
    </svg>
  );
}

/** 放大（原图查看器底栏） */
export function IconZoomIn({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M10.5 7.5v6M7.5 10.5h6M15.5 15.5 20 20" />
    </svg>
  );
}

/** 缩小（原图查看器底栏） */
export function IconZoomOut({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M7.5 10.5h6M15.5 15.5 20 20" />
    </svg>
  );
}

/** 顺时针旋转（原图查看器底栏） */
export function IconRotate({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M20 11a8 8 0 1 1-2.6-5.9L20 7" />
      <path d="M20 3.5V7h-3.5" />
    </svg>
  );
}

/** 还原到适应窗口（原图查看器底栏） */
export function IconFit({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" />
    </svg>
  );
}
