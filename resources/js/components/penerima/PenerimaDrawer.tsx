import {
    AlertCircle,
    ArrowRight,
    CalendarClock,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Loader2,
    ShieldAlert,
    Sparkles,
    UserCheck,
    X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, type FormEvent } from 'react';

import { useExactNikCheck } from '../../hooks/useExactNikCheck';
import { penerimaFilterPath, useAppRoutes, visitFiltered } from '../../lib/routes';
import {
    calcPregnancyInfo,
    evaluateLivePenerimaWarnings,
    expectedDobSegment,
    formatAge,
    formatIsoDateShort,
    formatNikGroups,
    isDigits16,
    type FocusField,
    type KategoriKode,
} from '../../lib/validation';
import type { DusunOption, KolomDinamisItem } from '../../types/mbg';
import DateInputID from '../DateInputID';
import NikInput from '../NikInput';
import MasterIbuCombobox from './MasterIbuCombobox';
import type { MasterIbuOpt, PenerimaItem, PenerimaSaveData } from './types';

interface PenerimaDrawerProps {
    open: boolean;
    onClose: () => void;
    kategori: { id: number; nama: string; kode: KategoriKode };
    editingItem: PenerimaItem | null;
    focusField: FocusField | null;
    isPetugas: boolean;
    dusuns: DusunOption[];
    koloms: KolomDinamisItem[];
    masterIbus: MasterIbuOpt[];
    selectedMasterLabel: string | null;
    onSelectMaster: (m: MasterIbuOpt) => void;
    onClearMaster: () => void;
    data: PenerimaSaveData;
    errors: Partial<Record<string, string>>;
    processing: boolean;
    setData: <K extends keyof PenerimaSaveData>(key: K, value: PenerimaSaveData[K]) => void;
    onPatchData: (patch: Partial<PenerimaSaveData>) => void;
    onSubmit: (e: FormEvent) => void;
    queueIndex?: number;
    queueTotal?: number;
    onNavigatePrev?: () => void;
    onNavigateNext?: () => void;
    onSubmitAndNext?: () => void;
}

const inputBaseCls =
    'block w-full min-w-0 max-w-full h-[44px] sm:h-[40px] px-3 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm text-[#1D211F] dark:text-[#F1EFEA] outline-none focus:border-[#1B4332] dark:focus:border-emerald-400 transition-colors disabled:opacity-60 box-border';

export default function PenerimaDrawer({
    open,
    onClose,
    kategori,
    editingItem,
    focusField,
    isPetugas,
    dusuns,
    koloms,
    masterIbus,
    selectedMasterLabel,
    onSelectMaster,
    onClearMaster,
    data,
    errors,
    processing,
    setData,
    onPatchData,
    onSubmit,
    queueIndex = -1,
    queueTotal = 0,
    onNavigatePrev,
    onNavigateNext,
    onSubmitAndNext,
}: PenerimaDrawerProps) {
    const routes = useAppRoutes();
    const fieldRefs = useRef<Partial<Record<FocusField, HTMLElement | null>>>({});
    const formRef = useRef<HTMLFormElement | null>(null);

    const isFemaleOnly = kategori.kode === 'bumil' || kategori.kode === 'busui';

    // Escape closes drawer (blocked while saving)
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !processing) {
                e.preventDefault();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, processing, onClose]);

    // Auto-focus & highlight requested field when opened via 1-Click Fix
    useEffect(() => {
        if (!open || !focusField) return;
        const t = window.setTimeout(() => {
            const el = fieldRefs.current[focusField];
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.focus();
            }
        }, 140);
        return () => window.clearTimeout(t);
    }, [open, focusField, editingItem?.id]);

    const liveWarnings = useMemo(
        () => evaluateLivePenerimaWarnings(kategori.kode, data),
        [
            kategori.kode,
            data.nik,
            data.tanggal_lahir,
            data.jenis_kelamin,
            data.hpht,
            data.nama_anak,
            data.nik_anak,
            data.tanggal_lahir_anak,
            data.nama_ibu,
            data.nik_ibu,
            data.tanggal_lahir_ibu,
        ],
    );

    const ageInfo = useMemo(() => formatAge(data.tanggal_lahir), [data.tanggal_lahir]);
    const childAgeInfo = useMemo(() => formatAge(data.tanggal_lahir_anak), [data.tanggal_lahir_anak]);
    const pregnancyInfo = useMemo(
        () => (kategori.kode === 'bumil' ? calcPregnancyInfo(data.hpht) : null),
        [kategori.kode, data.hpht],
    );

    const expectedSeg = useMemo(
        () => expectedDobSegment(data.tanggal_lahir, isFemaleOnly ? 'P' : data.jenis_kelamin),
        [data.tanggal_lahir, data.jenis_kelamin, isFemaleOnly],
    );
    const nikMatchedDob = isDigits16(data.nik) && expectedSeg !== '' && data.nik.slice(6, 12) === expectedSeg;

    // Real-time unique 16-digit NIK duplicate & Master Ibu protection
    const mainNikCheck = useExactNikCheck(data.nik, open, editingItem?.nik);
    const motherNikCheck = useExactNikCheck(
        data.nik_ibu,
        open && (kategori.kode === 'batita' || kategori.kode === 'balita'),
    );
    const childNikCheck = useExactNikCheck(data.nik_anak, open && kategori.kode === 'busui');

    const isPrimaryNikDuplicate = Boolean(mainNikCheck.activeRecipient);

    const mainMasterDiffers =
        Boolean(mainNikCheck.masterIbu?.same_dusun) &&
        (data.nama.trim().toUpperCase() !== (mainNikCheck.masterIbu?.nama || '').trim().toUpperCase() ||
            Boolean(
                mainNikCheck.masterIbu?.tanggal_lahir && data.tanggal_lahir !== mainNikCheck.masterIbu.tanggal_lahir,
            ));

    const motherMasterDiffers =
        Boolean(motherNikCheck.masterIbu?.same_dusun) &&
        (data.nama_ibu.trim().toUpperCase() !== (motherNikCheck.masterIbu?.nama || '').trim().toUpperCase() ||
            Boolean(
                motherNikCheck.masterIbu?.tanggal_lahir &&
                data.tanggal_lahir_ibu !== motherNikCheck.masterIbu.tanggal_lahir,
            ));

    const focusToField = (field?: FocusField) => {
        if (!field) return;
        const el = fieldRefs.current[field];
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.focus();
        }
    };

    const bindRef = (field: FocusField) => (el: HTMLElement | null) => {
        fieldRefs.current[field] = el;
    };

    const hlCls = (field: FocusField) => (focusField === field ? 'mbg-field-highlight' : '');

    const dangerCount = liveWarnings.filter((w) => w.type === 'danger').length;
    const warnCount = liveWarnings.filter((w) => w.type === 'warning').length;

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
                    onClick={() => {
                        if (!processing) onClose();
                    }}
                    role="dialog"
                    aria-modal="true"
                    aria-label={editingItem ? `Edit ${kategori.nama}` : `Tambah ${kategori.nama}`}
                >
                    <motion.div
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                        className="relative w-full max-w-2xl bg-[#FAF8F4] dark:bg-[#1A1E1C] border-l border-[#E4DFD3] dark:border-[#2C332F] shadow-2xl h-dvh flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Sticky Drawer Header */}
                        <div className="px-5 sm:px-6 py-4 bg-white dark:bg-[#1A1E1C] border-b border-[#E4DFD3] dark:border-[#2C332F] flex items-center justify-between gap-3 shrink-0">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h2 className="text-base font-bold text-[#1D211F] dark:text-[#F1EFEA] truncate">
                                        {editingItem ? `Edit ${kategori.nama}` : `Tambah ${kategori.nama}`}
                                    </h2>
                                    {dangerCount === 0 &&
                                    warnCount === 0 &&
                                    data.nik.length === 16 &&
                                    data.tanggal_lahir ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 shrink-0">
                                            <CheckCircle2 size={11} /> Siap Valid
                                        </span>
                                    ) : liveWarnings.length > 0 ? (
                                        <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                                                dangerCount > 0
                                                    ? 'bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300'
                                                    : 'bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300'
                                            }`}
                                        >
                                            <AlertCircle size={11} /> {liveWarnings.length} Catatan
                                        </span>
                                    ) : null}
                                </div>
                                <p className="text-xs text-[#646B66] dark:text-[#98A29D] mt-0.5 truncate">
                                    {editingItem
                                        ? `${editingItem.nama} • ${formatNikGroups(editingItem.nik)}`
                                        : 'Validasi NIK, usia, dan aturan MBG berjalan otomatis saat Anda mengetik.'}
                                </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                                {editingItem && queueTotal > 1 && queueIndex >= 0 && (
                                    <div className="inline-flex items-center rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] p-0.5">
                                        <button
                                            type="button"
                                            disabled={processing || queueIndex <= 0}
                                            onClick={onNavigatePrev}
                                            title="Data sebelumnya"
                                            aria-label="Data sebelumnya"
                                            className="p-1.5 rounded-lg text-[#4B534E] dark:text-[#B4BDB8] hover:bg-white dark:hover:bg-[#1A1E1C] disabled:opacity-30 cursor-pointer"
                                        >
                                            <ChevronLeft size={14} />
                                        </button>
                                        <span className="px-1.5 text-[11px] font-mono font-bold text-[#1D211F] dark:text-[#E5E3DD] tabular-nums">
                                            {queueIndex + 1}/{queueTotal}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={processing || queueIndex >= queueTotal - 1}
                                            onClick={onNavigateNext}
                                            title="Data berikutnya"
                                            aria-label="Data berikutnya"
                                            className="p-1.5 rounded-lg text-[#4B534E] dark:text-[#B4BDB8] hover:bg-white dark:hover:bg-[#1A1E1C] disabled:opacity-30 cursor-pointer"
                                        >
                                            <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                                <button
                                    type="button"
                                    disabled={processing}
                                    onClick={onClose}
                                    className="p-2 rounded-xl text-[#646B66] hover:text-[#1D211F] dark:text-[#98A29D] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                                    aria-label="Tutup panel"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Scrollable Body */}
                        <form
                            key={editingItem ? `edit-${editingItem.id}` : 'create'}
                            ref={formRef}
                            id="penerima-drawer-form"
                            onSubmit={onSubmit}
                            className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5"
                        >
                            {/* Live Validation Strip (clickable to jump to exact field) */}
                            {liveWarnings.length > 0 && (
                                <div className="p-3.5 rounded-xl bg-white dark:bg-[#131615] border border-amber-300/70 dark:border-amber-500/30 space-y-2">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#9C661F] dark:text-amber-300 flex items-center gap-1.5">
                                        <AlertCircle size={13} /> Validasi Real-Time (Klik untuk fokus ke kolom)
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {liveWarnings.map((w, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => focusToField(w.field)}
                                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-opacity hover:opacity-85 cursor-pointer ${
                                                    w.type === 'danger'
                                                        ? 'bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300'
                                                        : 'bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300'
                                                }`}
                                            >
                                                <AlertCircle size={11} />
                                                {w.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Step 1: Primary Identity (Nama -> Tgl Lahir -> JK -> Posyandu) */}
                            <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 space-y-4 overflow-hidden">
                                <div className="flex items-start gap-2.5">
                                    <span className="mt-0.5 w-5 h-5 rounded-full bg-[#1B4332] dark:bg-emerald-500 text-white dark:text-[#0E1914] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                        1
                                    </span>
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold uppercase tracking-wider text-[#1D211F] dark:text-[#F1EFEA]">
                                            Identitas Dasar {kategori.nama}
                                        </div>
                                        <div className="text-[11px] text-[#646B66] dark:text-[#98A29D] mt-0.5">
                                            Isi nama, tanggal lahir, dan jenis kelamin sebagai acuan pencocokan NIK.
                                        </div>
                                    </div>
                                </div>

                                {/* For Bumil/Busui, Master Ibu fills the primary recipient directly */}
                                {isFemaleOnly && (
                                    <MasterIbuCombobox
                                        initialOptions={masterIbus}
                                        selectedLabel={selectedMasterLabel}
                                        onSelect={onSelectMaster}
                                        onClear={onClearMaster}
                                    />
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                                    <div className="sm:col-span-2 min-w-0">
                                        <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1.5">
                                            Nama Lengkap *
                                        </label>
                                        <input
                                            type="text"
                                            value={data.nama}
                                            onChange={(e) => setData('nama', e.target.value)}
                                            placeholder={
                                                isFemaleOnly
                                                    ? 'Nama lengkap sesuai KTP / KK'
                                                    : 'Nama lengkap anak sesuai KK'
                                            }
                                            className={inputBaseCls}
                                            required
                                        />
                                        {errors.nama && <p className="text-xs text-[#A63A32] mt-1">{errors.nama}</p>}
                                    </div>

                                    <div className="min-w-0">
                                        <div className="flex items-center justify-between gap-2 mb-1.5">
                                            <label className="text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD]">
                                                Tanggal Lahir *
                                            </label>
                                            {ageInfo && (
                                                <span className="text-[11px] font-semibold text-[#1B4332] dark:text-emerald-300 bg-[#E8F3EC] dark:bg-emerald-500/15 px-2 py-0.5 rounded-full tabular-nums shrink-0">
                                                    Usia {ageInfo.text}
                                                </span>
                                            )}
                                        </div>
                                        <DateInputID
                                            ref={bindRef('tanggal_lahir')}
                                            value={data.tanggal_lahir}
                                            onChange={(iso) => setData('tanggal_lahir', iso)}
                                            className={`${inputBaseCls} ${hlCls('tanggal_lahir')}`}
                                            required
                                        />
                                        {errors.tanggal_lahir && (
                                            <p className="text-xs text-[#A63A32] mt-1">{errors.tanggal_lahir}</p>
                                        )}
                                    </div>

                                    <div className="min-w-0">
                                        <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1.5">
                                            Jenis Kelamin *
                                        </label>
                                        <select
                                            ref={bindRef('jenis_kelamin')}
                                            disabled={isFemaleOnly}
                                            value={isFemaleOnly ? 'P' : data.jenis_kelamin}
                                            onChange={(e) => setData('jenis_kelamin', e.target.value)}
                                            className={`${inputBaseCls} ${hlCls('jenis_kelamin')}`}
                                        >
                                            <option value="P">Perempuan (P)</option>
                                            {!isFemaleOnly && <option value="L">Laki-laki (L)</option>}
                                        </select>
                                        {errors.jenis_kelamin && (
                                            <p className="text-xs text-[#A63A32] mt-1">{errors.jenis_kelamin}</p>
                                        )}
                                    </div>

                                    <div className="sm:col-span-2 min-w-0">
                                        <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1.5">
                                            Posyandu / Dusun *
                                        </label>
                                        <select
                                            disabled={isPetugas}
                                            value={data.dusun_id}
                                            onChange={(e) => setData('dusun_id', Number(e.target.value))}
                                            className={inputBaseCls}
                                        >
                                            {dusuns.map((d) => (
                                                <option key={d.id} value={d.id}>
                                                    {d.nama}
                                                </option>
                                            ))}
                                        </select>
                                        {errors.dusun_id && (
                                            <p className="text-xs text-[#A63A32] mt-1">{errors.dusun_id}</p>
                                        )}
                                    </div>
                                </div>
                            </section>

                            {/* Step 2: NIK & Automatic Comparison against Step 1 */}
                            <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 space-y-3.5 overflow-hidden">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                        <span className="mt-0.5 w-5 h-5 rounded-full bg-[#1B4332] dark:bg-emerald-500 text-white dark:text-[#0E1914] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                            2
                                        </span>
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold uppercase tracking-wider text-[#1D211F] dark:text-[#F1EFEA]">
                                                NIK &amp; Pencocokan Identitas
                                            </div>
                                            <div className="text-[11px] text-[#646B66] dark:text-[#98A29D] mt-0.5">
                                                Dicocokkan otomatis dengan Tanggal Lahir &amp; Jenis Kelamin di Langkah
                                                1.
                                            </div>
                                        </div>
                                    </div>
                                    <span
                                        className={`mt-0.5 text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                                            data.nik.length === 16
                                                ? nikMatchedDob
                                                    ? 'text-[#1B4332] dark:text-emerald-400'
                                                    : 'text-[#9C661F] dark:text-amber-400'
                                                : 'text-[#7A827D]'
                                        }`}
                                    >
                                        {data.nik.length}/16
                                    </span>
                                </div>

                                <div>
                                    <NikInput
                                        ref={bindRef('nik')}
                                        value={data.nik}
                                        onChange={(clean) => setData('nik', clean)}
                                        expectedDob={data.tanggal_lahir}
                                        expectedGender={isFemaleOnly ? 'P' : data.jenis_kelamin}
                                        femaleOnly={isFemaleOnly}
                                        showBreakdown
                                        onSyncFromNik={({ dobIso, gender }) =>
                                            onPatchData({
                                                tanggal_lahir: dobIso,
                                                jenis_kelamin: isFemaleOnly ? 'P' : gender,
                                            })
                                        }
                                        className={`${inputBaseCls} font-mono tracking-wide ${hlCls('nik')}`}
                                        required
                                    />
                                    {errors.nik && <p className="text-xs text-[#A63A32] mt-1">{errors.nik}</p>}

                                    {/* Real-time Unique NIK Guard Feedback */}
                                    {mainNikCheck.checking && (
                                        <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#646B66] dark:text-[#98A29D]">
                                            <Loader2 size={12} className="animate-spin" /> Memeriksa keunikan NIK di
                                            database...
                                        </div>
                                    )}

                                    {!mainNikCheck.checking && mainNikCheck.activeRecipient && (
                                        <div className="mt-2.5 p-3 rounded-xl bg-[#FFF8F8] dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/35 space-y-2">
                                            <div className="flex items-start gap-2 text-xs text-[#A63A32] dark:text-rose-300">
                                                <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                                                <div className="leading-snug">
                                                    <strong>NIK Sudah Terdaftar Aktif (Cegah Data Ganda):</strong>{' '}
                                                    {mainNikCheck.activeRecipient.same_dusun ? (
                                                        <>
                                                            Terdaftar atas nama{' '}
                                                            <strong>{mainNikCheck.activeRecipient.nama}</strong> di
                                                            kategori{' '}
                                                            <strong>{mainNikCheck.activeRecipient.kategori}</strong> (
                                                            {mainNikCheck.activeRecipient.dusun}). Gunakan tombol{' '}
                                                            <em>Pindah Kategori</em> jika ingin memindahkan siklusnya.
                                                        </>
                                                    ) : (
                                                        <>
                                                            NIK ini sudah terdaftar aktif di wilayah{' '}
                                                            <strong>{mainNikCheck.activeRecipient.dusun}</strong> (
                                                            {mainNikCheck.activeRecipient.kategori}). Hubungi Admin Desa
                                                            jika warga pindah posyandu.
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                            {mainNikCheck.activeRecipient.same_dusun &&
                                                mainNikCheck.activeRecipient.kategori_kode && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const kode = mainNikCheck.activeRecipient!.kategori_kode;
                                                            onClose();
                                                            visitFiltered(penerimaFilterPath(routes, kode), {
                                                                search: data.nik,
                                                            });
                                                        }}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C53030] hover:bg-rose-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                                    >
                                                        <ExternalLink size={12} /> Buka di{' '}
                                                        {mainNikCheck.activeRecipient.kategori}
                                                    </button>
                                                )}
                                        </div>
                                    )}

                                    {!mainNikCheck.checking &&
                                        !mainNikCheck.activeRecipient &&
                                        isFemaleOnly &&
                                        mainNikCheck.masterIbu && (
                                            <div
                                                className={`mt-2.5 p-3 rounded-xl border space-y-2 ${
                                                    mainNikCheck.masterIbu.same_dusun && !mainMasterDiffers
                                                        ? 'bg-[#E8F3EC]/70 dark:bg-emerald-500/10 border-[#1B4332]/25 dark:border-emerald-500/30'
                                                        : 'bg-[#FFFCF5] dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/35'
                                                }`}
                                            >
                                                <div className="flex items-start gap-2 text-xs leading-snug">
                                                    <UserCheck
                                                        size={15}
                                                        className={`shrink-0 mt-0.5 ${
                                                            mainNikCheck.masterIbu.same_dusun && !mainMasterDiffers
                                                                ? 'text-[#1B4332] dark:text-emerald-300'
                                                                : 'text-[#9C661F] dark:text-amber-300'
                                                        }`}
                                                    />
                                                    <div className="text-[#1D211F] dark:text-[#F1EFEA]">
                                                        {mainNikCheck.masterIbu.same_dusun ? (
                                                            mainMasterDiffers ? (
                                                                <>
                                                                    <strong>NIK Ditemukan di Master Data Ibu:</strong>{' '}
                                                                    Arsip mencatat nama{' '}
                                                                    <strong>{mainNikCheck.masterIbu.nama}</strong>
                                                                    {mainNikCheck.masterIbu.tanggal_lahir
                                                                        ? ` (lahir ${formatIsoDateShort(mainNikCheck.masterIbu.tanggal_lahir)})`
                                                                        : ''}{' '}
                                                                    di {mainNikCheck.masterIbu.dusun}. Samakan data dari
                                                                    arsip agar identitas ibu tetap konsisten.
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <strong>Terhubung dengan Master Data Ibu:</strong>{' '}
                                                                    {mainNikCheck.masterIbu.nama} (
                                                                    {mainNikCheck.masterIbu.dusun}) — otomatis memakai
                                                                    arsip yang sama tanpa duplikasi.
                                                                </>
                                                            )
                                                        ) : (
                                                            <>
                                                                <strong>Info Arsip Lintas Dusun:</strong> NIK ini
                                                                tercatat di Master Data Ibu wilayah{' '}
                                                                <strong>{mainNikCheck.masterIbu.dusun}</strong>.
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                                {mainNikCheck.masterIbu.same_dusun && mainMasterDiffers && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onSelectMaster({
                                                                id: mainNikCheck.masterIbu!.id,
                                                                dusun_id: mainNikCheck.masterIbu!.dusun_id,
                                                                nik: mainNikCheck.masterIbu!.nik,
                                                                nama: mainNikCheck.masterIbu!.nama,
                                                                tanggal_lahir:
                                                                    mainNikCheck.masterIbu!.tanggal_lahir || null,
                                                            })
                                                        }
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-[11px] font-bold cursor-pointer transition-colors"
                                                    >
                                                        <UserCheck size={12} /> Pakai Data Master Ibu Ini
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                </div>
                            </section>

                            {/* Step 3: Health Measurements (HPHT / LILA) */}
                            <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 space-y-4 overflow-hidden">
                                <div className="flex items-center gap-2.5">
                                    <span className="w-5 h-5 rounded-full bg-[#1B4332] dark:bg-emerald-500 text-white dark:text-[#0E1914] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                        3
                                    </span>
                                    <div className="text-xs font-bold uppercase tracking-wider text-[#1D211F] dark:text-[#F1EFEA]">
                                        {kategori.kode === 'bumil'
                                            ? 'Data Kehamilan & Pengukuran'
                                            : 'Data Pengukuran (Opsional)'}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                                    {kategori.kode === 'bumil' && (
                                        <div className="min-w-0">
                                            <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                                HPHT (Hari Pertama Haid Terakhir)
                                            </label>
                                            <DateInputID
                                                ref={bindRef('hpht')}
                                                value={data.hpht}
                                                onChange={(iso) => setData('hpht', iso)}
                                                placeholder="HH/BB/TTTT (cth. 01/08/2026)"
                                                className={`${inputBaseCls} ${hlCls('hpht')}`}
                                            />
                                            {pregnancyInfo && (
                                                <p
                                                    className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                                                        pregnancyInfo.overdue || pregnancyInfo.future
                                                            ? 'text-[#A63A32] dark:text-rose-400'
                                                            : 'text-[#1B4332] dark:text-emerald-400'
                                                    }`}
                                                >
                                                    <CalendarClock size={12} className="shrink-0" />
                                                    {pregnancyInfo.future
                                                        ? 'HPHT tidak boleh di masa depan'
                                                        : `Usia hamil ±${pregnancyInfo.weeks} mgg ${pregnancyInfo.days} hr • HPL ${pregnancyInfo.hplLabel}`}
                                                </p>
                                            )}
                                            {errors.hpht && (
                                                <p className="text-xs text-[#A63A32] mt-1">{errors.hpht}</p>
                                            )}
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                            LILA (cm)
                                        </label>
                                        <input
                                            ref={bindRef('lila')}
                                            type="text"
                                            inputMode="decimal"
                                            value={data.lila}
                                            onChange={(e) => setData('lila', e.target.value)}
                                            placeholder="Contoh: 24.5"
                                            className={`${inputBaseCls} ${hlCls('lila')}`}
                                        />
                                        {errors.lila && <p className="text-xs text-[#A63A32] mt-1">{errors.lila}</p>}
                                    </div>
                                </div>
                            </section>

                            {/* Step 4 (Busui): Companion Child — Nama -> Tgl Lahir -> NIK -> LILA */}
                            {kategori.kode === 'busui' && (
                                <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 space-y-4 overflow-hidden">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="w-5 h-5 rounded-full bg-[#6B378C] dark:bg-purple-400 text-white dark:text-[#160B1E] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                                4
                                            </span>
                                            <span className="text-xs font-bold uppercase tracking-wider text-[#6B378C] dark:text-purple-300">
                                                Data Anak Pendamping
                                            </span>
                                        </div>
                                        {childAgeInfo && (
                                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F4ECF9] text-[#6B378C] dark:bg-purple-500/15 dark:text-purple-300 tabular-nums">
                                                Usia Anak: {childAgeInfo.text}
                                            </span>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="sm:col-span-2">
                                            <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                                Nama Anak
                                            </label>
                                            <input
                                                ref={bindRef('nama_anak')}
                                                type="text"
                                                value={data.nama_anak}
                                                onChange={(e) => setData('nama_anak', e.target.value)}
                                                placeholder="Masukkan nama anak pendamping"
                                                className={`${inputBaseCls} ${hlCls('nama_anak')}`}
                                            />
                                            {errors.nama_anak && (
                                                <p className="text-xs text-[#A63A32] mt-1">{errors.nama_anak}</p>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                                Tanggal Lahir Anak
                                            </label>
                                            <DateInputID
                                                ref={bindRef('tanggal_lahir_anak')}
                                                value={data.tanggal_lahir_anak}
                                                onChange={(iso) => setData('tanggal_lahir_anak', iso)}
                                                className={`${inputBaseCls} ${hlCls('tanggal_lahir_anak')}`}
                                            />
                                            {errors.tanggal_lahir_anak && (
                                                <p className="text-xs text-[#A63A32] mt-1">
                                                    {errors.tanggal_lahir_anak}
                                                </p>
                                            )}
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                                LILA Anak (cm)
                                            </label>
                                            <input
                                                type="text"
                                                inputMode="decimal"
                                                value={data.lila_anak}
                                                onChange={(e) => setData('lila_anak', e.target.value)}
                                                className={inputBaseCls}
                                            />
                                            {errors.lila_anak && (
                                                <p className="text-xs text-[#A63A32] mt-1">{errors.lila_anak}</p>
                                            )}
                                        </div>
                                        <div className="sm:col-span-2">
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD]">
                                                    NIK Anak (16 Digit) — Pembanding Tgl Lahir Anak
                                                </label>
                                                <span className="text-[11px] font-mono text-[#7A827D] tabular-nums">
                                                    {data.nik_anak.length}/16 digit
                                                </span>
                                            </div>
                                            <NikInput
                                                ref={bindRef('nik_anak')}
                                                value={data.nik_anak}
                                                onChange={(clean) => setData('nik_anak', clean)}
                                                expectedDob={data.tanggal_lahir_anak}
                                                showBreakdown
                                                compact
                                                onSyncFromNik={({ dobIso }) => setData('tanggal_lahir_anak', dobIso)}
                                                className={`${inputBaseCls} font-mono tracking-wide ${hlCls('nik_anak')}`}
                                            />
                                            {errors.nik_anak && (
                                                <p className="text-xs text-[#A63A32] mt-1">{errors.nik_anak}</p>
                                            )}
                                            {!childNikCheck.checking && childNikCheck.activeRecipient && (
                                                <div className="mt-2 p-2.5 rounded-xl bg-[#FFFCF5] dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/35 flex items-start gap-2 text-[11px] text-[#8C5A14] dark:text-amber-200">
                                                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                                                    <span>
                                                        NIK anak ini sudah terdaftar aktif sebagai{' '}
                                                        <strong>{childNikCheck.activeRecipient.nama}</strong> di
                                                        kategori{' '}
                                                        <strong>{childNikCheck.activeRecipient.kategori}</strong> (
                                                        {childNikCheck.activeRecipient.dusun}).
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* Step 4 (Batita/Balita): Mother Section — Master Picker -> Nama Ibu -> Tgl Lahir Ibu -> NIK Ibu */}
                            {(kategori.kode === 'batita' || kategori.kode === 'balita') && (
                                <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 space-y-4 overflow-hidden">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-full bg-[#1B4332] dark:bg-emerald-500 text-white dark:text-[#0E1914] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                            4
                                        </span>
                                        <span className="text-xs font-bold uppercase tracking-wider text-[#1B4332] dark:text-emerald-300">
                                            Data Ibu Kandung
                                        </span>
                                    </div>

                                    <MasterIbuCombobox
                                        initialOptions={masterIbus}
                                        selectedLabel={selectedMasterLabel}
                                        onSelect={onSelectMaster}
                                        onClear={onClearMaster}
                                    />

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                                Nama Ibu
                                            </label>
                                            <input
                                                ref={bindRef('nama_ibu')}
                                                type="text"
                                                value={data.nama_ibu}
                                                onChange={(e) => setData('nama_ibu', e.target.value)}
                                                placeholder="Masukkan nama ibu kandung"
                                                className={`${inputBaseCls} ${hlCls('nama_ibu')}`}
                                            />
                                            {errors.nama_ibu && (
                                                <p className="text-xs text-[#A63A32] mt-1">{errors.nama_ibu}</p>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                                Tanggal Lahir Ibu (Internal)
                                            </label>
                                            <DateInputID
                                                ref={bindRef('tanggal_lahir_ibu')}
                                                value={data.tanggal_lahir_ibu}
                                                onChange={(iso) => setData('tanggal_lahir_ibu', iso)}
                                                className={`${inputBaseCls} ${hlCls('tanggal_lahir_ibu')}`}
                                            />
                                            {errors.tanggal_lahir_ibu && (
                                                <p className="text-xs text-[#A63A32] mt-1">
                                                    {errors.tanggal_lahir_ibu}
                                                </p>
                                            )}
                                        </div>
                                        <div className="sm:col-span-2">
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD]">
                                                    NIK Ibu (16 Digit) — Pembanding Tgl Lahir Ibu
                                                </label>
                                                <span className="text-[11px] font-mono text-[#7A827D] tabular-nums">
                                                    {data.nik_ibu.length}/16 digit
                                                </span>
                                            </div>
                                            <NikInput
                                                ref={bindRef('nik_ibu')}
                                                value={data.nik_ibu}
                                                onChange={(clean) => setData('nik_ibu', clean)}
                                                expectedDob={data.tanggal_lahir_ibu}
                                                femaleOnly
                                                showBreakdown
                                                compact
                                                onSyncFromNik={({ dobIso }) => setData('tanggal_lahir_ibu', dobIso)}
                                                className={`${inputBaseCls} font-mono tracking-wide ${hlCls('nik_ibu')}`}
                                            />
                                            {errors.nik_ibu && (
                                                <p className="text-xs text-[#A63A32] mt-1">{errors.nik_ibu}</p>
                                            )}
                                            {!motherNikCheck.checking && motherNikCheck.masterIbu && (
                                                <div
                                                    className={`mt-2 p-2.5 rounded-xl border space-y-2 ${
                                                        motherNikCheck.masterIbu.same_dusun && !motherMasterDiffers
                                                            ? 'bg-[#E8F3EC]/70 dark:bg-emerald-500/10 border-[#1B4332]/25 dark:border-emerald-500/30'
                                                            : 'bg-[#FFFCF5] dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/35'
                                                    }`}
                                                >
                                                    <div className="flex items-start gap-2 text-[11px] leading-snug text-[#1D211F] dark:text-[#F1EFEA]">
                                                        <UserCheck
                                                            size={14}
                                                            className={`shrink-0 mt-0.5 ${
                                                                motherNikCheck.masterIbu.same_dusun &&
                                                                !motherMasterDiffers
                                                                    ? 'text-[#1B4332] dark:text-emerald-300'
                                                                    : 'text-[#9C661F] dark:text-amber-300'
                                                            }`}
                                                        />
                                                        <span>
                                                            {motherNikCheck.masterIbu.same_dusun ? (
                                                                motherMasterDiffers ? (
                                                                    <>
                                                                        <strong>
                                                                            NIK Ibu ditemukan di Master Data Ibu:
                                                                        </strong>{' '}
                                                                        <strong>{motherNikCheck.masterIbu.nama}</strong>
                                                                        {motherNikCheck.masterIbu.tanggal_lahir
                                                                            ? ` (${formatIsoDateShort(motherNikCheck.masterIbu.tanggal_lahir)})`
                                                                            : ''}
                                                                        . Samakan dengan arsip agar tidak terjadi beda
                                                                        nama.
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <strong>
                                                                            Terhubung dengan Master Data Ibu:
                                                                        </strong>{' '}
                                                                        {motherNikCheck.masterIbu.nama} — otomatis
                                                                        terkait tanpa data ganda.
                                                                    </>
                                                                )
                                                            ) : (
                                                                <>
                                                                    NIK Ibu tercatat di Master Data Ibu wilayah{' '}
                                                                    <strong>{motherNikCheck.masterIbu.dusun}</strong>.
                                                                </>
                                                            )}
                                                        </span>
                                                    </div>
                                                    {motherNikCheck.masterIbu.same_dusun && motherMasterDiffers && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                onSelectMaster({
                                                                    id: motherNikCheck.masterIbu!.id,
                                                                    dusun_id: motherNikCheck.masterIbu!.dusun_id,
                                                                    nik: motherNikCheck.masterIbu!.nik,
                                                                    nama: motherNikCheck.masterIbu!.nama,
                                                                    tanggal_lahir:
                                                                        motherNikCheck.masterIbu!.tanggal_lahir || null,
                                                                })
                                                            }
                                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-[11px] font-bold cursor-pointer transition-colors"
                                                        >
                                                            <UserCheck size={12} /> Samakan Data Ibu dari Arsip
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </section>
                            )}

                            {/* Dynamic Columns */}
                            {koloms.length > 0 && (
                                <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 sm:p-5 space-y-4">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-full bg-[#1B4332] dark:bg-emerald-500 text-white dark:text-[#0E1914] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                            {kategori.kode === 'bumil' ? 4 : 5}
                                        </span>
                                        <span className="text-xs font-bold uppercase tracking-wider text-[#1D211F] dark:text-[#F1EFEA] inline-flex items-center gap-1.5">
                                            <Sparkles size={12} /> Kolom Dinamis Tambahan
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {koloms.map((k) => {
                                            const key = String(k.id);
                                            const val = data.kolom[key] || '';
                                            const errMsg = errors[`kolom.${key}`];
                                            return (
                                                <div key={k.id}>
                                                    <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                                        {k.nama_kolom}{' '}
                                                        {k.wajib && <span className="text-[#A63A32]">*</span>}
                                                    </label>
                                                    {k.tipe_data === 'select' ? (
                                                        <select
                                                            value={val}
                                                            required={k.wajib}
                                                            onChange={(e) =>
                                                                setData('kolom', {
                                                                    ...data.kolom,
                                                                    [key]: e.target.value,
                                                                })
                                                            }
                                                            className={inputBaseCls}
                                                        >
                                                            <option value="">-- Pilih --</option>
                                                            {(k.options || []).map((opt) => (
                                                                <option key={opt} value={opt}>
                                                                    {opt}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    ) : k.tipe_data === 'date' ? (
                                                        <DateInputID
                                                            required={k.wajib}
                                                            value={val}
                                                            onChange={(iso) =>
                                                                setData('kolom', { ...data.kolom, [key]: iso })
                                                            }
                                                            className={inputBaseCls}
                                                        />
                                                    ) : (
                                                        <input
                                                            type={k.tipe_data === 'number' ? 'number' : 'text'}
                                                            step={k.tipe_data === 'number' ? 'any' : undefined}
                                                            required={k.wajib}
                                                            value={val}
                                                            onChange={(e) =>
                                                                setData('kolom', {
                                                                    ...data.kolom,
                                                                    [key]: e.target.value,
                                                                })
                                                            }
                                                            className={inputBaseCls}
                                                        />
                                                    )}
                                                    {errMsg && <p className="text-xs text-[#A63A32] mt-1">{errMsg}</p>}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>
                            )}
                        </form>

                        {/* Sticky Drawer Footer */}
                        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white dark:bg-[#1A1E1C] border-t border-[#E4DFD3] dark:border-[#2C332F] flex items-center justify-between gap-3 shrink-0 mbg-safe-bottom">
                            <span className="text-[11px] text-[#646B66] dark:text-[#98A29D] hidden sm:inline">
                                Tekan{' '}
                                <kbd className="px-1 py-0.5 rounded border border-[#DFD9CC] dark:border-[#2C332F]">
                                    Esc
                                </kbd>{' '}
                                untuk batal
                            </span>
                            <div className="flex items-center gap-2 ml-auto">
                                <button
                                    type="button"
                                    disabled={processing}
                                    onClick={onClose}
                                    className="px-3.5 sm:px-4 py-2 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] text-xs sm:text-sm font-semibold text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-40"
                                >
                                    Batal
                                </button>
                                {editingItem && onSubmitAndNext && queueIndex >= 0 && queueIndex + 1 < queueTotal && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (formRef.current && !formRef.current.reportValidity()) return;
                                            onSubmitAndNext();
                                        }}
                                        disabled={processing || isPrimaryNikDuplicate}
                                        className="inline-flex items-center gap-1 px-3.5 sm:px-4 py-2 rounded-xl border border-[#1B4332]/30 dark:border-emerald-500/40 bg-[#E8F3EC] hover:bg-[#D8EBDF] dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-[#1B4332] dark:text-emerald-300 text-xs sm:text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                        title="Simpan perubahan lalu langsung buka data berikutnya"
                                    >
                                        <span>Simpan &amp; Lanjut</span>
                                        <ArrowRight size={14} />
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    form="penerima-drawer-form"
                                    disabled={processing || isPrimaryNikDuplicate}
                                    className="px-4 sm:px-5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-[#0E1914] text-white text-xs sm:text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                >
                                    {processing
                                        ? 'Menyimpan...'
                                        : isPrimaryNikDuplicate
                                          ? 'NIK Sudah Terdaftar'
                                          : editingItem
                                            ? 'Simpan'
                                            : 'Simpan Data'}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
