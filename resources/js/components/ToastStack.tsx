import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

import type { FlashMessages } from '../types/mbg';

interface ToastItem {
    id: number;
    tone: 'success' | 'warning' | 'error' | 'info';
    message: string;
}

interface ToastStackProps {
    flash: FlashMessages;
}

const toneStyles: Record<
    ToastItem['tone'],
    { border: string; iconBg: string; text: string; Icon: typeof CheckCircle2 }
> = {
    success: {
        border: 'border-[#1B4332]/25 dark:border-emerald-500/35',
        iconBg: 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300',
        text: 'text-[#1D211F] dark:text-[#F1EFEA]',
        Icon: CheckCircle2,
    },
    warning: {
        border: 'border-amber-400/50 dark:border-amber-500/35',
        iconBg: 'bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300',
        text: 'text-[#1D211F] dark:text-[#F1EFEA]',
        Icon: AlertTriangle,
    },
    error: {
        border: 'border-rose-400/50 dark:border-rose-500/35',
        iconBg: 'bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300',
        text: 'text-[#1D211F] dark:text-[#F1EFEA]',
        Icon: XCircle,
    },
    info: {
        border: 'border-[#D6D0C4] dark:border-[#343D38]',
        iconBg: 'bg-[#F2EFE7] text-[#1B4332] dark:bg-[#222725] dark:text-emerald-300',
        text: 'text-[#1D211F] dark:text-[#F1EFEA]',
        Icon: Info,
    },
};

export default function ToastStack({ flash }: ToastStackProps) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const seqRef = useRef(0);
    const timersRef = useRef<Map<number, number>>(new Map());
    const lastSigRef = useRef('');

    const dismiss = (id: number) => {
        const timer = timersRef.current.get(id);
        if (timer) {
            window.clearTimeout(timer);
            timersRef.current.delete(id);
        }
        setToasts((prev) => prev.filter((t) => t.id !== id));
    };

    useEffect(() => {
        const entries: Array<{ tone: ToastItem['tone']; message: string }> = [];
        if (flash.success) entries.push({ tone: 'success', message: flash.success });
        if (flash.warning) entries.push({ tone: 'warning', message: flash.warning });
        if (flash.error) entries.push({ tone: 'error', message: flash.error });
        if (flash.status && flash.status !== flash.success) {
            entries.push({ tone: 'info', message: flash.status });
        }

        const sig = JSON.stringify(entries);
        if (entries.length === 0) {
            lastSigRef.current = '';
            return;
        }
        if (sig === lastSigRef.current) return;
        lastSigRef.current = sig;

        const created: ToastItem[] = entries.map((e) => {
            seqRef.current += 1;
            return { id: seqRef.current, tone: e.tone, message: e.message };
        });

        setToasts((prev) => [...prev.slice(-3), ...created]);

        for (const t of created) {
            const delay = t.tone === 'error' || t.tone === 'warning' ? 8500 : 5000;
            const handle = window.setTimeout(() => {
                setToasts((prev) => prev.filter((item) => item.id !== t.id));
                timersRef.current.delete(t.id);
            }, delay);
            timersRef.current.set(t.id, handle);
        }
    }, [flash.success, flash.warning, flash.error, flash.status]);

    useEffect(() => {
        const timers = timersRef.current;
        return () => {
            timers.forEach((handle) => window.clearTimeout(handle));
            timers.clear();
        };
    }, []);

    return (
        <div
            aria-live="polite"
            aria-atomic="false"
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 right-3 sm:right-6 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-1.5rem)] pointer-events-none"
        >
            <AnimatePresence mode="popLayout">
                {toasts.map((toast) => {
                    const style = toneStyles[toast.tone];
                    const Icon = style.Icon;
                    return (
                        <motion.div
                            layout
                            key={toast.id}
                            initial={{ opacity: 0, y: 16, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, x: 24, scale: 0.96 }}
                            transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                            role={toast.tone === 'error' ? 'alert' : 'status'}
                            className={`pointer-events-auto rounded-2xl bg-white dark:bg-[#1A1E1C] border ${style.border} shadow-lg shadow-black/8 dark:shadow-black/35 px-3.5 py-3 flex items-start gap-3`}
                        >
                            <div
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${style.iconBg}`}
                            >
                                <Icon size={17} />
                            </div>
                            <p className={`text-xs sm:text-[13px] leading-snug font-medium flex-1 pt-1 ${style.text}`}>
                                {toast.message}
                            </p>
                            <button
                                type="button"
                                onClick={() => dismiss(toast.id)}
                                aria-label="Tutup notifikasi"
                                className="p-1 rounded-lg text-[#646B66] hover:text-[#1D211F] dark:text-[#98A29D] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                            >
                                <X size={14} />
                            </button>
                        </motion.div>
                    );
                })}
            </AnimatePresence>
        </div>
    );
}
