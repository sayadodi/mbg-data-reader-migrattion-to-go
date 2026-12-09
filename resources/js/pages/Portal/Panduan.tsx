import { Head, Link } from '@inertiajs/react';
import { ArrowRight, ChevronDown, Search, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';

import { PORTAL_CATEGORIES } from '../../components/portal/meta';
import PortalLayout from '../../layouts/PortalLayout';

const steps = [
    {
        num: '01',
        title: 'Siapkan 16 Digit NIK',
        desc: 'Gunakan NIK yang tertera pada KTP-el Ibu atau Kartu Keluarga (untuk anak Batita, Balita, maupun anak pendamping Ibu Menyusui).',
    },
    {
        num: '02',
        title: 'Masukkan di Halaman Cek NIK',
        desc: 'Ketik atau tekan tombol Tempel pada kolom NIK di halaman utama, pastikan 4 segmen penuh 16/16 digit lalu klik Cek Status.',
    },
    {
        num: '03',
        title: 'Simpan Bukti atau Hubungi Kader',
        desc: 'Anda dapat langsung membagikan bukti ke WhatsApp, mengunduh gambar (.png), atau mencetaknya. Bila berstatus Verifikasi/Belum Terdaftar, hubungi kader Posyandu dusun.',
    },
];

type FaqTopic = 'all' | 'cek' | 'privasi' | 'siklus';

interface FaqEntry {
    id: string;
    topic: Exclude<FaqTopic, 'all'>;
    topicLabel: string;
    q: string;
    a: string;
}

const topicFilters: { key: FaqTopic; label: string }[] = [
    { key: 'all', label: 'Semua Topik' },
    { key: 'cek', label: 'Pengecekan NIK' },
    { key: 'privasi', label: 'Privasi & Keamanan' },
    { key: 'siklus', label: 'Siklus MBG' },
];

const faqs: FaqEntry[] = [
    {
        id: 'masking',
        topic: 'privasi',
        topicLabel: 'Privasi',
        q: 'Mengapa nama dan sebagian digit NIK saya disamarkan?',
        a: 'Untuk menjaga privasi dan keamanan data kependudukan warga, portal publik hanya menampilkan inisial nama tersamarkan, 4 digit awal & akhir NIK, kategori kepesertaan, serta wilayah dusun tanpa data sensitif.',
    },
    {
        id: 'status-diff',
        topic: 'cek',
        topicLabel: 'Cek NIK',
        q: 'Apa perbedaan status Terdaftar Aktif, Proses Verifikasi, dan Belum Terdaftar?',
        a: 'Terdaftar Aktif berarti NIK tercatat valid sebagai penerima aktif MBG. Proses Verifikasi berarti NIK sudah ada di basis data atau arsip Master Data Ibu namun masih menunggu pemutakhiran data oleh kader dusun. Belum Terdaftar berarti NIK belum tercatat pada siklus aktif.',
    },
    {
        id: 'busui-child',
        topic: 'cek',
        topicLabel: 'Cek NIK',
        q: 'Apakah NIK anak dari Ibu Menyusui bisa dicek langsung?',
        a: 'Ya. Apabila kader sudah mencatat NIK Anak Pendamping pada data Ibu Menyusui, pengecekan dengan NIK anak akan menampilkan status Terdaftar Aktif (Anak Pendamping) tanpa menampilkan identitas pribadi ibunya.',
    },
    {
        id: 'stage-move',
        topic: 'siklus',
        topicLabel: 'Siklus MBG',
        q: 'Bagaimana jika usia anak sudah menginjak 3 tahun atau ibu baru melahirkan?',
        a: 'Kader Posyandu dusun akan memindahkan kategori penerima secara satu arah: Ibu Hamil → Ibu Menyusui → Batita → Balita. Pastikan Anda melapor saat jadwal Posyandu bulanan dengan membawa KTP/KK dan Buku KIA.',
    },
    {
        id: 'master-ibu',
        topic: 'siklus',
        topicLabel: 'Siklus MBG',
        q: 'Mengapa saat mendaftarkan anak Batita/Balita kader juga meminta NIK Ibu?',
        a: 'NIK Ibu dipakai sebagai penghubung permanen ke Master Data Ibu Desa Alastengah agar riwayat keluarga tetap rapi, mencegah data ganda, dan otomatis menyinkronkan perubahan identitas ibu ke seluruh data anaknya.',
    },
    {
        id: 'rate-limit',
        topic: 'privasi',
        topicLabel: 'Keamanan',
        q: 'Mengapa saya tidak bisa melakukan pengecekan berulang terlalu cepat?',
        a: 'Portal membatasi maksimal 12 kali pengecekan per menit dari satu perangkat untuk melindungi layanan dari akses otomatis (bot) dan menjaga server tetap responsif bagi seluruh warga.',
    },
];

const transitionHints = ['Melahirkan', 'Anak > 2 thn', 'Anak ≥ 3 thn'];

export default function PortalPanduan() {
    const [search, setSearch] = useState('');
    const [topic, setTopic] = useState<FaqTopic>('all');
    const [openId, setOpenId] = useState<string | null>(faqs[0].id);

    const filteredFaqs = useMemo(() => {
        const q = search.trim().toLowerCase();
        return faqs.filter((item) => {
            if (topic !== 'all' && item.topic !== topic) return false;
            if (!q) return true;
            return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
        });
    }, [search, topic]);

    return (
        <PortalLayout activeNav="panduan">
            <Head title="Panduan & FAQ — Posyandu Desa Alastengah" />

            {/* HERO + 3 STEPS */}
            <section className="py-8 sm:py-12">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                        className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
                    >
                        <div className="space-y-2">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#DDD7C9] text-[11.5px] font-bold text-[#1B4332]">
                                <span className="w-2 h-2 rounded-full bg-[#1B4332]" />
                                <span>Panduan Layanan Warga</span>
                            </div>
                            <h1 className="font-display font-bold text-[28px] sm:text-4xl text-[#1D211F] tracking-tight leading-tight">
                                Cara Cek Status &amp; Pertanyaan Umum
                            </h1>
                            <p className="text-sm sm:text-[15px] text-[#5C645F] max-w-2xl">
                                Ikuti 3 langkah ringkas berikut untuk memverifikasi status penerima Makan Bergizi Gratis
                                di Posyandu Desa Alastengah.
                            </p>
                        </div>

                        <Link href="/" prefetch="hover" className="portal-btn-primary shrink-0 self-start sm:self-auto">
                            <Search size={15} />
                            <span>Cek Status NIK Sekarang</span>
                        </Link>
                    </motion.div>

                    {/* 3 Steps Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {steps.map((s, idx) => (
                            <motion.div
                                key={s.num}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.28, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                                className="bg-white border border-[#DDD7C9] rounded-2xl p-5 sm:p-6 space-y-3 shadow-[0_2px_10px_-6px_rgba(27,67,50,0.08)]"
                            >
                                <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#E8F3EC] text-[#1B4332] font-mono text-sm font-extrabold">
                                    {s.num}
                                </div>
                                <h2 className="font-display font-bold text-lg text-[#1D211F]">{s.title}</h2>
                                <p className="text-sm text-[#5C645F] leading-relaxed">{s.desc}</p>
                            </motion.div>
                        ))}
                    </div>

                    {/* Visual One-Way 4-Stage Lifecycle Flow */}
                    <div className="bg-white border border-[#DDD7C9] rounded-2xl p-5 sm:p-6 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#9A6525]">
                                    Alur Kepesertaan Berjenjang
                                </div>
                                <h2 className="font-display font-bold text-xl text-[#1D211F] mt-0.5">
                                    Perpindahan Satu Arah 4 Siklus MBG
                                </h2>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4332]">
                                <ShieldCheck size={14} /> Diperbarui kader Posyandu setiap bulan
                            </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                            {PORTAL_CATEGORIES.map((cat, idx) => (
                                <div key={cat.kode} className="relative flex flex-col">
                                    <div
                                        className="flex-1 rounded-2xl p-4 border space-y-2"
                                        style={{ backgroundColor: cat.softBg, borderColor: cat.borderHex }}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className="text-[10.5px] font-bold uppercase tracking-wider"
                                                style={{ color: cat.textHex }}
                                            >
                                                {cat.stepLabel}
                                            </span>
                                            <img
                                                src={cat.img}
                                                alt={cat.name}
                                                className="w-10 h-10 object-contain rounded-lg bg-white/80 p-1"
                                            />
                                        </div>
                                        <div className="font-display font-bold text-base text-[#1D211F]">
                                            {cat.name}
                                        </div>
                                        <p className="text-xs text-[#4B534E] leading-relaxed">{cat.desc}</p>
                                    </div>

                                    {idx < transitionHints.length && (
                                        <div className="flex items-center justify-center gap-1 py-1.5 text-[11px] font-bold text-[#6A726D] md:pt-2 md:pb-0">
                                            <span>{transitionHints[idx]}</span>
                                            <ArrowRight size={12} className="text-[#1B4332]" />
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* INTERACTIVE FAQ SECTION */}
            <section className="py-10 sm:py-14 border-t border-[#DDD7C9] bg-[#FAF8F4]/75">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
                    <div className="space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#9A6525]">
                            Tanya Jawab
                        </div>
                        <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D211F]">
                            Pertanyaan yang Sering Diajukan (FAQ)
                        </h2>
                    </div>

                    {/* Instant Search + Topic Filter Pills */}
                    <div className="bg-white border border-[#DDD7C9] rounded-2xl p-3.5 sm:p-4 space-y-3">
                        <div className="relative">
                            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A827D]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder='Cari kata kunci, misal "anak", "privasi", "verifikasi"...'
                                className="w-full h-11 pl-10 pr-9 rounded-xl border border-[#DDD7C9] bg-[#FAF8F4] focus:bg-white focus:border-[#1B4332] text-sm text-[#1D211F] outline-none transition-colors"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    aria-label="Hapus pencarian FAQ"
                                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#7A827D] hover:text-[#1D211F] cursor-pointer"
                                >
                                    <X size={15} />
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-1.5 overflow-x-auto mbg-no-scrollbar pb-0.5">
                            {topicFilters.map((tf) => {
                                const isActive = topic === tf.key;
                                return (
                                    <button
                                        key={tf.key}
                                        type="button"
                                        onClick={() => setTopic(tf.key)}
                                        className={`relative px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                                            isActive ? 'text-white' : 'text-[#5C645F] hover:text-[#1D211F]'
                                        }`}
                                    >
                                        {isActive && (
                                            <motion.span
                                                layoutId="panduan-topic-pill"
                                                transition={{ type: 'spring', stiffness: 440, damping: 35 }}
                                                className="absolute inset-0 rounded-xl bg-[#1B4332]"
                                            />
                                        )}
                                        <span className="relative z-10">{tf.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Smooth Animated Accordion List */}
                    <div className="space-y-2.5">
                        {filteredFaqs.length === 0 ? (
                            <div className="bg-white border border-[#DDD7C9] rounded-2xl p-8 text-center space-y-2">
                                <p className="text-sm font-semibold text-[#4B534E]">
                                    Tidak ditemukan pertanyaan yang cocok dengan &ldquo;{search}&rdquo;.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch('');
                                        setTopic('all');
                                    }}
                                    className="text-xs font-bold text-[#1B4332] hover:underline cursor-pointer"
                                >
                                    Tampilkan semua pertanyaan
                                </button>
                            </div>
                        ) : (
                            filteredFaqs.map((item) => {
                                const isOpen = openId === item.id;
                                return (
                                    <div
                                        key={item.id}
                                        className={`bg-white border rounded-2xl overflow-hidden transition-colors ${
                                            isOpen ? 'border-[#1B4332]/45 shadow-xs' : 'border-[#DDD7C9]'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            aria-expanded={isOpen}
                                            onClick={() => setOpenId(isOpen ? null : item.id)}
                                            className="w-full px-5 py-4 text-left flex items-start justify-between gap-3 cursor-pointer"
                                        >
                                            <div className="space-y-1 min-w-0">
                                                <span className="inline-block px-2 py-0.5 rounded-md bg-[#F2EFE7] text-[#5C645F] text-[10px] font-bold uppercase tracking-wider">
                                                    {item.topicLabel}
                                                </span>
                                                <div className="text-sm sm:text-[15px] font-bold text-[#1D211F] leading-snug">
                                                    {item.q}
                                                </div>
                                            </div>
                                            <motion.span
                                                animate={{ rotate: isOpen ? 180 : 0 }}
                                                transition={{ duration: 0.2 }}
                                                className="p-1 rounded-lg bg-[#FAF8F4] text-[#5C645F] shrink-0 mt-1"
                                            >
                                                <ChevronDown size={17} />
                                            </motion.span>
                                        </button>

                                        <AnimatePresence initial={false}>
                                            {isOpen && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                                    className="overflow-hidden"
                                                >
                                                    <div className="px-5 pb-4 pt-1 border-t border-[#F0ECE2] text-sm text-[#4B534E] leading-relaxed">
                                                        {item.a}
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </section>
        </PortalLayout>
    );
}
