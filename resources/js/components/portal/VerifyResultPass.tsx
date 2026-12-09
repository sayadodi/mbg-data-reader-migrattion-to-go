import { Check, CheckCircle2, Download, Printer, RotateCcw, Share2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

import type { VerifyNIKResult } from '../../types/mbg';
import { getCategoryThumb, getStatusVisual, PORTAL_CATEGORIES, renderProofPngBlob } from './meta';

interface Props {
    result: VerifyNIKResult;
    nikSuffix: string;
    onReset: () => void;
}

export default function VerifyResultPass({ result, nikSuffix, onReset }: Props) {
    const [busyAction, setBusyAction] = useState<'download' | 'share' | null>(null);
    const [shareDone, setShareDone] = useState(false);
    const shareTimerRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (shareTimerRef.current !== null) {
                window.clearTimeout(shareTimerRef.current);
            }
        };
    }, []);

    const markShareDone = () => {
        if (shareTimerRef.current !== null) {
            window.clearTimeout(shareTimerRef.current);
        }
        setShareDone(true);
        shareTimerRef.current = window.setTimeout(() => {
            setShareDone(false);
            shareTimerRef.current = null;
        }, 2400);
    };

    const visual = getStatusVisual(result.status);
    const activeStageIdx = result.found ? PORTAL_CATEGORIES.findIndex((c) => c.kode === result.kategori_kode) : -1;
    const isArsipMasterIbu = result.kategori?.toLowerCase().includes('arsip master');

    const handleDownloadPNG = async () => {
        setBusyAction('download');
        try {
            const blob = await renderProofPngBlob(result);
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `bukti-cek-mbg-${nikSuffix || 'warga'}.png`;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } finally {
            setBusyAction(null);
        }
    };

    const handleSharePNG = async () => {
        setBusyAction('share');
        try {
            const blob = await renderProofPngBlob(result);
            if (!blob) return;
            const file = new File([blob], `bukti-cek-mbg-${nikSuffix || 'warga'}.png`, { type: 'image/png' });

            if (typeof navigator !== 'undefined' && navigator.share) {
                const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
                if (canShareFiles) {
                    await navigator.share({
                        title: 'Bukti Cek Status MBG — Posyandu Desa Alastengah',
                        text: `Status: ${result.status_label} (${result.masked_nik})`,
                        files: [file],
                    });
                    markShareDone();
                    return;
                }
            }

            // Fallback: download directly if Web Share files unsupported (desktop browsers)
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `bukti-cek-mbg-${nikSuffix || 'warga'}.png`;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            markShareDone();
        } catch {
            // User cancelled native share sheet — stay silent
        } finally {
            setBusyAction(null);
        }
    };

    const supportsNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    return (
        <motion.article
            initial={{ opacity: 0, y: 14, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            aria-live="polite"
            className={`portal-print-proof bg-white border ${visual.borderCls} rounded-2xl shadow-[0_6px_28px_-12px_rgba(27,67,50,0.16)] overflow-hidden`}
        >
            {/* Print-only Official Posyandu Kop */}
            <div className="portal-print-kop">
                <img src="/assets/brand/logo-emblem.png" alt="Logo Posyandu" className="w-12 h-12 rounded-full" />
                <div>
                    <div className="font-bold text-[15px] text-[#1D211F]">POSYANDU DESA ALASTENGAH</div>
                    <div className="text-xs text-[#5C645F]">
                        Bukti Pengecekan Status Penerima Makan Bergizi Gratis (MBG)
                    </div>
                </div>
            </div>

            {/* Status Band */}
            <div
                className={`${visual.headerBgCls} px-5 py-4 border-b border-black/5 flex items-center justify-between gap-4`}
            >
                <div className="flex items-center gap-3.5 min-w-0">
                    <img
                        src={visual.img}
                        alt={visual.pill}
                        className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-contain bg-white/80 p-1.5 border border-black/5 shrink-0"
                    />
                    <div className="min-w-0">
                        <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide ${visual.pillCls}`}
                        >
                            {result.status === 'AKTIF' && <CheckCircle2 size={12} />}
                            {result.status_label}
                        </span>
                        <h2 className="font-display font-bold text-lg sm:text-[21px] text-[#1D211F] leading-snug mt-1">
                            {visual.title}
                        </h2>
                    </div>
                </div>

                <div
                    className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg border-2 border-dashed text-[10px] font-extrabold tracking-widest uppercase shrink-0"
                    style={{ borderColor: visual.accent, color: visual.accent }}
                >
                    {visual.stampText}
                </div>
            </div>

            {/* 4-Stage Lifecycle Progress Strip (when matched in active 4 stages) */}
            {result.found && activeStageIdx >= 0 && !isArsipMasterIbu && (
                <div className="px-5 py-3 bg-[#FAF8F4] border-b border-[#ECE8DE]">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#6A726D] mb-2">
                        Posisi Tahap Siklus MBG
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                        {PORTAL_CATEGORIES.map((stage, idx) => {
                            const isCurrent = idx === activeStageIdx;
                            const isPassed = idx < activeStageIdx;
                            return (
                                <div
                                    key={stage.kode}
                                    className={`rounded-xl px-2 py-1.5 border text-center transition-colors ${
                                        isCurrent
                                            ? 'bg-white border-[#1B4332] shadow-xs'
                                            : isPassed
                                              ? 'bg-[#E8F3EC]/55 border-[#CBE0D2]'
                                              : 'bg-transparent border-[#E4DFD3] opacity-60'
                                    }`}
                                >
                                    <div
                                        className={`text-[10px] font-mono font-bold ${
                                            isCurrent ? 'text-[#1B4332]' : 'text-[#7A827D]'
                                        }`}
                                    >
                                        {stage.stepNum}
                                    </div>
                                    <div
                                        className={`text-[11px] leading-tight truncate ${
                                            isCurrent ? 'font-bold text-[#1D211F]' : 'font-medium text-[#5C645F]'
                                        }`}
                                    >
                                        {stage.shortName}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Ledger Body */}
            <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] px-3.5 py-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A726D]">
                            NIK Tersamarkan
                        </div>
                        <div className="text-sm sm:text-[15px] font-mono font-bold text-[#1D211F] mt-0.5 tabular-nums">
                            {result.masked_nik}
                        </div>
                    </div>

                    {result.found && (
                        <>
                            <div className="rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] px-3.5 py-2.5">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A726D]">
                                    Nama Tersamarkan
                                </div>
                                <div className="text-sm sm:text-[15px] font-bold text-[#1D211F] mt-0.5">
                                    {result.masked_name || '-'}
                                </div>
                            </div>

                            <div className="rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] px-3.5 py-2.5">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A726D]">
                                    Kategori MBG
                                </div>
                                <div className="flex items-center gap-2 mt-1">
                                    <img
                                        src={getCategoryThumb(result.kategori_kode)}
                                        alt={result.kategori || ''}
                                        className="w-6 h-6 rounded-md object-contain bg-white border border-[#E4DFD3] p-0.5 shrink-0"
                                    />
                                    <span className="text-sm font-bold text-[#1D211F]">{result.kategori || '-'}</span>
                                </div>
                            </div>

                            <div className="rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] px-3.5 py-2.5">
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A726D]">
                                    Wilayah Posyandu / Dusun
                                </div>
                                <div className="text-sm sm:text-[15px] font-bold text-[#1D211F] mt-0.5">
                                    {result.dusun || '-'}
                                </div>
                            </div>
                        </>
                    )}

                    <div
                        className={`rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] px-3.5 py-2.5 ${
                            result.found ? 'sm:col-span-2' : ''
                        }`}
                    >
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#6A726D]">
                            Waktu Pengecekan Resmi
                        </div>
                        <div className="text-sm font-semibold text-[#1D211F] mt-0.5 tabular-nums">
                            {result.checked_at}
                        </div>
                    </div>
                </div>

                {/* Official Note */}
                <p className="text-[13.5px] leading-relaxed text-[#454D48] bg-[#F7F5F0] border-l-3 border-[#1B4332] rounded-r-xl px-3.5 py-2.5">
                    {result.message}
                </p>

                {/* Actionable Checklist if NOT FOUND */}
                {result.status === 'BELUM_TERDAFTAR' && (
                    <ol className="space-y-1.5 text-[13px] text-[#454D48] list-decimal pl-5 leading-relaxed">
                        <li>
                            <strong>Periksa ulang 16 digit NIK</strong> sesuai KTP-el atau Kartu Keluarga Anda.
                        </li>
                        <li>
                            <strong>Hubungi kader Posyandu dusun setempat</strong> dengan membawa fotokopi KK/KTP dan
                            Buku KIA.
                        </li>
                        <li>Jika baru melahirkan, pastikan data bayi sudah dicatat kader pada pemutakhiran bulanan.</li>
                    </ol>
                )}

                {/* Action Buttons */}
                <div className="portal-no-print pt-3 border-t border-[#ECE8DE] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        {supportsNativeShare && (
                            <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={handleSharePNG}
                                className="portal-btn-primary text-xs sm:text-[13px] px-3.5 py-2"
                            >
                                {shareDone ? <Check size={15} /> : <Share2 size={15} />}
                                <span>
                                    {busyAction === 'share'
                                        ? 'Menyiapkan...'
                                        : shareDone
                                          ? 'Siap Dibagikan'
                                          : 'Bagikan Bukti'}
                                </span>
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={handleDownloadPNG}
                            className={
                                supportsNativeShare
                                    ? 'portal-btn-outline text-xs sm:text-[13px] px-3.5 py-2'
                                    : 'portal-btn-primary text-xs sm:text-[13px] px-3.5 py-2'
                            }
                        >
                            <Download size={15} />
                            <span>{busyAction === 'download' ? 'Membuat PNG...' : 'Unduh Bukti (.png)'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="portal-btn-outline text-xs sm:text-[13px] px-3.5 py-2"
                        >
                            <Printer size={15} />
                            <span>Cetak</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={onReset}
                        className="portal-btn-outline text-xs sm:text-[13px] px-3.5 py-2"
                    >
                        <RotateCcw size={14} />
                        <span>Cek NIK Lain</span>
                    </button>
                </div>
            </div>
        </motion.article>
    );
}
