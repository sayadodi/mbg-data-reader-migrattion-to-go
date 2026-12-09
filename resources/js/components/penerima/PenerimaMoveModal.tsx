import { ArrowRight, ArrowRightLeft, ShieldAlert, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, type FormEvent } from 'react';

import { useExactNikCheck } from '../../hooks/useExactNikCheck';
import { formatNikGroups, type KategoriKode } from '../../lib/validation';
import DateInputID from '../DateInputID';
import NikInput from '../NikInput';
import { KATEGORI_LABELS, type PenerimaItem, type PenerimaMoveData } from './types';

interface PenerimaMoveModalProps {
    item: PenerimaItem | null;
    kategoriKode: KategoriKode;
    allowedTransitions: string[];
    data: PenerimaMoveData;
    errors: Partial<Record<string, string>>;
    processing: boolean;
    setData: <K extends keyof PenerimaMoveData>(key: K, value: PenerimaMoveData[K]) => void;
    onClose: () => void;
    onSubmit: (e: FormEvent) => void;
}

const inputCls =
    'block w-full min-w-0 max-w-full h-[44px] sm:h-[40px] px-3 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm text-[#1D211F] dark:text-[#F1EFEA] outline-none focus:border-[#1B4332] dark:focus:border-emerald-400 box-border';

export default function PenerimaMoveModal({
    item,
    kategoriKode,
    allowedTransitions,
    data,
    errors,
    processing,
    setData,
    onClose,
    onSubmit,
}: PenerimaMoveModalProps) {
    useEffect(() => {
        if (!item) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !processing) onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [item, processing, onClose]);

    const childNikCheck = useExactNikCheck(data.nik_anak, Boolean(item));
    const isChildNikDuplicate =
        Boolean(childNikCheck.activeRecipient) && (kategoriKode === 'bumil' || kategoriKode === 'busui');

    return (
        <AnimatePresence>
            {item && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
                    onClick={() => {
                        if (!processing) onClose();
                    }}
                    role="dialog"
                    aria-modal="true"
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.96, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96, y: 10 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl max-w-lg w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-6 py-4 border-b border-[#E4DFD3] dark:border-[#2C332F] flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-xl bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center shrink-0">
                                    <ArrowRightLeft size={16} />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA] truncate">
                                        Pindah Kategori: {item.nama}
                                    </h2>
                                    <div className="text-[11px] font-mono text-[#646B66] dark:text-[#98A29D]">
                                        {formatNikGroups(item.nik)}
                                    </div>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={processing}
                                onClick={onClose}
                                aria-label="Tutup modal pindah kategori"
                                className="p-1.5 rounded-lg text-[#646B66] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40"
                            >
                                <X size={17} />
                            </button>
                        </div>

                        <form onSubmit={onSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
                            {/* Visual Transition Pill */}
                            <div className="p-3 rounded-xl bg-[#F7F5F0] dark:bg-[#131615] border border-[#E4DFD3] dark:border-[#2C332F] flex items-center justify-center gap-3 text-xs font-bold">
                                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#1A1E1C] border border-[#DFD9CC] dark:border-[#2C332F] text-[#4B534E] dark:text-[#B4BDB8]">
                                    {KATEGORI_LABELS[kategoriKode]}
                                </span>
                                <ArrowRight size={15} className="text-[#1B4332] dark:text-emerald-400" />
                                <span className="px-2.5 py-1 rounded-lg bg-[#1B4332] text-white dark:bg-emerald-500 dark:text-[#0E1914]">
                                    {KATEGORI_LABELS[data.target_kategori] || data.target_kategori}
                                </span>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                    Kategori Tujuan (1-Arah Maju)
                                </label>
                                <select
                                    value={data.target_kategori}
                                    onChange={(e) => setData('target_kategori', e.target.value)}
                                    className={inputCls}
                                >
                                    {allowedTransitions.map((k) => (
                                        <option key={k} value={k}>
                                            {KATEGORI_LABELS[k] || k}
                                        </option>
                                    ))}
                                </select>
                                {errors.target_kategori && (
                                    <p className="text-xs text-[#A63A32] mt-1">{errors.target_kategori}</p>
                                )}
                            </div>

                            {kategoriKode === 'busui' && (
                                <div className="p-3.5 rounded-xl bg-[#FDF3E3] dark:bg-amber-500/10 border border-amber-300/60 dark:border-amber-500/30 text-xs text-[#7A4F12] dark:text-amber-200 leading-relaxed">
                                    <strong>Pertukaran Identitas Otomatis:</strong> Data anak menjadi penerima utama,
                                    sedangkan identitas <strong>{item.nama}</strong> disimpan ke Master Ibu &amp; kolom
                                    Data Ibu.
                                </div>
                            )}

                            {(kategoriKode === 'bumil' || kategoriKode === 'busui') && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="sm:col-span-2">
                                        <label className="block text-xs font-bold mb-1">
                                            Nama Anak {kategoriKode === 'busui' ? '*' : '(Opsional)'}
                                        </label>
                                        <input
                                            type="text"
                                            required={kategoriKode === 'busui'}
                                            value={data.nama_anak}
                                            onChange={(e) => setData('nama_anak', e.target.value)}
                                            placeholder="Masukkan nama anak"
                                            className={inputCls}
                                        />
                                        {errors.nama_anak && (
                                            <p className="text-xs text-[#A63A32] mt-1">{errors.nama_anak}</p>
                                        )}
                                    </div>
                                    <div className={`min-w-0 ${kategoriKode === 'busui' ? '' : 'sm:col-span-2'}`}>
                                        <label className="block text-xs font-bold mb-1">
                                            Tgl Lahir Anak {kategoriKode === 'busui' ? '*' : '(Opsional)'}
                                        </label>
                                        <DateInputID
                                            required={kategoriKode === 'busui'}
                                            value={data.tanggal_lahir_anak}
                                            onChange={(iso) => setData('tanggal_lahir_anak', iso)}
                                            className={inputCls}
                                        />
                                        {errors.tanggal_lahir_anak && (
                                            <p className="text-xs text-[#A63A32] mt-1">{errors.tanggal_lahir_anak}</p>
                                        )}
                                    </div>
                                    {kategoriKode === 'busui' && (
                                        <div>
                                            <label className="block text-xs font-bold mb-1">Jenis Kelamin Anak</label>
                                            <select
                                                value={data.jenis_kelamin_anak}
                                                onChange={(e) => setData('jenis_kelamin_anak', e.target.value)}
                                                className={inputCls}
                                            >
                                                <option value="">Otomatis dari NIK</option>
                                                <option value="L">Laki-laki (L)</option>
                                                <option value="P">Perempuan (P)</option>
                                            </select>
                                        </div>
                                    )}
                                    <div className="sm:col-span-2">
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="text-xs font-bold">
                                                NIK Anak {kategoriKode === 'busui' ? '*' : '(Opsional)'} — Pembanding
                                            </label>
                                            <span className="text-[11px] font-mono text-[#7A827D] tabular-nums">
                                                {data.nik_anak.length}/16 digit
                                            </span>
                                        </div>
                                        <NikInput
                                            required={kategoriKode === 'busui'}
                                            value={data.nik_anak}
                                            onChange={(clean) => setData('nik_anak', clean)}
                                            expectedDob={data.tanggal_lahir_anak}
                                            expectedGender={data.jenis_kelamin_anak || undefined}
                                            showBreakdown
                                            compact
                                            onSyncFromNik={({ dobIso, gender }) => {
                                                setData('tanggal_lahir_anak', dobIso);
                                                if (kategoriKode === 'busui') {
                                                    setData('jenis_kelamin_anak', gender);
                                                }
                                            }}
                                            className={`${inputCls} font-mono`}
                                        />
                                        {errors.nik_anak && (
                                            <p className="text-xs text-[#A63A32] mt-1">{errors.nik_anak}</p>
                                        )}
                                        {!childNikCheck.checking && childNikCheck.activeRecipient && (
                                            <div className="mt-2 p-2.5 rounded-xl bg-[#FFF8F8] dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/35 flex items-start gap-2 text-[11px] text-[#A63A32] dark:text-rose-300">
                                                <ShieldAlert size={14} className="shrink-0 mt-0.5" />
                                                <span>
                                                    <strong>NIK Anak sudah terdaftar aktif</strong> atas nama{' '}
                                                    <strong>{childNikCheck.activeRecipient.nama}</strong> di kategori{' '}
                                                    <strong>{childNikCheck.activeRecipient.kategori}</strong> (
                                                    {childNikCheck.activeRecipient.dusun}).
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            <div className="pt-3 border-t border-[#ECE8DE] dark:border-[#2C332F] flex justify-end gap-2">
                                <button
                                    type="button"
                                    disabled={processing}
                                    onClick={onClose}
                                    className="px-4 py-2 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] text-sm font-semibold text-[#4B534E] dark:text-[#B4BDB8] cursor-pointer disabled:opacity-40"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={processing || isChildNikDuplicate}
                                    className="px-5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                >
                                    {processing
                                        ? 'Memindahkan...'
                                        : isChildNikDuplicate
                                          ? 'NIK Anak Sudah Aktif'
                                          : 'Pindahkan Sekarang'}
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
