import type { ToastItem } from '../types/vision';

interface ToastContainerProps {
  toasts: ToastItem[];
}

export function ToastContainer({ toasts }: ToastContainerProps) {
  const styles: Record<ToastItem['type'], string> = {
    info: 'bg-[#11151e]/95 border-cyan-500/50 text-cyan-100',
    success: 'bg-[#11151e]/95 border-emerald-500/50 text-emerald-100',
    warning: 'bg-[#11151e]/95 border-amber-500/50 text-amber-100',
    error: 'bg-[#11151e]/95 border-rose-500/50 text-rose-100',
  };

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full px-4 sm:px-0"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto px-4 py-3 rounded-xl border backdrop-blur-md shadow-2xl text-xs font-medium transition-all duration-200 ${styles[toast.type]}`}
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}
