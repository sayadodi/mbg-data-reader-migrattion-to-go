import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    Download,
    FileSpreadsheet,
    ShieldAlert,
    Trash2,
    Upload,
    UploadCloud,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';

import TableLoadingBar from '../../components/TableLoadingBar';
import AdminLayout from '../../layouts/AdminLayout';
import { penerimaFilterPath, penerimaTemplatePath, visitFiltered } from '../../lib/routes';
import type { DusunOption, SharedPageProps } from '../../types/mbg';

interface KategoriOption {
    id: number;
    nama: string;
    kode: string;
}

interface CategorySummaryRow {
    id: number;
    kode: string;
    nama: string;
    total: number;
    valid: number;
    kuning: number;
    merah: number;
}

interface RecentImportRow {
    id: number;
    user_name: string;
    dusun_nama: string;
    summary: string;
    created_at: string;
}

interface Props {
    dusuns: DusunOption[];
    kategoris: KategoriOption[];
    selectedDusun: number;
    selectedKategori: string;
    categoryRows: CategorySummaryRow[];
    totals: {
        total: number;
        valid: number;
        kuning: number;
        merah: number;
    };
    recentImports: RecentImportRow[];
}

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImportIndex({
    dusuns,
    kategoris,
    selectedDusun,
    selectedKategori,
    categoryRows,
    totals,
    recentImports,
}: Props) {
    const { props } = usePage<SharedPageProps>();
    const routes = props.routes;
    const user = props.auth?.user;
    const isPetugas = user?.role === 'petugas_dusun';
    const canManageVillage = Boolean(user?.can_manage_village);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const dragDepthRef = useRef(0);
    const [dragging, setDragging] = useState(false);
    const [isSwitching, setIsSwitching] = useState(false);
    const [clientErr, setClientErr] = useState<string | null>(null);

    const form = useForm<{
        file: File | null;
        dusun_id: number;
        kategori_kode: string;
        auto_create_kolom: boolean;
    }>({
        file: null,
        dusun_id: selectedDusun,
        kategori_kode: selectedKategori || '',
        auto_create_kolom: false,
    });

    useEffect(() => {
        form.setData('dusun_id', selectedDusun);
    }, [selectedDusun]);

    const handleDusunChange = (nextDusun: number) => {
        form.setData('dusun_id', nextDusun);
        if (!routes.importFilter) return;
        router.post(
            routes.importFilter,
            { dusun_id: nextDusun, kategori: form.data.kategori_kode || '' },
            {
                only: ['selectedDusun', 'categoryRows', 'totals', 'recentImports'],
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setIsSwitching(true),
                onFinish: () => setIsSwitching(false),
            },
        );
    };

    const acceptFile = (file: File | null) => {
        setClientErr(null);
        form.clearErrors('file');
        if (!file) {
            form.setData('file', null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            return;
        }
        if (!file.name.toLowerCase().endsWith('.xlsx')) {
            setClientErr('Format berkas harus Excel (.xlsx).');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setClientErr('Ukuran berkas melebihi batas maksimal 5 MB.');
            return;
        }
        form.setData('file', file);
    };

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        dragDepthRef.current = 0;
        setDragging(false);
        acceptFile(e.dataTransfer.files?.[0] || null);
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!form.data.file) {
            setClientErr('Pilih file Excel (.xlsx) terlebih dahulu.');
            return;
        }
        if (!routes.import) return;
        form.post(routes.import, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.setData('file', null);
                if (fileInputRef.current) fileInputRef.current.value = '';
            },
        });
    };

    const pct = form.progress?.percentage ?? 0;

    return (
        <AdminLayout
            title="Impor Data Excel"
            subtitle="Unggah Template Nasional template-04, Laporan Multi-Sheet, atau Template per Kategori (.xlsx)"
            activePath="/import"
        >
            <Head title="Impor Data Excel — MBG DataReader" />

            <div className="space-y-5 sm:space-y-6">
                {/* Main Import Form Card */}
                <form
                    onSubmit={handleSubmit}
                    className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 space-y-5"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                        <div>
                            <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1.5">
                                Target Posyandu / Dusun (Wajib) *
                            </label>
                            <select
                                disabled={isPetugas || form.processing}
                                value={form.data.dusun_id}
                                onChange={(e) => handleDusunChange(Number(e.target.value))}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-base sm:text-sm font-semibold disabled:opacity-60"
                            >
                                {dusuns.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {d.nama}
                                    </option>
                                ))}
                            </select>
                            {form.errors.dusun_id && (
                                <p className="text-xs text-[#A63A32] mt-1">{form.errors.dusun_id}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1.5">
                                Mode Kategori Sheet
                            </label>
                            <select
                                disabled={form.processing}
                                value={form.data.kategori_kode}
                                onChange={(e) => form.setData('kategori_kode', e.target.value)}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-base sm:text-sm"
                            >
                                <option value="">Deteksi Otomatis (Template-04 / Multi-Sheet)</option>
                                {kategoris.map((k) => (
                                    <option key={k.kode} value={k.kode}>
                                        Fallback Sheet Tunggal: {k.nama}
                                    </option>
                                ))}
                            </select>
                            <p className="text-[11px] text-[#646B66] dark:text-[#98A29D] mt-1">
                                Biarkan <strong>Deteksi Otomatis</strong> untuk file template-04 atau file dengan nama
                                sheet kategori.
                            </p>
                        </div>
                    </div>

                    {/* Drag-and-Drop Upload Area */}
                    <div>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".xlsx"
                            className="hidden"
                            onChange={(e) => acceptFile(e.target.files?.[0] || null)}
                        />

                        <AnimatePresence mode="wait">
                            {!form.data.file ? (
                                <motion.div
                                    key="dropzone"
                                    role="button"
                                    tabIndex={0}
                                    aria-label="Pilih atau seret file Excel (.xlsx) untuk diimpor"
                                    initial={{ opacity: 0, scale: 0.99 }}
                                    animate={{ opacity: 1, scale: dragging ? 1.01 : 1 }}
                                    exit={{ opacity: 0, scale: 0.98 }}
                                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                    onDragEnter={(e) => {
                                        e.preventDefault();
                                        dragDepthRef.current += 1;
                                        setDragging(true);
                                    }}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                    }}
                                    onDragLeave={(e) => {
                                        e.preventDefault();
                                        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
                                        if (dragDepthRef.current === 0) setDragging(false);
                                    }}
                                    onDrop={handleDrop}
                                    onClick={() => fileInputRef.current?.click()}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            fileInputRef.current?.click();
                                        }
                                    }}
                                    className={`rounded-2xl border-2 border-dashed px-4 py-8 sm:py-10 text-center cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30 ${
                                        dragging
                                            ? 'border-[#1B4332] bg-[#E8F3EC]/70 dark:border-emerald-400 dark:bg-emerald-500/10'
                                            : 'border-[#D6D0C4] dark:border-[#343D38] bg-[#FAF8F4] dark:bg-[#131615] hover:border-[#1B4332]/50'
                                    }`}
                                >
                                    <motion.div
                                        animate={{ y: dragging ? -4 : 0, scale: dragging ? 1.06 : 1 }}
                                        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                                        className="w-12 h-12 mx-auto rounded-2xl bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] text-[#1B4332] dark:text-emerald-400 flex items-center justify-center mb-3 shadow-xs"
                                    >
                                        <UploadCloud size={24} />
                                    </motion.div>
                                    <div className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                        {dragging
                                            ? 'Lepaskan berkas Excel di sini'
                                            : 'Ketuk untuk memilih atau seret file Excel ke sini'}
                                    </div>
                                    <div className="text-xs text-[#646B66] dark:text-[#98A29D] mt-1">
                                        Format <strong>.xlsx</strong> (template-04 / Multi-Sheet / Template Kategori) •
                                        Maksimal 5 MB
                                    </div>
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="selected-file"
                                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                    className="rounded-2xl border border-[#1B4332]/30 dark:border-emerald-500/35 bg-[#E8F3EC]/55 dark:bg-emerald-500/10 p-4 flex items-center justify-between gap-3"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-11 h-11 rounded-xl bg-[#1B4332] text-white dark:bg-emerald-500 dark:text-[#0E1914] flex items-center justify-center shrink-0">
                                            <FileSpreadsheet size={20} />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA] truncate">
                                                {form.data.file.name}
                                            </div>
                                            <div className="text-xs text-[#646B66] dark:text-[#98A29D] tabular-nums">
                                                {formatBytes(form.data.file.size)} • Siap diimpor
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={form.processing}
                                        onClick={() => acceptFile(null)}
                                        className="p-2 rounded-xl text-[#A63A32] hover:bg-[#FBECEB] dark:hover:bg-rose-500/15 cursor-pointer shrink-0"
                                        title="Hapus & ganti berkas"
                                        aria-label="Hapus berkas"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {clientErr && <p className="text-xs text-[#A63A32] mt-2 font-semibold">{clientErr}</p>}
                        {form.errors.file && (
                            <p className="text-xs text-[#A63A32] mt-2 font-semibold">{form.errors.file}</p>
                        )}
                    </div>

                    {/* Optional Super Admin Auto-Create Dynamic Columns */}
                    {canManageVillage && (
                        <label className="flex items-start gap-2.5 text-xs text-[#4B534E] dark:text-[#B4BDB8] cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={form.data.auto_create_kolom}
                                onChange={(e) => form.setData('auto_create_kolom', e.target.checked)}
                                className="mt-0.5 rounded accent-[#1B4332] w-4 h-4 shrink-0"
                            />
                            <span>
                                <strong>Buat kolom dinamis baru otomatis</strong> apabila berkas Excel memiliki kolom
                                tambahan di luar kolom standar (khusus Admin Desa).
                            </span>
                        </label>
                    )}

                    {/* Real Upload Progress */}
                    <AnimatePresence>
                        {form.processing && (
                            <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="space-y-1.5 overflow-hidden"
                            >
                                <div className="flex items-center justify-between text-xs font-semibold text-[#1B4332] dark:text-emerald-300 tabular-nums">
                                    <span>
                                        {pct < 100 ? 'Mengunggah berkas Excel...' : 'Memproses & menyimpan data...'}
                                    </span>
                                    <span>{pct}%</span>
                                </div>
                                <div className="h-2.5 w-full rounded-full bg-[#ECE8DE] dark:bg-[#262D29] overflow-hidden">
                                    <motion.div
                                        initial={{ width: '10%' }}
                                        animate={{ width: `${Math.max(pct, 12)}%` }}
                                        transition={{ duration: 0.25, ease: 'easeOut' }}
                                        className="h-full bg-[#1B4332] dark:bg-emerald-400 rounded-full"
                                    />
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-[#ECE8DE] dark:border-[#2C332F]">
                        <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                            NIK yang sudah ada di posyandu yang sama akan otomatis diperbarui (upsert) tanpa duplikasi.
                        </p>
                        <button
                            type="submit"
                            disabled={form.processing || !form.data.file}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-[#0E1914] text-white text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                        >
                            <Upload size={15} />
                            {form.processing ? 'Sedang Mengimpor...' : 'Unggah & Impor Sekarang'}
                        </button>
                    </div>
                </form>

                {/* Current Posyandu Data Snapshot (Matches Export/Index 2x2 grid on mobile) */}
                <section
                    className={`bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden transition-opacity ${
                        isSwitching ? 'opacity-80' : 'opacity-100'
                    }`}
                >
                    <TableLoadingBar active={isSwitching} />
                    <div className="p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-sm font-bold text-[#1D211F] dark:text-white">
                                    Kondisi Data Posyandu Terpilih
                                </h2>
                                <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                    Jumlah penerima dan status validasi terkini — diperbarui otomatis setelah impor.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-1.5 text-xs font-bold tabular-nums">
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

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                            {categoryRows.map((row) => (
                                <button
                                    key={row.kode}
                                    type="button"
                                    onClick={() =>
                                        visitFiltered(penerimaFilterPath(routes, row.kode), {
                                            dusun_id: form.data.dusun_id,
                                        })
                                    }
                                    className="text-left p-3.5 sm:p-4 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] hover:border-[#1B4332]/45 transition-colors space-y-2 cursor-pointer"
                                >
                                    <div className="flex items-center justify-between gap-1">
                                        <span className="text-xs font-bold text-[#1D211F] dark:text-[#F1EFEA] truncate">
                                            {row.nama}
                                        </span>
                                        <span className="text-xs font-bold text-[#646B66] dark:text-[#98A29D] tabular-nums shrink-0">
                                            {row.total}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                                        <span className="text-[#1B4332] dark:text-emerald-400">{row.valid} V</span>
                                        <span className="text-[#9C661F] dark:text-amber-400">{row.kuning} K</span>
                                        <span className="text-[#A63A32] dark:text-rose-400">{row.merah} M</span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Download Ready-to-Fill Templates */}
                <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-bold text-[#1D211F] dark:text-white">
                                Unduh Template Excel Siap Isi
                            </h2>
                            <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                Gunakan format resmi nasional{' '}
                                <code className="px-1 py-0.5 rounded bg-[#F2EFE7] dark:bg-[#262D29] font-mono text-[11px]">
                                    template-04
                                </code>{' '}
                                untuk semua kategori sekaligus, atau template khusus per kategori.
                            </p>
                        </div>
                        <a
                            href={routes.importTemplate04 ?? '#'}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-xs font-bold shrink-0 transition-colors"
                        >
                            <FileSpreadsheet size={15} /> Template Nasional (template-04)
                        </a>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {kategoris.map((k) => (
                            <a
                                key={k.kode}
                                href={penerimaTemplatePath(routes, k.kode)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] hover:border-[#1B4332]/45 text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] transition-colors"
                            >
                                <Download size={14} className="text-[#1B4332] dark:text-emerald-400 shrink-0" />
                                <span className="truncate">{k.nama}</span>
                            </a>
                        ))}
                    </div>
                </section>

                {/* Recent Import History */}
                {recentImports.length > 0 && (
                    <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden">
                        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E4DFD3] dark:border-[#2C332F] flex items-center gap-2">
                            <Clock size={15} className="text-[#1B4332] dark:text-emerald-400" />
                            <h2 className="text-sm font-bold text-[#1D211F] dark:text-white">Riwayat Impor Terakhir</h2>
                        </div>
                        <div className="divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                            {recentImports.map((item) => (
                                <div
                                    key={item.id}
                                    className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="font-semibold text-[#1D211F] dark:text-[#F1EFEA]">
                                            {item.summary}
                                        </div>
                                        <div className="text-[11px] text-[#646B66] dark:text-[#98A29D]">
                                            {item.user_name} • {item.dusun_nama}
                                        </div>
                                    </div>
                                    <span className="font-mono text-[11px] text-[#646B66] dark:text-[#98A29D] shrink-0">
                                        {item.created_at}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </AdminLayout>
    );
}
