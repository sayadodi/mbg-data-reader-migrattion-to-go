import { Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface FloatingBulkDockProps {
    count: number;
    onClear: () => void;
    onDeleteSelected: () => void;
}

export default function FloatingBulkDock({ count, onClear, onDeleteSelected }: FloatingBulkDockProps) {
    return (
        <AnimatePresence>
            {count > 0 && (
                <motion.div
                    initial={{ opacity: 0, y: 24, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 20, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl bg-[#1D211F] dark:bg-[#262D29] text-white border border-white/10 shadow-2xl flex items-center gap-3 max-w-[calc(100vw-1.5rem)]"
                >
                    <motion.span
                        key={count}
                        initial={{ scale: 0.8 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                        className="inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-emerald-500 text-[#0E1914] text-xs font-bold tabular-nums"
                    >
                        {count}
                    </motion.span>
                    <span className="text-xs font-semibold whitespace-nowrap">data terpilih</span>
                    <div className="w-px h-4 bg-white/15" />
                    <button
                        type="button"
                        onClick={onDeleteSelected}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                        <Trash2 size={13} /> Hapus Terpilih
                    </button>
                    <button
                        type="button"
                        onClick={onClear}
                        className="p-1.5 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        title="Batalkan pilihan"
                        aria-label="Batalkan pilihan"
                    >
                        <X size={15} />
                    </button>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
