import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Edit3, KeyRound, Plus, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';

import ConfirmDialog from '../../components/ConfirmDialog';
import AdminLayout from '../../layouts/AdminLayout';
import type { DusunOption, SharedPageProps } from '../../types/mbg';

interface UserRow {
    id: number;
    name: string;
    email: string;
    role: 'super_admin' | 'petugas_dusun';
    dusun_id: number | null;
    dusun_nama: string;
}

interface Props {
    users: UserRow[];
    dusuns: DusunOption[];
}

export default function PengaturanIndex({ users, dusuns }: Props) {
    const { props } = usePage<SharedPageProps>();
    const routes = props.routes;
    const usersBase = routes.pengaturanUsers ?? '/';
    const me = props.auth?.user;

    const profilForm = useForm({
        name: me?.name || '',
        email: me?.email || '',
    });

    const passForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const [activeTab, setActiveTab] = useState<'profil' | 'akun'>('profil');
    const [userModalOpen, setUserModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserRow | null>(null);
    const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    const userForm = useForm<{
        name: string;
        email: string;
        password: string;
        role: 'super_admin' | 'petugas_dusun';
        dusun_id: number | null;
    }>({
        name: '',
        email: '',
        password: '',
        role: 'petugas_dusun',
        dusun_id: dusuns[0]?.id ?? null,
    });

    const resetForm = useForm({ password: '' });

    useEffect(() => {
        if (!userModalOpen && !resetTarget) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            if (resetTarget && !resetForm.processing) {
                setResetTarget(null);
            } else if (userModalOpen && !userForm.processing) {
                setUserModalOpen(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [userModalOpen, resetTarget, userForm.processing, resetForm.processing]);

    const openResetPass = (u: UserRow) => {
        resetForm.reset();
        resetForm.clearErrors();
        setResetTarget(u);
    };

    const submitProfil = (e: FormEvent) => {
        e.preventDefault();
        if (!routes.pengaturanProfil) return;
        profilForm.put(routes.pengaturanProfil, { preserveScroll: true });
    };

    const submitPass = (e: FormEvent) => {
        e.preventDefault();
        if (!routes.pengaturanPassword) return;
        passForm.put(routes.pengaturanPassword, {
            preserveScroll: true,
            onSuccess: () => passForm.reset(),
        });
    };

    const openCreateUser = () => {
        setEditingUser(null);
        userForm.clearErrors();
        userForm.setData({
            name: '',
            email: '',
            password: '',
            role: 'petugas_dusun',
            dusun_id: dusuns[0]?.id ?? null,
        });
        setUserModalOpen(true);
    };

    const openEditUser = (u: UserRow) => {
        setEditingUser(u);
        userForm.clearErrors();
        userForm.setData({
            name: u.name,
            email: u.email,
            password: '',
            role: u.role,
            dusun_id: u.dusun_id,
        });
        setUserModalOpen(true);
    };

    const submitUser = (e: FormEvent) => {
        e.preventDefault();
        if (editingUser) {
            userForm.put(`${usersBase}/${editingUser.id}`, { onSuccess: () => setUserModalOpen(false) });
        } else {
            userForm.post(usersBase, { onSuccess: () => setUserModalOpen(false) });
        }
    };

    const submitResetPass = (e: FormEvent) => {
        e.preventDefault();
        if (!resetTarget) return;
        resetForm.put(`${usersBase}/${resetTarget.id}/k`, {
            onSuccess: () => {
                setResetTarget(null);
                resetForm.reset();
            },
        });
    };

    const handleDeleteUser = (u: UserRow) => {
        setDeleteTarget(u);
    };

    const confirmDeleteUser = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`${usersBase}/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    };

    return (
        <AdminLayout
            title="Pengaturan & Akun"
            subtitle="Kelola profil sendiri, kata sandi, dan akun kader dusun"
            activePath="/pengaturan"
        >
            <Head title="Pengaturan — MBG DataReader" />

            <div className="space-y-5">
                {/* Animated 2-Tab Segmented Switcher */}
                <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] shadow-2xs">
                    {[
                        { key: 'profil' as const, label: 'Profil & Keamanan', Icon: ShieldCheck },
                        { key: 'akun' as const, label: `Akun Petugas (${users.length})`, Icon: Users },
                    ].map((tab) => {
                        const isActive = activeTab === tab.key;
                        const Icon = tab.Icon;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setActiveTab(tab.key)}
                                className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                                    isActive
                                        ? 'text-white dark:text-[#0E1914]'
                                        : 'text-[#5C645F] dark:text-[#98A29D] hover:text-[#1D211F] dark:hover:text-white'
                                }`}
                            >
                                {isActive && (
                                    <motion.span
                                        layoutId="pengaturan-tab-pill"
                                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                                        className="absolute inset-0 rounded-xl bg-[#1B4332] dark:bg-emerald-500"
                                    />
                                )}
                                <Icon size={14} className="relative z-10" />
                                <span className="relative z-10">{tab.label}</span>
                            </button>
                        );
                    })}
                </div>

                <AnimatePresence mode="wait">
                    {activeTab === 'profil' ? (
                        <motion.div
                            key="tab-profil"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
                        >
                            {/* Profil Sendiri */}
                            <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5">
                                <h2 className="text-sm font-bold mb-4">Profil Akun Anda</h2>
                                <form onSubmit={submitProfil} className="space-y-3">
                                    <div>
                                        <label className="block text-xs font-bold mb-1">Nama Lengkap</label>
                                        <input
                                            type="text"
                                            required
                                            value={profilForm.data.name}
                                            onChange={(e) => profilForm.setData('name', e.target.value)}
                                            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                        />
                                        {profilForm.errors.name && (
                                            <p className="text-xs text-rose-600 mt-1">{profilForm.errors.name}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold mb-1">Email</label>
                                        <input
                                            type="email"
                                            required
                                            value={profilForm.data.email}
                                            onChange={(e) => profilForm.setData('email', e.target.value)}
                                            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                        />
                                        {profilForm.errors.email && (
                                            <p className="text-xs text-rose-600 mt-1">{profilForm.errors.email}</p>
                                        )}
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={profilForm.processing}
                                        className="px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold cursor-pointer"
                                    >
                                        Simpan Profil
                                    </button>
                                </form>
                            </section>

                            {/* Ubah Sandi Sendiri */}
                            <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5">
                                <h2 className="text-sm font-bold mb-4">Ubah Kata Sandi</h2>
                                <form onSubmit={submitPass} className="space-y-3">
                                    <div>
                                        <label className="block text-xs font-bold mb-1">Kata Sandi Saat Ini</label>
                                        <input
                                            type="password"
                                            required
                                            value={passForm.data.current_password}
                                            onChange={(e) => passForm.setData('current_password', e.target.value)}
                                            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                        />
                                        {passForm.errors.current_password && (
                                            <p className="text-xs text-rose-600 mt-1">
                                                {passForm.errors.current_password}
                                            </p>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold mb-1">
                                                Sandi Baru (min. 8 karakter)
                                            </label>
                                            <input
                                                type="password"
                                                required
                                                minLength={8}
                                                value={passForm.data.password}
                                                onChange={(e) => passForm.setData('password', e.target.value)}
                                                className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                            />
                                            {passForm.errors.password && (
                                                <p className="text-xs text-rose-600 mt-1">{passForm.errors.password}</p>
                                            )}
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold mb-1">
                                                Konfirmasi Sandi Baru
                                            </label>
                                            <input
                                                type="password"
                                                required
                                                minLength={8}
                                                value={passForm.data.password_confirmation}
                                                onChange={(e) =>
                                                    passForm.setData('password_confirmation', e.target.value)
                                                }
                                                className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                            />
                                            {passForm.errors.password_confirmation && (
                                                <p className="text-xs text-[#A63A32] mt-1">
                                                    {passForm.errors.password_confirmation}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={passForm.processing}
                                        className="px-4 py-2 rounded-xl bg-[#1D211F] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-xs font-bold cursor-pointer"
                                    >
                                        Perbarui Kata Sandi
                                    </button>
                                </form>
                            </section>
                        </motion.div>
                    ) : (
                        <motion.section
                            key="tab-akun"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden"
                        >
                            <div className="px-4 sm:px-5 py-4 border-b border-[#E4DFD3] dark:border-[#2C332F] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-bold">Manajemen Akun Admin &amp; Kader Dusun</h2>
                                    <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                        Kelola akun operasional desa dan penugasan wilayah dusun.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={openCreateUser}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold cursor-pointer shrink-0"
                                >
                                    <Plus size={15} /> Tambah Akun
                                </button>
                            </div>
                            {/* Mobile Account Cards (< md) */}
                            <div className="md:hidden divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                                {users.map((u) => (
                                    <div key={u.id} className="p-4 space-y-2.5">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="font-bold text-sm text-[#1D211F] dark:text-white truncate">
                                                    {u.name}
                                                </div>
                                                <div className="text-xs text-[#646B66] dark:text-[#98A29D] truncate">
                                                    {u.email}
                                                </div>
                                            </div>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                                    u.role === 'super_admin'
                                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                                                        : 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-400'
                                                }`}
                                            >
                                                {u.role === 'super_admin' ? 'Super Admin' : 'Petugas'}
                                            </span>
                                        </div>
                                        <div className="text-xs text-[#4B534E] dark:text-[#B4BDB8]">
                                            Wilayah: <strong>{u.dusun_nama}</strong>
                                        </div>
                                        <div className="pt-2 border-t border-[#ECE8DE] dark:border-[#2C332F] flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => openResetPass(u)}
                                                className="flex-1 py-2 rounded-xl bg-[#FDF3E3] dark:bg-amber-500/15 text-[#9C661F] dark:text-amber-300 text-xs font-bold cursor-pointer"
                                            >
                                                Reset Sandi
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEditUser(u)}
                                                className="flex-1 py-2 rounded-xl bg-[#F2EFE7] dark:bg-[#262D29] text-xs font-bold cursor-pointer"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                disabled={me?.id === u.id}
                                                onClick={() => handleDeleteUser(u)}
                                                className="px-3.5 py-2 rounded-xl bg-[#FBECEB] dark:bg-rose-500/15 text-[#A63A32] dark:text-rose-300 text-xs font-bold disabled:opacity-35 cursor-pointer"
                                            >
                                                Hapus
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {/* Desktop Table (>= md) */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="bg-[#F7F5F0] dark:bg-[#131615] text-left text-xs uppercase tracking-wider text-[#646B66] dark:text-[#98A29D] border-b border-[#E4DFD3] dark:border-[#2C332F]">
                                            <th className="px-5 py-3">Nama &amp; Email</th>
                                            <th className="px-4 py-3">Peran</th>
                                            <th className="px-4 py-3">Wilayah Dusun</th>
                                            <th className="px-4 py-3 text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                                        {users.map((u) => (
                                            <tr key={u.id} className="hover:bg-[#FAF8F4] dark:hover:bg-white/[0.02]">
                                                <td className="px-5 py-3.5">
                                                    <div className="font-bold text-[#1D211F] dark:text-white">
                                                        {u.name}
                                                    </div>
                                                    <div className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                                        {u.email}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <span
                                                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                                            u.role === 'super_admin'
                                                                ? 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300'
                                                                : 'bg-[#EAF2F8] text-[#1D5B79] dark:bg-sky-500/15 dark:text-sky-300'
                                                        }`}
                                                    >
                                                        {u.role === 'super_admin' ? 'Super Admin' : 'Petugas Dusun'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3.5 text-xs">{u.dusun_nama}</td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => openResetPass(u)}
                                                            className="p-1.5 rounded-lg text-[#9C661F] dark:text-amber-400 hover:bg-[#FDF3E3] dark:hover:bg-amber-500/10 cursor-pointer"
                                                            title="Reset Kata Sandi"
                                                        >
                                                            <KeyRound size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditUser(u)}
                                                            className="p-1.5 rounded-lg text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/10 cursor-pointer"
                                                            title="Edit Akun"
                                                        >
                                                            <Edit3 size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={me?.id === u.id}
                                                            onClick={() => handleDeleteUser(u)}
                                                            className="p-1.5 rounded-lg text-[#A63A32] dark:text-rose-400 hover:bg-[#FBECEB] dark:hover:bg-rose-500/10 disabled:opacity-30 cursor-pointer"
                                                            title="Hapus Akun"
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </motion.section>
                    )}
                </AnimatePresence>
            </div>

            {/* Add/Edit User Modal */}
            <AnimatePresence>
                {userModalOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        onClick={() => {
                            if (!userForm.processing) setUserModalOpen(false);
                        }}
                        role="dialog"
                        aria-modal="true"
                        aria-label={editingUser ? 'Edit Akun' : 'Tambah Akun Baru'}
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 10 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto shadow-2xl"
                        >
                            <div className="px-6 py-4 border-b border-[#E4DFD3] dark:border-[#2C332F] flex items-center justify-between">
                                <h2 className="text-base font-bold">
                                    {editingUser ? 'Edit Akun' : 'Tambah Akun Baru'}
                                </h2>
                                <button
                                    type="button"
                                    disabled={userForm.processing}
                                    onClick={() => setUserModalOpen(false)}
                                    aria-label="Tutup modal akun"
                                    className="text-[#646B66] hover:text-[#1D211F] dark:text-[#98A29D] cursor-pointer disabled:opacity-40"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                            <form onSubmit={submitUser} className="p-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-bold mb-1">Nama Lengkap *</label>
                                    <input
                                        type="text"
                                        required
                                        value={userForm.data.name}
                                        onChange={(e) => userForm.setData('name', e.target.value)}
                                        className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                    />
                                    {userForm.errors.name && (
                                        <p className="text-xs text-[#A63A32] mt-1">{userForm.errors.name}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold mb-1">Email *</label>
                                    <input
                                        type="email"
                                        required
                                        value={userForm.data.email}
                                        onChange={(e) => userForm.setData('email', e.target.value)}
                                        className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                    />
                                    {userForm.errors.email && (
                                        <p className="text-xs text-[#A63A32] mt-1">{userForm.errors.email}</p>
                                    )}
                                </div>
                                {!editingUser && (
                                    <div>
                                        <label className="block text-xs font-bold mb-1">
                                            Kata Sandi Awal (min. 8 karakter) *
                                        </label>
                                        <input
                                            type="password"
                                            required
                                            minLength={8}
                                            value={userForm.data.password}
                                            onChange={(e) => userForm.setData('password', e.target.value)}
                                            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                        />
                                        {userForm.errors.password && (
                                            <p className="text-xs text-[#A63A32] mt-1">{userForm.errors.password}</p>
                                        )}
                                    </div>
                                )}
                                <div>
                                    <label className="block text-xs font-bold mb-1">Peran *</label>
                                    <select
                                        disabled={editingUser?.id === me?.id}
                                        value={userForm.data.role}
                                        onChange={(e) =>
                                            userForm.setData('role', e.target.value as 'super_admin' | 'petugas_dusun')
                                        }
                                        className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm disabled:opacity-60"
                                    >
                                        <option value="petugas_dusun">Petugas Dusun</option>
                                        <option value="super_admin">Super Admin Desa</option>
                                    </select>
                                    {userForm.errors.role && (
                                        <p className="text-xs text-[#A63A32] mt-1">{userForm.errors.role}</p>
                                    )}
                                </div>
                                {userForm.data.role === 'petugas_dusun' && (
                                    <div>
                                        <label className="block text-xs font-bold mb-1">Wilayah Dusun *</label>
                                        <select
                                            required
                                            value={userForm.data.dusun_id ?? ''}
                                            onChange={(e) =>
                                                userForm.setData(
                                                    'dusun_id',
                                                    e.target.value ? Number(e.target.value) : null,
                                                )
                                            }
                                            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                        >
                                            <option value="">-- Pilih Dusun --</option>
                                            {dusuns.map((d) => (
                                                <option key={d.id} value={d.id}>
                                                    {d.nama}
                                                </option>
                                            ))}
                                        </select>
                                        {userForm.errors.dusun_id && (
                                            <p className="text-xs text-rose-600 mt-1">{userForm.errors.dusun_id}</p>
                                        )}
                                    </div>
                                )}
                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setUserModalOpen(false)}
                                        className="px-4 py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] text-xs font-semibold cursor-pointer"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={userForm.processing}
                                        className="px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-xs font-bold cursor-pointer transition-colors"
                                    >
                                        Simpan
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Reset Password Modal */}
            <AnimatePresence>
                {resetTarget && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        onClick={() => {
                            if (!resetForm.processing) setResetTarget(null);
                        }}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Reset Kata Sandi"
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 10 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl max-w-sm w-full p-6 shadow-2xl"
                        >
                            <h2 className="text-base font-bold mb-1">Reset Kata Sandi</h2>
                            <p className="text-xs text-[#646B66] dark:text-[#98A29D] mb-4">
                                Atur ulang sandi untuk <strong>{resetTarget.name}</strong>.
                            </p>
                            <form onSubmit={submitResetPass} className="space-y-4">
                                <div>
                                    <input
                                        type="password"
                                        required
                                        minLength={8}
                                        placeholder="Kata sandi baru (min. 8 karakter)"
                                        value={resetForm.data.password}
                                        onChange={(e) => resetForm.setData('password', e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                    />
                                    {resetForm.errors.password && (
                                        <p className="text-xs text-[#A63A32] mt-1">{resetForm.errors.password}</p>
                                    )}
                                </div>
                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        disabled={resetForm.processing}
                                        onClick={() => setResetTarget(null)}
                                        className="px-4 py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] text-xs font-semibold cursor-pointer disabled:opacity-40"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={resetForm.processing}
                                        className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                                    >
                                        {resetForm.processing ? 'Menyimpan...' : 'Reset Sandi'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Modern Confirm Dialog for Delete Account */}
            <ConfirmDialog
                open={Boolean(deleteTarget)}
                title="Hapus Akun Petugas?"
                description="Akun ini tidak lagi dapat masuk ke panel pengelolaan Posyandu Desa Alastengah."
                detail={deleteTarget ? `${deleteTarget.name} • ${deleteTarget.email}` : undefined}
                confirmLabel="Ya, Hapus Akun"
                processing={deleting}
                onConfirm={confirmDeleteUser}
                onClose={() => setDeleteTarget(null)}
            />
        </AdminLayout>
    );
}
