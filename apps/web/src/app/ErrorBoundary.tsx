/** 全局渲染错误兜底：组件树抛错时显示可恢复说明与刷新按钮，避免整页白屏。 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { COPY } from '../design/copy.ts';

interface Props {
  children: ReactNode;
}

interface State {
  crashed: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('note_render_error', error, info.componentStack ?? '');
  }

  private reload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.crashed) return this.props.children;
    return (
      <main className="empty-state" role="alert">
        <div>{COPY.appCrashTitle}</div>
        <div className="empty-state-hint">{COPY.appCrashDesc}</div>
        <div>
          <button type="button" className="btn-primary" onClick={this.reload}>
            {COPY.appCrashReload}
          </button>
        </div>
      </main>
    );
  }
}
