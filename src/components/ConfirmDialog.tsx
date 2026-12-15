import { useEffect, useRef } from "react";
import { AlertCircle } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  variant = "primary",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161E3F]/40 backdrop-blur-[1px] p-4"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-md)] p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              variant === "danger"
                ? "bg-[var(--status-critical-bg)] text-[var(--status-critical)]"
                : "bg-[var(--surface-raised)] text-[var(--ink-panel)]"
            }`}
          >
            <AlertCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2
              id="confirm-dialog-title"
              className="font-display text-base font-bold text-[var(--text-primary)]"
            >
              {title}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {description}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="h-9 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-xs font-medium text-[var(--text-primary)] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={
              variant === "danger"
                ? "h-9 px-4 rounded-lg bg-[var(--status-critical)] hover:opacity-90 text-xs font-semibold text-white transition-opacity disabled:opacity-60 cursor-pointer"
                : "h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer"
            }
          >
            {loading ? "Working..." : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
