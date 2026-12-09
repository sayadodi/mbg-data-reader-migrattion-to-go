import { router } from '@inertiajs/react';
import {
    Activity,
    AlertCircle,
    ArrowRight,
    Baby,
    Columns3,
    Download,
    ExternalLink,
    HeartHandshake,
    HeartPulse,
    LayoutDashboard,
    MapPin,
    Moon,
    Search,
    Settings,
    Smile,
    Sun,
    Upload,
    UserCheck,
    Users,
    X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { penerimaFilterPath, postJsonFetch, useAppRoutes, visitFiltered } from '../lib/routes';
import { formatNikGroups } from '../lib/validation';
import type { AuthUser, SidebarCounts } from '../types/mbg';

interface CommandPaletteProps {
    open: boolean;
    onClose: () => void;
    user: AuthUser | null;
    counts?: SidebarCounts | null;
    theme: 'light' | 'dark';
    onToggleTheme: () => void;
}

interface PaletteItem {
    id: string;
    group: string;
    label: string;
    hint?: string;
    keywords?: string;
    icon: typeof Search;
    run: () => void;
}

interface MasterIbuHit {
    id: number;
    nik: string;
    nama: string;
    tanggal_lahir: string | null;
}

export default function CommandPalette({ open, onClose, user, counts, theme, onToggleTheme }: CommandPaletteProps) {
    const [query, setQuery] = useState('');
    const [activeIdx, setActiveIdx] = useState(0);
    const [motherHits, setMotherHits] = useState<MasterIbuHit[]>([]);
    const [searchingMothers, setSearchingMothers] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const activeItemRef = useRef<HTMLButtonElement | null>(null);

    const isMonitorOnlyDev = user?.role === 'developer' && !user?.dev_full_access;

    useEffect(() => {
        if (!open) {
            setQuery('');
            setMotherHits([]);
            setActiveIdx(0);
            return;
        }
        const t = window.setTimeout(() => inputRef.current?.focus(), 20);
        return () => window.clearTimeout(t);
    }, [open]);

    // Live debounced POST search (keeps NIK out of URLs & access logs)
    const routes = useAppRoutes();
    useEffect(() => {
        if (!open || isMonitorOnlyDev || !routes.masterIbuSearch) return;
        const searchUrl = routes.masterIbuSearch;
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            setMotherHits([]);
            setSearchingMothers(false);
            return;
        }
        const controller = new AbortController();
        setSearchingMothers(true);
        const timer = window.setTimeout(async () => {
            try {
                const res = await postJsonFetch(searchUrl, { q: trimmed, context: 'main' }, controller.signal);
                if (!res.ok) return;
                const data = (await res.json()) as { results?: MasterIbuHit[] };
                setMotherHits((data.results || []).slice(0, 5));
            } catch {
                // ignore abort/network error
            } finally {
                if (!controller.signal.aborted) {
                    setSearchingMothers(false);
                }
            }
        }, 220);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [open, query, isMonitorOnlyDev, routes.masterIbuSearch]);

    const go = (url?: string) => {
        if (!url) return;
        onClose();
        router.visit(url);
    };

    const goFiltered = (filterUrl: string | undefined, payload: Record<string, string | number | boolean>) => {
        if (!filterUrl) return;
        onClose();
        visitFiltered(filterUrl, payload);
    };

    const baseItems = useMemo<PaletteItem[]>(() => {
        const list: PaletteItem[] = [];

        if (user?.role === 'developer' && routes.devMonitor) {
            list.push({
                id: 'dev-monitor',
                group: 'Developer',
                label: 'Panel Pantau Developer',
                hint: 'Kesehatan server, backup, mode pemeliharaan',
                keywords: 'dev monitor backup maintenance telegram log',
                icon: Activity,
                run: () => go(routes.devMonitor),
            });
        }

        if (!isMonitorOnlyDev) {
            list.push(
                {
                    id: 'dashboard',
                    group: 'Navigasi Utama',
                    label: 'Dashboard Operasional',
                    hint: 'Ringkasan posyandu & peringatan validasi',
                    keywords: 'home beranda ringkasan statistik',
                    icon: LayoutDashboard,
                    run: () => go(routes.dashboard),
                },
                {
                    id: 'bumil',
                    group: 'Siklus Penerima MBG',
                    label: 'Ibu Hamil',
                    hint: counts ? `${counts.bumil} data` : 'Tahap 1',
                    keywords: 'bumil hamil hpht lila',
                    icon: HeartPulse,
                    run: () => goFiltered(penerimaFilterPath(routes, 'bumil'), { reset: true }),
                },
                {
                    id: 'busui',
                    group: 'Siklus Penerima MBG',
                    label: 'Ibu Menyusui',
                    hint: counts ? `${counts.busui} data` : 'Tahap 2',
                    keywords: 'busui menyusui anak pendamping',
                    icon: HeartHandshake,
                    run: () => goFiltered(penerimaFilterPath(routes, 'busui'), { reset: true }),
                },
                {
                    id: 'batita',
                    group: 'Siklus Penerima MBG',
                    label: 'Batita (< 3 Tahun)',
                    hint: counts ? `${counts.batita} data` : 'Tahap 3',
                    keywords: 'batita anak bawah tiga tahun',
                    icon: Baby,
                    run: () => goFiltered(penerimaFilterPath(routes, 'batita'), { reset: true }),
                },
                {
                    id: 'balita',
                    group: 'Siklus Penerima MBG',
                    label: 'Balita (3–5 Tahun)',
                    hint: counts ? `${counts.balita} data` : 'Tahap 4',
                    keywords: 'balita anak bawah lima tahun',
                    icon: Smile,
                    run: () => goFiltered(penerimaFilterPath(routes, 'balita'), { reset: true }),
                },
                {
                    id: 'bumil-merah',
                    group: 'Tindak Lanjut Cepat',
                    label: 'Cek Data Bermasalah — Ibu Hamil',
                    hint: 'Filter Merah & Kuning',
                    keywords: 'validasi merah kuning error perbaiki bumil',
                    icon: AlertCircle,
                    run: () => goFiltered(penerimaFilterPath(routes, 'bumil'), { status_validasi: 'bermasalah' }),
                },
                {
                    id: 'busui-merah',
                    group: 'Tindak Lanjut Cepat',
                    label: 'Cek Data Bermasalah — Ibu Menyusui',
                    hint: 'Filter Merah & Kuning',
                    keywords: 'validasi merah kuning error perbaiki busui',
                    icon: AlertCircle,
                    run: () => goFiltered(penerimaFilterPath(routes, 'busui'), { status_validasi: 'bermasalah' }),
                },
                {
                    id: 'batita-merah',
                    group: 'Tindak Lanjut Cepat',
                    label: 'Cek Data Bermasalah — Batita',
                    hint: 'Filter Merah & Kuning',
                    keywords: 'validasi merah kuning error perbaiki batita',
                    icon: AlertCircle,
                    run: () => goFiltered(penerimaFilterPath(routes, 'batita'), { status_validasi: 'bermasalah' }),
                },
                {
                    id: 'balita-merah',
                    group: 'Tindak Lanjut Cepat',
                    label: 'Cek Data Bermasalah — Balita',
                    hint: 'Filter Merah & Kuning',
                    keywords: 'validasi merah kuning error perbaiki balita',
                    icon: AlertCircle,
                    run: () => goFiltered(penerimaFilterPath(routes, 'balita'), { status_validasi: 'bermasalah' }),
                },
                {
                    id: 'master-ibu',
                    group: 'Arsip & Laporan',
                    label: 'Master Data Ibu',
                    hint: counts ? `${counts.master_ibu} arsip` : 'Arsip permanen',
                    keywords: 'ibu master arsip nik sinkron',
                    icon: Users,
                    run: () => goFiltered(routes.masterIbuFilter, { reset: true }),
                },
                {
                    id: 'import',
                    group: 'Arsip & Laporan',
                    label: 'Impor Data Excel (.xlsx)',
                    hint: 'Template-04, Multi-Sheet, atau per kategori',
                    keywords: 'import impor unggah upload excel xlsx template',
                    icon: Upload,
                    run: () => go(routes.import),
                },
                {
                    id: 'export',
                    group: 'Arsip & Laporan',
                    label: 'Ekspor Laporan Excel & PDF',
                    hint: 'Unduh rekap & cetak A4 Landscape',
                    keywords: 'export excel pdf cetak laporan unduh',
                    icon: Download,
                    run: () => go(routes.export),
                },
            );

            if (user?.can_manage_village) {
                list.push(
                    {
                        id: 'dusun',
                        group: 'Admin Desa',
                        label: 'Kelola Wilayah Dusun / Posyandu',
                        hint: 'Krajan, Cendil, Sukun, Kendal',
                        keywords: 'dusun posyandu wilayah',
                        icon: MapPin,
                        run: () => go(routes.dusun),
                    },
                    {
                        id: 'kolom',
                        group: 'Admin Desa',
                        label: 'Kolom Dinamis',
                        hint: 'Tambah field khusus per kategori',
                        keywords: 'kolom custom dinamis field',
                        icon: Columns3,
                        run: () => go(routes.kolom),
                    },
                    {
                        id: 'pengaturan',
                        group: 'Admin Desa',
                        label: 'Pengaturan & Manajemen Akun',
                        hint: 'Profil, ganti sandi, akun petugas',
                        keywords: 'pengaturan akun user password profil',
                        icon: Settings,
                        run: () => go(routes.pengaturan),
                    },
                );
            }
        }

        list.push(
            {
                id: 'portal',
                group: 'Utilitas',
                label: 'Buka Portal Publik Warga',
                hint: 'Halaman cek NIK mandiri',
                keywords: 'portal publik cek nik warga',
                icon: ExternalLink,
                run: () => go('/'),
            },
            {
                id: 'theme',
                group: 'Utilitas',
                label: theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap',
                hint: 'Ubah tampilan antarmuka',
                keywords: 'tema theme dark light gelap terang',
                icon: theme === 'dark' ? Sun : Moon,
                run: () => {
                    onToggleTheme();
                    onClose();
                },
            },
        );

        return list;
    }, [user, counts, theme, isMonitorOnlyDev, routes]);

    const items = useMemo<PaletteItem[]>(() => {
        const q = query.trim().toLowerCase();
        const result: PaletteItem[] = [];

        if (!isMonitorOnlyDev && motherHits.length > 0) {
            for (const m of motherHits) {
                result.push({
                    id: `ibu-${m.id}`,
                    group: 'Master Data Ibu (Cocok)',
                    label: m.nama,
                    hint: formatNikGroups(m.nik),
                    icon: UserCheck,
                    run: () => goFiltered(routes.masterIbuFilter, { search: m.nik }),
                });
            }
        }

        const matchedBase = !q
            ? baseItems
            : baseItems.filter((item) => {
                  const hay = `${item.label} ${item.hint || ''} ${item.keywords || ''} ${item.group}`.toLowerCase();
                  return hay.includes(q);
              });

        result.push(...matchedBase);

        if (!isMonitorOnlyDev && q.length >= 2) {
            const term = query.trim();
            result.push(
                {
                    id: 'search-bumil',
                    group: `Cari "${term}" di Penerima`,
                    label: `Cari di Ibu Hamil`,
                    hint: 'Buka daftar tersaring',
                    icon: ArrowRight,
                    run: () => goFiltered(penerimaFilterPath(routes, 'bumil'), { search: term }),
                },
                {
                    id: 'search-busui',
                    group: `Cari "${term}" di Penerima`,
                    label: `Cari di Ibu Menyusui`,
                    hint: 'Buka daftar tersaring',
                    icon: ArrowRight,
                    run: () => goFiltered(penerimaFilterPath(routes, 'busui'), { search: term }),
                },
                {
                    id: 'search-batita',
                    group: `Cari "${term}" di Penerima`,
                    label: `Cari di Batita`,
                    hint: 'Buka daftar tersaring',
                    icon: ArrowRight,
                    run: () => goFiltered(penerimaFilterPath(routes, 'batita'), { search: term }),
                },
                {
                    id: 'search-balita',
                    group: `Cari "${term}" di Penerima`,
                    label: `Cari di Balita`,
                    hint: 'Buka daftar tersaring',
                    icon: ArrowRight,
                    run: () => goFiltered(penerimaFilterPath(routes, 'balita'), { search: term }),
                },
            );
        }

        return result;
    }, [baseItems, motherHits, query, isMonitorOnlyDev, routes]);

    useEffect(() => {
        setActiveIdx(0);
    }, [query, motherHits.length]);

    useEffect(() => {
        if (!open) return;
        activeItemRef.current?.scrollIntoView({ block: 'nearest' });
    }, [open, activeIdx]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((idx) => (items.length > 0 ? (idx + 1) % items.length : 0));
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((idx) => (items.length > 0 ? (idx - 1 + items.length) % items.length : 0));
            } else if (e.key === 'Enter' && items[activeIdx]) {
                e.preventDefault();
                items[activeIdx].run();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, items, activeIdx, onClose]);

    // Group items preserving order
    const grouped: Array<{ group: string; entries: Array<{ item: PaletteItem; flatIdx: number }> }> = [];
    if (open) {
        items.forEach((item, flatIdx) => {
            const last = grouped[grouped.length - 1];
            if (last && last.group === item.group) {
                last.entries.push({ item, flatIdx });
            } else {
                grouped.push({ group: item.group, entries: [{ item, flatIdx }] });
            }
        });
    }

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 backdrop-blur-[2px] px-3 sm:px-4 pt-3 sm:pt-[10vh]"
                    onClick={onClose}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Navigasi & Pencarian Cepat"
                >
                    <motion.div
                        initial={{ opacity: 0, y: -10, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.98 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] shadow-2xl overflow-hidden max-h-[82dvh] flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E4DFD3] dark:border-[#2C332F] shrink-0">
                            <Search size={17} className="text-[#646B66] dark:text-[#98A29D] shrink-0" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Cari halaman, nama/NIK ibu..."
                                className="flex-1 bg-transparent text-base sm:text-sm text-[#1D211F] dark:text-[#F1EFEA] placeholder:text-[#8A918C] outline-none"
                            />
                            {searchingMothers && (
                                <span className="text-[11px] text-[#646B66] dark:text-[#98A29D]">Mencari...</span>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                className="p-1 rounded-lg text-[#646B66] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                aria-label="Tutup"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-3">
                            {grouped.length === 0 ? (
                                <div className="py-10 text-center text-xs text-[#646B66] dark:text-[#98A29D]">
                                    Tidak ditemukan hasil untuk &ldquo;{query}&rdquo;.
                                </div>
                            ) : (
                                grouped.map((sec) => (
                                    <div key={sec.group}>
                                        <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#7A827D] dark:text-[#85908A]">
                                            {sec.group}
                                        </div>
                                        <div className="space-y-0.5">
                                            {sec.entries.map(({ item, flatIdx }) => {
                                                const Icon = item.icon;
                                                const isActive = flatIdx === activeIdx;
                                                return (
                                                    <button
                                                        key={item.id}
                                                        ref={isActive ? activeItemRef : null}
                                                        type="button"
                                                        onMouseEnter={() => setActiveIdx(flatIdx)}
                                                        onClick={item.run}
                                                        className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                                                            isActive
                                                                ? 'bg-[#1B4332] text-white dark:bg-emerald-500/20 dark:text-emerald-200'
                                                                : 'text-[#1D211F] dark:text-[#E5E3DD] hover:bg-[#F2EFE7] dark:hover:bg-white/5'
                                                        }`}
                                                    >
                                                        <span className="flex items-center gap-2.5 min-w-0">
                                                            <Icon
                                                                size={16}
                                                                className={
                                                                    isActive
                                                                        ? 'text-white/90 dark:text-emerald-300 shrink-0'
                                                                        : 'text-[#646B66] dark:text-[#98A29D] shrink-0'
                                                                }
                                                            />
                                                            <span className="font-medium truncate">{item.label}</span>
                                                        </span>
                                                        {item.hint && (
                                                            <span
                                                                className={`text-[11px] font-mono shrink-0 ${
                                                                    isActive
                                                                        ? 'text-white/80 dark:text-emerald-300/90'
                                                                        : 'text-[#7A827D] dark:text-[#85908A]'
                                                                }`}
                                                            >
                                                                {item.hint}
                                                            </span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <div className="px-4 py-2 border-t border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] flex items-center justify-between text-[11px] text-[#646B66] dark:text-[#85908A]">
                            <div className="flex items-center gap-3">
                                <span>
                                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#222725] border border-[#D6D0C4] dark:border-[#343D38] font-sans text-[10px]">
                                        ↑↓
                                    </kbd>{' '}
                                    pilih
                                </span>
                                <span>
                                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#222725] border border-[#D6D0C4] dark:border-[#343D38] font-sans text-[10px]">
                                        Enter
                                    </kbd>{' '}
                                    buka
                                </span>
                                <span>
                                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#222725] border border-[#D6D0C4] dark:border-[#343D38] font-sans text-[10px]">
                                        Esc
                                    </kbd>{' '}
                                    tutup
                                </span>
                            </div>
                            <span className="hidden sm:inline">Posyandu Desa Alastengah</span>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
