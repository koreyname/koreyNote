import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../types';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const KIND_STYLES: Record<
  ToastItem['kind'],
  { icon: typeof CheckCircle2; accent: string; border: string }
> = {
  success: {
    icon: CheckCircle2,
    accent: 'text-paper-accent',
    border: 'border-paper-accent/30',
  },
  error: {
    icon: AlertCircle,
    accent: 'text-[var(--danger)]',
    border: 'border-[var(--danger)]/35',
  },
  warning: {
    icon: AlertTriangle,
    accent: 'text-[var(--warn)]',
    border: 'border-[var(--warn)]/35',
  },
  info: {
    icon: Info,
    accent: 'text-paper-muted',
    border: 'border-paper-border',
  },
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
      className="print:hidden fixed right-4 z-[60] flex flex-col gap-2 w-full max-w-[360px] pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const config = KIND_STYLES[toast.kind];
        const Icon = config.icon;
        return (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto animate-fade-slide-in flex items-start gap-2.5 rounded-xl bg-paper-elevated border ${config.border} px-3.5 py-2.5 text-sm text-paper-ink shadow-sm`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${config.accent}`} aria-hidden="true" />
            <p className="flex-1 leading-snug break-words">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="关闭提示"
              className="p-0.5 -mr-1 rounded-md text-paper-faint hover:text-paper-ink hover:bg-paper-hover transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
