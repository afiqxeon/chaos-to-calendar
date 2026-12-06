import React, { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";

export type ConfirmModalVariant = "danger" | "warning" | "primary";

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  variant?: ConfirmModalVariant;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  variant = "primary",
  onConfirm,
  onCancel
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const confirmButtonClass =
    variant === "danger"
      ? "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20"
      : variant === "warning"
      ? "bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/20"
      : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20";

  const iconColorClass =
    variant === "danger"
      ? "text-rose-400"
      : variant === "warning"
      ? "text-amber-400"
      : "text-emerald-400";

  return (
    <div
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn"
    >
      <div
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center space-x-2">
            <AlertTriangle className={`w-4 h-4 ${iconColorClass}`} />
            <h2 id="confirm-modal-title" className="text-sm font-semibold text-zinc-100">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Cancel (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <p className="text-xs text-zinc-300 leading-relaxed">{message}</p>

          <div className="flex items-center justify-end space-x-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="text-xs font-medium px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`text-xs font-semibold px-4 py-2 rounded-lg transition-colors cursor-pointer shadow-lg ${confirmButtonClass}`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
