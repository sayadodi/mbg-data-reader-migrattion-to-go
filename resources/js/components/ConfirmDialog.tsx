import { AlertTriangle, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    description: string;
    detail?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: 'danger' | 'warning';
    processing?: boolean;
    onConfirm: () => void;
    onClose: () => void;
}

export default function ConfirmDialog({
    open,
    title,
    description,
    detail,
    confirmLabel = 'Ya, Hapus',
    cancelLabel = 'Batal',
    tone = 'danger',
    processing = false,
    onConfirm,
    onClose,
}: ConfirmDialogProps) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !processing) onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, processing, onClose]);

    const isDanger = tone === 'danger';

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
                    onClick={() => {
                        if (!processing) onClose();
                    }}
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="confirm-dialog-title"
                >
                    <motion.div
                        initial={{ opacity: 0, y: 24, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 18, scale: 0.98 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] shadow-2xl overflow-hidden mbg-safe-bottom"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="pt-2.5 pb-1 sm:hidden">
                            <div className="w-10 h-1 rounded-full bg-[#D6D0C4] dark:bg-[#343D38] mx-auto" />
                        </div>

                        <div className="p-5 sm:p-6 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3 min-w-0">
                                    <div
                                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                            isDanger
                                                ? 'bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300'
                                                : 'bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300'
                                        }`}
                                    >
                                        {isDanger ? <Trash2 size={18} /> : <AlertTriangle size={18} />}
                                    </div>
                                    <div className="min-w-0">
                                        <h3
                                            id="confirm-dialog-title"
                                            className="text-sm sm:text-base font-bold text-[#1D211F] dark:text-[#F1EFEA] leading-snug"
                                        >
                                            {title}
                                        </h3>
                                        <p className="text-xs sm:text-[13px] text-[#646B66] dark:text-[#98A29D] mt-1 leading-relaxed">
                                            {description}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    disabled={processing}
                                    onClick={onClose}
                                    aria-label="Tutup dialog"
                                    className="p-1.5 rounded-lg text-[#646B66] hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer shrink-0"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            {detail && (
                                <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F4] dark:bg-[#131615] border border-[#ECE8DE] dark:border-[#2C332F] text-xs font-semibold text-[#1D211F] dark:text-[#E5E3DD] break-words">
                                    {detail}
                                </div>
                            )}

                            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    disabled={processing}
                                    onClick={onClose}
                                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] text-xs sm:text-sm font-semibold text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F7F5F0] dark:hover:bg-white/5 disabled:opacity-50 cursor-pointer transition-colors"
                                >
                                    {cancelLabel}
                                </button>
                                <button
                                    type="button"
                                    disabled={processing}
                                    onClick={onConfirm}
                                    className={`w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold text-white disabled:opacity-50 cursor-pointer transition-colors ${
                                        isDanger ? 'bg-[#C53030] hover:bg-[#A62626]' : 'bg-[#D97706] hover:bg-[#B45309]'
                                    }`}
                                >
                                    {processing ? 'Memproses...' : confirmLabel}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
