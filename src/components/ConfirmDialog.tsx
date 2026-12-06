import React from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void | Promise<void>;
}

interface ConfirmDialogProps {
  state: ConfirmDialogState | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  state,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  if (!state || !state.open) return null;

  const isDanger = state.variant === 'danger';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#212120]/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md border-2 border-[#212120] bg-white shadow-2xl">
        <div
          className={`flex items-center justify-between px-5 py-4 text-white ${
            isDanger ? 'bg-[#BC2D3B]' : 'bg-[#212120]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${isDanger ? 'text-white' : 'text-[#E0FF4F]'}`}
            />
            <h3 className="font-display text-sm font-black uppercase tracking-wide">
              {state.title}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="p-1 text-white/80 hover:text-white"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          <p className="text-sm leading-relaxed text-[#212120]">{state.message}</p>

          <div className="mt-6 flex justify-end gap-2.5 border-t border-[#212120]/15 pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="border border-[#212120]/30 bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#212120] hover:bg-[#EFF0EC] disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className={`inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-bold uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                isDanger
                  ? 'bg-[#BC2D3B] text-white hover:bg-red-800'
                  : 'bg-[#212120] text-[#E0FF4F] hover:bg-[#00434A]'
              }`}
            >
              {busy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Memproses...
                </>
              ) : (
                state.confirmLabel || 'Ya, Lanjutkan'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
