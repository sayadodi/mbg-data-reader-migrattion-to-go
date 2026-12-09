import { Head, router, useForm } from '@inertiajs/react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';

import ConfirmDialog from '../../components/ConfirmDialog';
import AdminLayout from '../../layouts/AdminLayout';
import { useAppRoutes } from '../../lib/routes';
import type { KolomDinamisItem } from '../../types/mbg';

interface KategoriOption {
    id: number;
    nama: string;
    kode: string;
}

interface Props {
    koloms: KolomDinamisItem[];
    kategoris: KategoriOption[];
}

export default function KolomIndex({ koloms, kategoris }: Props) {
    const routes = useAppRoutes();
    const kolomBase = routes.kolom ?? '/';
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<KolomDinamisItem | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<KolomDinamisItem | null>(null);
    const [deleting, setDeleting] = useState(false);

    const form = useForm<{
        kategori_id: number | null;
        nama_kolom: string;
        tipe_data: 'text' | 'number' | 'date' | 'select';
        opsi: string;
        wajib: boolean;
        urutan: number;
    }>({
        kategori_id: null,
        nama_kolom: '',
        tipe_data: 'text',
        opsi: '',
        wajib: false,
        urutan: 0,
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
        form.setData({
            kategori_id: null,
            nama_kolom: '',
            tipe_data: 'text',
            opsi: '',
            wajib: false,
            urutan: koloms.length + 1,
        });
        setModalOpen(true);
    };

    const openEdit = (k: KolomDinamisItem) => {
        setEditing(k);
        form.clearErrors();
        form.setData({
            kategori_id: k.kategori_id,
            nama_kolom: k.nama_kolom,
            tipe_data: k.tipe_data,
            opsi: k.opsi || '',
            wajib: k.wajib,
            urutan: k.urutan,
        });
        setModalOpen(true);
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`${kolomBase}/${editing.id}`, { onSuccess: () => setModalOpen(false) });
        } else {
            form.post(kolomBase, { onSuccess: () => setModalOpen(false) });
        }
    };

    const handleDelete = (k: KolomDinamisItem) => {
        setDeleteTarget(k);
    };

    const confirmDelete = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`${kolomBase}/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    };

    return (
        <AdminLayout
            title="Kolom Dinamis"
            subtitle="Tambahkan field kustom global atau spesifik kategori (sinkron otomatis 2-arah untuk kolom bernama HPHT)"
            activePath="/kolom"
        >
            <Head title="Kolom Dinamis — MBG DataReader" />

            <div className="space-y-4">
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={openCreate}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold cursor-pointer"
                    >
                        <Plus size={15} /> Tambah Kolom
                    </button>
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-[#F7F5F0] dark:bg-[#131615] text-left text-xs uppercase tracking-wider text-[#646B66] dark:text-[#98A29D] border-b border-[#E4DFD3] dark:border-[#2C332F]">
                                    <th className="px-5 py-3">Urutan</th>
                                    <th className="px-4 py-3">Nama Kolom</th>
                                    <th className="px-4 py-3">Cakupan Kategori</th>
                                    <th className="px-4 py-3">Tipe</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                                {koloms.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-8 text-center text-[#646B66] dark:text-[#98A29D]"
                                        >
                                            Belum ada kolom dinamis tambahan.
                                        </td>
                                    </tr>
                                ) : (
                                    koloms.map((k) => (
                                        <tr key={k.id} className="hover:bg-[#FAF8F4] dark:hover:bg-white/[0.02]">
                                            <td className="px-5 py-3.5 font-mono text-xs">{k.urutan}</td>
                                            <td className="px-4 py-3.5">
                                                <div className="font-bold text-[#1D211F] dark:text-white">
                                                    {k.nama_kolom}
                                                </div>
                                                {k.opsi && (
                                                    <div className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                                        Opsi: {k.opsi}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 text-xs">{k.kategori_nama}</td>
                                            <td className="px-4 py-3.5">
                                                <span className="px-2 py-0.5 rounded-lg bg-[#F2EFE7] dark:bg-[#2C332F] text-xs font-mono">
                                                    {k.tipe_data}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-xs font-bold">
                                                {k.wajib ? (
                                                    <span className="text-[#A63A32] dark:text-rose-400">Wajib</span>
                                                ) : (
                                                    <span className="text-[#646B66] dark:text-[#98A29D]">Opsional</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 text-right">
                                                <div className="inline-flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEdit(k)}
                                                        title="Edit kolom"
                                                        aria-label={`Edit ${k.nama_kolom}`}
                                                        className="p-1.5 rounded-lg text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/10 cursor-pointer"
                                                    >
                                                        <Edit3 size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(k)}
                                                        title="Hapus kolom"
                                                        aria-label={`Hapus ${k.nama_kolom}`}
                                                        className="p-1.5 rounded-lg text-[#A63A32] dark:text-rose-400 hover:bg-[#FBECEB] dark:hover:bg-rose-500/10 cursor-pointer"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Mobile Cards (< md) */}
                <div className="md:hidden space-y-2.5">
                    {koloms.length === 0 ? (
                        <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-6 text-center text-sm text-[#646B66]">
                            Belum ada kolom dinamis tambahan.
                        </div>
                    ) : (
                        koloms.map((k) => (
                            <div
                                key={k.id}
                                className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 space-y-2.5"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="font-bold text-sm text-[#1D211F] dark:text-white">
                                            {k.nama_kolom}
                                        </div>
                                        <div className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                            {k.kategori_nama} • Urutan #{k.urutan}
                                        </div>
                                    </div>
                                    <span className="px-2 py-0.5 rounded-lg bg-[#F2EFE7] dark:bg-[#2C332F] text-xs font-mono">
                                        {k.tipe_data}
                                    </span>
                                </div>
                                {k.opsi && (
                                    <div className="text-xs text-[#646B66] dark:text-[#98A29D]">Opsi: {k.opsi}</div>
                                )}
                                <div className="text-xs font-bold">
                                    {k.wajib ? (
                                        <span className="text-[#A63A32] dark:text-rose-400">Wajib diisi</span>
                                    ) : (
                                        <span className="text-[#646B66]">Opsional</span>
                                    )}
                                </div>
                                <div className="pt-2 border-t border-[#ECE8DE] dark:border-[#2C332F] flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => openEdit(k)}
                                        className="flex-1 py-2 rounded-xl bg-[#F2EFE7] dark:bg-[#262D29] text-xs font-bold cursor-pointer"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(k)}
                                        className="px-4 py-2 rounded-xl bg-[#FBECEB] dark:bg-rose-500/15 text-[#A63A32] dark:text-rose-300 text-xs font-bold cursor-pointer"
                                    >
                                        Hapus
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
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
                        aria-label={editing ? 'Edit Kolom Dinamis' : 'Tambah Kolom Dinamis'}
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
                                    {editing ? 'Edit Kolom Dinamis' : 'Tambah Kolom Dinamis'}
                                </h2>
                                <button
                                    type="button"
                                    disabled={form.processing}
                                    onClick={() => setModalOpen(false)}
                                    aria-label="Tutup modal kolom"
                                    className="text-[#646B66] hover:text-[#1D211F] dark:text-[#98A29D] cursor-pointer disabled:opacity-40"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                            <form onSubmit={submit} className="p-6 space-y-4">
                                <div>
                                    <label className="block text-xs font-bold mb-1">Cakupan Kategori</label>
                                    <select
                                        value={form.data.kategori_id ?? ''}
                                        onChange={(e) =>
                                            form.setData('kategori_id', e.target.value ? Number(e.target.value) : null)
                                        }
                                        className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                    >
                                        <option value="">Global (Semua Kategori)</option>
                                        {kategoris.map((kat) => (
                                            <option key={kat.id} value={kat.id}>
                                                {kat.nama}
                                            </option>
                                        ))}
                                    </select>
                                    {form.errors.kategori_id && (
                                        <p className="text-xs text-[#A63A32] mt-1">{form.errors.kategori_id}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold mb-1">Nama Kolom *</label>
                                    <input
                                        type="text"
                                        required
                                        value={form.data.nama_kolom}
                                        onChange={(e) => form.setData('nama_kolom', e.target.value)}
                                        className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                    />
                                    {form.errors.nama_kolom && (
                                        <p className="text-xs text-rose-600 mt-1">{form.errors.nama_kolom}</p>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold mb-1">Tipe Data *</label>
                                        <select
                                            value={form.data.tipe_data}
                                            onChange={(e) =>
                                                form.setData(
                                                    'tipe_data',
                                                    e.target.value as 'text' | 'number' | 'date' | 'select',
                                                )
                                            }
                                            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                        >
                                            <option value="text">Text</option>
                                            <option value="number">Number (&gt;= 0)</option>
                                            <option value="date">Date</option>
                                            <option value="select">Select (Pilihan CSV)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold mb-1">Urutan Tampil</label>
                                        <input
                                            type="number"
                                            value={form.data.urutan}
                                            onChange={(e) => form.setData('urutan', Number(e.target.value))}
                                            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                        />
                                    </div>
                                </div>
                                {form.data.tipe_data === 'select' && (
                                    <div>
                                        <label className="block text-xs font-bold mb-1">
                                            Opsi Pilihan (pisahkan dengan koma) *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Ya, Tidak"
                                            value={form.data.opsi}
                                            onChange={(e) => form.setData('opsi', e.target.value)}
                                            className="w-full px-3 py-2.5 sm:py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm"
                                        />
                                        {form.errors.opsi && (
                                            <p className="text-xs text-rose-600 mt-1">{form.errors.opsi}</p>
                                        )}
                                    </div>
                                )}
                                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={form.data.wajib}
                                        onChange={(e) => form.setData('wajib', e.target.checked)}
                                        className="rounded accent-emerald-600"
                                    />
                                    Kolom ini wajib diisi kader
                                </label>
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
                title="Hapus Kolom Dinamis?"
                description="Kolom ini beserta seluruh nilai yang sudah diisi pada data penerima akan dihapus permanen."
                detail={deleteTarget ? `${deleteTarget.nama_kolom} (${deleteTarget.tipe_data})` : undefined}
                confirmLabel="Ya, Hapus Kolom"
                processing={deleting}
                onConfirm={confirmDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </AdminLayout>
    );
}
