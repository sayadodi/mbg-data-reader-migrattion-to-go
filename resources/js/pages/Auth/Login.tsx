import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import type { SharedPageProps } from '../../types/mbg';

export default function Login() {
    const { props } = usePage<SharedPageProps>();
    const flash = props.flash || {};
    const statusMessage = flash.status || flash.success;
    const errorMessage = flash.error;

    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        post(props.routes.login);
    };

    return (
        <div className="min-h-dvh flex items-center justify-center px-3.5 py-5 bg-[#F2EFE7] font-[var(--font-portal)]">
            <Head title="Masuk Petugas — Posyandu Desa Alastengah" />

            <div className="w-full max-w-[440px] bg-white border border-[#D9D4C7] rounded-2xl p-6 sm:p-8 shadow-[0_2px_6px_rgba(27,67,50,0.06),0_8px_24px_-8px_rgba(27,67,50,0.09)]">
                <div className="text-center mb-6">
                    <img
                        src="/assets/brand/logo-emblem.png"
                        alt="Emblem Posyandu Desa Alastengah"
                        className="w-[78px] h-[78px] rounded-full mx-auto mb-3.5 border-2 border-[#EAE6DC]"
                    />
                    <div className="text-[11.5px] font-bold tracking-[0.1em] uppercase text-[#C68B43] mb-1.5">
                        PANEL KADER &amp; PETUGAS
                    </div>
                    <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-[#1D211F] leading-tight mb-1.5">
                        Masuk ke MBG DataReader
                    </h1>
                    <p className="text-sm text-[#646B66]">Posyandu Desa Alastengah • Pengelolaan Data Penerima MBG</p>
                </div>

                {errorMessage && (
                    <div
                        role="alert"
                        className="mb-4 flex items-start gap-2 rounded-xl bg-[#FBECEB] border border-[#EAC1BE] px-3.5 py-2.5 text-xs font-semibold text-[#A63A32]"
                    >
                        <AlertCircle size={15} className="shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                    </div>
                )}

                {statusMessage && !errorMessage && (
                    <div
                        role="status"
                        className="mb-4 flex items-start gap-2 rounded-xl bg-[#E8F3EC] border border-[#B6D5C1] px-3.5 py-2.5 text-xs font-semibold text-[#1B4332]"
                    >
                        <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                        <span>{statusMessage}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    <div>
                        <label htmlFor="email" className="block text-[13.5px] font-bold text-[#1D211F] mb-1.5">
                            Alamat Email
                        </label>
                        <input
                            id="email"
                            type="email"
                            autoComplete="email"
                            required
                            placeholder="nama@posyandu.id"
                            value={data.email}
                            onChange={(e) => setData('email', e.target.value)}
                            className={`w-full h-[46px] px-3.5 rounded-[11px] border-[1.5px] text-base bg-white text-[#1D211F] outline-none transition-all focus:ring-2 ${
                                errors.email
                                    ? 'border-[#A63A32] focus:border-[#A63A32] focus:ring-[#A63A32]/15'
                                    : 'border-[#D9D4C7] focus:border-[#1B4332] focus:ring-[#1B4332]/15'
                            }`}
                        />
                        {errors.email && (
                            <p className="mt-1.5 text-[13px] font-semibold text-[#A63A32]">{errors.email}</p>
                        )}
                    </div>

                    <div>
                        <label htmlFor="password" className="block text-[13.5px] font-bold text-[#1D211F] mb-1.5">
                            Kata Sandi
                        </label>
                        <div className="relative">
                            <input
                                id="password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                required
                                placeholder="Masukkan kata sandi"
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                className={`w-full h-[46px] pl-3.5 pr-11 rounded-[11px] border-[1.5px] text-base bg-white text-[#1D211F] outline-none transition-all focus:ring-2 ${
                                    errors.password
                                        ? 'border-[#A63A32] focus:border-[#A63A32] focus:ring-[#A63A32]/15'
                                        : 'border-[#D9D4C7] focus:border-[#1B4332] focus:ring-[#1B4332]/15'
                                }`}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#646B66] hover:text-[#1D211F] hover:bg-[#F2EFE7] cursor-pointer transition-colors"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                        {errors.password && (
                            <p className="mt-1.5 text-[13px] font-semibold text-[#A63A32]">{errors.password}</p>
                        )}
                    </div>

                    <div className="pt-0.5 pb-1">
                        <label className="inline-flex items-center gap-2 text-sm font-medium text-[#1D211F] cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={data.remember}
                                onChange={(e) => setData('remember', e.target.checked)}
                                className="w-4 h-4 rounded accent-[#1B4332]"
                            />
                            Ingat saya di perangkat ini
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={processing}
                        className="portal-btn-primary w-full min-h-[46px] text-[15px] font-bold"
                    >
                        <LogIn size={17} />
                        {processing ? 'Memproses...' : 'Masuk ke Panel'}
                    </button>
                </form>

                <div className="mt-5 pt-4 border-t border-[#EAE6DC] text-center">
                    <Link href="/" className="portal-btn-outline w-full min-h-[42px] text-[13.5px]">
                        <ArrowLeft size={15} />
                        Kembali ke Halaman Utama Portal
                    </Link>
                </div>
            </div>
        </div>
    );
}
