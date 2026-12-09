import { Link } from '@inertiajs/react';
import { ArrowRight, CheckCircle2, FileText, MapPin, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import type { PortalStats } from '../../types/mbg';
import AnimatedNumber from './AnimatedNumber';
import { PORTAL_CATEGORIES, type PortalCategoryKode } from './meta';

interface Props {
    stats: PortalStats;
}

export default function LifecycleExplorer({ stats }: Props) {
    const [selectedKode, setSelectedKode] = useState<PortalCategoryKode>('bumil');

    const selected = PORTAL_CATEGORIES.find((c) => c.kode === selectedKode) ?? PORTAL_CATEGORIES[0];
    const selectedTotal = stats[selected.kode];
    const pct = (val: number, total: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

    const sortedDusuns = [...stats.dusuns].sort((a, b) => b[selected.kode] - a[selected.kode]);
    const maxDusunVal = Math.max(1, ...sortedDusuns.map((d) => d[selected.kode]));

    return (
        <section className="portal-no-print py-12 sm:py-16 border-t border-[#DDD7C9] bg-[#FAF8F4]/75">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-7">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#9A6525]">
                            <span>Siklus Penerima Manfaat MBG</span>
                        </div>
                        <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D211F] tracking-tight">
                            Cakupan <AnimatedNumber value={stats.total} /> Penerima Aktif
                        </h2>
                        <p className="text-sm text-[#5C645F] max-w-2xl">
                            Ketuk salah satu tahap di bawah untuk melihat syarat kepesertaan, berkas yang perlu dibawa,
                            dan sebarannya di {stats.total_dusun} Posyandu Desa Alastengah.
                        </p>
                    </div>
                    <Link
                        href="/cakupan"
                        prefetch="hover"
                        className="portal-btn-outline shrink-0 self-start sm:self-auto"
                    >
                        <span>Lihat Sebaran Lengkap</span>
                        <ArrowRight size={15} />
                    </Link>
                </div>

                {/* 4 Interactive Stage Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    {PORTAL_CATEGORIES.map((cat) => {
                        const val = stats[cat.kode];
                        const share = pct(val, stats.total);
                        const isSelected = cat.kode === selectedKode;

                        return (
                            <button
                                key={cat.kode}
                                type="button"
                                onClick={() => setSelectedKode(cat.kode)}
                                aria-pressed={isSelected}
                                className={`relative text-left rounded-2xl p-4 sm:p-5 bg-white border transition-all cursor-pointer group ${
                                    isSelected
                                        ? 'border-[#1B4332] shadow-[0_8px_24px_-12px_rgba(27,67,50,0.22)]'
                                        : 'border-[#DDD7C9] hover:border-[#B9B1A0]'
                                }`}
                            >
                                {isSelected && (
                                    <motion.div
                                        layoutId="portal-lifecycle-active-bar"
                                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                        className="absolute inset-x-4 top-0 h-1 rounded-b-full"
                                        style={{ backgroundColor: cat.hex }}
                                    />
                                )}

                                <div className="flex items-center justify-between gap-2 mb-3">
                                    <span
                                        className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold"
                                        style={{ backgroundColor: cat.softBg, color: cat.textHex }}
                                    >
                                        {cat.stepLabel}
                                    </span>
                                    <span className="text-[11px] font-mono font-bold text-[#8A918C]">
                                        {cat.stepNum}
                                    </span>
                                </div>

                                <img
                                    src={cat.img}
                                    alt={cat.name}
                                    className="w-16 h-16 sm:w-20 sm:h-20 object-contain mb-3 transition-transform duration-200 group-hover:-translate-y-0.5"
                                />

                                <h3 className="font-display font-bold text-base sm:text-lg text-[#1D211F] leading-snug">
                                    {cat.name}
                                </h3>

                                <div className="text-2xl sm:text-3xl font-extrabold text-[#1D211F] mt-1 tracking-tight">
                                    <AnimatedNumber value={val} />
                                </div>

                                <p className="text-xs text-[#5C645F] mt-1 line-clamp-2 min-h-[32px]">{cat.desc}</p>

                                <div className="mt-3.5 pt-3 border-t border-[#ECE8DE] space-y-1.5">
                                    <div className="h-1.5 rounded-full bg-[#EFECE3] overflow-hidden">
                                        <motion.div
                                            initial={{ width: 0 }}
                                            whileInView={{ width: `${share}%` }}
                                            viewport={{ once: true }}
                                            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                                            className="h-full rounded-full"
                                            style={{ backgroundColor: cat.hex }}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                                        <span className="font-semibold text-[#5C645F]">{share}% dari desa</span>
                                        <span
                                            className={`font-bold transition-colors ${
                                                isSelected
                                                    ? 'text-[#1B4332]'
                                                    : 'text-[#8A918C] group-hover:text-[#1D211F]'
                                            }`}
                                        >
                                            {isSelected ? 'Detail aktif' : 'Detail →'}
                                        </span>
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Animated Detail Inspector Panel */}
                <AnimatePresence mode="wait">
                    <motion.div
                        key={selected.kode}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="bg-white border border-[#DDD7C9] rounded-2xl p-5 sm:p-6 shadow-[0_2px_12px_-6px_rgba(27,67,50,0.08)]"
                    >
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                            {/* Left: Eligibility & Posyandu Documents */}
                            <div className="lg:col-span-7 space-y-4">
                                <div className="flex items-center gap-3">
                                    <img
                                        src={selected.img}
                                        alt={selected.name}
                                        className="w-12 h-12 rounded-xl object-contain p-1 border"
                                        style={{ backgroundColor: selected.softBg, borderColor: selected.borderHex }}
                                    />
                                    <div>
                                        <div
                                            className="text-[11px] font-bold uppercase tracking-wider"
                                            style={{ color: selected.textHex }}
                                        >
                                            {selected.stepLabel} • Siklus MBG Alastengah
                                        </div>
                                        <h3 className="font-display font-bold text-xl text-[#1D211F]">
                                            Tentang Tahap {selected.name}
                                        </h3>
                                    </div>
                                </div>

                                <p className="text-sm text-[#454D48] leading-relaxed">{selected.criteria}</p>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] p-3.5 space-y-2">
                                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D211F]">
                                            <FileText size={14} className="text-[#1B4332]" />
                                            <span>Berkas untuk Kader</span>
                                        </div>
                                        <ul className="space-y-1.5 text-xs text-[#4B534E]">
                                            {selected.documents.map((doc) => (
                                                <li key={doc} className="flex items-start gap-1.5">
                                                    <CheckCircle2
                                                        size={13}
                                                        className="text-[#1B4332] shrink-0 mt-0.5"
                                                    />
                                                    <span>{doc}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    <div className="rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] p-3.5 space-y-2">
                                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D211F]">
                                            <Sparkles size={14} style={{ color: selected.hex }} />
                                            <span>Perpindahan Tahap</span>
                                        </div>
                                        <p className="text-xs text-[#4B534E] leading-relaxed">
                                            {selected.nextStageNote}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Right: Live Per-Posyandu Breakdown for this Category */}
                            <div className="lg:col-span-5 rounded-xl bg-[#FAF8F4] border border-[#ECE8DE] p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D211F]">
                                        <MapPin size={14} style={{ color: selected.hex }} />
                                        Sebaran {selected.name} per Posyandu
                                    </span>
                                    <span
                                        className="text-xs font-bold tabular-nums"
                                        style={{ color: selected.textHex }}
                                    >
                                        {selectedTotal.toLocaleString('id-ID')} jiwa
                                    </span>
                                </div>

                                <div className="space-y-2.5">
                                    {sortedDusuns.map((dusun) => {
                                        const count = dusun[selected.kode];
                                        const barPct = Math.round((count / maxDusunVal) * 100);
                                        return (
                                            <div key={dusun.id} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-semibold text-[#1D211F]">{dusun.nama}</span>
                                                    <span className="font-bold tabular-nums text-[#4B534E]">
                                                        {count.toLocaleString('id-ID')}
                                                    </span>
                                                </div>
                                                <div className="h-2 rounded-full bg-[#E9E4D8] overflow-hidden">
                                                    <motion.div
                                                        initial={{ width: 0 }}
                                                        animate={{ width: `${barPct}%` }}
                                                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                                                        className="h-full rounded-full"
                                                        style={{ backgroundColor: selected.hex }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </AnimatePresence>
            </div>
        </section>
    );
}
