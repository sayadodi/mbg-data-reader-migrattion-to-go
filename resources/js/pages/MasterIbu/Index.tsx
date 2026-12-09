import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Edit3,
    GitBranch,
    Loader2,
    MapPin,
    Plus,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldAlert,
    SlidersHorizontal,
    Trash2,
    X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import ConfirmDialog from '../../components/ConfirmDialog';
import CopyNikButton from '../../components/CopyNikButton';
import DateInputID from '../../components/DateInputID';
import MasterIbuRelationModal, { type MasterIbuItem } from '../../components/MasterIbuRelationModal';
import NikInput from '../../components/NikInput';
import TableLoadingBar from '../../components/TableLoadingBar';
import { useExactNikCheck } from '../../hooks/useExactNikCheck';
import AdminLayout from '../../layouts/AdminLayout';
import { formatAge, formatIsoDateShort, formatNikGroups } from '../../lib/validation';
import type { DusunOption, SharedPageProps } from '../../types/mbg';

interface Props {
    items: MasterIbuItem[];
    pagination: {
        current_page: number;
        last_page: number;
        per_page: number;
        total: number;
        from: number;
        to: number;
    };
    filters: {
        search: string;
        dusun_id: number;
        status: string;
        per_page: number;
    };
    status_counts: {
        all: number;
        aktif: number;
        anak: number;
        bebas: number;
        invalid: number;
    };
    dusuns: DusunOption[];
}

const inputCls =
    'block w-full min-w-0 max-w-full h-[44px] sm:h-[40px] px-3 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-white dark:bg-[#131615] text-base sm:text-sm text-[#1D211F] dark:text-[#F1EFEA] outline-none focus:border-[#1B4332] dark:focus:border-emerald-400 transition-colors disabled:opacity-60 box-border';

export default function MasterIbuIndex({ items, pagination, filters, status_counts, dusuns }: Props) {
    const { props } = usePage<SharedPageProps>();
    const routes = props.routes;
    const baseUrl = routes.masterIbu ?? '/';
    const filterUrl = routes.masterIbuFilter ?? baseUrl;
    const syncUrl = routes.masterIbuSync ?? baseUrl;
    const user = props.auth?.user;
    const isPetugas = user?.role === 'petugas_dusun';

    const [searchText, setSearchText] = useState(filters.search || '');
    const [isFiltering, setIsFiltering] = useState(false);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [editing, setEditing] = useState<MasterIbuItem | null>(null);
    const [relationItem, setRelationItem] = useState<MasterIbuItem | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<MasterIbuItem | null>(null);
    const [deleting, setDeleting] = useState(false);

    const statusCounts = status_counts || { all: pagination.total, aktif: 0, anak: 0, bebas: 0, invalid: 0 };
    const activeDusunName =
        dusuns.find((d) => d.id === (filters.dusun_id || (isPetugas ? user?.dusun_id : 0)))?.nama || null;
    const extraFilterCount =
        (!isPetugas && filters.dusun_id > 0 ? 1 : 0) + (filters.per_page && filters.per_page !== 15 ? 1 : 0);
    const hasAnyActiveFilter =
        Boolean(searchText.trim()) || Boolean(filters.status) || (!isPetugas && filters.dusun_id > 0);

    const form = useForm({
        dusun_id: isPetugas && user?.dusun_id ? user.dusun_id : filters.dusun_id || dusuns[0]?.id || 0,
        nik: '',
        nama: '',
        tanggal_lahir: '',
    });

    const filtersRef = useRef(filters);
    filtersRef.current = filters;
    const searchTextRef = useRef(searchText);
    searchTextRef.current = searchText;

    const applyFilters = useCallback(
        (patch: Partial<typeof filters & { page?: number }>) => {
            const cur = filtersRef.current;
            router.post(
                filterUrl,
                {
                    search: patch.search !== undefined ? patch.search : searchTextRef.current,
                    dusun_id: patch.dusun_id !== undefined ? patch.dusun_id : cur.dusun_id,
                    status: patch.status !== undefined ? patch.status : cur.status || '',
                    per_page: patch.per_page !== undefined ? patch.per_page : cur.per_page,
                    page: patch.page !== undefined ? patch.page : 1,
                },
                {
                    only: ['items', 'pagination', 'filters', 'status_counts'],
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                    onStart: () => setIsFiltering(true),
                    onFinish: () => setIsFiltering(false),
                },
            );
        },
        [filterUrl],
    );

    const resetAllFilters = () => {
        setSearchText('');
        applyFilters({
            search: '',
            status: '',
            dusun_id: isPetugas && user?.dusun_id ? user.dusun_id : 0,
            page: 1,
        });
    };

    // Debounced live search (280ms)
    useEffect(() => {
        if (searchText === (filtersRef.current.search || '')) return;
        const timer = window.setTimeout(() => {
            applyFilters({ search: searchText, page: 1 });
        }, 280);
        return () => window.clearTimeout(timer);
    }, [searchText, applyFilters]);

    // Sync local search input if URL query changes externally (e.g. from Command Palette)
    useEffect(() => {
        setSearchText(filters.search || '');
    }, [filters.search]);

    // Escape closes drawer (blocked while saving)
    useEffect(() => {
        if (!drawerOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !form.processing) setDrawerOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [drawerOpen, form.processing]);

    const handleSync = () => {
        setSyncing(true);
        router.post(syncUrl, {}, { onFinish: () => setSyncing(false) });
    };

    const openCreate = () => {
        setEditing(null);
        form.clearErrors();
        form.setData({
            dusun_id: isPetugas && user?.dusun_id ? user.dusun_id : filters.dusun_id || dusuns[0]?.id || 0,
            nik: '',
            nama: '',
            tanggal_lahir: '',
        });
        setDrawerOpen(true);
    };

    const openEdit = (item: MasterIbuItem) => {
        setEditing(item);
        form.clearErrors();
        form.setData({
            dusun_id: item.dusun_id,
            nik: item.nik,
            nama: item.nama,
            tanggal_lahir: item.tanggal_lahir || '',
        });
        setDrawerOpen(true);
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`${baseUrl}/${editing.id}`, {
                preserveScroll: true,
                onSuccess: () => setDrawerOpen(false),
            });
        } else {
            form.post(baseUrl, {
                preserveScroll: true,
                onSuccess: () => setDrawerOpen(false),
            });
        }
    };

    const handleDelete = (item: MasterIbuItem) => {
        setDeleteTarget(item);
    };

    const confirmDelete = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`${baseUrl}/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    };

    const formAge = useMemo(() => formatAge(form.data.tanggal_lahir), [form.data.tanggal_lahir]);
    const nikCheck = useExactNikCheck(form.data.nik, drawerOpen, editing?.nik);
    const isDuplicateMasterNik = Boolean(nikCheck.masterIbu);

    const rowActionsRef = useRef({ openEdit, handleDelete, setRelationItem });
    rowActionsRef.current = { openEdit, handleDelete, setRelationItem };

    const desktopRows = useMemo(
        () =>
            items.map((item) => {
                const age = formatAge(item.tanggal_lahir);
                const hasRelations = Boolean(item.active_status) || item.children_count > 0;
                const activeBadgeCls =
                    item.active_detail?.kategori_kode === 'bumil'
                        ? 'bg-[#FCECEF] text-[#9E213C] dark:bg-rose-500/15 dark:text-rose-300 hover:ring-[#9E213C]/25'
                        : item.active_detail?.kategori_kode === 'busui'
                          ? 'bg-[#F4ECF9] text-[#623082] dark:bg-purple-500/15 dark:text-purple-300 hover:ring-[#623082]/25'
                          : 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300 hover:ring-[#1B4332]/25';
                return (
                    <tr key={item.id} className="hover:bg-[#FAF8F4] dark:hover:bg-white/[0.02] transition-colors">
                        <td className="px-5 py-3.5">
                            <div className="flex flex-col items-start">
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.openEdit(item)}
                                    className="text-left font-bold text-[#1D211F] dark:text-white hover:text-[#1B4332] dark:hover:text-emerald-300 transition-colors cursor-pointer"
                                >
                                    {item.nama}
                                </button>
                                <div className="text-xs font-mono text-[#646B66] dark:text-[#98A29D] flex items-center gap-1 mt-0.5 flex-wrap">
                                    <span>{formatNikGroups(item.nik)}</span>
                                    <CopyNikButton nik={item.nik} />
                                    {item.has_invalid_nik && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300 text-[10px] font-sans font-bold">
                                            <AlertTriangle size={10} /> NIK Invalid
                                        </span>
                                    )}
                                </div>
                            </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-[#4B534E] dark:text-[#B4BDB8]">
                            {item.dusun_nama}
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums">
                            <div className="font-semibold text-[#1D211F] dark:text-[#E5E3DD]">
                                {item.tanggal_lahir
                                    ? formatIsoDateShort(item.tanggal_lahir) || item.tanggal_lahir
                                    : '-'}
                            </div>
                            {age && <div className="text-[#646B66] dark:text-[#98A29D]">Usia {age.text}</div>}
                        </td>
                        <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                                {item.active_status && (
                                    <button
                                        type="button"
                                        onClick={() => rowActionsRef.current.setRelationItem(item)}
                                        title="Klik untuk melihat peta relasi keluarga"
                                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full hover:ring-2 transition-all cursor-pointer ${activeBadgeCls}`}
                                    >
                                        <GitBranch size={11} />
                                        <span>Aktif: {item.active_status}</span>
                                    </button>
                                )}
                                {item.children_count > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => rowActionsRef.current.setRelationItem(item)}
                                        title="Klik untuk melihat daftar anak terhubung"
                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EAF2F8] text-[#1D5B79] dark:bg-sky-500/15 dark:text-sky-300 hover:ring-2 hover:ring-[#1D5B79]/25 transition-all cursor-pointer"
                                    >
                                        <GitBranch size={11} />
                                        <span>{item.children_count} Anak Terhubung</span>
                                    </button>
                                )}
                                {!hasRelations && (
                                    <button
                                        type="button"
                                        onClick={() => rowActionsRef.current.setRelationItem(item)}
                                        className="text-[#7A827D] hover:text-[#1B4332] dark:hover:text-emerald-300 font-medium hover:underline cursor-pointer"
                                    >
                                        Arsip bebas
                                    </button>
                                )}
                            </div>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.setRelationItem(item)}
                                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                        hasRelations
                                            ? 'text-[#1B4332] dark:text-emerald-300 bg-[#E8F3EC]/70 dark:bg-emerald-500/10 hover:bg-[#E8F3EC] dark:hover:bg-emerald-500/20'
                                            : 'text-[#646B66] dark:text-[#98A29D] hover:bg-[#F2EFE7] dark:hover:bg-white/10'
                                    }`}
                                    title="Lihat Peta Relasi (ERD)"
                                >
                                    <GitBranch size={15} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.openEdit(item)}
                                    className="p-1.5 rounded-lg text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/10 cursor-pointer"
                                    title="Edit (+Cascade ke Anak)"
                                >
                                    <Edit3 size={15} />
                                </button>
                                <button
                                    type="button"
                                    disabled={!item.can_delete}
                                    onClick={() => rowActionsRef.current.handleDelete(item)}
                                    className="p-1.5 rounded-lg text-[#A63A32] dark:text-rose-400 hover:bg-[#FBECEB] dark:hover:bg-rose-500/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    title={
                                        item.can_delete
                                            ? 'Hapus arsip'
                                            : 'Terkunci karena masih terhubung dengan penerima/anak'
                                    }
                                >
                                    <Trash2 size={15} />
                                </button>
                            </div>
                        </td>
                    </tr>
                );
            }),
        [items],
    );

    const mobileCards = useMemo(
        () =>
            items.map((item) => {
                const age = formatAge(item.tanggal_lahir);
                const hasRelations = Boolean(item.active_status) || item.children_count > 0;
                const activeBadgeCls =
                    item.active_detail?.kategori_kode === 'bumil'
                        ? 'bg-[#FCECEF] text-[#9E213C] dark:bg-rose-500/15 dark:text-rose-300'
                        : item.active_detail?.kategori_kode === 'busui'
                          ? 'bg-[#F4ECF9] text-[#623082] dark:bg-purple-500/15 dark:text-purple-300'
                          : 'bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300';
                return (
                    <div
                        key={item.id}
                        className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 space-y-2.5"
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="font-bold text-[#1D211F] dark:text-white leading-snug">{item.nama}</div>
                                <div className="text-xs font-mono text-[#646B66] dark:text-[#98A29D] flex flex-wrap items-center gap-1 mt-0.5">
                                    <span>{formatNikGroups(item.nik)}</span>
                                    <CopyNikButton nik={item.nik} />
                                    {item.has_invalid_nik && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FBECEB] text-[#A63A32] dark:bg-rose-500/15 dark:text-rose-300 text-[10px] font-sans font-bold">
                                            <AlertTriangle size={10} /> Invalid
                                        </span>
                                    )}
                                </div>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#F2EFE7] dark:bg-[#262D29] text-[#4B534E] dark:text-[#B4BDB8] shrink-0">
                                {item.dusun_nama}
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B534E] dark:text-[#B4BDB8]">
                            <span className="tabular-nums">
                                Lahir:{' '}
                                {item.tanggal_lahir
                                    ? formatIsoDateShort(item.tanggal_lahir) || item.tanggal_lahir
                                    : '-'}
                                {age ? ` (${age.text})` : ''}
                            </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            {item.active_status && (
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.setRelationItem(item)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer ${activeBadgeCls}`}
                                >
                                    <GitBranch size={11} />
                                    <span>Aktif: {item.active_status}</span>
                                </button>
                            )}
                            {item.children_count > 0 && (
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.setRelationItem(item)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF2F8] text-[#1D5B79] dark:bg-sky-500/15 dark:text-sky-300 cursor-pointer"
                                >
                                    <GitBranch size={11} />
                                    <span>{item.children_count} Anak Terhubung</span>
                                </button>
                            )}
                            {!hasRelations && (
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.setRelationItem(item)}
                                    className="text-[#7A827D] font-medium cursor-pointer"
                                >
                                    Arsip bebas
                                </button>
                            )}
                        </div>

                        <div className="pt-2.5 border-t border-[#ECE8DE] dark:border-[#2C332F] flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => rowActionsRef.current.setRelationItem(item)}
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                                    hasRelations
                                        ? 'bg-[#E8F3EC] dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300'
                                        : 'bg-[#F7F5F0] dark:bg-[#131615] text-[#646B66] dark:text-[#98A29D] border border-[#E4DFD3] dark:border-[#2C332F]'
                                }`}
                            >
                                <GitBranch size={13} />
                                <span>Relasi</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => rowActionsRef.current.openEdit(item)}
                                className="flex-1 py-2 rounded-xl bg-[#F2EFE7] dark:bg-[#262D29] text-xs font-bold text-[#1D211F] dark:text-[#F1EFEA] cursor-pointer"
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                disabled={!item.can_delete}
                                onClick={() => rowActionsRef.current.handleDelete(item)}
                                className="px-3.5 py-2 rounded-xl bg-[#FBECEB] dark:bg-rose-500/15 text-[#A63A32] dark:text-rose-300 text-xs font-bold disabled:opacity-35 cursor-pointer"
                            >
                                Hapus
                            </button>
                        </div>
                    </div>
                );
            }),
        [items],
    );

    return (
        <AdminLayout
            title="Master Data Ibu"
            subtitle="Arsip permanen identitas Ibu untuk auto-isi & cascade data anak Batita/Balita"
            activePath="/master-ibu"
        >
            <Head title="Master Data Ibu — MBG DataReader" />

            <div className="space-y-4">
                {/* Unified Command Card: 1-Column Search + Actions + Segmented Relation Filter */}
                <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(27,67,50,0.04)]">
                    <div className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <div className="relative flex-1 min-w-0">
                            {isFiltering ? (
                                <Loader2
                                    size={16}
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1B4332] dark:text-emerald-400 animate-spin"
                                />
                            ) : (
                                <Search
                                    size={16}
                                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7A827D]"
                                />
                            )}
                            <input
                                type="text"
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                placeholder="Cari nama lengkap atau 16 digit NIK ibu..."
                                className="w-full h-11 sm:h-10 pl-10 pr-9 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-base sm:text-sm text-[#1D211F] dark:text-[#F1EFEA] placeholder:text-[#7A827D] outline-none focus:bg-white dark:focus:bg-[#131615] focus:border-[#1B4332] dark:focus:border-emerald-400 focus:ring-2 focus:ring-[#1B4332]/10 dark:focus:ring-emerald-400/15 transition-all"
                            />
                            {searchText && (
                                <button
                                    type="button"
                                    onClick={() => setSearchText('')}
                                    aria-label="Hapus pencarian"
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#7A827D] hover:text-[#1D211F] dark:hover:text-white cursor-pointer"
                                >
                                    <X size={15} />
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => setFiltersOpen((prev) => !prev)}
                                aria-expanded={filtersOpen}
                                className={`inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                                    filtersOpen || extraFilterCount > 0
                                        ? 'border-[#1B4332]/45 bg-[#E8F3EC]/70 text-[#1B4332] dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                                        : 'border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] text-[#4B534E] dark:text-[#B4BDB8] hover:border-[#1B4332]/40'
                                }`}
                            >
                                <SlidersHorizontal size={14} />
                                <span>Filter</span>
                                {extraFilterCount > 0 && (
                                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#1B4332] dark:bg-emerald-400 text-white dark:text-[#0E1914] text-[10px] font-extrabold tabular-nums">
                                        {extraFilterCount}
                                    </span>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={handleSync}
                                disabled={syncing}
                                className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] text-xs font-bold text-[#4B534E] dark:text-[#E5E3DD] hover:border-[#1B4332]/45 transition-colors cursor-pointer"
                                title="Tarik dan sinkronkan seluruh identitas ibu dari penerima aktif"
                            >
                                <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
                                <span className="hidden sm:inline">{syncing ? 'Sinkron...' : 'Sinkron'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={openCreate}
                                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-[#0E1914] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                            >
                                <Plus size={15} />
                                <span>Tambah Ibu</span>
                            </button>
                        </div>
                    </div>

                    {/* Collapsible Secondary Filters */}
                    <AnimatePresence initial={false}>
                        {filtersOpen && (
                            <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                className="overflow-hidden border-t border-[#ECE8DE] dark:border-[#2C332F] bg-[#FAF8F4]/70 dark:bg-[#131615]/50"
                            >
                                <div className="p-3 sm:px-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#7A827D] mb-1">
                                            Posyandu / Dusun
                                        </label>
                                        <select
                                            disabled={isPetugas}
                                            value={filters.dusun_id || 0}
                                            onChange={(e) => applyFilters({ dusun_id: Number(e.target.value) })}
                                            className="w-full h-10 px-3 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] text-base sm:text-xs font-semibold text-[#1D211F] dark:text-[#F1EFEA] disabled:opacity-60 outline-none focus:border-[#1B4332]"
                                        >
                                            {!isPetugas && <option value={0}>Semua Posyandu / Dusun</option>}
                                            {dusuns.map((d) => (
                                                <option key={d.id} value={d.id}>
                                                    {d.nama}
                                                </option>
                                            ))}
                                        </select>
                                        {form.errors.dusun_id && (
                                            <p className="text-xs text-[#A63A32] mt-1">{form.errors.dusun_id}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#7A827D] mb-1">
                                            Baris per Halaman
                                        </label>
                                        <select
                                            value={filters.per_page || 15}
                                            onChange={(e) => applyFilters({ per_page: Number(e.target.value) })}
                                            className="w-full h-10 px-3 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] text-base sm:text-xs font-semibold text-[#1D211F] dark:text-[#F1EFEA] outline-none focus:border-[#1B4332]"
                                        >
                                            {[15, 30, 50, 100].map((n) => (
                                                <option key={n} value={n}>
                                                    {n} arsip / halaman
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Segmented Relation Status Strip */}
                    <div className="px-3 sm:px-3.5 py-2.5 border-t border-[#ECE8DE] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615]/80 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFECE3]/85 dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] overflow-x-auto mbg-no-scrollbar max-w-full">
                            {[
                                {
                                    key: '',
                                    label: 'Semua',
                                    count: statusCounts.all,
                                    dotCls: 'bg-[#1D211F] dark:bg-[#F1EFEA]',
                                    activeBgCls:
                                        'bg-white dark:bg-[#262D29] shadow-xs ring-1 ring-[#DFD9CC] dark:ring-[#3A443E]',
                                    activeTextCls: 'text-[#1D211F] dark:text-white',
                                    activeCountCls: 'bg-[#1D211F] text-white dark:bg-[#F1EFEA] dark:text-[#131615]',
                                },
                                {
                                    key: 'aktif',
                                    label: 'Aktif Bumil/Busui',
                                    count: statusCounts.aktif,
                                    dotCls: 'bg-[#1B4332] dark:bg-emerald-400',
                                    activeBgCls:
                                        'bg-[#E8F3EC] dark:bg-emerald-500/20 shadow-xs ring-1 ring-[#1B4332]/25 dark:ring-emerald-500/40',
                                    activeTextCls: 'text-[#1B4332] dark:text-emerald-200',
                                    activeCountCls: 'bg-[#1B4332] text-white dark:bg-emerald-400 dark:text-[#0E1914]',
                                },
                                {
                                    key: 'anak',
                                    label: 'Punya Anak',
                                    count: statusCounts.anak,
                                    dotCls: 'bg-[#1D5B79] dark:bg-sky-400',
                                    activeBgCls:
                                        'bg-[#EAF2F8] dark:bg-sky-500/20 shadow-xs ring-1 ring-sky-300 dark:ring-sky-500/40',
                                    activeTextCls: 'text-[#1D5B79] dark:text-sky-200',
                                    activeCountCls: 'bg-[#1D5B79] text-white dark:bg-sky-400 dark:text-[#0E1914]',
                                },
                                {
                                    key: 'bebas',
                                    label: 'Arsip Bebas',
                                    count: statusCounts.bebas,
                                    dotCls: 'bg-[#7A827D]',
                                    activeBgCls:
                                        'bg-white dark:bg-[#262D29] shadow-xs ring-1 ring-[#DFD9CC] dark:ring-[#3A443E]',
                                    activeTextCls: 'text-[#4B534E] dark:text-[#E5E3DD]',
                                    activeCountCls: 'bg-[#646B66] text-white',
                                },
                                {
                                    key: 'invalid',
                                    label: 'NIK Invalid',
                                    count: statusCounts.invalid,
                                    dotCls: 'bg-[#C53030]',
                                    activeBgCls:
                                        'bg-[#FFF5F5] dark:bg-rose-500/20 shadow-xs ring-1 ring-rose-300 dark:ring-rose-500/40',
                                    activeTextCls: 'text-[#A63A32] dark:text-rose-200',
                                    activeCountCls: 'bg-[#C53030] text-white',
                                },
                            ].map((tab) => {
                                const active = (filters.status || '') === tab.key;
                                return (
                                    <button
                                        key={tab.key || 'all'}
                                        type="button"
                                        onClick={() => applyFilters({ status: tab.key })}
                                        className={`relative shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                            active
                                                ? tab.activeTextCls
                                                : 'text-[#5C645F] dark:text-[#98A29D] hover:text-[#1D211F] dark:hover:text-white'
                                        }`}
                                    >
                                        {active && (
                                            <motion.span
                                                layoutId="masteribu-status-pill"
                                                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                                                className={`absolute inset-0 rounded-lg ${tab.activeBgCls}`}
                                            />
                                        )}
                                        <span className={`relative z-10 w-1.5 h-1.5 rounded-full ${tab.dotCls}`} />
                                        <span className="relative z-10">{tab.label}</span>
                                        <span
                                            className={`relative z-10 px-1.5 py-0.5 rounded-md text-[10.5px] leading-none font-extrabold tabular-nums transition-colors ${
                                                active
                                                    ? tab.activeCountCls
                                                    : 'bg-black/[0.06] dark:bg-white/10 text-[#4B534E] dark:text-[#B4BDB8]'
                                            }`}
                                        >
                                            {tab.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            {activeDusunName && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] font-semibold text-[#4B534E] dark:text-[#B4BDB8]">
                                    <MapPin size={11} className="text-[#1B4332] dark:text-emerald-400" />
                                    <span>{activeDusunName}</span>
                                </span>
                            )}
                            {hasAnyActiveFilter && (
                                <button
                                    type="button"
                                    onClick={resetAllFilters}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[#1B4332] dark:text-emerald-300 font-bold hover:bg-[#E8F3EC] dark:hover:bg-emerald-500/15 transition-colors cursor-pointer"
                                >
                                    <RotateCcw size={11} />
                                    <span>Reset</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Desktop Table (>= md) */}
                <div
                    className={`hidden md:block bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden transition-opacity duration-150 ${
                        isFiltering ? 'opacity-85' : 'opacity-100'
                    }`}
                >
                    <TableLoadingBar active={isFiltering} />
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-[#F7F5F0] dark:bg-[#131615] text-left text-[11px] uppercase tracking-wider text-[#646B66] dark:text-[#98A29D] border-b border-[#E4DFD3] dark:border-[#2C332F]">
                                    <th className="px-5 py-3 font-semibold">Nama &amp; NIK Ibu</th>
                                    <th className="px-4 py-3 font-semibold">Posyandu</th>
                                    <th className="px-4 py-3 font-semibold">Tgl Lahir &amp; Usia</th>
                                    <th className="px-4 py-3 font-semibold">Status &amp; Keterkaitan</th>
                                    <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                                {items.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-5 py-12 text-center">
                                            <div className="flex flex-col items-center gap-2.5 max-w-sm mx-auto">
                                                <p className="text-sm text-[#646B66] dark:text-[#98A29D]">
                                                    Belum ada arsip Master Data Ibu yang sesuai filter. Klik{' '}
                                                    <strong>Sinkron</strong> untuk menarik dari penerima aktif.
                                                </p>
                                                {hasAnyActiveFilter && (
                                                    <button
                                                        type="button"
                                                        onClick={resetAllFilters}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] text-xs font-bold text-[#1B4332] dark:text-emerald-300 hover:border-[#1B4332]/40 cursor-pointer"
                                                    >
                                                        <RotateCcw size={12} /> Tampilkan Semua Arsip
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    desktopRows
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Mobile Master Ibu Cards (< md, zero horizontal scroll) */}
                <div className="md:hidden space-y-2.5">
                    <div className="rounded-full overflow-hidden">
                        <TableLoadingBar active={isFiltering} />
                    </div>
                    {items.length === 0 ? (
                        <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-6 text-center space-y-2.5">
                            <p className="text-sm text-[#646B66] dark:text-[#98A29D]">
                                Belum ada arsip Master Data Ibu yang sesuai filter.
                            </p>
                            {hasAnyActiveFilter && (
                                <button
                                    type="button"
                                    onClick={resetAllFilters}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F3EC] dark:bg-emerald-500/15 text-xs font-bold text-[#1B4332] dark:text-emerald-300 cursor-pointer"
                                >
                                    <RotateCcw size={12} /> Tampilkan Semua Arsip
                                </button>
                            )}
                        </div>
                    ) : (
                        mobileCards
                    )}
                </div>

                {pagination.total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#646B66] dark:text-[#98A29D]">
                        <span className="tabular-nums">
                            Menampilkan{' '}
                            <strong className="text-[#1D211F] dark:text-[#F1EFEA]">{pagination.from}</strong>–
                            <strong className="text-[#1D211F] dark:text-[#F1EFEA]">{pagination.to}</strong> dari{' '}
                            <strong className="text-[#1D211F] dark:text-[#F1EFEA]">{pagination.total}</strong> arsip
                        </span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={pagination.current_page <= 1}
                                onClick={() => applyFilters({ page: pagination.current_page - 1 })}
                                className="px-3 py-1.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] disabled:opacity-40 cursor-pointer"
                            >
                                Sebelumnya
                            </button>
                            <span className="px-2 font-semibold text-[#1D211F] dark:text-[#F1EFEA] tabular-nums">
                                {pagination.current_page} / {pagination.last_page}
                            </span>
                            <button
                                type="button"
                                disabled={pagination.current_page >= pagination.last_page}
                                onClick={() => applyFilters({ page: pagination.current_page + 1 })}
                                className="px-3 py-1.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] disabled:opacity-40 cursor-pointer"
                            >
                                Berikutnya
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Visual ERD / Family Relation Tree Modal */}
            <MasterIbuRelationModal
                item={relationItem}
                onClose={() => setRelationItem(null)}
                onEdit={(it) => {
                    setRelationItem(null);
                    openEdit(it);
                }}
            />

            {/* Modern Confirm Dialog for Delete */}
            <ConfirmDialog
                open={Boolean(deleteTarget)}
                title="Hapus Arsip Master Ibu?"
                description="Arsip identitas ibu ini akan dihapus dari Master Data Ibu. Tindakan ini tidak dapat dibatalkan."
                detail={deleteTarget ? `${deleteTarget.nama} • ${formatNikGroups(deleteTarget.nik)}` : undefined}
                confirmLabel="Ya, Hapus Arsip"
                processing={deleting}
                onConfirm={confirmDelete}
                onClose={() => setDeleteTarget(null)}
            />

            {/* Right Slide-Over Drawer for Master Ibu */}
            <AnimatePresence>
                {drawerOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
                        onClick={() => {
                            if (!form.processing) setDrawerOpen(false);
                        }}
                        role="dialog"
                        aria-modal="true"
                        aria-label={editing ? 'Edit Master Ibu' : 'Tambah Master Ibu'}
                    >
                        <motion.div
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                            className="w-full max-w-md bg-[#FAF8F4] dark:bg-[#1A1E1C] border-l border-[#E4DFD3] dark:border-[#2C332F] shadow-2xl h-dvh flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-6 py-4 bg-white dark:bg-[#1A1E1C] border-b border-[#E4DFD3] dark:border-[#2C332F] flex items-center justify-between">
                                <div>
                                    <h2 className="text-base font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                        {editing ? 'Edit Master Ibu' : 'Tambah Master Ibu'}
                                    </h2>
                                    <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                        {editing ? formatNikGroups(editing.nik) : 'Arsip permanen identitas ibu'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={form.processing}
                                    onClick={() => setDrawerOpen(false)}
                                    aria-label="Tutup panel Master Ibu"
                                    className="p-1.5 rounded-lg text-[#646B66] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-40"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form
                                key={editing ? `edit-${editing.id}` : 'create'}
                                id="master-ibu-form"
                                onSubmit={submit}
                                className="flex-1 overflow-y-auto p-6 space-y-4"
                            >
                                <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 space-y-4 overflow-hidden">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-full bg-[#1B4332] dark:bg-emerald-500 text-white dark:text-[#0E1914] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                            1
                                        </span>
                                        <span className="text-xs font-bold uppercase tracking-wider text-[#1D211F] dark:text-[#F1EFEA]">
                                            Identitas Dasar Ibu
                                        </span>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                            Nama Ibu *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={form.data.nama}
                                            onChange={(e) => form.setData('nama', e.target.value)}
                                            placeholder="Masukkan nama lengkap ibu sesuai KTP/KK"
                                            className={inputCls}
                                        />
                                        {form.errors.nama && (
                                            <p className="text-xs text-[#A63A32] mt-1">{form.errors.nama}</p>
                                        )}
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD]">
                                                Tanggal Lahir Ibu
                                            </label>
                                            {formAge && (
                                                <span className="text-[11px] font-semibold text-[#1B4332] dark:text-emerald-300 bg-[#E8F3EC] dark:bg-emerald-500/15 px-2 py-0.5 rounded-full">
                                                    Usia {formAge.text}
                                                </span>
                                            )}
                                        </div>
                                        <DateInputID
                                            value={form.data.tanggal_lahir}
                                            onChange={(iso) => form.setData('tanggal_lahir', iso)}
                                            className={inputCls}
                                        />
                                        {form.errors.tanggal_lahir && (
                                            <p className="text-xs text-[#A63A32] mt-1">{form.errors.tanggal_lahir}</p>
                                        )}
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-[#1D211F] dark:text-[#E5E3DD] mb-1">
                                            Posyandu / Dusun *
                                        </label>
                                        <select
                                            disabled={isPetugas}
                                            value={form.data.dusun_id}
                                            onChange={(e) => form.setData('dusun_id', Number(e.target.value))}
                                            className={inputCls}
                                        >
                                            {dusuns.map((d) => (
                                                <option key={d.id} value={d.id}>
                                                    {d.nama}
                                                </option>
                                            ))}
                                        </select>
                                        {form.errors.dusun_id && (
                                            <p className="text-xs text-[#A63A32] mt-1">{form.errors.dusun_id}</p>
                                        )}
                                    </div>
                                </div>

                                <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-4 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="w-5 h-5 rounded-full bg-[#1B4332] dark:bg-emerald-500 text-white dark:text-[#0E1914] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                                                2
                                            </span>
                                            <span className="text-xs font-bold uppercase tracking-wider text-[#1D211F] dark:text-[#F1EFEA]">
                                                NIK Ibu &amp; Pencocokan
                                            </span>
                                        </div>
                                        <span className="text-[11px] font-mono font-bold text-[#7A827D] tabular-nums">
                                            {form.data.nik.length}/16 digit
                                        </span>
                                    </div>

                                    <NikInput
                                        required
                                        value={form.data.nik}
                                        onChange={(clean) => form.setData('nik', clean)}
                                        expectedDob={form.data.tanggal_lahir}
                                        femaleOnly
                                        showBreakdown
                                        onSyncFromNik={({ dobIso }) => form.setData('tanggal_lahir', dobIso)}
                                        className={`${inputCls} font-mono tracking-wide`}
                                    />
                                    {form.errors.nik && (
                                        <p className="text-xs text-[#A63A32] mt-1">{form.errors.nik}</p>
                                    )}

                                    {nikCheck.checking && (
                                        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#646B66] dark:text-[#98A29D]">
                                            <Loader2 size={12} className="animate-spin" /> Memeriksa keunikan NIK...
                                        </div>
                                    )}

                                    {!nikCheck.checking && nikCheck.masterIbu && (
                                        <div className="p-3 rounded-xl bg-[#FFF8F8] dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/35 space-y-2">
                                            <div className="flex items-start gap-2 text-xs text-[#A63A32] dark:text-rose-300 leading-snug">
                                                <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                                                <div>
                                                    <strong>
                                                        NIK Sudah Ada di Master Data Ibu (Cegah Data Ganda):
                                                    </strong>{' '}
                                                    {nikCheck.masterIbu.same_dusun ? (
                                                        <>
                                                            Arsip sudah tercatat atas nama{' '}
                                                            <strong>{nikCheck.masterIbu.nama}</strong> (
                                                            {nikCheck.masterIbu.dusun}). Tidak dapat membuat arsip
                                                            ganda.
                                                        </>
                                                    ) : (
                                                        <>
                                                            NIK ini sudah tercatat di Master Data Ibu wilayah{' '}
                                                            <strong>{nikCheck.masterIbu.dusun}</strong>.
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                            {nikCheck.masterIbu.same_dusun && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const targetNik = nikCheck.masterIbu!.nik;
                                                        setDrawerOpen(false);
                                                        setSearchText(targetNik);
                                                    }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C53030] hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer transition-colors"
                                                >
                                                    <Search size={12} /> Cari Arsip Ibu Ini
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {editing && (
                                    <div className="p-3.5 rounded-xl bg-[#E8F3EC]/70 dark:bg-emerald-500/10 border border-[#1B4332]/20 dark:border-emerald-500/25 text-xs text-[#1B4332] dark:text-emerald-300 leading-relaxed">
                                        Perubahan nama, NIK, atau tanggal lahir akan otomatis disinkronkan (cascade) ke
                                        anak Batita/Balita terkait.
                                    </div>
                                )}
                            </form>

                            <div className="px-6 py-4 bg-white dark:bg-[#1A1E1C] border-t border-[#E4DFD3] dark:border-[#2C332F] flex justify-end gap-2 mbg-safe-bottom">
                                <button
                                    type="button"
                                    disabled={form.processing}
                                    onClick={() => setDrawerOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] text-sm font-semibold text-[#4B534E] dark:text-[#B4BDB8] cursor-pointer disabled:opacity-40"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    form="master-ibu-form"
                                    disabled={form.processing || isDuplicateMasterNik}
                                    className="px-5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                >
                                    {form.processing
                                        ? 'Menyimpan...'
                                        : isDuplicateMasterNik
                                          ? 'NIK Sudah Terdaftar'
                                          : 'Simpan'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </AdminLayout>
    );
}
