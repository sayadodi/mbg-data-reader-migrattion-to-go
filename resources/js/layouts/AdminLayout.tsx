import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    Baby,
    ChevronLeft,
    ChevronRight,
    Columns3,
    Download,
    ExternalLink,
    HeartHandshake,
    HeartPulse,
    LayoutDashboard,
    LogOut,
    MapPin,
    Menu,
    Moon,
    Search,
    Settings,
    ShieldAlert,
    Smile,
    Sun,
    Upload,
    Users,
    Wifi,
    WifiOff,
    X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';

import CommandPalette from '../components/CommandPalette';
import ToastStack from '../components/ToastStack';
import { penerimaFilterPath, penerimaPath, visitFiltered } from '../lib/routes';
import type { SharedPageProps } from '../types/mbg';

interface AdminLayoutProps {
    title: string;
    subtitle?: string;
    activePath: string;
    children: ReactNode;
}

const THEME_KEY = 'mbg_theme_mode';
const SIDEBAR_KEY = 'mbg_sidebar_collapsed';

const timelineItems = [
    {
        step: 1,
        kode: 'bumil' as const,
        label: 'Ibu Hamil',
        href: '/penerima/bumil',
        icon: HeartPulse,
        badgeCls: 'bg-[#FCECEF] text-[#B32846] dark:bg-rose-500/15 dark:text-rose-300',
    },
    {
        step: 2,
        kode: 'busui' as const,
        label: 'Ibu Menyusui',
        href: '/penerima/busui',
        icon: HeartHandshake,
        badgeCls: 'bg-[#F4ECF9] text-[#6B378C] dark:bg-purple-500/15 dark:text-purple-300',
    },
    {
        step: 3,
        kode: 'batita' as const,
        label: 'Batita',
        href: '/penerima/batita',
        icon: Baby,
        badgeCls: 'bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300',
    },
    {
        step: 4,
        kode: 'balita' as const,
        label: 'Balita',
        href: '/penerima/balita',
        icon: Smile,
        badgeCls: 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300',
    },
];

export default function AdminLayout({ title, subtitle, activePath, children }: AdminLayoutProps) {
    const { props } = usePage<SharedPageProps>();
    const routes = props.routes;
    const user = props.auth?.user;
    const flash = props.flash || {};
    const counts = props.sidebarCounts;

    const [theme, setTheme] = useState<'light' | 'dark'>(() => {
        if (typeof window === 'undefined') return 'light';
        return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    });
    const [collapsed, setCollapsed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        return localStorage.getItem(SIDEBAR_KEY) === '1';
    });
    const [mobileOpen, setMobileOpen] = useState(false);
    const [cycleSheetOpen, setCycleSheetOpen] = useState(false);
    const [paletteOpen, setPaletteOpen] = useState(false);

    // NetworkGuard state
    const [isOnline, setIsOnline] = useState<boolean>(() =>
        typeof navigator === 'undefined' ? true : navigator.onLine,
    );
    const [showBackOnline, setShowBackOnline] = useState(false);
    const [offlineSubmitBlocked, setOfflineSubmitBlocked] = useState(false);

    const toggleTheme = () => {
        const next = theme === 'dark' ? 'light' : 'dark';
        setTheme(next);
        try {
            localStorage.setItem(THEME_KEY, next);
        } catch {
            // ignore storage errors
        }
    };

    const toggleSidebar = () => {
        const next = !collapsed;
        setCollapsed(next);
        try {
            localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
        } catch {
            // ignore
        }
    };

    // Ctrl+K / Cmd+K Command Palette shortcut
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setPaletteOpen((prev) => !prev);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    // Automatic session keep-alive every 25 minutes (PRD F-03)
    useEffect(() => {
        if (!routes.keepAlive) return;
        const keepAliveUrl = routes.keepAlive;
        const interval = window.setInterval(
            () => {
                if (navigator.onLine) {
                    void fetch(keepAliveUrl, { credentials: 'same-origin' }).catch(() => {});
                }
            },
            25 * 60 * 1000,
        );
        return () => window.clearInterval(interval);
    }, [routes.keepAlive]);

    // NetworkGuard listeners (PRD 3.3 #4)
    useEffect(() => {
        let backOnlineTimer: number | null = null;
        const onOffline = () => {
            if (backOnlineTimer !== null) {
                window.clearTimeout(backOnlineTimer);
                backOnlineTimer = null;
            }
            setIsOnline(false);
            setShowBackOnline(false);
        };
        const onOnline = () => {
            setIsOnline(true);
            setOfflineSubmitBlocked(false);
            setShowBackOnline(true);
            if (backOnlineTimer !== null) {
                window.clearTimeout(backOnlineTimer);
            }
            backOnlineTimer = window.setTimeout(() => {
                setShowBackOnline(false);
                backOnlineTimer = null;
            }, 3500);
        };
        const onSubmitCapture = (e: Event) => {
            if (!navigator.onLine) {
                e.preventDefault();
                e.stopPropagation();
                setOfflineSubmitBlocked(true);
            }
        };

        window.addEventListener('offline', onOffline);
        window.addEventListener('online', onOnline);
        document.addEventListener('submit', onSubmitCapture, true);
        return () => {
            if (backOnlineTimer !== null) {
                window.clearTimeout(backOnlineTimer);
            }
            window.removeEventListener('offline', onOffline);
            window.removeEventListener('online', onOnline);
            document.removeEventListener('submit', onSubmitCapture, true);
        };
    }, []);

    const isMonitorOnlyDev = user?.role === 'developer' && !user?.dev_full_access;
    const isFullAccessDev = user?.role === 'developer' && user?.dev_full_access;
    const isPenerimaActive = activePath.startsWith('/penerima/');

    const handleLogout = () => {
        if (routes.logout) {
            router.post(routes.logout);
        }
    };

    const handleDisableFullAccess = () => {
        if (routes.devToggleAccess) {
            router.post(routes.devToggleAccess);
        }
    };

    const navItemCls = (active: boolean) =>
        `flex items-center gap-3 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors ${
            active
                ? 'bg-[#1B4332]/10 text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 font-semibold'
                : 'text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/5 hover:text-[#1D211F] dark:hover:text-white'
        }`;

    const renderNavContent = (isMobile = false) => {
        const compact = collapsed && !isMobile;
        return (
            <div className="flex flex-col h-full">
                {/* Brand */}
                <div className="h-[68px] px-4 flex items-center justify-between border-b border-[#E4DFD3] dark:border-[#2C332F] shrink-0">
                    <Link
                        href={isMonitorOnlyDev ? (routes.devMonitor ?? '/') : (routes.dashboard ?? '/')}
                        prefetch="hover"
                        cacheFor="20s"
                        className="flex items-center gap-3 min-w-0"
                        onClick={() => setMobileOpen(false)}
                    >
                        <img src="/assets/brand/logo-mark.svg" alt="MBG Logo" className="w-9 h-9 rounded-lg shrink-0" />
                        {!compact && (
                            <div className="min-w-0">
                                <div className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA] truncate">
                                    MBG DataReader
                                </div>
                                <div className="text-[11px] font-semibold text-[#1B4332] dark:text-emerald-400 truncate">
                                    Posyandu Alastengah
                                </div>
                            </div>
                        )}
                    </Link>
                    {!isMobile ? (
                        <button
                            type="button"
                            onClick={toggleSidebar}
                            className="p-1.5 rounded-lg border border-[#E4DFD3] dark:border-[#2C332F] text-[#646B66] hover:text-[#1B4332] dark:text-[#98A29D] dark:hover:text-emerald-300 transition-colors cursor-pointer"
                            title={compact ? 'Perluas sidebar' : 'Ciutkan sidebar'}
                        >
                            {compact ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setMobileOpen(false)}
                            className="p-1.5 rounded-lg text-[#646B66] hover:text-[#1D211F] dark:text-[#98A29D]"
                            aria-label="Tutup menu"
                        >
                            <X size={20} />
                        </button>
                    )}
                </div>

                {/* Menu Links */}
                <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
                    {user?.role === 'developer' && (
                        <div>
                            {!compact && (
                                <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                    Developer
                                </div>
                            )}
                            <Link
                                href={routes.devMonitor ?? '/'}
                                prefetch="hover"
                                cacheFor="15s"
                                title={compact ? 'Panel Pantau' : undefined}
                                aria-label="Panel Pantau"
                                className={navItemCls(activePath === '/dev/monitor')}
                                onClick={() => setMobileOpen(false)}
                            >
                                <Activity size={17} className="shrink-0" />
                                {!compact && <span className="truncate">Panel Pantau</span>}
                            </Link>
                        </div>
                    )}

                    {!isMonitorOnlyDev && (
                        <>
                            <div className="space-y-1">
                                <Link
                                    href={routes.dashboard ?? '/'}
                                    prefetch="hover"
                                    cacheFor="20s"
                                    title={compact ? 'Dashboard' : undefined}
                                    aria-label="Dashboard"
                                    className={navItemCls(activePath === '/dashboard')}
                                    onClick={() => setMobileOpen(false)}
                                >
                                    <LayoutDashboard size={17} className="shrink-0" />
                                    {!compact && <span className="truncate">Dashboard</span>}
                                </Link>
                            </div>

                            {/* Vertical Timeline Stepper (PRD 3.3 #1) */}
                            <div>
                                {!compact && (
                                    <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-[#7A827D] dark:text-[#7F8B85]">
                                        Siklus Penerima MBG
                                    </div>
                                )}
                                <div className={compact ? 'space-y-1' : 'mbg-timeline-nav space-y-1'}>
                                    {timelineItems.map((item) => {
                                        const active = activePath === item.href;
                                        const countVal = counts ? counts[item.kode] : null;
                                        const targetUrl = penerimaPath(routes, item.kode);
                                        const filterUrl = penerimaFilterPath(routes, item.kode);
                                        return (
                                            <Link
                                                key={item.kode}
                                                href={targetUrl}
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    setMobileOpen(false);
                                                    visitFiltered(filterUrl, { reset: true });
                                                }}
                                                className={`${
                                                    compact
                                                        ? 'flex items-center justify-center py-2.5 rounded-xl'
                                                        : 'mbg-timeline-item py-2 pr-3 rounded-xl'
                                                } text-[13.5px] transition-colors ${
                                                    active
                                                        ? 'is-active bg-[#1B4332]/10 text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 font-semibold'
                                                        : 'text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/5'
                                                }`}
                                                title={item.label}
                                            >
                                                {compact ? (
                                                    <span
                                                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                                                            active
                                                                ? 'bg-[#1B4332] text-white dark:bg-emerald-400 dark:text-[#0E1914]'
                                                                : 'bg-[#ECE8DE] dark:bg-[#262D29] text-[#4B534E] dark:text-[#B4BDB8]'
                                                        }`}
                                                    >
                                                        {item.step}
                                                    </span>
                                                ) : (
                                                    <>
                                                        <span className="mbg-timeline-dot">{item.step}</span>
                                                        <span className="truncate">{item.label}</span>
                                                        {countVal !== null && (
                                                            <span
                                                                className={`ml-auto px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums ${
                                                                    active
                                                                        ? 'bg-[#1B4332] text-white dark:bg-emerald-400 dark:text-[#0E1914]'
                                                                        : 'bg-[#F2EFE7] dark:bg-[#262D29] text-[#4B534E] dark:text-[#B4BDB8]'
                                                                }`}
                                                            >
                                                                {countVal}
                                                            </span>
                                                        )}
                                                    </>
                                                )}
                                            </Link>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Master & Export */}
                            <div className="space-y-1">
                                {!compact && (
                                    <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-[#7A827D] dark:text-[#7F8B85]">
                                        Arsip &amp; Laporan
                                    </div>
                                )}
                                <Link
                                    href={routes.masterIbu ?? '/'}
                                    title={compact ? 'Master Data Ibu' : undefined}
                                    aria-label="Master Data Ibu"
                                    className={navItemCls(activePath === '/master-ibu')}
                                    onClick={(e) => {
                                        e.preventDefault();
                                        setMobileOpen(false);
                                        if (routes.masterIbuFilter) {
                                            visitFiltered(routes.masterIbuFilter, { reset: true });
                                        }
                                    }}
                                >
                                    <Users size={17} className="shrink-0" />
                                    {!compact && (
                                        <>
                                            <span className="truncate">Master Data Ibu</span>
                                            {counts && (
                                                <span className="ml-auto px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#F2EFE7] dark:bg-[#262D29] text-[#4B534E] dark:text-[#B4BDB8] tabular-nums">
                                                    {counts.master_ibu}
                                                </span>
                                            )}
                                        </>
                                    )}
                                </Link>
                                <Link
                                    href={routes.import ?? '/'}
                                    prefetch="hover"
                                    cacheFor="20s"
                                    title={compact ? 'Impor Data Excel' : undefined}
                                    aria-label="Impor Data Excel"
                                    className={navItemCls(activePath === '/import')}
                                    onClick={() => setMobileOpen(false)}
                                >
                                    <Upload size={17} className="shrink-0" />
                                    {!compact && <span className="truncate">Impor Data Excel</span>}
                                </Link>
                                <Link
                                    href={routes.export ?? '/'}
                                    prefetch="hover"
                                    cacheFor="20s"
                                    title={compact ? 'Ekspor Excel & PDF' : undefined}
                                    aria-label="Ekspor Excel & PDF"
                                    className={navItemCls(activePath === '/export')}
                                    onClick={() => setMobileOpen(false)}
                                >
                                    <Download size={17} className="shrink-0" />
                                    {!compact && <span className="truncate">Ekspor Excel &amp; PDF</span>}
                                </Link>
                            </div>

                            {/* Super Admin Desa Menu */}
                            {user?.can_manage_village && (
                                <div className="space-y-1">
                                    {!compact && (
                                        <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-[#7A827D] dark:text-[#7F8B85]">
                                            Admin Desa
                                        </div>
                                    )}
                                    <Link
                                        href={routes.dusun ?? '/'}
                                        prefetch="hover"
                                        cacheFor="20s"
                                        title={compact ? 'Wilayah Dusun' : undefined}
                                        aria-label="Wilayah Dusun"
                                        className={navItemCls(activePath === '/dusun')}
                                        onClick={() => setMobileOpen(false)}
                                    >
                                        <MapPin size={17} className="shrink-0" />
                                        {!compact && <span className="truncate">Wilayah Dusun</span>}
                                    </Link>
                                    <Link
                                        href={routes.kolom ?? '/'}
                                        prefetch="hover"
                                        cacheFor="20s"
                                        title={compact ? 'Kolom Dinamis' : undefined}
                                        aria-label="Kolom Dinamis"
                                        className={navItemCls(activePath === '/kolom')}
                                        onClick={() => setMobileOpen(false)}
                                    >
                                        <Columns3 size={17} className="shrink-0" />
                                        {!compact && <span className="truncate">Kolom Dinamis</span>}
                                    </Link>
                                    <Link
                                        href={routes.pengaturan ?? '/'}
                                        prefetch="hover"
                                        cacheFor="20s"
                                        title={compact ? 'Pengaturan & Akun' : undefined}
                                        aria-label="Pengaturan & Akun"
                                        className={navItemCls(activePath === '/pengaturan')}
                                        onClick={() => setMobileOpen(false)}
                                    >
                                        <Settings size={17} className="shrink-0" />
                                        {!compact && <span className="truncate">Pengaturan &amp; Akun</span>}
                                    </Link>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Footer Links */}
                <div className="p-3 border-t border-[#E4DFD3] dark:border-[#2C332F] space-y-1 shrink-0">
                    <Link
                        href="/"
                        title={compact ? 'Lihat Portal Publik' : undefined}
                        aria-label="Lihat Portal Publik"
                        className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-[#646B66] dark:text-[#98A29D] hover:bg-[#F2EFE7] dark:hover:bg-white/5 transition-colors"
                    >
                        <ExternalLink size={15} className="shrink-0" />
                        {!compact && <span>Lihat Portal Publik</span>}
                    </Link>
                    <button
                        type="button"
                        onClick={handleLogout}
                        title={compact ? 'Keluar' : undefined}
                        aria-label="Keluar"
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-[#A63A32] dark:text-rose-400 hover:bg-[#FBECEB] dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                        <LogOut size={15} className="shrink-0" />
                        {!compact && <span>Keluar</span>}
                    </button>
                </div>
            </div>
        );
    };

    return (
        <MotionConfig reducedMotion="user">
            <div className="mbg-admin-shell flex" data-bs-theme={theme}>
                {/* Desktop Sidebar */}
                <aside
                    className={`hidden lg:flex flex-col shrink-0 bg-white dark:bg-[#1A1E1C] border-r border-[#E4DFD3] dark:border-[#2C332F] transition-all duration-200 sticky top-0 h-screen ${
                        collapsed ? 'w-[76px]' : 'w-[252px]'
                    }`}
                >
                    {renderNavContent(false)}
                </aside>

                {/* Mobile Drawer */}
                <AnimatePresence>
                    {mobileOpen && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.16 }}
                            className="fixed inset-0 z-50 lg:hidden flex"
                        >
                            <div
                                className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
                                onClick={() => setMobileOpen(false)}
                            />
                            <motion.aside
                                initial={{ x: '-100%' }}
                                animate={{ x: 0 }}
                                exit={{ x: '-100%' }}
                                transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                                className="relative z-10 w-[268px] max-w-[85vw] bg-white dark:bg-[#1A1E1C] h-full shadow-2xl border-r border-[#E4DFD3] dark:border-[#2C332F]"
                            >
                                {renderNavContent(true)}
                            </motion.aside>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Main Content Column */}
                <div className="flex-1 min-w-0 flex flex-col">
                    {/* Persistent Developer Full-Access Banner (PRD 1.2) */}
                    {isFullAccessDev && (
                        <div className="bg-amber-400 text-[#1D211F] px-4 py-2 text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2 z-40">
                            <div className="flex items-center gap-2">
                                <ShieldAlert size={16} />
                                <span>
                                    Mode Akses Penuh Developer AKTIF — Anda sedang melihat data operasional Posyandu.
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Link
                                    href={routes.devMonitor ?? '/'}
                                    className="px-2.5 py-1 rounded-lg bg-[#1D211F]/10 hover:bg-[#1D211F]/20 text-xs font-bold"
                                >
                                    Panel Pantau
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleDisableFullAccess}
                                    className="px-2.5 py-1 rounded-lg bg-[#1D211F] text-amber-300 hover:bg-[#2A302D] text-xs font-bold cursor-pointer"
                                >
                                    Tutup Akses Penuh
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Maintenance active indicator for Developer */}
                    {props.maintenance?.enabled && user?.role === 'developer' && (
                        <div className="bg-rose-700 text-white px-4 py-1.5 text-xs font-semibold flex items-center justify-center gap-2">
                            <AlertTriangle size={14} />
                            <span>Mode Pemeliharaan HTTP 503 sedang AKTIF bagi publik &amp; kader.</span>
                        </div>
                    )}

                    {/* Sticky Header (compact 60px on phone, 68px on desktop) */}
                    <header className="sticky top-0 z-30 h-[60px] lg:h-[68px] bg-white/95 dark:bg-[#1A1E1C]/95 backdrop-blur-xs border-b border-[#E4DFD3] dark:border-[#2C332F] px-3.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2.5 sm:gap-4">
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                            <button
                                type="button"
                                onClick={() => setMobileOpen(true)}
                                className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-[#4B534E] dark:text-[#B4BDB8] shrink-0 cursor-pointer"
                                aria-label="Buka menu sidebar"
                            >
                                <Menu size={18} />
                            </button>
                            <div className="min-w-0">
                                <h1 className="text-[15px] sm:text-[17px] font-bold tracking-tight text-[#1D211F] dark:text-[#F1EFEA] truncate leading-tight">
                                    {title}
                                </h1>
                                {subtitle && (
                                    <p className="hidden sm:block text-xs text-[#646B66] dark:text-[#98A29D] truncate mt-0.5">
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                            {/* Command Palette Trigger */}
                            <button
                                type="button"
                                onClick={() => setPaletteOpen(true)}
                                className="w-9 h-9 md:w-auto md:h-auto inline-flex items-center justify-center gap-2 md:px-3 md:py-1.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-xs text-[#646B66] dark:text-[#98A29D] hover:border-[#1B4332]/40 dark:hover:border-emerald-500/40 hover:text-[#1D211F] dark:hover:text-white transition-colors cursor-pointer"
                                title="Cari cepat atau lompat halaman (Ctrl+K)"
                                aria-label="Cari cepat"
                            >
                                <Search size={15} />
                                <span className="hidden md:inline">Cari cepat...</span>
                                <kbd className="hidden md:inline px-1.5 py-0.5 text-[10px] font-semibold rounded bg-white dark:bg-[#1A1E1C] border border-[#DFD9CC] dark:border-[#2C332F]">
                                    Ctrl K
                                </kbd>
                            </button>

                            <button
                                type="button"
                                onClick={toggleTheme}
                                className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-[#4B534E] dark:text-[#B4BDB8] hover:text-[#1B4332] dark:hover:text-emerald-300 transition-colors cursor-pointer"
                                title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
                                aria-label="Ubah tema"
                            >
                                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                            </button>

                            {user && (
                                <div className="hidden sm:flex items-center gap-2.5 pl-2.5 border-l border-[#E4DFD3] dark:border-[#2C332F]">
                                    <div className="w-8 h-8 rounded-full bg-[#1B4332]/12 text-[#1B4332] dark:bg-emerald-500/20 dark:text-emerald-300 font-bold text-xs flex items-center justify-center">
                                        {user.name.slice(0, 2).toUpperCase()}
                                    </div>
                                    <div className="text-right leading-tight">
                                        <div className="text-xs font-bold text-[#1D211F] dark:text-[#F1EFEA] max-w-[140px] truncate">
                                            {user.name}
                                        </div>
                                        <div className="text-[11px] text-[#646B66] dark:text-[#98A29D]">
                                            {user.role === 'super_admin'
                                                ? 'Super Admin'
                                                : user.role === 'developer'
                                                  ? 'Developer'
                                                  : user.dusun_nama || 'Petugas Dusun'}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </header>

                    {/* Page Body (extra bottom space on mobile for Bottom Tab Bar) */}
                    <main className="flex-1 px-3.5 py-4 sm:p-5 lg:p-6 pb-24 lg:pb-6 max-w-[1440px] w-full mx-auto">
                        {children}
                    </main>
                </div>

                {/* Mobile Bottom Navigation Bar (< lg) */}
                <nav
                    aria-label="Navigasi Cepat Mobile"
                    className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#1A1E1C]/95 backdrop-blur-xs border-t border-[#E4DFD3] dark:border-[#2C332F] mbg-safe-bottom"
                >
                    {isMonitorOnlyDev ? (
                        <div className="grid grid-cols-2 px-2 pt-1.5">
                            <Link
                                href={routes.devMonitor ?? '/'}
                                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold ${
                                    activePath === '/dev/monitor'
                                        ? 'text-[#1B4332] dark:text-emerald-300'
                                        : 'text-[#646B66] dark:text-[#98A29D]'
                                }`}
                            >
                                <Activity size={19} />
                                <span>Pantau</span>
                            </Link>
                            <button
                                type="button"
                                onClick={() => setMobileOpen(true)}
                                className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-semibold text-[#646B66] dark:text-[#98A29D] cursor-pointer"
                            >
                                <Menu size={19} />
                                <span>Menu</span>
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-5 px-1 pt-1.5">
                            <Link
                                href={routes.dashboard ?? '/'}
                                prefetch="hover"
                                cacheFor="20s"
                                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold ${
                                    activePath === '/dashboard'
                                        ? 'text-[#1B4332] dark:text-emerald-300'
                                        : 'text-[#646B66] dark:text-[#98A29D]'
                                }`}
                            >
                                {activePath === '/dashboard' && (
                                    <motion.span
                                        layoutId="admin-mobile-tab-dot"
                                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                        className="absolute top-0 w-6 h-0.5 rounded-full bg-[#1B4332] dark:bg-emerald-400"
                                    />
                                )}
                                <LayoutDashboard size={19} />
                                <span>Beranda</span>
                            </Link>

                            <button
                                type="button"
                                onClick={() => setCycleSheetOpen(true)}
                                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold cursor-pointer ${
                                    isPenerimaActive || cycleSheetOpen
                                        ? 'text-[#1B4332] dark:text-emerald-300'
                                        : 'text-[#646B66] dark:text-[#98A29D]'
                                }`}
                            >
                                {(isPenerimaActive || cycleSheetOpen) && (
                                    <motion.span
                                        layoutId="admin-mobile-tab-dot"
                                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                        className="absolute top-0 w-6 h-0.5 rounded-full bg-[#1B4332] dark:bg-emerald-400"
                                    />
                                )}
                                <HeartPulse size={19} />
                                <span>Penerima</span>
                            </button>

                            <Link
                                href={routes.import ?? '/'}
                                prefetch="hover"
                                cacheFor="20s"
                                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold ${
                                    activePath === '/import'
                                        ? 'text-[#1B4332] dark:text-emerald-300'
                                        : 'text-[#646B66] dark:text-[#98A29D]'
                                }`}
                            >
                                {activePath === '/import' && (
                                    <motion.span
                                        layoutId="admin-mobile-tab-dot"
                                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                        className="absolute top-0 w-6 h-0.5 rounded-full bg-[#1B4332] dark:bg-emerald-400"
                                    />
                                )}
                                <Upload size={19} />
                                <span>Impor</span>
                            </Link>

                            <Link
                                href={routes.export ?? '/'}
                                prefetch="hover"
                                cacheFor="20s"
                                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold ${
                                    activePath === '/export'
                                        ? 'text-[#1B4332] dark:text-emerald-300'
                                        : 'text-[#646B66] dark:text-[#98A29D]'
                                }`}
                            >
                                {activePath === '/export' && (
                                    <motion.span
                                        layoutId="admin-mobile-tab-dot"
                                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                        className="absolute top-0 w-6 h-0.5 rounded-full bg-[#1B4332] dark:bg-emerald-400"
                                    />
                                )}
                                <Download size={19} />
                                <span>Ekspor</span>
                            </Link>

                            <button
                                type="button"
                                onClick={() => setMobileOpen(true)}
                                className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold text-[#646B66] dark:text-[#98A29D] cursor-pointer"
                            >
                                <Menu size={19} />
                                <span>Lainnya</span>
                            </button>
                        </div>
                    )}
                </nav>

                {/* Mobile 4-Siklus Quick Switcher Bottom Sheet */}
                <AnimatePresence>
                    {cycleSheetOpen && !isMonitorOnlyDev && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.16 }}
                            className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-[2px]"
                            onClick={() => setCycleSheetOpen(false)}
                        >
                            <motion.div
                                initial={{ y: '100%' }}
                                animate={{ y: 0 }}
                                exit={{ y: '100%' }}
                                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                                className="w-full rounded-t-3xl bg-white dark:bg-[#1A1E1C] border-t border-[#E4DFD3] dark:border-[#2C332F] p-5 mbg-safe-bottom space-y-4 shadow-2xl"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="w-10 h-1 rounded-full bg-[#D6D0C4] dark:bg-[#343D38] mx-auto" />
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h2 className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                            Pilih Siklus Penerima MBG
                                        </h2>
                                        <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                            Ketuk kategori untuk langsung membuka daftar penerima
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setCycleSheetOpen(false)}
                                        className="p-1.5 rounded-lg text-[#646B66]"
                                        aria-label="Tutup"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5 pb-2">
                                    {timelineItems.map((item) => {
                                        const Icon = item.icon;
                                        const active = activePath === item.href;
                                        const countVal = counts ? counts[item.kode] : null;
                                        const targetUrl = penerimaPath(routes, item.kode);
                                        const filterUrl = penerimaFilterPath(routes, item.kode);
                                        return (
                                            <Link
                                                key={item.kode}
                                                href={targetUrl}
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    setCycleSheetOpen(false);
                                                    visitFiltered(filterUrl, { reset: true });
                                                }}
                                                className={`p-3.5 rounded-2xl border flex flex-col gap-2 transition-colors ${
                                                    active
                                                        ? 'border-[#1B4332] bg-[#E8F3EC]/60 dark:border-emerald-400 dark:bg-emerald-500/15'
                                                        : 'border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615]'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between">
                                                    <span
                                                        className={`w-9 h-9 rounded-xl flex items-center justify-center ${item.badgeCls}`}
                                                    >
                                                        <Icon size={18} />
                                                    </span>
                                                    {countVal !== null && (
                                                        <span className="text-base font-bold text-[#1D211F] dark:text-white tabular-nums">
                                                            {countVal}
                                                        </span>
                                                    )}
                                                </div>
                                                <div>
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A827D]">
                                                        Tahap {item.step}
                                                    </div>
                                                    <div className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                                        {item.label}
                                                    </div>
                                                </div>
                                            </Link>
                                        );
                                    })}
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Bottom-Right Toast Notification Stack (non-layout-shifting) */}
                <ToastStack flash={flash} />

                {/* Command Palette (Ctrl+K) */}
                <CommandPalette
                    open={paletteOpen}
                    onClose={() => setPaletteOpen(false)}
                    user={user || null}
                    counts={counts}
                    theme={theme}
                    onToggleTheme={toggleTheme}
                />

                {/* NetworkGuard Floating Pill Toast */}
                <AnimatePresence>
                    {!isOnline && (
                        <motion.div
                            key="offline-pill"
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 12 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] sm:w-auto max-w-md px-4 py-2.5 rounded-2xl sm:rounded-full bg-[#FDF3E3] border border-amber-400 text-[#7A4F12] shadow-lg flex items-center gap-2 text-xs font-bold"
                        >
                            <WifiOff size={15} className="shrink-0" />
                            <span>
                                Koneksi internet terputus — isian form Anda aman, tunggu sinyal kembali sebelum
                                menyimpan.
                            </span>
                        </motion.div>
                    )}
                    {isOnline && showBackOnline && (
                        <motion.div
                            key="online-pill"
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 12 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[#1B4332] text-white shadow-lg flex items-center gap-2 text-xs font-bold whitespace-nowrap"
                        >
                            <Wifi size={15} />
                            <span>Koneksi internet tersambung kembali.</span>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* NetworkGuard Offline Submit Blocker Modal */}
                <AnimatePresence>
                    {offlineSubmitBlocked && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.16 }}
                            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
                        >
                            <motion.div
                                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                className="max-w-md w-full rounded-2xl bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] p-6 shadow-2xl"
                            >
                                <div className="w-11 h-11 rounded-xl bg-[#FDF3E3] text-[#9C661F] dark:bg-amber-500/15 dark:text-amber-300 flex items-center justify-center mb-4">
                                    <WifiOff size={22} />
                                </div>
                                <h3 className="text-base font-bold text-[#1D211F] dark:text-[#F1EFEA] mb-2">
                                    Perangkat Sedang Offline
                                </h3>
                                <p className="text-sm text-[#646B66] dark:text-[#98A29D] mb-5">
                                    Pengiriman formulir ditahan sementara agar ketikan Anda tidak hilang. Hubungkan
                                    kembali internet lalu klik simpan ulang.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setOfflineSubmitBlocked(false)}
                                    className="w-full py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-semibold cursor-pointer transition-colors"
                                >
                                    Mengerti, Pertahankan Isian Form
                                </button>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </MotionConfig>
    );
}
