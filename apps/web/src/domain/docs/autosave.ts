/** 自动保存调度（M68-02 / 设计 §8.4）：400ms 防抖、未编辑不写盘、flush 立即落库。 */

export const DOCS_AUTOSAVE_MS = 400;

export interface AutosaveTimers {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

export interface AutoSaverOptions {
  delayMs?: number;
  timers?: AutosaveTimers;
}

/**
 * 只记录「待保存的载荷」；flush 时若与上次保存的完全相同则跳过。
 * 首次打开未编辑时 dirty 为 false，不会写盘。
 */
export class DocsAutoSaver<T> {
  private timer: unknown = null;
  private pending: { value: T } | null = null;
  private lastSaved: T | null = null;
  private readonly delayMs: number;
  private readonly timers: AutosaveTimers;
  private readonly save: (value: T) => boolean | void;
  private readonly equal: (a: T, b: T) => boolean;

  constructor(save: (value: T) => boolean | void, equal: (a: T, b: T) => boolean, baseline: T | null = null, opts?: AutoSaverOptions) {
    this.save = save;
    this.equal = equal;
    this.lastSaved = baseline;
    this.delayMs = opts?.delayMs ?? DOCS_AUTOSAVE_MS;
    this.timers = opts?.timers ?? {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    };
  }

  /** 有新编辑：防抖计时，到期落库；与已保存内容相同则不排期，并丢弃之前排期但未落库的编辑（如 ⌘Z 改回原样） */
  schedule(value: T): void {
    if (this.lastSaved !== null && this.equal(this.lastSaved, value)) {
      this.cancel();
      return;
    }
    this.pending = { value };
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      this.flush();
    }, this.delayMs);
  }

  /**
   * 立即落库（失焦/切路由/隐藏/退出编辑）；无待保存则什么都不做。
   * 保存回调返回 false 或抛错时视为失败：保留待保存内容、不推进已保存基线，下次 flush 可重试。
   */
  flush(): boolean {
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
    const pending = this.pending;
    this.pending = null;
    if (!pending) return false;
    if (this.lastSaved !== null && this.equal(this.lastSaved, pending.value)) return false;
    let ok = true;
    try {
      ok = this.save(pending.value) !== false;
    } catch {
      ok = false;
    }
    if (!ok) {
      this.pending = pending;
      return false;
    }
    this.lastSaved = pending.value;
    return true;
  }

  /** 丢弃未落库的编辑（如组件卸载时已在别处保存） */
  cancel(): void {
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
    this.pending = null;
  }

  get dirty(): boolean {
    return this.pending !== null;
  }
}
