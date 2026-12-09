import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
    forwardRef,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type ChangeEvent,
    type ClipboardEvent,
    type KeyboardEvent,
} from 'react';

import { parseIsoDate } from '../lib/validation';

const BULAN_PENUH = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
];

const HARI_PENUH = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const HARI_SINGKAT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const BULAN_MAP: Record<string, number> = {
    jan: 1,
    januari: 1,
    feb: 2,
    februari: 2,
    peb: 2,
    pebruari: 2,
    mar: 3,
    maret: 3,
    apr: 4,
    april: 4,
    mei: 5,
    may: 5,
    jun: 6,
    juni: 6,
    jul: 7,
    juli: 7,
    agu: 8,
    ags: 8,
    agustus: 8,
    aug: 8,
    sep: 9,
    sept: 9,
    september: 9,
    okt: 10,
    oct: 10,
    oktober: 10,
    nov: 11,
    nop: 11,
    november: 11,
    des: 12,
    dec: 12,
    desember: 12,
};

export interface DateInputIDProps {
    id?: string;
    value: string; // ISO "YYYY-MM-DD" or ""
    onChange: (iso: string) => void;
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    className?: string;
    minYear?: number;
    maxYear?: number;
    showReadable?: boolean;
}

function formatDigitsToDMY(digits: string): string {
    const clean = digits.replace(/\D/g, '').slice(0, 8);
    if (clean.length <= 2) return clean;
    if (clean.length <= 4) return `${clean.slice(0, 2)}/${clean.slice(2)}`;
    return `${clean.slice(0, 2)}/${clean.slice(2, 4)}/${clean.slice(4)}`;
}

function digitCountToCaretPos(d: number): number {
    if (d <= 2) return d;
    if (d <= 4) return d + 1;
    return d + 2;
}

function isoToDMY(iso: string): string {
    const dt = parseIsoDate(iso);
    if (!dt) return '';
    const dd = String(dt.getDate()).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${dt.getFullYear()}`;
}

function buildIsoIfValid(dd: number, mm: number, yyyy: number): string | null {
    if (yyyy < 1900 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) {
        return null;
    }
    const dt = new Date(yyyy, mm - 1, dd);
    if (dt.getFullYear() !== yyyy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) {
        return null;
    }
    return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

function parseFlexibleIndonesianDate(raw: string): string | null {
    const s = raw.trim();
    if (!s) return null;

    // 1. ISO YYYY-MM-DD
    const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (isoMatch) {
        return buildIsoIfValid(Number(isoMatch[3]), Number(isoMatch[2]), Number(isoMatch[1]));
    }

    // 2. DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
    if (dmyMatch) {
        return buildIsoIfValid(Number(dmyMatch[1]), Number(dmyMatch[2]), Number(dmyMatch[3]));
    }

    // 3. Indonesian text e.g. "11 Sep 2024" or "11 September 2024"
    const textMatch = s.toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
    if (textMatch) {
        const mm = BULAN_MAP[textMatch[2]];
        if (mm) {
            return buildIsoIfValid(Number(textMatch[1]), mm, Number(textMatch[3]));
        }
    }

    // 4. Pure 8 digits DDMMYYYY
    const digits = s.replace(/\D/g, '');
    if (digits.length === 8) {
        return buildIsoIfValid(Number(digits.slice(0, 2)), Number(digits.slice(2, 4)), Number(digits.slice(4, 8)));
    }

    return null;
}

function formatReadableIndonesian(iso: string, withWeekday = false): string {
    const dt = parseIsoDate(iso);
    if (!dt) return '';
    const base = `${dt.getDate()} ${BULAN_PENUH[dt.getMonth()]} ${dt.getFullYear()}`;
    return withWeekday ? `${HARI_PENUH[dt.getDay()]}, ${base}` : base;
}

function todayIso(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const DateInputID = forwardRef<HTMLInputElement, DateInputIDProps>(function DateInputID(
    {
        id,
        value,
        onChange,
        required = false,
        disabled = false,
        placeholder = 'HH/BB/TTTT (cth. 11/09/2024)',
        className = '',
        minYear = 1945,
        maxYear = new Date().getFullYear() + 2,
        showReadable = true,
    },
    forwardedRef,
) {
    const innerRef = useRef<HTMLInputElement | null>(null);
    const pendingDigitCaretRef = useRef<number | null>(null);

    const [displayText, setDisplayText] = useState<string>(() => isoToDMY(value));
    const [formatErr, setFormatErr] = useState<string | null>(null);
    const [pickerOpen, setPickerOpen] = useState(false);

    // Calendar viewing month & year
    const initialDate = parseIsoDate(value) || new Date();
    const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
    const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth()); // 0..11

    // Sync external value changes (e.g. Master Ibu autofill, Sync from NIK, Edit switch)
    useEffect(() => {
        const externalDisplay = isoToDMY(value);
        if (value) {
            setDisplayText(externalDisplay);
            setFormatErr(null);
            const dt = parseIsoDate(value);
            if (dt) {
                setViewYear(dt.getFullYear());
                setViewMonth(dt.getMonth());
            }
        } else {
            // Only clear local displayText if it currently holds a complete valid date
            setDisplayText((prev) => {
                const digits = prev.replace(/\D/g, '');
                return digits.length === 8 ? '' : prev;
            });
        }
    }, [value]);

    // Keep native HTML form validation aligned with valid ISO date
    useEffect(() => {
        const el = innerRef.current;
        if (!el) return;
        const digits = displayText.replace(/\D/g, '');
        if (required && !parseIsoDate(value)) {
            el.setCustomValidity('Masukkan tanggal valid dengan format HH/BB/TTTT (contoh: 11/09/2024).');
        } else if (digits.length > 0 && !parseIsoDate(value)) {
            el.setCustomValidity('Format tanggal belum lengkap atau tidak valid (HH/BB/TTTT).');
        } else {
            el.setCustomValidity('');
        }
    }, [displayText, value, required]);

    // Close calendar sheet on Escape
    useEffect(() => {
        if (!pickerOpen) return;
        const onKey = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                setPickerOpen(false);
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [pickerOpen]);

    // Caret restoration after React updates formatted displayText
    useLayoutEffect(() => {
        const targetDigits = pendingDigitCaretRef.current;
        if (targetDigits === null) return;
        pendingDigitCaretRef.current = null;

        const el = innerRef.current;
        if (!el || document.activeElement !== el) return;
        const pos = Math.min(digitCountToCaretPos(targetDigits), displayText.length);
        try {
            el.setSelectionRange(pos, pos);
        } catch {
            // ignore
        }
    }, [displayText]);

    const setRefs = (el: HTMLInputElement | null) => {
        innerRef.current = el;
        if (typeof forwardedRef === 'function') {
            forwardedRef(el);
        } else if (forwardedRef) {
            forwardedRef.current = el;
        }
    };

    const commitDigits = (nextDigits: string, caretDigits: number) => {
        const clean = nextDigits.slice(0, 8);
        const formatted = formatDigitsToDMY(clean);
        pendingDigitCaretRef.current = Math.min(caretDigits, clean.length);
        setDisplayText(formatted);

        if (clean.length === 0) {
            setFormatErr(null);
            if (value !== '') onChange('');
            return;
        }

        if (clean.length < 8) {
            setFormatErr(null);
            if (value !== '') onChange('');
            return;
        }

        const iso = buildIsoIfValid(Number(clean.slice(0, 2)), Number(clean.slice(2, 4)), Number(clean.slice(4, 8)));
        if (!iso) {
            setFormatErr(`Tanggal ${formatted} tidak valid — periksa hari & bulan.`);
            if (value !== '') onChange('');
            return;
        }

        setFormatErr(null);
        onChange(iso);
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        const el = innerRef.current;
        if (!el) return;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        const clean = displayText.replace(/\D/g, '');

        // Backspace right after "/" deletes digit before the slash
        if (e.key === 'Backspace' && start === end && start > 0 && displayText[start - 1] === '/') {
            e.preventDefault();
            const digitsBefore = displayText.slice(0, start).replace(/\D/g, '').length;
            if (digitsBefore > 0) {
                const delIdx = digitsBefore - 1;
                commitDigits(clean.slice(0, delIdx) + clean.slice(delIdx + 1), delIdx);
            }
            return;
        }

        // Delete right before "/" deletes digit after the slash
        if (e.key === 'Delete' && start === end && start < displayText.length && displayText[start] === '/') {
            e.preventDefault();
            const digitsBefore = displayText.slice(0, start).replace(/\D/g, '').length;
            if (digitsBefore < clean.length) {
                commitDigits(clean.slice(0, digitsBefore) + clean.slice(digitsBefore + 1), digitsBefore);
            }
        }
    };

    const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
        const pasted = e.clipboardData.getData('text');
        const parsedIso = parseFlexibleIndonesianDate(pasted);
        if (parsedIso) {
            e.preventDefault();
            const dmy = isoToDMY(parsedIso);
            pendingDigitCaretRef.current = 8;
            setDisplayText(dmy);
            setFormatErr(null);
            onChange(parsedIso);
            return;
        }

        const digits = pasted.replace(/\D/g, '');
        if (digits) {
            e.preventDefault();
            commitDigits(digits.slice(0, 8), Math.min(digits.length, 8));
        }
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        const rawCaret = e.target.selectionStart ?? raw.length;
        const allDigits = raw.replace(/\D/g, '');
        const prevClean = displayText.replace(/\D/g, '');
        const digitsBeforeCaret = raw.slice(0, rawCaret).replace(/\D/g, '').length;

        // Prevent silent corruption when already 8 digits and user types in middle
        if (allDigits.length > 8 && prevClean.length === 8) {
            const keepDigits = Math.max(0, digitsBeforeCaret - (allDigits.length - 8));
            const el = innerRef.current;
            if (el) {
                const pos = Math.min(digitCountToCaretPos(keepDigits), displayText.length);
                window.requestAnimationFrame(() => {
                    if (document.activeElement === el) {
                        try {
                            el.setSelectionRange(pos, pos);
                        } catch {
                            // ignore
                        }
                    }
                });
            }
            return;
        }

        commitDigits(allDigits, digitsBeforeCaret);
    };

    const handleBlur = () => {
        const digits = displayText.replace(/\D/g, '');
        if (digits.length > 0 && digits.length < 8) {
            setFormatErr('Lengkapi tanggal (HH/BB/TTTT, contoh: 11/09/2024).');
        }
    };

    const openPicker = () => {
        if (disabled) return;
        const dt = parseIsoDate(value) || new Date();
        setViewYear(Math.min(maxYear, Math.max(minYear, dt.getFullYear())));
        setViewMonth(dt.getMonth());
        setPickerOpen(true);
    };

    const selectCalendarDay = (day: number) => {
        const iso = buildIsoIfValid(day, viewMonth + 1, viewYear);
        if (!iso) return;
        setDisplayText(isoToDMY(iso));
        setFormatErr(null);
        onChange(iso);
        setPickerOpen(false);
    };

    const goPrevMonth = () => {
        if (viewMonth === 0) {
            if (viewYear > minYear) {
                setViewYear((y) => y - 1);
                setViewMonth(11);
            }
        } else {
            setViewMonth((m) => m - 1);
        }
    };

    const goNextMonth = () => {
        if (viewMonth === 11) {
            if (viewYear < maxYear) {
                setViewYear((y) => y + 1);
                setViewMonth(0);
            }
        } else {
            setViewMonth((m) => m + 1);
        }
    };

    const years = useMemo(() => {
        const list: number[] = [];
        for (let y = maxYear; y >= minYear; y -= 1) {
            list.push(y);
        }
        return list;
    }, [minYear, maxYear]);

    // Build Monday-first calendar grid for viewYear / viewMonth
    const calendarCells = useMemo(() => {
        const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
        const leadingBlanks = (firstDay + 6) % 7; // Monday = 0, Sunday = 6
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const cells: Array<number | null> = [];
        for (let i = 0; i < leadingBlanks; i += 1) cells.push(null);
        for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
        return cells;
    }, [viewYear, viewMonth]);

    const todayStr = useMemo(() => todayIso(), []);
    const readable = useMemo(() => (value ? formatReadableIndonesian(value) : ''), [value]);

    return (
        <div className="min-w-0">
            <div className="relative">
                <input
                    ref={setRefs}
                    id={id}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    required={required}
                    disabled={disabled}
                    placeholder={placeholder}
                    value={displayText}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    className={`${className} pr-10 font-mono tracking-wide`}
                />

                <button
                    type="button"
                    disabled={disabled}
                    onClick={openPicker}
                    aria-label="Pilih tanggal dari kalender"
                    title="Pilih dari kalender Bahasa Indonesia"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#646B66] dark:text-[#98A29D] hover:text-[#1B4332] dark:hover:text-emerald-300 hover:bg-[#F2EFE7] dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
                >
                    <Calendar size={16} />
                </button>
            </div>

            {formatErr ? (
                <p className="text-[11px] text-[#A63A32] dark:text-rose-400 font-medium mt-1">{formatErr}</p>
            ) : showReadable && readable ? (
                <p className="text-[11px] text-[#646B66] dark:text-[#98A29D] font-medium mt-1">{readable}</p>
            ) : null}

            {/* Indonesian Calendar Picker Sheet / Dialog */}
            <AnimatePresence>
                {pickerOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
                        onClick={() => setPickerOpen(false)}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Pilih Tanggal"
                    >
                        <motion.div
                            initial={{ opacity: 0, y: 24, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 18, scale: 0.98 }}
                            transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                            className="w-full sm:max-w-[360px] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] shadow-2xl overflow-hidden mbg-safe-bottom"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Drag Handle (Mobile) */}
                            <div className="pt-2.5 pb-1 sm:hidden">
                                <div className="w-10 h-1 rounded-full bg-[#D6D0C4] dark:bg-[#343D38] mx-auto" />
                            </div>

                            {/* Header */}
                            <div className="px-4 py-3 border-b border-[#ECE8DE] dark:border-[#2C332F] flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A827D]">
                                        Pilih Tanggal
                                    </div>
                                    <div className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA] truncate">
                                        {value ? formatReadableIndonesian(value, true) : 'Belum dipilih'}
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPickerOpen(false)}
                                    className="p-1.5 rounded-lg text-[#646B66] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                    aria-label="Tutup kalender"
                                >
                                    <X size={17} />
                                </button>
                            </div>

                            {/* Month & Year Quick Selectors */}
                            <div className="px-4 pt-3.5 pb-2 flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={goPrevMonth}
                                    aria-label="Bulan sebelumnya"
                                    className="w-9 h-9 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] inline-flex items-center justify-center text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/10 shrink-0 cursor-pointer"
                                >
                                    <ChevronLeft size={16} />
                                </button>

                                <select
                                    aria-label="Pilih Bulan"
                                    value={viewMonth}
                                    onChange={(e) => setViewMonth(Number(e.target.value))}
                                    className="flex-1 min-w-0 h-9 px-2.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]"
                                >
                                    {BULAN_PENUH.map((nama, idx) => (
                                        <option key={nama} value={idx}>
                                            {nama}
                                        </option>
                                    ))}
                                </select>

                                <select
                                    aria-label="Pilih Tahun"
                                    value={viewYear}
                                    onChange={(e) => setViewYear(Number(e.target.value))}
                                    className="w-[104px] sm:w-[92px] shrink-0 h-9 px-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA] tabular-nums"
                                >
                                    {years.map((y) => (
                                        <option key={y} value={y}>
                                            {y}
                                        </option>
                                    ))}
                                </select>

                                <button
                                    type="button"
                                    onClick={goNextMonth}
                                    aria-label="Bulan berikutnya"
                                    className="w-9 h-9 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] inline-flex items-center justify-center text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/10 shrink-0 cursor-pointer"
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>

                            {/* Weekday Headers (Monday-first) */}
                            <div className="px-4 pt-1 grid grid-cols-7 text-center text-[11px] font-bold text-[#7A827D]">
                                {HARI_SINGKAT.map((h) => (
                                    <div key={h} className="py-1">
                                        {h}
                                    </div>
                                ))}
                            </div>

                            {/* Days Grid */}
                            <div className="px-4 pb-3 grid grid-cols-7 gap-1">
                                {calendarCells.map((day, idx) => {
                                    if (day === null) {
                                        return <div key={`b-${idx}`} className="h-10 sm:h-9" />;
                                    }
                                    const cellIso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                    const isSelected = cellIso === value;
                                    const isToday = cellIso === todayStr;

                                    return (
                                        <button
                                            key={cellIso}
                                            type="button"
                                            onClick={() => selectCalendarDay(day)}
                                            className={`h-10 sm:h-9 rounded-xl text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                                                isSelected
                                                    ? 'bg-[#1B4332] text-white dark:bg-emerald-500 dark:text-[#0E1914] font-bold shadow-xs'
                                                    : isToday
                                                      ? 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 ring-1 ring-[#1B4332]/30 font-bold'
                                                      : 'text-[#1D211F] dark:text-[#E5E3DD] hover:bg-[#F2EFE7] dark:hover:bg-white/10'
                                            }`}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Footer Actions */}
                            <div className="px-4 py-3 border-t border-[#ECE8DE] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setDisplayText(isoToDMY(todayStr));
                                        setFormatErr(null);
                                        onChange(todayStr);
                                        setPickerOpen(false);
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-[#E8F3EC] dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300 text-xs font-bold cursor-pointer"
                                >
                                    Hari Ini
                                </button>

                                <div className="flex items-center gap-2">
                                    {!required && value && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDisplayText('');
                                                setFormatErr(null);
                                                onChange('');
                                                setPickerOpen(false);
                                            }}
                                            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#A63A32] dark:text-rose-400 hover:bg-[#FBECEB] dark:hover:bg-rose-500/10 cursor-pointer"
                                        >
                                            Hapus
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setPickerOpen(false)}
                                        className="px-3.5 py-1.5 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] text-xs font-semibold text-[#4B534E] dark:text-[#B4BDB8] cursor-pointer"
                                    >
                                        Tutup
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
});

export default DateInputID;
