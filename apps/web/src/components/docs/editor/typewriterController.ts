/** 打字机模式滚动控制器（M68-04）：只改滚动位置；滚轮打断、reduced-motion 直接到位、超一屏直接跳。 */
import { canCenterCaret, shouldJumpDirectly, typewriterTarget } from '../../../domain/docs/typewriter.ts';

export interface CaretViewLike {
  state: { selection: { empty: boolean; head: number } };
  coordsAtPos(pos: number): { top: number; bottom: number };
}

export class TypewriterController {
  private raf = 0;
  private composing = false;

  constructor(private readonly enabled: () => boolean) {}

  setComposing(on: boolean): void {
    this.composing = on;
  }

  center(view: CaretViewLike): void {
    if (!this.enabled() || typeof window === 'undefined') return;
    if (!view || !view.state || typeof view.coordsAtPos !== 'function') return;
    const sel = view.state.selection;
    if (!canCenterCaret({ empty: sel.empty, composing: this.composing })) return;
    let coords: { top: number; bottom: number };
    try {
      coords = view.coordsAtPos(sel.head);
    } catch {
      return;
    }
    const docHeight = document.documentElement.scrollHeight;
    const viewportHeight = window.innerHeight;
    const caretY = window.scrollY + (coords.top + coords.bottom) / 2;
    const target = typewriterTarget({ caretY, viewportHeight, docHeight });
    const current = window.scrollY;
    if (Math.abs(target - current) < 1) return;
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || shouldJumpDirectly(current, target, viewportHeight)) {
      this.cancel();
      window.scrollTo(0, target);
      return;
    }
    this.animate(target);
  }

  schedule(view: CaretViewLike): void {
    if (!this.enabled()) return;
    const run = () => this.center(view);
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(run);
    else run();
  }

  /** 用户手滚：立即取消进行中的平滑滚动，不拉回 */
  cancel(): void {
    if (this.raf !== 0 && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private animate(target: number): void {
    this.cancel();
    let cur = window.scrollY;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      cur += (target - cur) * (1 - Math.exp(-dt / 70));
      if (Math.abs(target - cur) < 0.6) {
        window.scrollTo(0, target);
        this.raf = 0;
        return;
      }
      window.scrollTo(0, cur);
      this.raf = window.requestAnimationFrame(step);
    };
    this.raf = window.requestAnimationFrame(step);
  }
}
