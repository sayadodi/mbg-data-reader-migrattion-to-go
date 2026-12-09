import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    Baby,
    CheckCircle2,
    Download,
    HeartHandshake,
    HeartPulse,
    Smile,
    Users,
} from 'lucide-react';

import { motion } from 'motion/react';

import AnimatedNumber from '../../components/portal/AnimatedNumber';
import AdminLayout from '../../layouts/AdminLayout';
import { penerimaFilterPath, penerimaPath, useAppRoutes, visitFiltered } from '../../lib/routes';

interface ActionAlert {
    kode: string;
    title: string;
    detail: string;
    count: number;
    type: 'danger' | 'warning';
    status_filter: string;
}

interface DusunMatrixRow {
    id: number;
    nama: string;
    bumil: number;
    busui: number;
    batita: number;
    balita: number;
    total: number;
    merah: number;
    kuning: number;
}

interface Props {
    summary: {
        total: number;
        bumil: number;
        busui: number;
        batita: number;
        balita: number;
        laki: number;
        perempuan: number;
        merah: number;
        kuning: number;
        total_dusun: number;
        today_label: string;
    };
    actionAlerts: ActionAlert[];
    dusunMatrix: DusunMatrixRow[];
}

export default function DashboardIndex({ summary, actionAlerts, dusunMatrix }: Props) {
    const routes = useAppRoutes();
    const validCount = Math.max(0, summary.total - summary.merah - summary.kuning);
    const pctOfTotal = (val: number) => (summary.total > 0 ? Math.round((val / summary.total) * 100) : 0);
    const maxDusunTotal = Math.max(1, ...dusunMatrix.map((d) => d.total));

    const validPct = summary.total > 0 ? (validCount / summary.total) * 100 : 100;
    const kuningPct = summary.total > 0 ? (summary.kuning / summary.total) * 100 : 0;
    const merahPct = summary.total > 0 ? (summary.merah / summary.total) * 100 : 0;

    const cards = [
        {
            label: 'Ibu Hamil',
            step: 'Tahap 1',
            kode: 'bumil',
            value: summary.bumil,
            icon: HeartPulse,
            dotCls: 'bg-[#C83E5B]',
            boxStyle: 'bg-[#FCECEF] text-[#B32846] dark:bg-rose-500/15 dark:text-rose-300',
            href: penerimaPath(routes, 'bumil'),
        },
        {
            label: 'Ibu Menyusui',
            step: 'Tahap 2',
            kode: 'busui',
            value: summary.busui,
            icon: HeartHandshake,
            dotCls: 'bg-[#7E4A9E]',
            boxStyle: 'bg-[#F4ECF9] text-[#6B378C] dark:bg-purple-500/15 dark:text-purple-300',
            href: penerimaPath(routes, 'busui'),
        },
        {
            label: 'Batita (< 3 Thn)',
            step: 'Tahap 3',
            kode: 'batita',
            value: summary.batita,
            icon: Baby,
            dotCls: 'bg-[#C97A1B]',
            boxStyle: 'bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300',
            href: penerimaPath(routes, 'batita'),
        },
        {
            label: 'Balita (3–5 Thn)',
            step: 'Tahap 4',
            kode: 'balita',
            value: summary.balita,
            icon: Smile,
            dotCls: 'bg-[#1B4332] dark:bg-emerald-400',
            boxStyle: 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300',
            href: penerimaPath(routes, 'balita'),
        },
    ];

    return (
        <AdminLayout
            title="Dashboard Operasional"
            subtitle={`Ringkasan penerima MBG Desa Alastengah • ${summary.today_label}`}
            activePath="/dashboard"
        >
            <Head title="Dashboard — MBG DataReader" />

            <div className="space-y-6">
                {/* 4 Category Metric Cards (2x2 on phone so all 4 fit above the fold) */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                    {cards.map((c) => {
                        const Icon = c.icon;
                        const share = pctOfTotal(c.value);
                        return (
                            <Link
                                key={c.kode}
                                href={c.href}
                                onClick={(e) => {
                                    e.preventDefault();
                                    visitFiltered(penerimaFilterPath(routes, c.kode), { reset: true });
                                }}
                                className="group bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-3.5 sm:p-5 hover:border-[#1B4332]/45 dark:hover:border-emerald-500/45 transition-all flex flex-col justify-between gap-3 sm:gap-4"
                            >
                                <div className="flex items-start justify-between gap-2 sm:gap-3">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#646B66] dark:text-[#98A29D]">
                                            <span className={`w-2 h-2 rounded-full shrink-0 ${c.dotCls}`} />
                                            <span className="truncate">{c.label}</span>
                                        </div>
                                        <div className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[#1D211F] dark:text-[#F1EFEA] tabular-nums">
                                            <AnimatedNumber value={c.value} duration={0.55} />
                                        </div>
                                    </div>
                                    <div
                                        className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${c.boxStyle}`}
                                    >
                                        <Icon size={18} className="sm:w-[21px] sm:h-[21px]" />
                                    </div>
                                </div>

                                <div className="space-y-1.5 sm:space-y-2">
                                    <div className="h-1.5 w-full rounded-full bg-[#F2EFE7] dark:bg-[#262D29] overflow-hidden">
                                        <motion.div
                                            initial={{ width: 0 }}
                                            animate={{ width: `${Math.max(share, c.value > 0 ? 4 : 0)}%` }}
                                            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                                            className={`h-full rounded-full ${c.dotCls}`}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] sm:text-xs">
                                        <span className="text-[#646B66] dark:text-[#98A29D] tabular-nums">
                                            {share}%<span className="hidden sm:inline"> dari total</span>
                                        </span>
                                        <span className="text-[#1B4332] dark:text-emerald-400 font-semibold inline-flex items-center gap-0.5 sm:gap-1 group-hover:gap-1.5 transition-all">
                                            Kelola <ArrowRight size={12} />
                                        </span>
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                </div>

                {/* Operational Health & Population Strip */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Data Quality Strip (Interactive) */}
                    <div className="lg:col-span-7 bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5 flex flex-col justify-between gap-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#646B66] dark:text-[#98A29D]">
                                    Kesehatan &amp; Validasi Data
                                </div>
                                <div className="mt-1 flex items-baseline gap-2.5">
                                    <span className="text-2xl font-bold text-[#1D211F] dark:text-[#F1EFEA] tabular-nums">
                                        {Math.round(validPct)}% Valid
                                    </span>
                                    <span className="text-xs text-[#646B66] dark:text-[#98A29D] tabular-nums">
                                        ({validCount.toLocaleString('id-ID')} dari{' '}
                                        {summary.total.toLocaleString('id-ID')} penerima)
                                    </span>
                                </div>
                            </div>
                            <Link
                                href={routes.export ?? '/'}
                                prefetch="hover"
                                cacheFor="20s"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#222725] text-xs font-semibold text-[#1B4332] dark:text-emerald-300 hover:border-[#1B4332]/40 transition-colors"
                            >
                                <Download size={13} /> Cek Pra-Ekspor
                            </Link>
                        </div>

                        {/* 3-Color Proportional Health Bar */}
                        <div className="space-y-2.5">
                            <div
                                className="h-3 w-full rounded-full bg-[#F2EFE7] dark:bg-[#262D29] overflow-hidden flex gap-0.5"
                                role="img"
                                aria-label={`Valid ${validCount}, Kuning ${summary.kuning}, Merah ${summary.merah}`}
                            >
                                {validCount > 0 && (
                                    <motion.div
                                        initial={{ width: 0 }}
                                        animate={{ width: `${validPct}%` }}
                                        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                                        className="h-full bg-[#1B4332] dark:bg-emerald-500"
                                        title={`Valid: ${validCount}`}
                                    />
                                )}
                                {summary.kuning > 0 && (
                                    <motion.div
                                        initial={{ width: 0 }}
                                        animate={{ width: `${Math.max(kuningPct, 2)}%` }}
                                        transition={{ duration: 0.55, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                                        className="h-full bg-[#D97706]"
                                        title={`Kuning (Perlu Dilengkapi): ${summary.kuning}`}
                                    />
                                )}
                                {summary.merah > 0 && (
                                    <motion.div
                                        initial={{ width: 0 }}
                                        animate={{ width: `${Math.max(merahPct, 2)}%` }}
                                        transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                                        className="h-full bg-[#C53030]"
                                        title={`Merah (Kritis): ${summary.merah}`}
                                    />
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs tabular-nums">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B4332] dark:text-emerald-300">
                                    <CheckCircle2 size={13} /> Valid: {validCount}
                                </span>
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#9C661F] dark:text-amber-300">
                                    <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                                    Kuning: {summary.kuning}
                                </span>
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#A63A32] dark:text-rose-300">
                                    <span className="w-2 h-2 rounded-full bg-[#C53030]" />
                                    Merah: {summary.merah}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Total Penerima + Gender + Cakupan */}
                    <div className="lg:col-span-5 bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5 flex flex-col justify-between gap-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#646B66] dark:text-[#98A29D]">
                                    Total Penerima Aktif
                                </div>
                                <div className="mt-1 text-2xl font-bold text-[#1D211F] dark:text-[#F1EFEA] tabular-nums">
                                    <AnimatedNumber value={summary.total} duration={0.6} />{' '}
                                    <span className="text-sm font-semibold text-[#646B66] dark:text-[#98A29D]">
                                        jiwa • {summary.total_dusun} Posyandu
                                    </span>
                                </div>
                            </div>
                            <div className="w-10 h-10 rounded-xl bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center shrink-0">
                                <Users size={19} />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#ECE8DE] dark:border-[#2C332F]">
                            <div className="flex items-center gap-3 text-xs tabular-nums">
                                <span className="px-2.5 py-1 rounded-lg bg-[#F7F5F0] dark:bg-[#222725] text-[#1D211F] dark:text-[#E5E3DD] font-semibold">
                                    Perempuan: {summary.perempuan}
                                </span>
                                <span className="px-2.5 py-1 rounded-lg bg-[#F7F5F0] dark:bg-[#222725] text-[#1D211F] dark:text-[#E5E3DD] font-semibold">
                                    Laki-laki: {summary.laki}
                                </span>
                            </div>
                            <Link
                                href={routes.masterIbu ?? '/'}
                                onClick={(e) => {
                                    e.preventDefault();
                                    if (routes.masterIbuFilter) {
                                        visitFiltered(routes.masterIbuFilter, { reset: true });
                                    }
                                }}
                                className="text-xs font-semibold text-[#1B4332] dark:text-emerald-400 hover:underline"
                            >
                                Master Ibu →
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Action Alerts (Perlu Tindak Lanjut & Pindah Kategori) */}
                {actionAlerts.length > 0 && (
                    <section className="bg-white dark:bg-[#1A1E1C] border border-amber-400/50 dark:border-amber-500/30 rounded-2xl p-5">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-9 h-9 rounded-xl bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300 flex items-center justify-center shrink-0">
                                <AlertTriangle size={18} />
                            </div>
                            <div>
                                <h2 className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                    Perlu Tindak Lanjut &amp; Pindah Kategori
                                </h2>
                                <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                    Klik peringatan untuk langsung membuka daftar tersaring — badge bermasalah bisa
                                    diklik 1× untuk langsung diperbaiki.
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {actionAlerts.map((alert) => (
                                <button
                                    key={alert.kode}
                                    type="button"
                                    onClick={() =>
                                        visitFiltered(penerimaFilterPath(routes, alert.kode), {
                                            status_validasi: alert.status_filter,
                                        })
                                    }
                                    className={`group text-left p-4 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                                        alert.type === 'danger'
                                            ? 'bg-[#FFF8F8] dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 hover:border-rose-400'
                                            : 'bg-[#FFFCF5] dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 hover:border-amber-400'
                                    }`}
                                >
                                    <div className="min-w-0">
                                        <div
                                            className={`text-sm font-bold ${
                                                alert.type === 'danger'
                                                    ? 'text-[#A63A32] dark:text-rose-300'
                                                    : 'text-[#8C5A14] dark:text-amber-300'
                                            }`}
                                        >
                                            {alert.title}
                                        </div>
                                        <div className="text-xs text-[#646B66] dark:text-[#98A29D] mt-0.5">
                                            {alert.detail}
                                        </div>
                                    </div>
                                    <span
                                        className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 tabular-nums inline-flex items-center gap-1 ${
                                            alert.type === 'danger'
                                                ? 'bg-[#C53030] text-white'
                                                : 'bg-[#D97706] text-white'
                                        }`}
                                    >
                                        {alert.count}
                                        <ArrowRight
                                            size={12}
                                            className="transition-transform group-hover:translate-x-0.5"
                                        />
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>
                )}

                {/* Dusun Summary Matrix with Visual Stacked Bars */}
                <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#E4DFD3] dark:border-[#2C332F] flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                Matriks &amp; Sebaran per Posyandu
                            </h2>
                            <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                Klik angka pada tiap sel untuk membuka daftar penerima dusun &amp; kategori terkait.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#646B66] dark:text-[#98A29D]">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-xs bg-[#C83E5B]" /> Bumil
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-xs bg-[#7E4A9E]" /> Busui
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-xs bg-[#C97A1B]" /> Batita
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-xs bg-[#1B4332] dark:bg-emerald-400" /> Balita
                            </span>
                        </div>
                    </div>
                    {/* Mobile Posyandu Cards (< md, zero horizontal scroll) */}
                    <div className="md:hidden divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                        {dusunMatrix.length === 0 ? (
                            <div className="px-4 py-8 text-center text-sm text-[#646B66] dark:text-[#98A29D]">
                                Belum ada data dusun terdaftar.
                            </div>
                        ) : (
                            dusunMatrix.map((row) => {
                                const barScale = (row.total / maxDusunTotal) * 100;
                                const p = (n: number) => (row.total > 0 ? (n / row.total) * 100 : 0);
                                return (
                                    <div key={row.id} className="p-4 space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="font-bold text-sm text-[#1D211F] dark:text-[#F1EFEA]">
                                                    {row.nama}
                                                </div>
                                                <div className="text-xs text-[#646B66] dark:text-[#98A29D] tabular-nums">
                                                    Total{' '}
                                                    <strong className="text-[#1D211F] dark:text-white">
                                                        {row.total}
                                                    </strong>{' '}
                                                    penerima
                                                </div>
                                            </div>
                                            <div className="shrink-0 tabular-nums">
                                                {row.merah + row.kuning > 0 ? (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                                                        {row.merah > 0 && (
                                                            <span className="px-2 py-0.5 rounded-full bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300">
                                                                {row.merah} M
                                                            </span>
                                                        )}
                                                        {row.kuning > 0 && (
                                                            <span className="px-2 py-0.5 rounded-full bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300">
                                                                {row.kuning} K
                                                            </span>
                                                        )}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B4332] dark:text-emerald-400">
                                                        <CheckCircle2 size={12} /> Valid
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="w-full h-2 rounded-full bg-[#F2EFE7] dark:bg-[#262D29] overflow-hidden">
                                            <div
                                                className="h-full flex rounded-full overflow-hidden"
                                                style={{ width: `${Math.max(barScale, row.total > 0 ? 6 : 0)}%` }}
                                            >
                                                {row.bumil > 0 && (
                                                    <span
                                                        className="h-full bg-[#C83E5B]"
                                                        style={{ width: `${p(row.bumil)}%` }}
                                                    />
                                                )}
                                                {row.busui > 0 && (
                                                    <span
                                                        className="h-full bg-[#7E4A9E]"
                                                        style={{ width: `${p(row.busui)}%` }}
                                                    />
                                                )}
                                                {row.batita > 0 && (
                                                    <span
                                                        className="h-full bg-[#C97A1B]"
                                                        style={{ width: `${p(row.batita)}%` }}
                                                    />
                                                )}
                                                {row.balita > 0 && (
                                                    <span
                                                        className="h-full bg-[#1B4332] dark:bg-emerald-400"
                                                        style={{ width: `${p(row.balita)}%` }}
                                                    />
                                                )}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-4 gap-1.5 text-center tabular-nums">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    visitFiltered(penerimaFilterPath(routes, 'bumil'), {
                                                        dusun_id: row.id,
                                                    })
                                                }
                                                className="py-1.5 px-1 rounded-xl bg-[#FCECEF]/70 dark:bg-rose-500/10 cursor-pointer"
                                            >
                                                <div className="text-[10px] font-semibold text-[#646B66] dark:text-[#98A29D]">
                                                    Bumil
                                                </div>
                                                <div className="text-sm font-bold text-[#B32846] dark:text-rose-300">
                                                    {row.bumil}
                                                </div>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    visitFiltered(penerimaFilterPath(routes, 'busui'), {
                                                        dusun_id: row.id,
                                                    })
                                                }
                                                className="py-1.5 px-1 rounded-xl bg-[#F4ECF9]/70 dark:bg-purple-500/10 cursor-pointer"
                                            >
                                                <div className="text-[10px] font-semibold text-[#646B66] dark:text-[#98A29D]">
                                                    Busui
                                                </div>
                                                <div className="text-sm font-bold text-[#6B378C] dark:text-purple-300">
                                                    {row.busui}
                                                </div>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    visitFiltered(penerimaFilterPath(routes, 'batita'), {
                                                        dusun_id: row.id,
                                                    })
                                                }
                                                className="py-1.5 px-1 rounded-xl bg-[#FDF3E3]/70 dark:bg-amber-500/10 cursor-pointer"
                                            >
                                                <div className="text-[10px] font-semibold text-[#646B66] dark:text-[#98A29D]">
                                                    Batita
                                                </div>
                                                <div className="text-sm font-bold text-[#9C661F] dark:text-amber-300">
                                                    {row.batita}
                                                </div>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    visitFiltered(penerimaFilterPath(routes, 'balita'), {
                                                        dusun_id: row.id,
                                                    })
                                                }
                                                className="py-1.5 px-1 rounded-xl bg-[#E8F3EC]/70 dark:bg-emerald-500/10 cursor-pointer"
                                            >
                                                <div className="text-[10px] font-semibold text-[#646B66] dark:text-[#98A29D]">
                                                    Balita
                                                </div>
                                                <div className="text-sm font-bold text-[#1B4332] dark:text-emerald-300">
                                                    {row.balita}
                                                </div>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* Desktop Matrix Table (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-[#F7F5F0] dark:bg-[#131615] text-left text-[11px] uppercase tracking-wider text-[#646B66] dark:text-[#98A29D] border-b border-[#E4DFD3] dark:border-[#2C332F]">
                                    <th className="px-5 py-3 font-semibold">Posyandu / Dusun</th>
                                    <th className="px-4 py-3 font-semibold hidden md:table-cell w-48">
                                        Proporsi Beban
                                    </th>
                                    <th className="px-4 py-3 text-right font-semibold">Bumil</th>
                                    <th className="px-4 py-3 text-right font-semibold">Busui</th>
                                    <th className="px-4 py-3 text-right font-semibold">Batita</th>
                                    <th className="px-4 py-3 text-right font-semibold">Balita</th>
                                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                                    <th className="px-4 py-3 text-right font-semibold">Validasi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                                {dusunMatrix.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-5 py-8 text-center text-[#646B66] dark:text-[#98A29D]"
                                        >
                                            Belum ada data dusun terdaftar.
                                        </td>
                                    </tr>
                                ) : (
                                    dusunMatrix.map((row) => {
                                        const barScale = (row.total / maxDusunTotal) * 100;
                                        const p = (n: number) => (row.total > 0 ? (n / row.total) * 100 : 0);
                                        return (
                                            <tr
                                                key={row.id}
                                                className="hover:bg-[#FAF8F4] dark:hover:bg-white/[0.02] transition-colors"
                                            >
                                                <td className="px-5 py-3.5 font-semibold text-[#1D211F] dark:text-[#F1EFEA]">
                                                    {row.nama}
                                                </td>
                                                <td className="px-4 py-3.5 hidden md:table-cell">
                                                    <div className="w-full h-2.5 rounded-full bg-[#F2EFE7] dark:bg-[#262D29] overflow-hidden">
                                                        <div
                                                            className="h-full flex rounded-full overflow-hidden"
                                                            style={{
                                                                width: `${Math.max(barScale, row.total > 0 ? 6 : 0)}%`,
                                                            }}
                                                        >
                                                            {row.bumil > 0 && (
                                                                <span
                                                                    className="h-full bg-[#C83E5B]"
                                                                    style={{ width: `${p(row.bumil)}%` }}
                                                                    title={`Bumil: ${row.bumil}`}
                                                                />
                                                            )}
                                                            {row.busui > 0 && (
                                                                <span
                                                                    className="h-full bg-[#7E4A9E]"
                                                                    style={{ width: `${p(row.busui)}%` }}
                                                                    title={`Busui: ${row.busui}`}
                                                                />
                                                            )}
                                                            {row.batita > 0 && (
                                                                <span
                                                                    className="h-full bg-[#C97A1B]"
                                                                    style={{ width: `${p(row.batita)}%` }}
                                                                    title={`Batita: ${row.batita}`}
                                                                />
                                                            )}
                                                            {row.balita > 0 && (
                                                                <span
                                                                    className="h-full bg-[#1B4332] dark:bg-emerald-400"
                                                                    style={{ width: `${p(row.balita)}%` }}
                                                                    title={`Balita: ${row.balita}`}
                                                                />
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5 text-right tabular-nums">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            visitFiltered(penerimaFilterPath(routes, 'bumil'), {
                                                                dusun_id: row.id,
                                                            })
                                                        }
                                                        className="font-semibold text-[#B32846] dark:text-rose-300 hover:underline cursor-pointer"
                                                    >
                                                        {row.bumil}
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3.5 text-right tabular-nums">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            visitFiltered(penerimaFilterPath(routes, 'busui'), {
                                                                dusun_id: row.id,
                                                            })
                                                        }
                                                        className="font-semibold text-[#6B378C] dark:text-purple-300 hover:underline cursor-pointer"
                                                    >
                                                        {row.busui}
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3.5 text-right tabular-nums">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            visitFiltered(penerimaFilterPath(routes, 'batita'), {
                                                                dusun_id: row.id,
                                                            })
                                                        }
                                                        className="font-semibold text-[#9C661F] dark:text-amber-300 hover:underline cursor-pointer"
                                                    >
                                                        {row.batita}
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3.5 text-right tabular-nums">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            visitFiltered(penerimaFilterPath(routes, 'balita'), {
                                                                dusun_id: row.id,
                                                            })
                                                        }
                                                        className="font-semibold text-[#1B4332] dark:text-emerald-300 hover:underline cursor-pointer"
                                                    >
                                                        {row.balita}
                                                    </button>
                                                </td>
                                                <td className="px-4 py-3.5 text-right font-bold text-[#1D211F] dark:text-white tabular-nums">
                                                    {row.total}
                                                </td>
                                                <td className="px-4 py-3.5 text-right tabular-nums">
                                                    {row.merah + row.kuning > 0 ? (
                                                        <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                                                            {row.merah > 0 && (
                                                                <span className="px-2 py-0.5 rounded-full bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300">
                                                                    {row.merah} M
                                                                </span>
                                                            )}
                                                            {row.kuning > 0 && (
                                                                <span className="px-2 py-0.5 rounded-full bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300">
                                                                    {row.kuning} K
                                                                </span>
                                                            )}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332] dark:text-emerald-400">
                                                            <CheckCircle2 size={13} /> Valid
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </AdminLayout>
    );
}
