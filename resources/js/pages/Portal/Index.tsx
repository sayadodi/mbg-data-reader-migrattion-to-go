import { Head, Link } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowUpRight,
    CheckCircle2,
    ClipboardPaste,
    Clock,
    Loader2,
    MapPin,
    Search,
    ShieldCheck,
    Trash2,
    X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import NikInput from '../../components/NikInput';
import AnimatedNumber from '../../components/portal/AnimatedNumber';
import LifecycleExplorer from '../../components/portal/LifecycleExplorer';
import VerifyResultPass from '../../components/portal/VerifyResultPass';
import PortalLayout from '../../layouts/PortalLayout';
import { decodeNikParts, stripNik } from '../../lib/validation';
import { resolveNikWilayah } from '../../lib/wilayah';
import type { PortalStats, VerifyNIKResult } from '../../types/mbg';

interface Props {
    stats: PortalStats;
    verifyResult?: VerifyNIKResult | null;
}

interface SessionLookupItem {
    suffix: string;
    result: VerifyNIKResult;
}

const SESSION_HISTORY_KEY = 'mbg_portal_recent_v1';

function loadSessionHistory(): SessionLookupItem[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = window.sessionStorage.getItem(SESSION_HISTORY_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as SessionLookupItem[]).slice(0, 5) : [];
    } catch {
        return [];
    }
}

export default function PortalIndex({ stats, verifyResult = null }: Props) {
    const [nik, setNik] = useState('');
    const [website, setWebsite] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [result, setResult] = useState<VerifyNIKResult | null>(verifyResult);
    const [activeSuffix, setActiveSuffix] = useState('');
    const [history, setHistory] = useState<SessionLookupItem[]>(() => loadSessionHistory());
    const resultRef = useRef<HTMLDivElement>(null);
    const fetchAbortRef = useRef<AbortController | null>(null);
    const scrollTimerRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            fetchAbortRef.current?.abort();
            if (scrollTimerRef.current !== null) {
                window.clearTimeout(scrollTimerRef.current);
            }
        };
    }, []);

    const digits = stripNik(nik);
    const count = digits.length;

    const decoded = useMemo(() => decodeNikParts(digits), [digits]);
    const wilayah = useMemo(() => (count >= 6 ? resolveNikWilayah(decoded.wilayah) : null), [count, decoded.wilayah]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            window.sessionStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(history));
        } catch {
            // Ignore restricted storage environments
        }
    }, [history]);

    const handleChange = (cleanDigits: string) => {
        setNik(cleanDigits);
        setErrorMsg(null);
    };

    const handlePaste = async () => {
        try {
            const text = await navigator.clipboard.readText();
            const cleaned = text.replace(/\D/g, '').slice(0, 16);
            if (cleaned) {
                setNik(cleaned);
                setErrorMsg(null);
            }
        } catch {
            setErrorMsg('Browser tidak mengizinkan akses clipboard otomatis. Silakan tempel manual (Ctrl+V).');
        }
    };

    const handleClear = () => {
        fetchAbortRef.current?.abort();
        setLoading(false);
        setNik('');
        setErrorMsg(null);
        setResult(null);
        setActiveSuffix('');
    };

    const handleClearHistory = () => {
        setHistory([]);
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (count !== 16) {
            setErrorMsg('Masukkan tepat 16 digit NIK sesuai KTP atau Kartu Keluarga.');
            return;
        }

        fetchAbortRef.current?.abort();
        const controller = new AbortController();
        fetchAbortRef.current = controller;

        setLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetch('/api/verifikasi-nik', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify({ nik: digits, website }),
                signal: controller.signal,
            });
            const contentType = res.headers.get('content-type') || '';
            const data = contentType.includes('application/json')
                ? ((await res.json()) as VerifyNIKResult & { message?: string })
                : null;
            if (!res.ok) {
                if (res.status === 429) {
                    setErrorMsg('Terlalu banyak permintaan pengecekan. Silakan tunggu 1 menit lalu coba kembali.');
                } else if (res.status === 503) {
                    setErrorMsg(
                        data?.message ||
                            'Layanan sedang menjalani pemeliharaan singkat. Silakan coba beberapa menit lagi.',
                    );
                } else {
                    setErrorMsg(data?.message || 'Gagal memverifikasi NIK. Silakan coba kembali.');
                }
                setResult(null);
                return;
            }
            if (!data) {
                setErrorMsg('Respons server tidak valid. Silakan muat ulang halaman dan coba lagi.');
                setResult(null);
                return;
            }

            const suffix = digits.slice(-4);
            setResult(data);
            setActiveSuffix(suffix);
            setHistory((prev) => {
                const next = [{ suffix, result: data }, ...prev.filter((h) => h.result.masked_nik !== data.masked_nik)];
                return next.slice(0, 5);
            });

            if (scrollTimerRef.current !== null) {
                window.clearTimeout(scrollTimerRef.current);
            }
            scrollTimerRef.current = window.setTimeout(() => {
                resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                scrollTimerRef.current = null;
            }, 80);
        } catch {
            if (controller.signal.aborted) return;
            setErrorMsg('Koneksi ke server terputus. Periksa sinyal internet Anda lalu coba kembali.');
        } finally {
            if (!controller.signal.aborted) {
                setLoading(false);
            }
        }
    };

    const statusDotColor = (status: VerifyNIKResult['status']) => {
        if (status === 'AKTIF') return 'bg-[#1B4332]';
        if (status === 'VERIFIKASI') return 'bg-[#C68B43]';
        return 'bg-[#A63A32]';
    };

    return (
        <PortalLayout activeNav="cek">
            <Head title="Cek Status NIK — Posyandu Desa Alastengah" />

            {/* HERO SECTION */}
            <section className="py-8 sm:py-12 lg:py-14">
                <div className="max-w-6xl mx-auto px-4 sm:px-6">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
                        {/* LEFT COLUMN: Heading, NIK Lookup & Result Pass */}
                        <div className="lg:col-span-7 space-y-6">
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                                className="portal-no-print space-y-3.5"
                            >
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#DDD7C9] text-[11.5px] font-bold text-[#1B4332] shadow-2xs">
                                    <span className="w-2 h-2 rounded-full bg-[#1B4332]" />
                                    <span>Layanan Mandiri Warga • Desa Alastengah</span>
                                </div>

                                <h1 className="font-display font-bold text-[30px] sm:text-[40px] lg:text-[44px] leading-[1.14] tracking-tight text-[#1D211F]">
                                    Cek Status Penerima{' '}
                                    <em className="italic text-[#1B4332] font-semibold">Makan Bergizi Gratis</em> Secara
                                    Mandiri
                                </h1>

                                <p className="text-[14.5px] sm:text-[15.5px] leading-relaxed text-[#5C645F] max-w-2xl">
                                    Masukkan 16 digit NIK KTP-el atau Kartu Keluarga untuk memeriksa status kepesertaan
                                    Ibu Hamil, Ibu Menyusui, Batita, atau Balita di Posyandu Desa Alastengah.
                                </p>
                            </motion.div>

                            {/* INTERACTIVE NIK LOOKUP CARD */}
                            <motion.form
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.32, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                                onSubmit={handleSubmit}
                                noValidate
                                className="portal-no-print bg-white border border-[#DDD7C9] rounded-2xl p-4 sm:p-6 shadow-[0_4px_24px_-12px_rgba(27,67,50,0.12)] space-y-3.5"
                            >
                                {/* Honeypot anti-bot */}
                                <div style={{ position: 'absolute', left: '-9999px', opacity: 0 }} aria-hidden="true">
                                    <label htmlFor="website-hp">Website</label>
                                    <input
                                        id="website-hp"
                                        type="text"
                                        name="website"
                                        tabIndex={-1}
                                        autoComplete="off"
                                        value={website}
                                        onChange={(e) => setWebsite(e.target.value)}
                                    />
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                    <label
                                        htmlFor="nik-input"
                                        className="text-xs sm:text-[13px] font-bold text-[#1D211F]"
                                    >
                                        Nomor Induk Kependudukan (16 Digit)
                                    </label>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold tabular-nums transition-colors ${
                                            count === 16
                                                ? 'bg-[#E8F3EC] text-[#1B4332]'
                                                : count > 0
                                                  ? 'bg-[#FCF5E8] text-[#9A6525]'
                                                  : 'bg-[#F2EFE7] text-[#6A726D]'
                                        }`}
                                    >
                                        {count === 16 ? '16/16 siap dicek' : `${count}/16 digit`}
                                    </span>
                                </div>

                                <div className="flex flex-col sm:flex-row gap-2.5">
                                    <div className="relative flex-1 min-w-0">
                                        <NikInput
                                            id="nik-input"
                                            grouping="4-4-4-4"
                                            placeholder="3513 1251 0304 0004"
                                            value={digits}
                                            onChange={handleChange}
                                            className={`w-full h-12 sm:h-[50px] pl-4 ${
                                                count > 0 ? 'pr-11' : 'pr-24'
                                            } rounded-xl border-[1.5px] font-mono text-base sm:text-[17px] tracking-wider text-[#1D211F] bg-[#FAF8F4] focus:bg-white outline-none transition-colors ${
                                                errorMsg
                                                    ? 'border-[#C53030] focus:border-[#C53030]'
                                                    : count === 16
                                                      ? 'border-[#1B4332] bg-white'
                                                      : 'border-[#D5CFC1] focus:border-[#1B4332]'
                                            }`}
                                        />

                                        {count === 0 ? (
                                            <button
                                                type="button"
                                                onClick={handlePaste}
                                                title="Tempel NIK dari clipboard"
                                                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#DCD6C8] hover:border-[#1B4332] text-xs font-bold text-[#1D211F] hover:text-[#1B4332] transition-colors cursor-pointer"
                                            >
                                                <ClipboardPaste size={13} />
                                                <span>Tempel</span>
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={handleClear}
                                                aria-label="Hapus isian NIK"
                                                title="Hapus isian"
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6A726D] hover:text-[#1D211F] hover:bg-[#EFECE3] transition-colors cursor-pointer"
                                            >
                                                <X size={16} />
                                            </button>
                                        )}
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={loading || count !== 16}
                                        className="portal-btn-primary h-12 sm:h-[50px] px-5 sm:px-6 text-sm shrink-0"
                                    >
                                        {loading ? (
                                            <Loader2 size={17} className="animate-spin" />
                                        ) : (
                                            <Search size={17} />
                                        )}
                                        <span>{loading ? 'Memeriksa...' : 'Cek Status'}</span>
                                    </button>
                                </div>

                                {/* 4 Animated Segment Progress Bars */}
                                <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                                    {[0, 4, 8, 12].map((start) => {
                                        const filled = Math.max(0, Math.min(4, count - start));
                                        const pctWidth = (filled / 4) * 100;
                                        return (
                                            <div
                                                key={start}
                                                className="h-1.5 rounded-full bg-[#EFECE3] overflow-hidden"
                                            >
                                                <motion.div
                                                    animate={{ width: `${pctWidth}%` }}
                                                    transition={{ duration: 0.18, ease: 'easeOut' }}
                                                    className={`h-full rounded-full ${
                                                        count === 16 ? 'bg-[#1B4332]' : 'bg-[#C68B43]'
                                                    }`}
                                                />
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Live Client-Side Region & Format Hint (Zero PII, catches typos before submit) */}
                                <AnimatePresence>
                                    {wilayah && (
                                        <motion.div
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            transition={{ duration: 0.18 }}
                                            className="overflow-hidden"
                                        >
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] px-3 py-2 rounded-xl bg-[#FAF8F4] border border-[#ECE8DE]">
                                                <span
                                                    className={`inline-flex items-center gap-1 font-semibold ${
                                                        wilayah.invalidCode ? 'text-[#A63A32]' : 'text-[#1B4332]'
                                                    }`}
                                                >
                                                    <MapPin size={12} />
                                                    <span>
                                                        {wilayah.primary}
                                                        {!wilayah.invalidCode && wilayah.kabKota && wilayah.kecamatan
                                                            ? `, ${wilayah.kabKota}`
                                                            : ''}
                                                    </span>
                                                </span>

                                                {count >= 12 && (
                                                    <>
                                                        <span className="text-[#CFC9BA]">•</span>
                                                        {decoded.dobValid ? (
                                                            <span className="inline-flex items-center gap-1 font-medium text-[#4B534E]">
                                                                <CheckCircle2 size={12} className="text-[#1B4332]" />
                                                                <span>Format NIK valid</span>
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 font-semibold text-[#9C661F]">
                                                                <AlertCircle size={12} />
                                                                <span>Periksa ulang digit ke-7 s/d 12</span>
                                                            </span>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {/* Inline Error Alert */}
                                <AnimatePresence>
                                    {errorMsg && (
                                        <motion.div
                                            initial={{ opacity: 0, y: -4 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: -4 }}
                                            role="alert"
                                            className="flex items-start gap-2 rounded-xl bg-[#FBECEB] border border-[#EAC1BE] px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold text-[#A63A32]"
                                        >
                                            <AlertCircle size={16} className="shrink-0 mt-0.5" />
                                            <span>{errorMsg}</span>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {/* Privacy Guarantee */}
                                <div className="flex items-start gap-2.5 pt-2 border-t border-[#EFECE3] text-xs text-[#5C645F] leading-relaxed">
                                    <ShieldCheck size={16} className="text-[#1B4332] shrink-0 mt-0.5" />
                                    <span>
                                        <strong className="text-[#1D211F]">Privasi Terjaga:</strong> Hasil pencarian
                                        hanya menampilkan nama dan NIK tersamarkan, kategori kepesertaan, serta wilayah
                                        dusun tanpa data sensitif.
                                    </span>
                                </div>
                            </motion.form>

                            {/* SESSION FAMILY LOOKUP HISTORY (Privacy-Safe Masked Chips) */}
                            {history.length > 1 && (
                                <div className="portal-no-print space-y-2">
                                    <div className="flex items-center justify-between gap-2 text-xs text-[#5C645F]">
                                        <span className="inline-flex items-center gap-1.5 font-bold text-[#4B534E]">
                                            <Clock size={13} />
                                            <span>Riwayat Cek Sesi Ini ({history.length})</span>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleClearHistory}
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7A827D] hover:text-[#A63A32] cursor-pointer"
                                        >
                                            <Trash2 size={11} /> Bersihkan
                                        </button>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {history.map((item) => {
                                            const isShowing = result?.masked_nik === item.result.masked_nik;
                                            return (
                                                <button
                                                    key={item.result.masked_nik}
                                                    type="button"
                                                    onClick={() => {
                                                        setResult(item.result);
                                                        setActiveSuffix(item.suffix);
                                                    }}
                                                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-all cursor-pointer ${
                                                        isShowing
                                                            ? 'bg-white border-[#1B4332] text-[#1D211F] font-bold shadow-2xs'
                                                            : 'bg-[#FAF8F4] border-[#DDD7C9] text-[#4B534E] hover:bg-white font-medium'
                                                    }`}
                                                >
                                                    <span
                                                        className={`w-2 h-2 rounded-full ${statusDotColor(item.result.status)}`}
                                                    />
                                                    <span className="font-mono text-[11px]">
                                                        {item.result.masked_nik}
                                                    </span>
                                                    <span className="text-[11px] text-[#6A726D]">
                                                        {item.result.kategori
                                                            ? item.result.kategori.split(' ')[0]
                                                            : item.result.status_label}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* VERIFICATION RESULT MOUNT */}
                            <div ref={resultRef}>
                                <AnimatePresence mode="wait">
                                    {loading && (
                                        <motion.div
                                            key="skeleton"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            aria-busy="true"
                                            className="bg-white border border-[#DDD7C9] rounded-2xl p-5 space-y-3"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="w-12 h-12 rounded-xl bg-[#EFECE3] animate-pulse" />
                                                <div className="space-y-2 flex-1">
                                                    <div className="h-4 w-32 rounded-md bg-[#EFECE3] animate-pulse" />
                                                    <div className="h-5 w-52 rounded-md bg-[#EFECE3] animate-pulse" />
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-3 pt-2">
                                                <div className="h-14 rounded-xl bg-[#F7F5F0] animate-pulse" />
                                                <div className="h-14 rounded-xl bg-[#F7F5F0] animate-pulse" />
                                            </div>
                                        </motion.div>
                                    )}

                                    {!loading && result && (
                                        <VerifyResultPass
                                            key={`${result.masked_nik}-${result.status}-${result.checked_at}`}
                                            result={result}
                                            nikSuffix={activeSuffix || digits.slice(-4)}
                                            onReset={handleClear}
                                        />
                                    )}
                                </AnimatePresence>
                            </div>
                        </div>

                        {/* RIGHT COLUMN: Editorial Illustration + Live Village Summary Card */}
                        <motion.div
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.34, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                            className="portal-no-print lg:col-span-5 space-y-4"
                        >
                            <figure className="bg-white border border-[#DDD7C9] rounded-2xl overflow-hidden shadow-[0_6px_28px_-14px_rgba(27,67,50,0.14)]">
                                <div className="bg-[#FAF8F4] p-3 sm:p-4">
                                    <img
                                        src="/assets/illustrations/hero-posyandu.webp"
                                        alt="Ilustrasi pelayanan Posyandu Desa Alastengah"
                                        className="w-full rounded-xl object-cover"
                                    />
                                </div>
                                <figcaption className="px-4 py-3.5 border-t border-[#ECE8DE] flex items-center justify-between gap-3">
                                    <span className="text-xs text-[#4B534E] leading-snug">
                                        Transparansi pendataan penerima MBG di{' '}
                                        <strong className="text-[#1D211F]">{stats.total_dusun} posyandu</strong> Desa
                                        Alastengah.
                                    </span>
                                    <span className="px-2.5 py-1 rounded-full bg-[#E8F3EC] text-[#1B4332] text-[10.5px] font-bold shrink-0">
                                        Update {stats.updated_label}
                                    </span>
                                </figcaption>
                            </figure>

                            {/* Grounded Village Snapshot Bar */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-white border border-[#DDD7C9] rounded-2xl p-4">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A726D]">
                                        Total Penerima Aktif
                                    </div>
                                    <div className="font-display font-bold text-2xl sm:text-3xl text-[#1B4332] mt-1">
                                        <AnimatedNumber value={stats.total} />
                                    </div>
                                    <div className="text-[11.5px] text-[#5C645F] mt-0.5">4 kategori siklus MBG</div>
                                </div>

                                <Link
                                    href="/cakupan"
                                    prefetch="hover"
                                    className="bg-white border border-[#DDD7C9] hover:border-[#1B4332] rounded-2xl p-4 group transition-colors flex flex-col justify-between"
                                >
                                    <div className="flex items-center justify-between gap-1">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#6A726D]">
                                            Sebaran Wilayah
                                        </span>
                                        <ArrowUpRight
                                            size={15}
                                            className="text-[#7A827D] group-hover:text-[#1B4332] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                                        />
                                    </div>
                                    <div>
                                        <div className="font-display font-bold text-2xl sm:text-3xl text-[#1D211F] mt-1">
                                            <AnimatedNumber value={stats.total_dusun} />
                                        </div>
                                        <div className="text-[11.5px] font-semibold text-[#1B4332] mt-0.5">
                                            Posyandu terpantau →
                                        </div>
                                    </div>
                                </Link>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* INTERACTIVE 4-STAGE LIFECYCLE EXPLORER */}
            <LifecycleExplorer stats={stats} />
        </PortalLayout>
    );
}
