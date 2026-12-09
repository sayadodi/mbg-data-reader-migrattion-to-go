import { Head, router, useForm } from '@inertiajs/react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';

import ConfirmDialog from '../../components/ConfirmDialog';
import AdminLayout from '../../layouts/AdminLayout';
import { useAppRoutes } from '../../lib/routes';
import type { DusunOption } from '../../types/mbg';

interface Props {
    dusuns: DusunOption[];
}

export default function DusunIndex({ dusuns }: Props) {
    const routes = useAppRoutes();
    const dusunBase = routes.dusun ?? '/';
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<DusunOption | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<DusunOption | null>(null);
    const [deleting, setDeleting] = useState(false);

    const form = useForm({
        nama: '',
        keterangan: '',
    });

    useEffect(() => {
        if (!modalOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !form.processing) setModalOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [modalOpen, form.processing]);

    const openCreate = () => {
        setEditing(null);
        form.clearErrors();
        form.setData({ nama: '', keterangan: '' });
        setModalOpen(true);
    };

    const openEdit = (d: DusunOption) => {
        setEditing(d);
        form.clearErrors();
        form.setData({ nama: d.nama, keterangan: d.keterangan || '' });
        setModalOpen(true);
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`${dusunBase}/${editing.id}`, { onSuccess: () => setModalOpen(false) });
        } else {
            form.post(dusunBase, { onSuccess: () => setModalOpen(false) });
        }
    };

    const handleDelete = (d: DusunOption) => {
        setDeleteTarget(d);
    };

    const confirmDelete = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`${dusunBase}/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    };

    return (
        <AdminLayout
            title="Manajemen Wilayah Dusun"
            subtitle="Daftar dusun Posyandu Desa Alastengah"
            activePath="/dusun"
        >
            <Head title="Wilayah Dusun — MBG DataReader" />

            <div className="space-y-4">
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={openCreate}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold cursor-pointer"
                    >
                        <Plus size={15} /> Tambah Dusun
                    </button>
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-[#F7F5F0] dark:bg-[#131615] text-left text-xs uppercase tracking-wider text-[#646B66] dark:text-[#98A29D] border-b border-[#E4DFD3] dark:border-[#2C332F]">
                                    <th className="px-5 py-3">Nama Dusun</th>
                                    <th className="px-4 py-3">Keterangan</th>
                                    <th className="px-4 py-3 text-right">Penerima</th>
                                    <th className="px-4 py-3 text-right">Master Ibu</th>
                                    <th className="px-4 py-3 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                                {dusuns.map((d) => {
                                    const locked = (d.penerima_count || 0) > 0 || (d.master_ibu_count || 0) > 0;
                                    return (
                                        <tr key={d.id} className="hover:bg-[#FAF8F4] dark:hover:bg-white/[0.02]">
                                            <td className="px-5 py-3.5 font-bold text-[#1D211F] dark:text-white">
                                                {d.nama}
                                            </td>
                                            <td className="px-4 py-3.5 text-xs text-[#646B66] dark:text-[#98A29D]">
                                                {d.keterangan || '-'}
                                            </td>
                                            <td className="px-4 py-3.5 text-right font-semibold tabular-nums">
                                                {d.penerima_count || 0}
                                            </td>
                                            <td className="px-4 py-3.5 text-right tabular-nums">
                                                {d.master_ibu_count || 0}
                                            </td>
                                            <td className="px-4 py-3.5 text-right">
                                                <div className="inline-flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEdit(d)}
                                                        title="Edit dusun"
                                                        aria-label={`Edit ${d.nama}`}
                                                        className="p-1.5 rounded-lg text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/10 cursor-pointer"
                                                    >
                                                        <Edit3 size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={locked}
                                                        onClick={() => handleDelete(d)}
                                                        className="p-1.5 rounded-lg text-[#A63A32] dark:text-rose-400 hover:bg-[#FBECEB] dark:hover:bg-rose-500/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                                        title={
                                                            locked
                                                                ? 'Masih memiliki data penerima atau arsip Master Ibu'
                                                                : 'Hapus dusun'
                                                        }
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Mobile Cards (< md) */}
                <div className="md:hidden space-y-2.5">
                    {dusuns.map((d) => (
                        <div
                            key={d.id}
                            className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 space-y-3"
                        >
                            <div>
                                <div className="font-bold text-sm text-[#1D211F] dark:text-white">{d.nama}</div>
                                <div className="text-xs text-[#646B66] dark:text-[#98A29D] mt-0.5">
                                    {d.keterangan || 'Tidak ada keterangan'}
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                                <div className="px-3 py-2 rounded-xl bg-[#F7F5F0] dark:bg-[#131615]">
                                    <div className="text-[10px] font-semibold uppercase text-[#646B66]">Penerima</div>
                                    <div className="text-sm font-bold text-[#1D211F] dark:text-white">
                                        {d.penerima_count || 0}
                                    </div>
                                </div>
                                <div className="px-3 py-2 rounded-xl bg-[#F7F5F0] dark:bg-[#131615]">
                                    <div className="text-[10px] font-semibold uppercase text-[#646B66]">Master Ibu</div>
                                    <div className="text-sm font-bold text-[#1D211F] dark:text-white">
                                        {d.master_ibu_count || 0}
                                    </div>
                                </div>
                            </div>
                            <div className="pt-2 border-t border-[#ECE8DE] dark:border-[#2C332F] flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => openEdit(d)}
                                    className="flex-1 py-2 rounded-xl bg-[#F2EFE7] dark:bg-[#262D29] text-xs font-bold cursor-pointer"
                                >
                                    Edit
                                </button>
                                <button
                                    type="button"
                                    disabled={(d.penerima_count || 0) > 0 || (d.master_ibu_count || 0) > 0}
                                    onClick={() => handleDelete(d)}
                                    className="px-4 py-2 rounded-xl bg-[#FBECEB] dark:bg-rose-500/15 text-[#A63A32] dark:text-rose-300 text-xs font-bold disabled:opacity-35 cursor-pointer"
                                >
                                    Hapus
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <AnimatePresence>
                {modalOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        onClick={() => {
                            if (!form.processing) setModalOpen(false);
                        }}
                        role="dialog"
                        aria-modal="true"
                        aria-label={editing ? 'Edit Dusun' : 'Tambah Dusun'}
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 10 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
                        >
                            <div className="px-6 py-4 border-b border-[#E4DFD3] dark:border-[#2C332F] flex items-center justify-between">
                                <h2 className="text-base font-bold">{editing ? 'Edit Dusun' : 'Tambah Dusun'}</h2>
                                <button
                                    type="button"
                                    disabled={form.processing}
                                    onClick={() => setModalOpen(false)}
                                    aria-label="Tutup modal dusun"
                                    className="text-[#646B66] hover:text-[#1D211F] dark:text-[#98A29D] cursor-pointer disabled:opacity-40"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                            <form onSubmit={submit} className="p-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-bold mb-1">Nama Dusun *</label>
                                    <input
                                        type="text"
                                        required
                                        maxLength={100}
                                        value={form.data.nama}
                                        onChange={(e) => form.setData('nama', e.target.value)}
                                        className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                    />
                                    {form.errors.nama && (
                                        <p className="text-xs text-[#A63A32] mt-1">{form.errors.nama}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold mb-1">Keterangan</label>
                                    <textarea
                                        rows={3}
                                        maxLength={1000}
                                        value={form.data.keterangan}
                                        onChange={(e) => form.setData('keterangan', e.target.value)}
                                        className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                    />
                                    {form.errors.keterangan && (
                                        <p className="text-xs text-[#A63A32] mt-1">{form.errors.keterangan}</p>
                                    )}
                                </div>
                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        disabled={form.processing}
                                        onClick={() => setModalOpen(false)}
                                        className="px-4 py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] text-xs font-semibold cursor-pointer disabled:opacity-40"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={form.processing}
                                        className="px-4 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                                    >
                                        {form.processing ? 'Menyimpan...' : 'Simpan'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                title="Hapus Wilayah Dusun?"
                description="Wilayah dusun ini akan dihapus dari daftar Posyandu Desa Alastengah."
                detail={deleteTarget?.nama}
                confirmLabel="Ya, Hapus Wilayah"
                processing={deleting}
                onConfirm={confirmDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </AdminLayout>
    );
}
