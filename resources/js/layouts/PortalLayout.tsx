import { Link, usePage } from '@inertiajs/react';
import { BookOpen, ChartColumn, LayoutDashboard, LogIn, Search, ShieldCheck } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import type { ReactNode } from 'react';

import type { SharedPageProps } from '../types/mbg';

interface PortalLayoutProps {
    activeNav: 'cek' | 'cakupan' | 'panduan';
    children: ReactNode;
}

const navItems = [
    { key: 'cek' as const, label: 'Cek Status NIK', mobileLabel: 'Cek NIK', href: '/', Icon: Search },
    { key: 'cakupan' as const, label: 'Cakupan Wilayah', mobileLabel: 'Cakupan', href: '/cakupan', Icon: ChartColumn },
    { key: 'panduan' as const, label: 'Panduan & FAQ', mobileLabel: 'Panduan', href: '/panduan', Icon: BookOpen },
];

export default function PortalLayout({ activeNav, children }: PortalLayoutProps) {
    const { props } = usePage<SharedPageProps>();

    const user = props.auth?.user;
    const routes = props.routes;
    const staffHref = user
        ? user.role === 'developer' && !user.dev_full_access
            ? (routes.devMonitor ?? routes.login)
            : (routes.dashboard ?? routes.login)
        : routes.login;
    const staffLabel = user
        ? user.role === 'developer' && !user.dev_full_access
            ? 'Panel Pantau'
            : 'Dashboard Petugas'
        : 'Masuk Petugas';
    const staffMobileLabel = user ? 'Panel' : 'Petugas';

    return (
        <MotionConfig reducedMotion="user">
            <div className="mbg-portal-shell min-h-dvh flex flex-col">
                {/* Sticky Civic Editorial Header */}
                <header className="portal-no-print sticky top-0 z-40 bg-[#F2EFE7]/92 backdrop-blur-md border-b border-[#DDD7C9]">
                    <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-[70px] flex items-center justify-between gap-4">
                        <Link href="/" className="inline-flex items-center gap-3 min-w-0 group">
                            <img
                                src="/assets/brand/logo-mark.svg"
                                alt="Logo Posyandu Desa Alastengah"
                                className="w-9 h-9 rounded-xl shrink-0 transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                            <span className="flex flex-col min-w-0">
                                <span className="font-display font-bold text-[15px] sm:text-base leading-tight text-[#1D211F] truncate">
                                    Posyandu Desa Alastengah
                                </span>
                                <span className="text-[11px] sm:text-xs font-medium text-[#5C645F] truncate">
                                    Portal Informasi MBG
                                </span>
                            </span>
                        </Link>

                        {/* Desktop Nav with Shared Layout Active Pill */}
                        <nav className="hidden md:flex items-center gap-1" aria-label="Navigasi Portal">
                            {navItems.map((item) => {
                                const isActive = activeNav === item.key;
                                return (
                                    <Link
                                        key={item.key}
                                        href={item.href}
                                        prefetch="hover"
                                        cacheFor="30s"
                                        className={`relative px-3.5 py-2 rounded-xl text-[13.5px] font-semibold transition-colors ${
                                            isActive ? 'text-[#1B4332]' : 'text-[#5C645F] hover:text-[#1D211F]'
                                        }`}
                                    >
                                        {isActive && (
                                            <motion.span
                                                layoutId="portal-desktop-nav-pill"
                                                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                                className="absolute inset-0 rounded-xl bg-white border border-[#DCD6C8] shadow-[0_1px_3px_rgba(27,67,50,0.06)]"
                                            />
                                        )}
                                        <span className="relative z-10">{item.label}</span>
                                    </Link>
                                );
                            })}

                            <div className="w-px h-5 bg-[#DDD7C9] mx-2" aria-hidden="true" />

                            <Link
                                href={staffHref}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4CEBF] bg-white hover:border-[#1B4332] hover:bg-[#FAF8F4] text-[13px] font-bold text-[#1D211F] hover:text-[#1B4332] transition-colors"
                            >
                                {user ? <LayoutDashboard size={14} /> : <LogIn size={14} />}
                                <span>{staffLabel}</span>
                            </Link>
                        </nav>

                        {/* Mobile Top-Right Quick Staff Chip */}
                        <Link
                            href={staffHref}
                            className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D4CEBF] bg-white text-xs font-bold text-[#1D211F] shrink-0"
                        >
                            {user ? <LayoutDashboard size={13} /> : <LogIn size={13} />}
                            <span>{staffMobileLabel}</span>
                        </Link>
                    </div>
                </header>

                {/* Main Page Content */}
                <main id="portal-main" className="flex-1">
                    {children}
                </main>

                {/* Editorial Footer */}
                <footer className="portal-no-print border-t border-[#DDD7C9] bg-[#EAE6DC]/65 pb-24 md:pb-0">
                    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-8">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                            <div className="flex items-start sm:items-center gap-3.5">
                                <img
                                    src="/assets/brand/logo-emblem.png"
                                    alt="Emblem Posyandu Desa Alastengah"
                                    className="w-11 h-11 rounded-full border border-[#D4CEBF] bg-white shrink-0"
                                />
                                <div>
                                    <div className="text-sm font-bold text-[#1D211F]">
                                        Posyandu Desa Alastengah — Program MBG
                                    </div>
                                    <p className="text-xs text-[#5C645F] mt-0.5 max-w-xl leading-relaxed">
                                        Layanan informasi mandiri penerima Makan Bergizi Gratis dengan penyamaran
                                        identitas untuk menjaga privasi data kependudukan warga.
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#5C645F]">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B4332]">
                                    <ShieldCheck size={14} /> Privasi Terlindungi
                                </span>
                                <span className="text-[#C7C0B0]">•</span>
                                <span>&copy; {new Date().getFullYear()} Posyandu Desa Alastengah</span>
                            </div>
                        </div>
                    </div>
                </footer>

                {/* Mobile Bottom Navigation Bar (< md) */}
                <nav
                    aria-label="Navigasi Bawah Portal"
                    className="portal-no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DDD7C9] shadow-[0_-4px_20px_rgba(27,67,50,0.06)] mbg-safe-bottom"
                >
                    <div className="grid grid-cols-4 max-w-md mx-auto px-1 pt-1.5">
                        {navItems.map((item) => {
                            const isActive = activeNav === item.key;
                            const Icon = item.Icon;
                            return (
                                <Link
                                    key={item.key}
                                    href={item.href}
                                    className={`relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
                                        isActive ? 'text-[#1B4332]' : 'text-[#6A726D]'
                                    }`}
                                >
                                    {isActive && (
                                        <motion.span
                                            layoutId="portal-mobile-nav-dot"
                                            transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                                            className="absolute top-0 w-7 h-0.5 rounded-full bg-[#1B4332]"
                                        />
                                    )}
                                    <Icon size={18} strokeWidth={isActive ? 2.3 : 1.9} />
                                    <span
                                        className={`text-[10.5px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}
                                    >
                                        {item.mobileLabel}
                                    </span>
                                </Link>
                            );
                        })}

                        <Link
                            href={staffHref}
                            className="relative flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[#6A726D] hover:text-[#1B4332] transition-colors"
                        >
                            {user ? (
                                <LayoutDashboard size={18} strokeWidth={1.9} />
                            ) : (
                                <LogIn size={18} strokeWidth={1.9} />
                            )}
                            <span className="text-[10.5px] leading-none font-medium">{staffMobileLabel}</span>
                        </Link>
                    </div>
                </nav>
            </div>
        </MotionConfig>
    );
}
