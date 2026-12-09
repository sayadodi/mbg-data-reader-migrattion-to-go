import { Check, Copy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { stripNik } from '../lib/validation';

interface CopyNikButtonProps {
    nik: string;
    label?: string;
    className?: string;
}

export default function CopyNikButton({ nik, label, className = '' }: CopyNikButtonProps) {
    const [copied, setCopied] = useState(false);
    const timerRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
            }
        };
    }, []);

    const scheduleReset = () => {
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
        }
        setCopied(true);
        timerRef.current = window.setTimeout(() => {
            setCopied(false);
            timerRef.current = null;
        }, 1600);
    };

    const handleCopy = async (e: MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
        const clean = stripNik(nik) || nik.trim();
        if (!clean) return;
        try {
            await navigator.clipboard.writeText(clean);
            scheduleReset();
        } catch {
            // Fallback for older mobile browsers without navigator.clipboard
            const ta = document.createElement('textarea');
            ta.value = clean;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try {
                document.execCommand('copy');
                scheduleReset();
            } finally {
                document.body.removeChild(ta);
            }
        }
    };

    return (
        <button
            type="button"
            onClick={handleCopy}
            title={copied ? 'NIK tersalin!' : 'Salin 16 digit NIK'}
            aria-label={copied ? 'NIK tersalin' : 'Salin NIK'}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-sans font-semibold transition-colors cursor-pointer ${
                copied
                    ? 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'text-[#7A827D] hover:text-[#1B4332] dark:hover:text-emerald-300 hover:bg-black/5 dark:hover:bg-white/10'
            } ${className}`}
        >
            <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                    <motion.span
                        key="ok"
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.6, opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="inline-flex items-center gap-0.5"
                    >
                        <Check size={11} />
                        <span>Tersalin</span>
                    </motion.span>
                ) : (
                    <motion.span
                        key="copy"
                        initial={{ scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.7, opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="inline-flex items-center gap-0.5"
                    >
                        <Copy size={11} />
                        {label && <span>{label}</span>}
                    </motion.span>
                )}
            </AnimatePresence>
        </button>
    );
}
