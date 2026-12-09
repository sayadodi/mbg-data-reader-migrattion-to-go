import { Head, router, usePage } from '@inertiajs/react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, FileText, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';

import AnimatedNumber from '../../components/portal/AnimatedNumber';
import TableLoadingBar from '../../components/TableLoadingBar';
import AdminLayout from '../../layouts/AdminLayout';
import { penerimaFilterPath, submitPostDownload, visitFiltered } from '../../lib/routes';
import type { DusunOption, SharedPageProps } from '../../types/mbg';

interface KategoriOption {
    id: number;
    nama: string;
    kode: string;
}

interface ValidationRow {
    id: number;
    kode: string;
    nama: string;
    total: number;
    valid: number;
    kuning: number;
    merah: number;
}

interface Props {
    dusuns: DusunOption[];
    kategoris: KategoriOption[];
    selectedDusun: number;
    selectedKatID: number;
    validationRows: ValidationRow[];
    totals: {
        total: number;
        valid: number;
        kuning: number;
        merah: number;
    };
}

export default function ExportIndex({
    dusuns,
    kategoris,
    selectedDusun,
    selectedKatID,
    validationRows,
    totals,
}: Props) {
    const { props } = usePage<SharedPageProps>();
    const routes = props.routes;
    const csrfToken = props.csrf_token || '';
    const user = props.auth?.user;
    const isPetugas = user?.role === 'petugas_dusun';

    const [dusunId, setDusunId] = useState<number>(selectedDusun);
    const [kategoriId, setKategoriId] = useState<number>(selectedKatID);
    const [isSwitching, setIsSwitching] = useState(false);

    useEffect(() => {
        setDusunId(selectedDusun);
    }, [selectedDusun]);

    useEffect(() => {
        setKategoriId(selectedKatID);
    }, [selectedKatID]);

    const handleDusunChange = (nextDusun: number) => {
        setDusunId(nextDusun);
        if (!routes.exportFilter) return;
        router.post(
            routes.exportFilter,
            { dusun_id: nextDusun, kategori_id: kategoriId },
            {
                only: ['selectedDusun', 'selectedKatID', 'validationRows', 'totals'],
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setIsSwitching(true),
                onFinish: () => setIsSwitching(false),
            },
        );
    };

    const handleDownloadExcel = (format: 'template04' | 'laporan') => {
        if (!routes.exportExcel) return;
        submitPostDownload(
            routes.exportExcel,
            { dusun_id: dusunId, kategori_id: kategoriId, format },
            csrfToken,
            false,
        );
    };

    const handleOpenPdf = () => {
        if (!routes.exportPdf) return;
        submitPostDownload(routes.exportPdf, { dusun_id: dusunId, kategori_id: kategoriId }, csrfToken, true);
    };

    const validPct = totals.total > 0 ? Math.round((totals.valid / totals.total) * 100) : 100;
    const kuningPct = totals.total > 0 ? (totals.kuning / totals.total) * 100 : 0;
    const merahPct = totals.total > 0 ? (totals.merah / totals.total) * 100 : 0;
    const validBarPct = totals.total > 0 ? (totals.valid / totals.total) * 100 : 100;

    return (
        <AdminLayout
            title="Ekspor Excel & PDF"
            subtitle="Validasi pra-ekspor 3-warna dan unduh Template Nasional template-04, Laporan Multi-Sheet, atau PDF A4 Landscape"
            activePath="/export"
        >
            <Head title="Ekspor Excel & PDF — MBG DataReader" />

            <div className="space-y-6">
                {/* Filter Dusun & Kategori */}
                <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                    <div>
                        <label className="block text-xs font-bold mb-1.5">Wilayah Dusun (Wajib Pilih 1 Dusun) *</label>
                        <select
                            disabled={isPetugas}
                            value={dusunId}
                            onChange={(e) => handleDusunChange(Number(e.target.value))}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-base sm:text-sm font-semibold disabled:opacity-60"
                        >
                            {dusuns.map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.nama}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-bold mb-1.5">Filter Kategori (Opsional)</label>
                        <select
                            value={kategoriId}
                            onChange={(e) => setKategoriId(Number(e.target.value))}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-base sm:text-sm"
                        >
                            <option value={0}>Semua Kategori (4 Kategori)</option>
                            {kategoris.map((k) => (
                                <option key={k.id} value={k.id}>
                                    {k.nama}
                                </option>
                            ))}
                        </select>
                    </div>
                </section>

                {/* Pre-Export 3-Color Readiness Gauge & Validation Summary */}
                <section
                    className={`bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden transition-opacity ${
                        isSwitching ? 'opacity-80' : 'opacity-100'
                    }`}
                >
                    <TableLoadingBar active={isSwitching} />
                    <div className="p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h2 className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                        Kesiapan Validasi Pra-Ekspor
                                    </h2>
                                    <span
                                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                            totals.merah === 0
                                                ? 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300'
                                                : 'bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300'
                                        }`}
                                    >
                                        {totals.merah === 0 ? (
                                            <>
                                                <CheckCircle2 size={12} /> Siap Setor Nasional
                                            </>
                                        ) : (
                                            <>
                                                <ShieldAlert size={12} /> {totals.merah} Perlu Perbaikan
                                            </>
                                        )}
                                    </span>
                                </div>
                                <p className="text-xs text-[#646B66] dark:text-[#98A29D] mt-0.5">
                                    <strong className="text-[#1D211F] dark:text-[#F1EFEA] tabular-nums">
                                        <AnimatedNumber value={validPct} duration={0.5} />% Valid
                                    </strong>{' '}
                                    (<AnimatedNumber value={totals.valid} duration={0.5} /> dari{' '}
                                    <AnimatedNumber value={totals.total} duration={0.5} /> data) — periksa catatan Merah
                                    sebelum mengunggah template-04.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs font-bold tabular-nums">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300">
                                    <CheckCircle2 size={13} /> Valid: {totals.valid}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300">
                                    <AlertCircle size={13} /> Kuning: {totals.kuning}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300">
                                    <ShieldAlert size={13} /> Merah: {totals.merah}
                                </span>
                            </div>
                        </div>

                        {/* Animated 3-Color Readiness Bar */}
                        <div
                            className="h-3 w-full rounded-full bg-[#F2EFE7] dark:bg-[#262D29] overflow-hidden flex gap-0.5"
                            role="img"
                            aria-label={`Valid ${totals.valid}, Kuning ${totals.kuning}, Merah ${totals.merah}`}
                        >
                            {totals.valid > 0 && (
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${validBarPct}%` }}
                                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                                    className="h-full bg-[#1B4332] dark:bg-emerald-500"
                                />
                            )}
                            {totals.kuning > 0 && (
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${Math.max(kuningPct, 2)}%` }}
                                    transition={{ duration: 0.5, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                                    className="h-full bg-[#D97706]"
                                />
                            )}
                            {totals.merah > 0 && (
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${Math.max(merahPct, 2)}%` }}
                                    transition={{ duration: 0.5, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                                    className="h-full bg-[#C53030]"
                                />
                            )}
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                            {validationRows.map((row) => (
                                <div
                                    key={row.kode}
                                    className="p-3.5 sm:p-4 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] space-y-2"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                            {row.nama}
                                        </span>
                                        <span className="text-xs font-bold text-[#646B66] dark:text-[#98A29D] tabular-nums">
                                            {row.total} data
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                                        <span className="text-[#1B4332] dark:text-emerald-400">{row.valid} V</span>
                                        <span className="text-[#9C661F] dark:text-amber-400">{row.kuning} K</span>
                                        <span className="text-[#A63A32] dark:text-rose-400">{row.merah} M</span>
                                    </div>
                                    {row.merah > 0 && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                visitFiltered(penerimaFilterPath(routes, row.kode), {
                                                    dusun_id: dusunId,
                                                    status_validasi: 'merah',
                                                })
                                            }
                                            className="inline-block text-[11px] font-bold text-[#A63A32] dark:text-rose-400 hover:underline cursor-pointer"
                                        >
                                            Perbaiki {row.merah} Data Merah →
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* 3 Export Format Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-white dark:bg-[#1A1E1C] border-2 border-[#1B4332]/35 dark:border-emerald-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4">
                        <div>
                            <div className="w-11 h-11 rounded-xl bg-[#E8F3EC] dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-400 flex items-center justify-center mb-3">
                                <FileSpreadsheet size={22} />
                            </div>
                            <span className="inline-block px-2 py-0.5 rounded-full bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 text-[10px] font-bold uppercase mb-2">
                                Format Utama Portal Nasional
                            </span>
                            <h3 className="text-sm font-bold text-[#1D211F] dark:text-white">
                                Excel Template-04 (.xlsx)
                            </h3>
                            <p className="mt-1 text-xs text-[#646B66] dark:text-[#98A29D]">
                                Patch XML langsung dari template resmi nasional (dropdown, styling, dynamic array
                                formula{' '}
                                <code className="px-1 py-0.5 rounded bg-[#F2EFE7] dark:bg-[#262D29] font-mono text-[11px]">
                                    I3:K3
                                </code>
                                , dan sheet{' '}
                                <code className="px-1 py-0.5 rounded bg-[#F2EFE7] dark:bg-[#262D29] font-mono text-[11px]">
                                    subcategory
                                </code>{' '}
                                100% utuh).
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleDownloadExcel('template04')}
                            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-[#0E1914] text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                            <Download size={15} /> Unduh Excel Template-04
                        </button>
                    </div>

                    <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5 flex flex-col justify-between gap-4">
                        <div>
                            <div className="w-11 h-11 rounded-xl bg-[#EAF2F8] dark:bg-sky-500/15 text-[#1D5B79] dark:text-sky-400 flex items-center justify-center mb-3">
                                <FileSpreadsheet size={22} />
                            </div>
                            <h3 className="text-sm font-bold text-[#1D211F] dark:text-white">
                                Excel Format Laporan (.xlsx)
                            </h3>
                            <p className="mt-1 text-xs text-[#646B66] dark:text-[#98A29D]">
                                Workbook multi-sheet (Master + Bumil, Busui, Batita, Balita) lengkap dengan seluruh
                                kolom dinamis aktif dan ringkasan total.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleDownloadExcel('laporan')}
                            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#1D211F] dark:bg-[#2A312D] hover:opacity-90 text-white text-xs font-bold transition-opacity cursor-pointer"
                        >
                            <Download size={15} /> Unduh Excel Laporan
                        </button>
                    </div>

                    <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5 flex flex-col justify-between gap-4">
                        <div>
                            <div className="w-11 h-11 rounded-xl bg-[#FBECEB] dark:bg-rose-500/15 text-[#A63A32] dark:text-rose-400 flex items-center justify-center mb-3">
                                <FileText size={22} />
                            </div>
                            <h3 className="text-sm font-bold text-[#1D211F] dark:text-white">
                                PDF A4 Landscape Siap Cetak
                            </h3>
                            <p className="mt-1 text-xs text-[#646B66] dark:text-[#98A29D]">
                                Laporan hitam-putih hemat tinta dengan kop resmi &amp; logo grayscale, struktur kolom{' '}
                                <code className="px-1 py-0.5 rounded bg-[#F2EFE7] dark:bg-[#262D29] font-mono text-[11px]">
                                    template-04
                                </code>
                                , dan blok tanda tangan kader.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleOpenPdf}
                            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] hover:border-[#1B4332] dark:hover:border-emerald-400 text-xs font-bold transition-colors cursor-pointer"
                        >
                            <FileText size={15} /> Buka Pratinjau Cetak PDF
                        </button>
                    </div>
                </div>
            </div>
        </AdminLayout>
    );
}
