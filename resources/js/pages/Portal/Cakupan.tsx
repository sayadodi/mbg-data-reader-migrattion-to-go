import { Head, Link } from '@inertiajs/react';
import { ArrowDownWideNarrow, Search, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';

import AnimatedNumber from '../../components/portal/AnimatedNumber';
import { PORTAL_CATEGORIES, type PortalCategoryKode } from '../../components/portal/meta';
import PortalLayout from '../../layouts/PortalLayout';
import type { PortalStats } from '../../types/mbg';

interface Props {
    stats: PortalStats;
}

type FilterKey = 'all' | PortalCategoryKode;

const filterOptions: { key: FilterKey; label: string; shortLabel: string; hex?: string }[] = [
    { key: 'all', label: 'Semua Kategori', shortLabel: 'Semua' },
    ...PORTAL_CATEGORIES.map((c) => ({
        key: c.kode,
        label: c.name,
        shortLabel: c.shortName,
        hex: c.hex,
    })),
];

export default function PortalCakupan({ stats }: Props) {
    const [search, setSearch] = useState('');
    const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
    const [focusedCat, setFocusedCat] = useState<PortalCategoryKode | null>(null);

    const pct = (val: number, total: number) => (total > 0 ? Math.round((val / total) * 1000) / 10 : 0);

    const activeCatMeta =
        activeFilter === 'all' ? null : (PORTAL_CATEGORIES.find((c) => c.kode === activeFilter) ?? null);

    const rankedDusuns = useMemo(() => {
        const q = search.trim().toLowerCase();
        const base = q ? stats.dusuns.filter((d) => d.nama.toLowerCase().includes(q)) : [...stats.dusuns];
        return base.sort((a, b) => {
            const valA = activeFilter === 'all' ? a.total : a[activeFilter];
            const valB = activeFilter === 'all' ? b.total : b[activeFilter];
            if (valB !== valA) return valB - valA;
            return a.nama.localeCompare(b.nama, 'id');
        });
    }, [search, stats.dusuns, activeFilter]);

    const maxVisibleVal = useMemo(() => {
        if (rankedDusuns.length === 0) return 1;
        return Math.max(1, ...rankedDusuns.map((d) => (activeFilter === 'all' ? d.total : d[activeFilter])));
    }, [rankedDusuns, activeFilter]);

    const highlightedCategory = focusedCat
        ? (PORTAL_CATEGORIES.find((c) => c.kode === focusedCat) ?? null)
        : activeCatMeta;

    return (
        <PortalLayout activeNav="cakupan">
            <Head title="Cakupan Wilayah — Posyandu Desa Alastengah" />

            <section className="py-8 sm:py-12">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
                    {/* Header */}
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                        className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
                    >
                        <div className="space-y-2">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#DDD7C9] text-[11.5px] font-bold text-[#1B4332]">
                                <span className="w-2 h-2 rounded-full bg-[#1B4332]" />
                                <span>Transparansi Data Agregat</span>
                            </div>
                            <h1 className="font-display font-bold text-[28px] sm:text-4xl text-[#1D211F] tracking-tight leading-tight">
                                Cakupan Penerima MBG Desa Alastengah
                            </h1>
                            <p className="text-sm sm:text-[15px] text-[#5C645F]">
                                Ringkasan jumlah penerima aktif di{' '}
                                <strong className="text-[#1D211F]">{stats.total_dusun} posyandu</strong> (diperbarui{' '}
                                {stats.updated_label}).
                            </p>
                        </div>

                        <Link href="/" prefetch="hover" className="portal-btn-primary shrink-0 self-start sm:self-auto">
                            <Search size={15} />
                            <span>Cek Status NIK</span>
                        </Link>
                    </motion.div>

                    {/* 4 Interactive Category Summary Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        {PORTAL_CATEGORIES.map((cat) => {
                            const val = stats[cat.kode];
                            const share = pct(val, stats.total);
                            const isSelected = activeFilter === cat.kode;

                            return (
                                <button
                                    key={cat.kode}
                                    type="button"
                                    onClick={() => setActiveFilter((prev) => (prev === cat.kode ? 'all' : cat.kode))}
                                    aria-pressed={isSelected}
                                    className={`relative text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer group ${
                                        isSelected
                                            ? 'border-[#1B4332] shadow-[0_8px_24px_-12px_rgba(27,67,50,0.22)]'
                                            : 'border-[#DDD7C9] hover:border-[#B9B1A0]'
                                    }`}
                                >
                                    {isSelected && (
                                        <motion.span
                                            layoutId="cakupan-card-accent"
                                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                            className="absolute inset-x-4 top-0 h-1 rounded-b-full"
                                            style={{ backgroundColor: cat.hex }}
                                        />
                                    )}

                                    <div className="flex items-start justify-between gap-2">
                                        <img
                                            src={cat.img}
                                            alt={cat.name}
                                            className="w-12 h-12 sm:w-14 sm:h-14 object-contain"
                                        />
                                        <span
                                            className="px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums"
                                            style={{ backgroundColor: cat.softBg, color: cat.textHex }}
                                        >
                                            {share}%
                                        </span>
                                    </div>

                                    <h2 className="font-display font-bold text-base sm:text-lg text-[#1D211F] mt-3">
                                        {cat.name}
                                    </h2>
                                    <div className="text-2xl sm:text-3xl font-extrabold text-[#1D211F] mt-0.5">
                                        <AnimatedNumber value={val} />
                                    </div>

                                    <div className="mt-3 space-y-1.5">
                                        <div className="h-1.5 rounded-full bg-[#EFECE3] overflow-hidden">
                                            <motion.div
                                                initial={{ width: 0 }}
                                                animate={{ width: `${share}%` }}
                                                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                                                className="h-full rounded-full"
                                                style={{ backgroundColor: cat.hex }}
                                            />
                                        </div>
                                        <div className="text-[11px] font-medium text-[#6A726D]">
                                            {isSelected ? 'Filter aktif — klik untuk reset' : 'Klik untuk saring dusun'}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Interactive Village Proportion Bar */}
                    <div className="bg-white border border-[#DDD7C9] rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_2px_10px_-6px_rgba(27,67,50,0.08)]">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <h2 className="font-display font-bold text-lg sm:text-xl text-[#1D211F]">
                                    Komposisi Proporsi Kategori Desa
                                </h2>
                                <p className="text-xs text-[#5C645F] mt-0.5">
                                    Ketuk atau arahkan kursor ke segmen untuk menyorot porsi kategori.
                                </p>
                            </div>
                            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] text-xs text-[#4B534E] tabular-nums self-start sm:self-auto">
                                <span>Total:</span>
                                <strong className="text-[#1B4332] text-sm">
                                    {stats.total.toLocaleString('id-ID')}
                                </strong>
                                <span>penerima di {stats.total_dusun} dusun</span>
                            </div>
                        </div>

                        {/* Interactive Segmented Bar */}
                        <div
                            className="h-4 sm:h-5 rounded-full bg-[#EFECE3] overflow-hidden flex gap-0.5 p-0.5"
                            role="group"
                            aria-label="Grafik proporsi 4 kategori penerima"
                        >
                            {PORTAL_CATEGORIES.map((cat) => {
                                const share = pct(stats[cat.kode], stats.total);
                                const isDimmed = highlightedCategory !== null && highlightedCategory.kode !== cat.kode;
                                return (
                                    <motion.button
                                        key={cat.kode}
                                        type="button"
                                        initial={{ width: 0 }}
                                        animate={{ width: `${share}%`, opacity: isDimmed ? 0.35 : 1 }}
                                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                                        onMouseEnter={() => setFocusedCat(cat.kode)}
                                        onMouseLeave={() => setFocusedCat(null)}
                                        onClick={() =>
                                            setActiveFilter((prev) => (prev === cat.kode ? 'all' : cat.kode))
                                        }
                                        title={`${cat.name}: ${stats[cat.kode]} (${share}%)`}
                                        aria-label={`${cat.name}: ${stats[cat.kode]} penerima (${share}%)`}
                                        className="h-full first:rounded-l-full last:rounded-r-full cursor-pointer transition-opacity"
                                        style={{ backgroundColor: cat.hex }}
                                    />
                                );
                            })}
                        </div>

                        {/* Interactive Legend */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {PORTAL_CATEGORIES.map((cat) => {
                                const val = stats[cat.kode];
                                const share = pct(val, stats.total);
                                const isHighlighted = highlightedCategory?.kode === cat.kode;
                                return (
                                    <button
                                        key={cat.kode}
                                        type="button"
                                        onMouseEnter={() => setFocusedCat(cat.kode)}
                                        onMouseLeave={() => setFocusedCat(null)}
                                        onClick={() =>
                                            setActiveFilter((prev) => (prev === cat.kode ? 'all' : cat.kode))
                                        }
                                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                            isHighlighted
                                                ? 'bg-[#FAF8F4] border-[#1B4332]'
                                                : 'bg-white border-[#ECE8DE] hover:bg-[#FAF8F4]'
                                        }`}
                                    >
                                        <span
                                            className="w-3 h-3 rounded-full shrink-0"
                                            style={{ backgroundColor: cat.hex }}
                                        />
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-[#1D211F] truncate">{cat.name}</div>
                                            <div className="text-[11.5px] font-semibold text-[#5C645F] tabular-nums">
                                                {val.toLocaleString('id-ID')} ({share}%)
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Interactive Per-Posyandu Breakdown & Animated Ranking */}
                    <div className="bg-white border border-[#DDD7C9] rounded-2xl overflow-hidden shadow-[0_2px_10px_-6px_rgba(27,67,50,0.08)]">
                        {/* Toolbar: Filter Pills + Search */}
                        <div className="p-4 sm:p-5 border-b border-[#ECE8DE] space-y-3.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <h2 className="font-display font-bold text-lg sm:text-xl text-[#1D211F]">
                                        Sebaran Penerima per Posyandu
                                    </h2>
                                    <div className="inline-flex items-center gap-1.5 text-xs text-[#5C645F] mt-0.5">
                                        <ArrowDownWideNarrow size={13} className="text-[#1B4332]" />
                                        <span>
                                            Diurutkan otomatis berdasarkan{' '}
                                            <strong className="text-[#1D211F]">
                                                {activeCatMeta ? activeCatMeta.name : 'Total Penerima'}
                                            </strong>{' '}
                                            terbanyak
                                        </span>
                                    </div>
                                </div>

                                <div className="relative w-full sm:w-64">
                                    <Search
                                        size={15}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#7A827D]"
                                    />
                                    <input
                                        type="text"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder="Cari nama dusun / posyandu..."
                                        className="w-full h-10 pl-9 pr-8 rounded-xl border border-[#DDD7C9] bg-[#FAF8F4] focus:bg-white focus:border-[#1B4332] text-sm text-[#1D211F] outline-none transition-colors"
                                    />
                                    {search && (
                                        <button
                                            type="button"
                                            onClick={() => setSearch('')}
                                            aria-label="Hapus pencarian"
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7A827D] hover:text-[#1D211F] cursor-pointer"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Animated Filter Pill Strip */}
                            <div className="flex items-center gap-1.5 overflow-x-auto mbg-no-scrollbar pb-0.5">
                                {filterOptions.map((opt) => {
                                    const isActive = activeFilter === opt.key;
                                    return (
                                        <button
                                            key={opt.key}
                                            type="button"
                                            onClick={() => setActiveFilter(opt.key)}
                                            className={`relative px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                                                isActive ? 'text-white' : 'text-[#5C645F] hover:text-[#1D211F]'
                                            }`}
                                        >
                                            {isActive && (
                                                <motion.span
                                                    layoutId="cakupan-filter-pill"
                                                    transition={{ type: 'spring', stiffness: 440, damping: 35 }}
                                                    className="absolute inset-0 rounded-xl"
                                                    style={{ backgroundColor: opt.hex || '#1B4332' }}
                                                />
                                            )}
                                            <span className="relative z-10 inline-flex items-center gap-1.5">
                                                {opt.hex && !isActive && (
                                                    <span
                                                        className="w-2 h-2 rounded-full"
                                                        style={{ backgroundColor: opt.hex }}
                                                    />
                                                )}
                                                <span className="hidden sm:inline">{opt.label}</span>
                                                <span className="sm:hidden">{opt.shortLabel}</span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Mobile Ranked Cards (< md) */}
                        <div className="md:hidden p-4 space-y-3">
                            {rankedDusuns.length === 0 ? (
                                <div className="py-8 text-center text-sm text-[#5C645F]">
                                    Tidak ada posyandu yang cocok dengan pencarian &ldquo;{search}&rdquo;.
                                </div>
                            ) : (
                                rankedDusuns.map((d, idx) => {
                                    const metricVal = activeFilter === 'all' ? d.total : d[activeFilter];
                                    const relPct = Math.round((metricVal / maxVisibleVal) * 100);
                                    return (
                                        <motion.div
                                            layout
                                            key={d.id}
                                            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                                            className="rounded-2xl border border-[#E4DFD3] bg-[#FAF8F4] p-3.5 space-y-3"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="w-6 h-6 rounded-lg bg-white border border-[#DDD7C9] text-[11px] font-mono font-bold text-[#1B4332] inline-flex items-center justify-center shrink-0">
                                                        #{idx + 1}
                                                    </span>
                                                    <span className="font-bold text-sm text-[#1D211F] truncate">
                                                        {d.nama}
                                                    </span>
                                                </div>
                                                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#DDD7C9] text-xs font-extrabold text-[#1B4332] tabular-nums shrink-0">
                                                    {metricVal.toLocaleString('id-ID')} jiwa
                                                </span>
                                            </div>

                                            {/* Dynamic Comparison Bar */}
                                            {activeCatMeta ? (
                                                <div className="h-2.5 rounded-full bg-[#E9E4D8] overflow-hidden">
                                                    <motion.div
                                                        animate={{ width: `${relPct}%` }}
                                                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                                                        className="h-full rounded-full"
                                                        style={{ backgroundColor: activeCatMeta.hex }}
                                                    />
                                                </div>
                                            ) : (
                                                <div className="h-2.5 rounded-full bg-[#E9E4D8] overflow-hidden flex">
                                                    {PORTAL_CATEGORIES.map((cat) => (
                                                        <span
                                                            key={cat.kode}
                                                            style={{
                                                                width: `${pct(d[cat.kode], d.total)}%`,
                                                                backgroundColor: cat.hex,
                                                            }}
                                                        />
                                                    ))}
                                                </div>
                                            )}

                                            {/* 4-Cell Grid */}
                                            <div className="grid grid-cols-4 gap-1.5 tabular-nums">
                                                {PORTAL_CATEGORIES.map((cat) => {
                                                    const isColActive = activeFilter === cat.kode;
                                                    return (
                                                        <div
                                                            key={cat.kode}
                                                            className={`rounded-xl py-1.5 px-1 text-center border ${
                                                                isColActive
                                                                    ? 'bg-white border-[#1B4332]'
                                                                    : 'bg-white/70 border-[#ECE8DE]'
                                                            }`}
                                                        >
                                                            <div className="text-[10px] font-semibold text-[#6A726D]">
                                                                {cat.shortName}
                                                            </div>
                                                            <div className="text-sm font-extrabold text-[#1D211F]">
                                                                {d[cat.kode]}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </motion.div>
                                    );
                                })
                            )}
                        </div>

                        {/* Desktop Ranked Table (>= md) */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="bg-[#FAF8F4] text-left text-[11px] uppercase tracking-wider text-[#5C645F] border-b border-[#ECE8DE]">
                                        <th className="px-5 py-3 font-bold">Posyandu / Dusun</th>
                                        {PORTAL_CATEGORIES.map((cat) => (
                                            <th
                                                key={cat.kode}
                                                className={`px-4 py-3 text-right font-bold transition-colors ${
                                                    activeFilter === cat.kode ? 'text-[#1B4332] bg-[#E8F3EC]/50' : ''
                                                }`}
                                            >
                                                {cat.name}
                                            </th>
                                        ))}
                                        <th className="px-4 py-3 text-right font-bold">Total</th>
                                        <th className="px-5 py-3 font-bold w-48">
                                            {activeCatMeta ? `Perbandingan ${activeCatMeta.shortName}` : 'Komposisi'}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#EFECE3]">
                                    {rankedDusuns.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="px-5 py-10 text-center text-[#5C645F]">
                                                Tidak ada posyandu yang cocok dengan pencarian &ldquo;{search}&rdquo;.
                                            </td>
                                        </tr>
                                    ) : (
                                        rankedDusuns.map((d, idx) => {
                                            const metricVal = activeFilter === 'all' ? d.total : d[activeFilter];
                                            const relPct = Math.round((metricVal / maxVisibleVal) * 100);
                                            return (
                                                <motion.tr
                                                    layout
                                                    key={d.id}
                                                    transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                                                    className="hover:bg-[#FAF8F4]/70 transition-colors"
                                                >
                                                    <td className="px-5 py-3.5">
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="w-6 h-6 rounded-lg bg-[#F2EFE7] text-[11px] font-mono font-bold text-[#1B4332] inline-flex items-center justify-center shrink-0">
                                                                {idx + 1}
                                                            </span>
                                                            <span className="font-bold text-[#1D211F]">{d.nama}</span>
                                                        </div>
                                                    </td>
                                                    {PORTAL_CATEGORIES.map((cat) => (
                                                        <td
                                                            key={cat.kode}
                                                            className={`px-4 py-3.5 text-right tabular-nums transition-colors ${
                                                                activeFilter === cat.kode
                                                                    ? 'font-extrabold text-[#1B4332] bg-[#E8F3EC]/35'
                                                                    : 'text-[#4B534E]'
                                                            }`}
                                                        >
                                                            {d[cat.kode].toLocaleString('id-ID')}
                                                        </td>
                                                    ))}
                                                    <td className="px-4 py-3.5 text-right font-extrabold text-[#1D211F] tabular-nums">
                                                        {d.total.toLocaleString('id-ID')}
                                                    </td>
                                                    <td className="px-5 py-3.5">
                                                        {activeCatMeta ? (
                                                            <div className="flex items-center gap-2">
                                                                <div className="flex-1 h-2.5 rounded-full bg-[#EFECE3] overflow-hidden">
                                                                    <motion.div
                                                                        animate={{ width: `${relPct}%` }}
                                                                        transition={{
                                                                            duration: 0.4,
                                                                            ease: [0.22, 1, 0.36, 1],
                                                                        }}
                                                                        className="h-full rounded-full"
                                                                        style={{ backgroundColor: activeCatMeta.hex }}
                                                                    />
                                                                </div>
                                                                <span className="text-[11px] font-bold text-[#5C645F] tabular-nums w-9 text-right">
                                                                    {pct(metricVal, stats[activeCatMeta.kode])}%
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <div
                                                                className="h-2.5 rounded-full bg-[#EFECE3] overflow-hidden flex"
                                                                title={`Total ${d.total}`}
                                                            >
                                                                {PORTAL_CATEGORIES.map((cat) => (
                                                                    <span
                                                                        key={cat.kode}
                                                                        style={{
                                                                            width: `${pct(d[cat.kode], d.total)}%`,
                                                                            backgroundColor: cat.hex,
                                                                        }}
                                                                    />
                                                                ))}
                                                            </div>
                                                        )}
                                                    </td>
                                                </motion.tr>
                                            );
                                        })
                                    )}
                                </tbody>
                                <tfoot>
                                    <tr className="bg-[#FAF8F4] border-t border-[#DDD7C9] font-extrabold text-[#1D211F] tabular-nums">
                                        <td className="px-5 py-3.5">Total Desa Alastengah</td>
                                        {PORTAL_CATEGORIES.map((cat) => (
                                            <td
                                                key={cat.kode}
                                                className={`px-4 py-3.5 text-right ${
                                                    activeFilter === cat.kode ? 'text-[#1B4332] bg-[#E8F3EC]/45' : ''
                                                }`}
                                            >
                                                {stats[cat.kode].toLocaleString('id-ID')}
                                            </td>
                                        ))}
                                        <td className="px-4 py-3.5 text-right text-[#1B4332]">
                                            {stats.total.toLocaleString('id-ID')}
                                        </td>
                                        <td className="px-5 py-3.5 text-xs font-bold text-[#5C645F]">100%</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
            </section>
        </PortalLayout>
    );
}
