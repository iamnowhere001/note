/**
 * 桌面端应用内更新入口：侧栏品牌行图标组里的圆形更新徽标，悬停墨色气泡给出提示。
 * 有新版本（金底箭头）→ 下载中（进度环）→ 正在安装（旋转）→ 就绪（绿底白箭头，悬停「重启以升级到 X」，点击直接重启）；
 * 下载失败（警示色）点击展开浮层给出原因与重试；关闭浮层不打断下载。
 * 重启后一次性确认「已更新到 vX」，点击展开浮层查看更新内容并关闭。
 * 更新是罕见事件，仅桌面端渲染；徽标样式见 updateIndicatorStyles.ts（内联，避免进入首屏 CSS 预算）。
 * 浮层面板在 UpdatePanels.tsx。
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  COPY,
  updateAvailableTitle,
  updateDownloadingBadge,
  updateDownloadingTitle,
  updateErrorDesc,
  updateInstalledTitle,
  updateInstallingTitle,
  updateProgressSummary,
  updateReadyTitle,
  updateRestartTip,
} from '../../design/copy.ts';
import {
  updateEtaSeconds,
  updateProgressPercent,
  type DesktopUpdateState,
} from '../../domain/about/update.ts';
import { dismissInstalledNotice, restartDesktopUpdate, useDesktopUpdate } from '../../hooks/useDesktopUpdate.ts';
import { IconArrowUp, IconCheck, IconSync } from '../icons/Icon.tsx';
import { InstalledPanel, UpdateStatePanel } from './UpdatePanels.tsx';
import {
  POP_GAP,
  POP_WIDTH,
  VIEWPORT_MARGIN,
  badgeCoreStyle,
  badgeErrorStyle,
  badgeReadyStyle,
  badgeRingStyle,
  badgeSoftStyle,
  badgeStyle,
  popStyle,
  srOnly,
} from './updateIndicatorStyles.ts';

interface PopPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

/** 是否有待处理或进行中的更新（可收起：稍后 / 下次启动生效） */
function isActionable(update: DesktopUpdateState): boolean {
  const { phase, version } = update;
  if (!version || update.dismissed) return false;
  return (
    phase === 'available' ||
    phase === 'downloading' ||
    phase === 'installing' ||
    phase === 'ready' ||
    (phase === 'error' && update.error?.stage === 'download')
  );
}

export function UpdateIndicator() {
  const update = useDesktopUpdate();
  const { phase, version, installed } = update;
  const actionable = isActionable(update);
  const visible = actionable || installed !== null;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<PopPosition | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPos(null);
    if (returnFocus) btnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (visible) return;
    setOpen(false);
    setPos(null);
  }, [visible]);

  useLayoutEffect(() => {
    if (!open || !visible) return;
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.min(POP_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2);
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.right - width, window.innerWidth - width - VIEWPORT_MARGIN));
    const top = rect.bottom + POP_GAP;
    setPos({ left, top, width, maxHeight: Math.max(180, window.innerHeight - top - VIEWPORT_MARGIN) });
  }, [open, visible]);

  useEffect(() => {
    if (!open || !pos) return;
    const inside = (target: EventTarget | null) => {
      const node = target as Node | null;
      return !!node && (panelRef.current?.contains(node) || btnRef.current?.contains(node));
    };
    const onPointer = (e: PointerEvent) => {
      if (!inside(e.target)) close(false);
    };
    const onFocusIn = (e: FocusEvent) => {
      if (!inside(e.target)) close(false);
    };
    const onDismiss = () => close(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('resize', onDismiss);
    window.addEventListener('scroll', onDismiss);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('scroll', onDismiss);
    };
  }, [open, pos, close]);

  // 阶段变化时把焦点拉回面板（如点「下载更新」后原按钮消失），百分比刷新不抢焦点
  const focusKey = `${phase}:${update.error?.stage ?? ''}:${update.error?.code ?? ''}`;
  useEffect(() => {
    if (!open || !pos) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [open, pos, focusKey]);

  const failed = phase === 'error' && update.error?.stage === 'download';
  const errorCode = update.error?.code ?? 'unknown';
  const percent = updateProgressPercent(update.downloaded, update.total);
  const etaSeconds = updateEtaSeconds(update.downloaded, update.total, update.speedBps);
  const progressText = updateProgressSummary(percent, update.downloaded, update.total, update.speedBps, etaSeconds);
  const hasProgress = update.downloaded > 0 || update.total !== null;

  let tip = '';
  let liveText = '';
  if (actionable && version) {
    if (phase === 'available') {
      tip = updateAvailableTitle(version);
      liveText = tip;
    } else if (phase === 'downloading') {
      tip = updateDownloadingBadge(percent);
      liveText = updateDownloadingTitle(version);
    } else if (phase === 'installing') {
      tip = COPY.updateIndicatorInstalling;
      liveText = updateInstallingTitle(version);
    } else if (phase === 'ready') {
      tip = updateRestartTip(version);
      liveText = updateReadyTitle(version);
    } else if (failed) {
      tip = COPY.updateIndicatorFailed;
      liveText = `${COPY.updateFailedTitle}：${updateErrorDesc('download', errorCode)}`;
    }
  } else if (installed) {
    tip = updateInstalledTitle(installed.version);
    liveText = tip;
  }

  if (!visible) return null;
  const downloading = actionable && phase === 'downloading';
  const installing = actionable && phase === 'installing';
  const ready = actionable && phase === 'ready';
  const done = !actionable && installed !== null;
  const showPanel = open && pos !== null;
  const toneStyle = failed ? badgeErrorStyle : ready ? badgeReadyStyle : badgeSoftStyle;
  const glyph = downloading ? (
    <IconArrowUp size={11} />
  ) : installing ? (
    <IconSync size={13} className="animate-spin motion-reduce:animate-none" />
  ) : done ? (
    <IconCheck size={13} />
  ) : (
    <IconArrowUp size={13} />
  );

  const onPanelKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close(true);
  };

  return (
    <>
      <span role="status" aria-live="polite" style={srOnly}>
        {liveText}
      </span>
      <button
        ref={btnRef}
        type="button"
        className="icon-btn sidebar-icon side-tip-host"
        aria-label={`${COPY.updateRegionLabel}：${tip}`}
        aria-haspopup={ready ? undefined : 'dialog'}
        aria-expanded={ready ? undefined : open}
        aria-controls={showPanel ? panelId : undefined}
        onClick={() => {
          if (ready) {
            restartDesktopUpdate();
            return;
          }
          setOpen((value) => !value);
        }}
      >
        <span style={{ ...badgeStyle, ...(downloading ? undefined : toneStyle) }} aria-hidden="true">
          {downloading && (
            <span
              className={percent === null ? 'animate-spin motion-reduce:animate-none' : undefined}
              style={badgeRingStyle(percent)}
            />
          )}
          {downloading ? <span style={badgeCoreStyle}>{glyph}</span> : glyph}
        </span>
        <span className="side-tip" aria-hidden="true">
          {tip}
        </span>
      </button>
      {showPanel &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={COPY.updateRegionLabel}
            tabIndex={-1}
            className="pop-in"
            style={{ ...popStyle, left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxHeight }}
            onKeyDown={onPanelKeyDown}
          >
            {actionable && version ? (
              <UpdateStatePanel
                update={update}
                version={version}
                percent={percent}
                progressText={progressText}
                hasProgress={hasProgress}
                onClose={() => close(false)}
              />
            ) : installed ? (
              <InstalledPanel
                notice={installed}
                onDismiss={() => {
                  close(false);
                  dismissInstalledNotice();
                }}
              />
            ) : null}
          </div>,
          document.body,
        )}
    </>
  );
}