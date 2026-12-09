import {
    AlertTriangle,
    ArrowUpRight,
    Baby,
    Calendar,
    CheckCircle2,
    Edit3,
    GitBranch,
    HeartHandshake,
    HeartPulse,
    KeyRound,
    Lock,
    MapPin,
    ShieldCheck,
    UserRound,
    Users,
    X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';

import { penerimaFilterPath, useAppRoutes, visitFiltered } from '../lib/routes';
import { calcPregnancyInfo, formatAge, formatIsoDateShort, formatNikGroups } from '../lib/validation';
import type { GuidelineWarning } from '../types/mbg';
import CopyNikButton from './CopyNikButton';

export interface ActiveRelationDetail {
    id: number;
    kategori_kode: string;
    kategori_nama: string;
    dusun_nama: string;
    same_dusun: boolean;
    hpht: string;
    lila: string;
    nama_anak: string;
    nik_anak: string;
    tanggal_lahir_anak: string;
    lila_anak: string;
    validation_severity: string;
    guideline_warnings: GuidelineWarning[];
}

export interface ChildRelationDetail {
    id: number;
    kategori_kode: string;
    kategori_nama: string;
    dusun_nama: string;
    same_dusun: boolean;
    nama: string;
    nik: string;
    tanggal_lahir: string;
    jenis_kelamin: string;
    lila: string;
    validation_severity: string;
    guideline_warnings: GuidelineWarning[];
}

export interface MasterIbuItem {
    id: number;
    dusun_id: number;
    dusun_nama: string;
    nik: string;
    nama: string;
    tanggal_lahir: string;
    has_invalid_nik: boolean;
    active_status: string;
    children_count: number;
    can_delete: boolean;
    active_detail: ActiveRelationDetail | null;
    children: ChildRelationDetail[];
}

interface Props {
    item: MasterIbuItem | null;
    onClose: () => void;
    onEdit: (item: MasterIbuItem) => void;
}

function ValidationBadge({ severity, warnings }: { severity: string; warnings: GuidelineWarning[] }) {
    if (!warnings || warnings.length === 0) {
        return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 text-[10px] font-bold shrink-0">
                <CheckCircle2 size={11} /> Valid
            </span>
        );
    }

    const isDanger = severity === 'danger';
    return (
        <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                isDanger
                    ? 'bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300'
                    : 'bg-[#FDF4E3] text-[#9A5B13] dark:bg-amber-500/15 dark:text-amber-300'
            }`}
        >
            <AlertTriangle size={11} /> {warnings.length} Catatan
        </span>
    );
}

function WarningChipList({ warnings }: { warnings: GuidelineWarning[] }) {
    if (!warnings || warnings.length === 0) return null;
    return (
        <div className="flex flex-wrap gap-1 pt-1">
            {warnings.map((w, idx) => (
                <span
                    key={`${w.label}-${idx}`}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                        w.type === 'danger'
                            ? 'bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300'
                            : 'bg-[#FDF4E3] text-[#9A5B13] dark:bg-amber-500/15 dark:text-amber-300'
                    }`}
                >
                    <AlertTriangle size={10} className="shrink-0" />
                    <span>{w.label}</span>
                </span>
            ))}
        </div>
    );
}

export default function MasterIbuRelationModal({ item, onClose, onEdit }: Props) {
    const routes = useAppRoutes();
    useEffect(() => {
        if (!item) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [item, onClose]);

    return (
        <AnimatePresence>
            {item &&
                (() => {
                    const motherAge = formatAge(item.tanggal_lahir);
                    const active = item.active_detail;
                    const children = item.children || [];
                    const totalLinks = (active ? 1 : 0) + children.length;

                    const pregInfo =
                        active?.kategori_kode === 'bumil' && active.hpht ? calcPregnancyInfo(active.hpht) : null;
                    const busuiChildAge = active?.tanggal_lahir_anak ? formatAge(active.tanggal_lahir_anak) : null;
                    const hasBusuiChildData = Boolean(
                        active?.kategori_kode === 'busui' &&
                        (active.nama_anak || active.nik_anak || active.tanggal_lahir_anak),
                    );

                    const activeAccent =
                        active?.kategori_kode === 'bumil'
                            ? {
                                  border: 'border-[#E7BCC7] dark:border-rose-500/35',
                                  headerBg: 'bg-[#FCECEF] dark:bg-rose-500/15',
                                  headerText: 'text-[#9E213C] dark:text-rose-300',
                                  Icon: HeartPulse,
                              }
                            : active?.kategori_kode === 'busui'
                              ? {
                                    border: 'border-[#D4BBE6] dark:border-purple-500/35',
                                    headerBg: 'bg-[#F4ECF9] dark:bg-purple-500/15',
                                    headerText: 'text-[#623082] dark:text-purple-300',
                                    Icon: HeartHandshake,
                                }
                              : {
                                    border: 'border-[#BBD9C6] dark:border-emerald-500/35',
                                    headerBg: 'bg-[#E8F3EC] dark:bg-emerald-500/15',
                                    headerText: 'text-[#1B4332] dark:text-emerald-300',
                                    Icon: UserRound,
                                };

                    return (
                        <motion.div
                            key={item.id}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.16 }}
                            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px]"
                            onClick={onClose}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="erd-modal-title"
                        >
                            <motion.div
                                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 18, scale: 0.98 }}
                                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                                className="w-full max-w-3xl max-h-[92dvh] sm:max-h-[88dvh] bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
                                onClick={(e) => e.stopPropagation()}
                            >
                                {/* Modal Header */}
                                <div className="px-4 sm:px-6 py-4 bg-white dark:bg-[#1A1E1C] border-b border-[#E4DFD3] dark:border-[#2C332F] flex items-center justify-between gap-3 shrink-0">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300 flex items-center justify-center shrink-0">
                                            <GitBranch size={18} />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h2
                                                    id="erd-modal-title"
                                                    className="text-sm sm:text-base font-bold text-[#1D211F] dark:text-[#F1EFEA] truncate"
                                                >
                                                    Peta Relasi Keluarga
                                                </h2>
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                        totalLinks > 0
                                                            ? 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300'
                                                            : 'bg-[#F2EFE7] text-[#646B66] dark:bg-[#262D29] dark:text-[#98A29D]'
                                                    }`}
                                                >
                                                    {totalLinks > 0 ? `${totalLinks} Data Terhubung` : 'Arsip Bebas'}
                                                </span>
                                            </div>
                                            <p className="text-[11px] sm:text-xs text-[#646B66] dark:text-[#98A29D] truncate">
                                                Relasi NIK Master Ibu ke penerima aktif &amp; anak Batita/Balita
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => onEdit(item)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] hover:border-[#1B4332]/40 text-xs font-bold text-[#1D211F] dark:text-[#F1EFEA] cursor-pointer transition-colors"
                                        >
                                            <Edit3 size={13} />
                                            <span className="hidden sm:inline">Edit Ibu</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={onClose}
                                            aria-label="Tutup peta relasi"
                                            className="p-1.5 rounded-xl text-[#646B66] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                        >
                                            <X size={18} />
                                        </button>
                                    </div>
                                </div>

                                {/* Scrollable ERD Canvas */}
                                <div
                                    className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F7F5F0] dark:bg-[#131615]"
                                    style={{
                                        backgroundImage:
                                            'radial-gradient(circle, rgba(122, 130, 125, 0.16) 1px, transparent 1px)',
                                        backgroundSize: '18px 18px',
                                    }}
                                >
                                    {/* ROOT ENTITY: MASTER DATA IBU */}
                                    <div className="max-w-lg mx-auto">
                                        <div className="bg-white dark:bg-[#1A1E1C] border-2 border-[#1B4332] dark:border-emerald-500/60 rounded-2xl shadow-sm overflow-hidden">
                                            <div className="px-4 py-2 bg-[#1B4332] dark:bg-emerald-950/80 text-white flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
                                                    <UserRound size={13} />
                                                    <span>Master Data Ibu</span>
                                                </div>
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 font-mono text-[10px] font-semibold">
                                                    <KeyRound size={10} /> PK: nik
                                                </span>
                                            </div>

                                            <div className="p-4 space-y-2.5">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="text-base font-bold text-[#1D211F] dark:text-white leading-snug">
                                                            {item.nama}
                                                        </div>
                                                        <div className="text-xs font-mono font-semibold text-[#4B534E] dark:text-[#B4BDB8] mt-0.5 flex flex-wrap items-center gap-1.5">
                                                            <span>{formatNikGroups(item.nik)}</span>
                                                            <CopyNikButton nik={item.nik} />
                                                            {item.has_invalid_nik && (
                                                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300 text-[10px] font-sans font-bold">
                                                                    <AlertTriangle size={10} /> NIK Invalid
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F2EFE7] dark:bg-[#262D29] text-[11px] font-bold text-[#4B534E] dark:text-[#C5CDC8] shrink-0">
                                                        <MapPin size={11} /> {item.dusun_nama}
                                                    </span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#646B66] dark:text-[#98A29D] pt-1 border-t border-[#ECE8DE] dark:border-[#2C332F]">
                                                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                                                        <Calendar
                                                            size={12}
                                                            className="text-[#1B4332] dark:text-emerald-400"
                                                        />
                                                        Lahir:{' '}
                                                        <strong className="text-[#1D211F] dark:text-[#E5E3DD]">
                                                            {item.tanggal_lahir
                                                                ? formatIsoDateShort(item.tanggal_lahir) ||
                                                                  item.tanggal_lahir
                                                                : 'Belum diisi'}
                                                        </strong>
                                                        {motherAge && <span>({motherAge.text})</span>}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* DESKTOP ORTHOGONAL ERD CONNECTOR (>= md) */}
                                    <div className="hidden md:block">
                                        <div className="flex justify-center">
                                            <div className="w-0.5 h-6 bg-[#C9C1B0] dark:bg-[#3A443E]" />
                                        </div>
                                        <div className="grid grid-cols-2 gap-5 relative">
                                            {/* Horizontal crossbar spanning center of left col to center of right col */}
                                            <div className="pointer-events-none absolute top-0 left-1/4 right-1/4 h-0.5 bg-[#C9C1B0] dark:bg-[#3A443E]" />
                                            {/* Left vertical drop + cardinality badge */}
                                            <div className="flex flex-col items-center">
                                                <div className="w-0.5 h-4 bg-[#C9C1B0] dark:bg-[#3A443E]" />
                                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-[#1A1E1C] border border-[#DFD9CC] dark:border-[#2C332F] shadow-xs text-[10px] font-bold text-[#4B534E] dark:text-[#B4BDB8]">
                                                    <span className="px-1.5 py-0.5 rounded bg-[#E8F3EC] dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300 font-mono">
                                                        1 : 0..1
                                                    </span>
                                                    <span className="font-mono text-[#646B66] dark:text-[#98A29D]">
                                                        nik → penerima.nik
                                                    </span>
                                                </div>
                                                <div className="w-0.5 h-4 bg-[#C9C1B0] dark:bg-[#3A443E]" />
                                                <div className="w-2 h-2 rounded-full bg-[#1B4332] dark:bg-emerald-400 -mt-1 mb-1" />
                                            </div>
                                            {/* Right vertical drop + cardinality badge */}
                                            <div className="flex flex-col items-center">
                                                <div className="w-0.5 h-4 bg-[#C9C1B0] dark:bg-[#3A443E]" />
                                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-[#1A1E1C] border border-[#DFD9CC] dark:border-[#2C332F] shadow-xs text-[10px] font-bold text-[#4B534E] dark:text-[#B4BDB8]">
                                                    <span className="px-1.5 py-0.5 rounded bg-[#EAF2F8] dark:bg-sky-500/15 text-[#1D5B79] dark:text-sky-300 font-mono">
                                                        1 : 0..N
                                                    </span>
                                                    <span className="font-mono text-[#646B66] dark:text-[#98A29D]">
                                                        nik → penerima.nik_ibu
                                                    </span>
                                                </div>
                                                <div className="w-0.5 h-4 bg-[#C9C1B0] dark:bg-[#3A443E]" />
                                                <div className="w-2 h-2 rounded-full bg-[#1D5B79] dark:bg-sky-400 -mt-1 mb-1" />
                                            </div>
                                        </div>
                                    </div>

                                    {/* BRANCHES CONTAINER (2-column on md+, left-rail tree on mobile) */}
                                    <div className="mt-3 md:mt-0 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 items-start">
                                        {/* BRANCH 1: STATUS AKTIF IBU (BUMIL / BUSUI) */}
                                        <div className="relative pl-5 md:pl-0">
                                            {/* Mobile left tree spine */}
                                            <div className="md:hidden pointer-events-none absolute left-2 top-0 bottom-0 w-0.5 bg-[#C9C1B0] dark:bg-[#3A443E]" />
                                            <div className="md:hidden pointer-events-none absolute left-2 top-3.5 w-3 h-0.5 bg-[#C9C1B0] dark:bg-[#3A443E]" />

                                            {/* Mobile branch pill */}
                                            <div className="md:hidden mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-[#1A1E1C] border border-[#DFD9CC] dark:border-[#2C332F] text-[10px] font-bold text-[#4B534E] dark:text-[#B4BDB8]">
                                                <span className="px-1.5 rounded bg-[#E8F3EC] dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300 font-mono">
                                                    1 : 0..1
                                                </span>
                                                <span>Status Aktif Ibu</span>
                                            </div>

                                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#646B66] dark:text-[#98A29D] mb-2 hidden md:flex items-center justify-between">
                                                <span>Status Penerima Langsung (Ibu)</span>
                                                <span className="font-semibold normal-case text-[#7A827D]">
                                                    {active ? '1 Aktif' : 'Tidak Aktif'}
                                                </span>
                                            </div>

                                            {active ? (
                                                <div
                                                    className={`bg-white dark:bg-[#1A1E1C] border ${activeAccent.border} rounded-2xl shadow-xs overflow-hidden`}
                                                >
                                                    <div
                                                        className={`px-3.5 py-2.5 ${activeAccent.headerBg} border-b border-black/5 dark:border-white/5 flex items-center justify-between gap-2`}
                                                    >
                                                        <div
                                                            className={`flex items-center gap-1.5 text-xs font-bold ${activeAccent.headerText}`}
                                                        >
                                                            <activeAccent.Icon size={14} />
                                                            <span>Sedang Aktif: {active.kategori_nama}</span>
                                                        </div>
                                                        <ValidationBadge
                                                            severity={active.validation_severity}
                                                            warnings={active.guideline_warnings}
                                                        />
                                                    </div>

                                                    <div className="p-3.5 space-y-3">
                                                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B534E] dark:text-[#B4BDB8]">
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F7F5F0] dark:bg-[#131615] border border-[#ECE8DE] dark:border-[#2C332F] text-[11px] font-semibold">
                                                                <MapPin size={11} /> {active.dusun_nama}
                                                            </span>
                                                            {active.lila && (
                                                                <span className="px-2 py-0.5 rounded-md bg-[#F7F5F0] dark:bg-[#131615] border border-[#ECE8DE] dark:border-[#2C332F] text-[11px] font-semibold tabular-nums">
                                                                    LILA: {active.lila} cm
                                                                </span>
                                                            )}
                                                        </div>

                                                        {/* Bumil-specific HPHT & HPL */}
                                                        {active.kategori_kode === 'bumil' && (
                                                            <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#131615] border border-[#ECE8DE] dark:border-[#2C332F] p-3 text-xs space-y-1.5">
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <span className="text-[#646B66] dark:text-[#98A29D]">
                                                                        HPHT
                                                                    </span>
                                                                    <span className="font-bold text-[#1D211F] dark:text-[#F1EFEA] tabular-nums">
                                                                        {active.hpht
                                                                            ? formatIsoDateShort(active.hpht) ||
                                                                              active.hpht
                                                                            : 'Belum diisi'}
                                                                    </span>
                                                                </div>
                                                                {pregInfo && !pregInfo.future && (
                                                                    <>
                                                                        <div className="flex items-center justify-between gap-2">
                                                                            <span className="text-[#646B66] dark:text-[#98A29D]">
                                                                                Usia Kandungan
                                                                            </span>
                                                                            <span
                                                                                className={`font-bold tabular-nums ${
                                                                                    pregInfo.overdue
                                                                                        ? 'text-[#A63A32] dark:text-rose-300'
                                                                                        : 'text-[#1B4332] dark:text-emerald-300'
                                                                                }`}
                                                                            >
                                                                                {pregInfo.weeks} mgg {pregInfo.days} hr
                                                                            </span>
                                                                        </div>
                                                                        <div className="flex items-center justify-between gap-2">
                                                                            <span className="text-[#646B66] dark:text-[#98A29D]">
                                                                                Perkiraan Lahir (HPL)
                                                                            </span>
                                                                            <span className="font-bold text-[#1D211F] dark:text-[#F1EFEA] tabular-nums">
                                                                                {pregInfo.hplLabel}
                                                                            </span>
                                                                        </div>
                                                                    </>
                                                                )}
                                                            </div>
                                                        )}

                                                        {/* Busui-specific Nested Companion Child Sub-Node */}
                                                        {active.kategori_kode === 'busui' && (
                                                            <div className="relative pl-4 pt-1">
                                                                <div className="pointer-events-none absolute left-1.5 top-0 bottom-4 w-0.5 bg-[#D4BBE6] dark:bg-purple-500/40" />
                                                                <div className="pointer-events-none absolute left-1.5 top-6 w-2.5 h-0.5 bg-[#D4BBE6] dark:bg-purple-500/40" />
                                                                <div className="rounded-xl bg-[#FAF7FC] dark:bg-purple-500/[0.07] border border-[#E4D5EE] dark:border-purple-500/25 p-3 space-y-1.5">
                                                                    <div className="flex items-center justify-between gap-2">
                                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#623082] dark:text-purple-300">
                                                                            <Baby size={12} /> Anak Pendamping (Busui)
                                                                        </span>
                                                                        {busuiChildAge && (
                                                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white dark:bg-[#1A1E1C] text-[#623082] dark:text-purple-300 tabular-nums">
                                                                                {busuiChildAge.text}
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    {hasBusuiChildData ? (
                                                                        <>
                                                                            <div className="text-xs font-bold text-[#1D211F] dark:text-white">
                                                                                {active.nama_anak ||
                                                                                    '(Nama anak belum diisi)'}
                                                                            </div>
                                                                            <div className="text-[11px] font-mono text-[#646B66] dark:text-[#98A29D]">
                                                                                {active.nik_anak
                                                                                    ? active.same_dusun
                                                                                        ? formatNikGroups(
                                                                                              active.nik_anak,
                                                                                          )
                                                                                        : active.nik_anak
                                                                                    : 'NIK anak belum diisi'}
                                                                            </div>
                                                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#646B66] dark:text-[#98A29D] tabular-nums">
                                                                                <span>
                                                                                    Lahir:{' '}
                                                                                    {active.tanggal_lahir_anak
                                                                                        ? formatIsoDateShort(
                                                                                              active.tanggal_lahir_anak,
                                                                                          ) || active.tanggal_lahir_anak
                                                                                        : '-'}
                                                                                </span>
                                                                                {active.lila_anak && (
                                                                                    <span>
                                                                                        LILA Anak: {active.lila_anak} cm
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        </>
                                                                    ) : (
                                                                        <p className="text-[11px] text-[#7A827D]">
                                                                            Identitas anak pendamping belum dilengkapi
                                                                            pada catatan Ibu Menyusui.
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}

                                                        <WarningChipList warnings={active.guideline_warnings} />

                                                        <div className="pt-2 border-t border-[#ECE8DE] dark:border-[#2C332F] flex items-center justify-between gap-2">
                                                            {active.same_dusun && active.kategori_kode ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        onClose();
                                                                        visitFiltered(
                                                                            penerimaFilterPath(
                                                                                routes,
                                                                                active.kategori_kode,
                                                                            ),
                                                                            { search: item.nik },
                                                                        );
                                                                    }}
                                                                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1B4332] dark:text-emerald-300 hover:underline cursor-pointer"
                                                                >
                                                                    <span>Buka di {active.kategori_nama}</span>
                                                                    <ArrowUpRight size={13} />
                                                                </button>
                                                            ) : (
                                                                <span className="text-[11px] text-[#7A827D] font-medium">
                                                                    Tercatat di wilayah dusun lain
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="rounded-2xl border border-dashed border-[#D3CCB9] dark:border-[#323B36] bg-white/70 dark:bg-[#1A1E1C]/60 p-4 text-center space-y-1">
                                                    <div className="text-xs font-bold text-[#646B66] dark:text-[#98A29D]">
                                                        Tidak sedang aktif di Bumil / Busui
                                                    </div>
                                                    <p className="text-[11px] text-[#7A827D] leading-relaxed">
                                                        NIK ibu ini tidak tercatat sebagai penerima langsung di kategori
                                                        Ibu Hamil atau Ibu Menyusui saat ini.
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        {/* BRANCH 2: ANAK MANDIRI DI BATITA / BALITA */}
                                        <div className="relative pl-5 md:pl-0">
                                            {/* Mobile left tree spine */}
                                            <div className="md:hidden pointer-events-none absolute left-2 top-0 bottom-4 w-0.5 bg-[#C9C1B0] dark:bg-[#3A443E]" />
                                            <div className="md:hidden pointer-events-none absolute left-2 top-3.5 w-3 h-0.5 bg-[#C9C1B0] dark:bg-[#3A443E]" />

                                            {/* Mobile branch pill */}
                                            <div className="md:hidden mb-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-[#1A1E1C] border border-[#DFD9CC] dark:border-[#2C332F] text-[10px] font-bold text-[#4B534E] dark:text-[#B4BDB8]">
                                                <span className="px-1.5 rounded bg-[#EAF2F8] dark:bg-sky-500/15 text-[#1D5B79] dark:text-sky-300 font-mono">
                                                    1 : 0..N
                                                </span>
                                                <span>Anak di Batita / Balita ({children.length})</span>
                                            </div>

                                            <div className="text-[11px] font-bold uppercase tracking-wider text-[#646B66] dark:text-[#98A29D] mb-2 hidden md:flex items-center justify-between">
                                                <span className="inline-flex items-center gap-1">
                                                    <Users size={12} /> Anak Mandiri (Batita / Balita)
                                                </span>
                                                <span className="font-semibold normal-case text-[#7A827D]">
                                                    {children.length} Anak
                                                </span>
                                            </div>

                                            {children.length > 0 ? (
                                                <div className="space-y-3">
                                                    {children.map((child, idx) => {
                                                        const childAge = formatAge(child.tanggal_lahir);
                                                        const isBatita = child.kategori_kode === 'batita';
                                                        const cardBorder = isBatita
                                                            ? 'border-[#E7D0A8] dark:border-amber-500/35'
                                                            : 'border-[#BBD9C6] dark:border-emerald-500/35';
                                                        const headerBg = isBatita
                                                            ? 'bg-[#FDF4E3] dark:bg-amber-500/15'
                                                            : 'bg-[#E8F3EC] dark:bg-emerald-500/15';
                                                        const headerText = isBatita
                                                            ? 'text-[#8A530B] dark:text-amber-300'
                                                            : 'text-[#1B4332] dark:text-emerald-300';

                                                        return (
                                                            <div
                                                                key={child.id}
                                                                className={`bg-white dark:bg-[#1A1E1C] border ${cardBorder} rounded-2xl shadow-xs overflow-hidden`}
                                                            >
                                                                <div
                                                                    className={`px-3.5 py-2 ${headerBg} border-b border-black/5 dark:border-white/5 flex items-center justify-between gap-2`}
                                                                >
                                                                    <div
                                                                        className={`flex items-center gap-1.5 text-xs font-bold ${headerText}`}
                                                                    >
                                                                        <Baby size={14} />
                                                                        <span>
                                                                            Anak #{idx + 1} • {child.kategori_nama}
                                                                        </span>
                                                                        {child.jenis_kelamin && (
                                                                            <span className="px-1.5 py-0.5 rounded bg-white/75 dark:bg-black/25 text-[10px] font-bold">
                                                                                {child.jenis_kelamin}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <ValidationBadge
                                                                        severity={child.validation_severity}
                                                                        warnings={child.guideline_warnings}
                                                                    />
                                                                </div>

                                                                <div className="p-3.5 space-y-2">
                                                                    <div>
                                                                        <div className="text-sm font-bold text-[#1D211F] dark:text-white leading-snug">
                                                                            {child.nama}
                                                                        </div>
                                                                        <div className="text-[11px] font-mono text-[#646B66] dark:text-[#98A29D] mt-0.5 inline-flex items-center gap-1 flex-wrap">
                                                                            <span>
                                                                                {child.same_dusun
                                                                                    ? formatNikGroups(child.nik)
                                                                                    : child.nik}
                                                                            </span>
                                                                            {child.same_dusun && (
                                                                                <CopyNikButton nik={child.nik} />
                                                                            )}
                                                                        </div>
                                                                    </div>

                                                                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#4B534E] dark:text-[#B4BDB8] tabular-nums">
                                                                        <span className="inline-flex items-center gap-1">
                                                                            <Calendar
                                                                                size={11}
                                                                                className="text-[#7A827D]"
                                                                            />
                                                                            {child.tanggal_lahir
                                                                                ? formatIsoDateShort(
                                                                                      child.tanggal_lahir,
                                                                                  ) || child.tanggal_lahir
                                                                                : '-'}
                                                                            {childAge ? ` (${childAge.text})` : ''}
                                                                        </span>
                                                                        <span className="text-[#C7C0B0]">•</span>
                                                                        <span>{child.dusun_nama}</span>
                                                                        {child.lila && (
                                                                            <>
                                                                                <span className="text-[#C7C0B0]">
                                                                                    •
                                                                                </span>
                                                                                <span>LILA {child.lila} cm</span>
                                                                            </>
                                                                        )}
                                                                    </div>

                                                                    <WarningChipList
                                                                        warnings={child.guideline_warnings}
                                                                    />

                                                                    <div className="pt-2 border-t border-[#ECE8DE] dark:border-[#2C332F] flex items-center justify-between gap-2">
                                                                        {child.same_dusun && child.kategori_kode ? (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    onClose();
                                                                                    visitFiltered(
                                                                                        penerimaFilterPath(
                                                                                            routes,
                                                                                            child.kategori_kode,
                                                                                        ),
                                                                                        { search: child.nik },
                                                                                    );
                                                                                }}
                                                                                className="inline-flex items-center gap-1 text-xs font-bold text-[#1B4332] dark:text-emerald-300 hover:underline cursor-pointer"
                                                                            >
                                                                                <span>
                                                                                    Buka di {child.kategori_nama}
                                                                                </span>
                                                                                <ArrowUpRight size={13} />
                                                                            </button>
                                                                        ) : (
                                                                            <span className="text-[11px] text-[#7A827D] font-medium">
                                                                                Wilayah dusun lain (identitas
                                                                                disamarkan)
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <div className="rounded-2xl border border-dashed border-[#D3CCB9] dark:border-[#323B36] bg-white/70 dark:bg-[#1A1E1C]/60 p-4 text-center space-y-1">
                                                    <div className="text-xs font-bold text-[#646B66] dark:text-[#98A29D]">
                                                        Belum ada anak di Batita / Balita
                                                    </div>
                                                    <p className="text-[11px] text-[#7A827D] leading-relaxed">
                                                        Belum ada penerima Batita atau Balita yang terhubung dengan NIK
                                                        ibu ini.
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Modal Footer / ERD Legend & Delete Lock Status */}
                                <div className="px-4 sm:px-6 py-3.5 bg-white dark:bg-[#1A1E1C] border-t border-[#E4DFD3] dark:border-[#2C332F] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 mbg-safe-bottom">
                                    <div className="flex items-start sm:items-center gap-2 text-[11px] text-[#646B66] dark:text-[#98A29D] leading-snug">
                                        {!item.can_delete ? (
                                            <>
                                                <Lock
                                                    size={13}
                                                    className="text-[#9A5B13] dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0"
                                                />
                                                <span>
                                                    Penghapusan arsip terkunci otomatis selama masih terhubung ke data
                                                    penerima atau anak.
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <ShieldCheck
                                                    size={13}
                                                    className="text-[#1B4332] dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0"
                                                />
                                                <span>
                                                    {item.has_invalid_nik
                                                        ? 'Arsip dapat dihapus karena NIK tidak valid.'
                                                        : 'Arsip belum terhubung ke penerima aktif mana pun.'}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-[#0E1914] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
                                    >
                                        Tutup
                                    </button>
                                </div>
                            </motion.div>
                        </motion.div>
                    );
                })()}
        </AnimatePresence>
    );
}
