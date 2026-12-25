/** 写作模式编辑器助手（M68-04 拆出）：组合打字机滚动与段落聚焦 DOM 更新，供所见即所得编辑器调用。 */
import { centersCaretOnKey } from '../../../domain/docs/typewriter.ts';
import type { EditorView } from '@milkdown/kit/prose/view';
import type { ParaFocusControl } from './paragraphFocusDom.ts';
import { TypewriterController } from './typewriterController.ts';

export class WritingAssist {
  readonly control: ParaFocusControl = { active: false, scrolling: false };
  private readonly tw = new TypewriterController(() => this.typewriter);
  private typewriter = false;
  private scrollTimer = 0;

  constructor(private readonly getView: () => EditorView | null) {}

  sync(typewriter: boolean, paragraphFocus: boolean): void {
    this.typewriter = typewriter;
    this.control.active = paragraphFocus;
    this.refreshPara();
    if (typewriter) this.schedule();
  }

  schedule(): void {
    const view = this.getView();
    if (view) this.tw.schedule(view);
  }

  /** 触发一次空事务让 ProseMirror 插件重算段落聚焦装饰 */
  refreshPara(): void {
    const view = this.getView();
    if (!view || !view.state) return;
    try {
      view.dispatch(view.state.tr);
    } catch {
      // 编辑器尚未就绪：下一次用户操作会带着最新控制状态重算装饰
    }
  }

  onKeyDown(e: { key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; isComposing?: boolean }): void {
    if (centersCaretOnKey(e)) this.schedule();
  }

  onPaste(): void {
    this.schedule();
  }

  onWheel(): void {
    this.tw.cancel();
  }

  composing(on: boolean): void {
    this.tw.setComposing(on);
  }

  onScroll(): void {
    if (!this.control.active) return;
    // 滚动期间只派发一次空事务（进入「滚动中」），停顿 160ms 后再恢复段落聚焦
    if (!this.control.scrolling) {
      this.control.scrolling = true;
      this.refreshPara();
    }
    window.clearTimeout(this.scrollTimer);
    this.scrollTimer = window.setTimeout(() => {
      this.control.scrolling = false;
      this.refreshPara();
    }, 160);
  }

  dispose(): void {
    window.clearTimeout(this.scrollTimer);
    this.tw.cancel();
  }
}
