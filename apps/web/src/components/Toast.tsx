export interface ToastState {
  message: string;
  actionLabel?: string;
  action?: () => void;
}

export function ToastView({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="toast-in fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-2 text-[13px] text-[var(--ink)] shadow-[var(--shadow-overlay)]"
    >
      <span className="max-w-[420px]">{toast.message}</span>
      {toast.actionLabel && toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.();
            onDismiss();
          }}
          className="shrink-0 font-medium text-[var(--accent)] hover:underline"
        >
          {toast.actionLabel}
        </button>
      )}
    </div>
  );
}
