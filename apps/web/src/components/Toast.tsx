export interface ToastState {
  message: string;
  actionLabel?: string;
  action?: () => void;
}

export function ToastView({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  return (
    <div role="status" aria-live="polite" className="toast toast-in">
      <span className="max-w-[420px]">{toast.message}</span>
      {toast.actionLabel && toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.();
            onDismiss();
          }}
          className="toast-action"
        >
          {toast.actionLabel}
        </button>
      )}
    </div>
  );
}