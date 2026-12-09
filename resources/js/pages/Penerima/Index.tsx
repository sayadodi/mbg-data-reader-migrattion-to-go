import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowRightLeft,
    CheckCircle2,
    Edit3,
    Loader2,
    MapPin,
    Plus,
    RotateCcw,
    Search,
    SlidersHorizontal,
    Trash2,
    Wrench,
    X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import ConfirmDialog from '../../components/ConfirmDialog';
import CopyNikButton from '../../components/CopyNikButton';
import FloatingBulkDock from '../../components/penerima/FloatingBulkDock';
import PenerimaDrawer from '../../components/penerima/PenerimaDrawer';
import PenerimaMoveModal from '../../components/penerima/PenerimaMoveModal';
import type { MasterIbuOpt, PenerimaItem, PenerimaMoveData, PenerimaSaveData } from '../../components/penerima/types';
import TableLoadingBar from '../../components/TableLoadingBar';
import AdminLayout from '../../layouts/AdminLayout';
import { penerimaFilterPath, penerimaPath } from '../../lib/routes';
import {
    calcPregnancyInfo,
    formatAge,
    formatIsoDateShort,
    formatNikGroups,
    resolveWarningAction,
    type FocusField,
    type KategoriKode,
} from '../../lib/validation';
import type { DusunOption, GuidelineWarning, KolomDinamisItem, SharedPageProps } from '../../types/mbg';

interface Props {
    kategori: {
        id: number;
        nama: string;
        kode: KategoriKode;
        allowed_transitions: string[];
    };
    items: PenerimaItem[];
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
        jenis_kelamin: string;
        status_validasi: string;
        per_page: number;
    };
    severityCounts: {
        all: number;
        merah: number;
        kuning: number;
        valid: number;
    };
    dusuns: DusunOption[];
    koloms: KolomDinamisItem[];
    masterIbus: MasterIbuOpt[];
}

export default function PenerimaIndex({
    kategori,
    items,
    pagination,
    filters,
    severityCounts,
    dusuns,
    koloms,
    masterIbus,
}: Props) {
    const { props } = usePage<SharedPageProps>();
    const routes = props.routes;
    const baseUrl = penerimaPath(routes, kategori.kode);
    const filterUrl = penerimaFilterPath(routes, kategori.kode);
    const user = props.auth?.user;
    const isPetugas = user?.role === 'petugas_dusun';

    const [searchText, setSearchText] = useState(filters.search || '');
    const [isFiltering, setIsFiltering] = useState(false);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [selectedIds, setSelectedIds] = useState<number[]>([]);

    // Drawer Create/Edit State
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<PenerimaItem | null>(null);
    const [focusField, setFocusField] = useState<FocusField | null>(null);
    const [selectedMasterLabel, setSelectedMasterLabel] = useState<string | null>(null);

    // Move Modal State
    const [movingItem, setMovingItem] = useState<PenerimaItem | null>(null);

    // Bulk Delete All Modal State
    const [bulkAllOpen, setBulkAllOpen] = useState(false);
    const [bulkConfirmText, setBulkConfirmText] = useState('');
    const [deletingAll, setDeletingAll] = useState(false);

    // Confirm Dialog State (replaces native window.confirm)
    const [deleteTarget, setDeleteTarget] = useState<
        { kind: 'one'; item: PenerimaItem } | { kind: 'selected'; count: number } | null
    >(null);
    const [deleting, setDeleting] = useState(false);

    const defaultDusunId = isPetugas && user?.dusun_id ? user.dusun_id : filters.dusun_id || dusuns[0]?.id || 0;
    const isFemaleOnly = kategori.kode === 'bumil' || kategori.kode === 'busui';
    const activeDusunName =
        dusuns.find((d) => d.id === (filters.dusun_id || (isPetugas ? user?.dusun_id : 0)))?.nama || null;
    const extraFilterCount =
        (!isPetugas && filters.dusun_id > 0 ? 1 : 0) +
        (!isFemaleOnly && filters.jenis_kelamin ? 1 : 0) +
        (filters.per_page && filters.per_page !== 15 ? 1 : 0);
    const hasAnyActiveFilter =
        Boolean(searchText.trim()) ||
        Boolean(filters.status_validasi) ||
        (!isPetugas && filters.dusun_id > 0) ||
        Boolean(filters.jenis_kelamin);

    const resetAllFilters = () => {
        setSearchText('');
        applyFilters({
            search: '',
            status_validasi: '',
            jenis_kelamin: '',
            dusun_id: isPetugas && user?.dusun_id ? user.dusun_id : 0,
            page: 1,
        });
    };

    const saveForm = useForm<PenerimaSaveData>({
        dusun_id: defaultDusunId,
        nik: '',
        nama: '',
        tanggal_lahir: '',
        jenis_kelamin: isFemaleOnly ? 'P' : 'L',
        hpht: '',
        lila: '',
        nama_anak: '',
        nik_anak: '',
        tanggal_lahir_anak: '',
        lila_anak: '',
        nama_ibu: '',
        nik_ibu: '',
        tanggal_lahir_ibu: '',
        expected_updated_at: '',
        kolom: {},
    });

    const moveForm = useForm<PenerimaMoveData>({
        target_kategori: kategori.allowed_transitions[0] || '',
        nama_anak: '',
        nik_anak: '',
        tanggal_lahir_anak: '',
        jenis_kelamin_anak: '',
        lila_anak: '',
    });

    const filtersRef = useRef(filters);
    filtersRef.current = filters;
    const searchTextRef = useRef(searchText);
    searchTextRef.current = searchText;

    // Reset transient selection when navigating between categories
    const prevKategoriRef = useRef(kategori.kode);
    useEffect(() => {
        if (prevKategoriRef.current !== kategori.kode) {
            prevKategoriRef.current = kategori.kode;
            setSearchText(filters.search || '');
            setSelectedIds([]);
            setDrawerOpen(false);
            setMovingItem(null);
        }
    }, [kategori.kode, filters.search]);

    // Sync local search input when URL query changes externally (e.g. Command Palette or Duplicate NIK link)
    useEffect(() => {
        setSearchText(filters.search || '');
    }, [filters.search]);

    // Escape closes Bulk Delete All modal
    useEffect(() => {
        if (!bulkAllOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !deletingAll) {
                setBulkAllOpen(false);
                setBulkConfirmText('');
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [bulkAllOpen, deletingAll]);

    const applyFilters = useCallback(
        (patch: Partial<typeof filters & { page?: number }>) => {
            const cur = filtersRef.current;
            const next: Record<string, string | number> = {
                search: patch.search !== undefined ? patch.search : searchTextRef.current,
                dusun_id: patch.dusun_id !== undefined ? patch.dusun_id : cur.dusun_id,
                jenis_kelamin: patch.jenis_kelamin !== undefined ? patch.jenis_kelamin : cur.jenis_kelamin,
                status_validasi: patch.status_validasi !== undefined ? patch.status_validasi : cur.status_validasi,
                per_page: patch.per_page !== undefined ? patch.per_page : cur.per_page,
                page: patch.page !== undefined ? patch.page : 1,
            };
            setSelectedIds([]);
            router.post(filterUrl, next, {
                only: ['items', 'pagination', 'severityCounts', 'filters'],
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setIsFiltering(true),
                onFinish: () => setIsFiltering(false),
            });
        },
        [filterUrl],
    );

    // Debounced live search (280ms) — skips redundant call when matching server filter
    useEffect(() => {
        if (searchText === (filtersRef.current.search || '')) return;
        const timer = window.setTimeout(() => {
            applyFilters({ search: searchText, page: 1 });
        }, 280);
        return () => window.clearTimeout(timer);
    }, [searchText, applyFilters]);

    const openCreateDrawer = () => {
        setEditingItem(null);
        setFocusField(null);
        setSelectedMasterLabel(null);
        saveForm.clearErrors();
        saveForm.setData({
            dusun_id: defaultDusunId,
            nik: '',
            nama: '',
            tanggal_lahir: '',
            jenis_kelamin: isFemaleOnly ? 'P' : 'L',
            hpht: '',
            lila: '',
            nama_anak: '',
            nik_anak: '',
            tanggal_lahir_anak: '',
            lila_anak: '',
            nama_ibu: '',
            nik_ibu: '',
            tanggal_lahir_ibu: '',
            expected_updated_at: '',
            kolom: {},
        });
        setDrawerOpen(true);
    };

    const openEditDrawer = (item: PenerimaItem, targetField: FocusField | null = null) => {
        setEditingItem(item);
        setFocusField(targetField);
        setSelectedMasterLabel(null);
        saveForm.clearErrors();
        saveForm.setData({
            dusun_id: item.dusun_id,
            nik: item.nik,
            nama: item.nama,
            tanggal_lahir: item.tanggal_lahir,
            jenis_kelamin: item.jenis_kelamin,
            hpht: item.hpht || '',
            lila: item.lila || '',
            nama_anak: item.nama_anak || '',
            nik_anak: item.nik_anak || '',
            tanggal_lahir_anak: item.tanggal_lahir_anak || '',
            lila_anak: item.lila_anak || '',
            nama_ibu: item.nama_ibu || '',
            nik_ibu: item.nik_ibu || '',
            tanggal_lahir_ibu: item.tanggal_lahir_ibu || '',
            expected_updated_at: item.updated_at_iso || '',
            kolom: { ...item.nilai_kolom },
        });
        setDrawerOpen(true);
    };

    const editingQueueIndex = editingItem ? items.findIndex((x) => x.id === editingItem.id) : -1;

    const executeSave = (advanceToNext: boolean) => {
        if (editingItem) {
            const nextCandidateId =
                advanceToNext && editingQueueIndex >= 0 && editingQueueIndex + 1 < items.length
                    ? items[editingQueueIndex + 1].id
                    : null;

            saveForm.put(`${baseUrl}/${editingItem.id}`, {
                preserveScroll: true,
                onSuccess: (page) => {
                    if (nextCandidateId !== null) {
                        const refreshed = ((page.props as unknown as Props).items || []) as PenerimaItem[];
                        const nextItem = refreshed.find((it) => it.id === nextCandidateId);
                        if (nextItem) {
                            openEditDrawer(nextItem);
                            return;
                        }
                    }
                    setDrawerOpen(false);
                },
            });
        } else {
            saveForm.post(baseUrl, {
                preserveScroll: true,
                onSuccess: () => setDrawerOpen(false),
            });
        }
    };

    const submitSave = (e: FormEvent) => {
        e.preventDefault();
        executeSave(false);
    };

    const openMoveModal = (item: PenerimaItem, preferredTarget?: string) => {
        const chosen =
            preferredTarget && kategori.allowed_transitions.includes(preferredTarget)
                ? preferredTarget
                : kategori.allowed_transitions[0] || '';
        setMovingItem(item);
        moveForm.clearErrors();
        moveForm.setData({
            target_kategori: chosen,
            nama_anak: item.nama_anak || '',
            nik_anak: item.nik_anak || '',
            tanggal_lahir_anak: item.tanggal_lahir_anak || '',
            jenis_kelamin_anak: '',
            lila_anak: item.lila_anak || '',
        });
    };

    const submitMove = (e: FormEvent) => {
        e.preventDefault();
        if (!movingItem) return;
        moveForm.patch(`${baseUrl}/${movingItem.id}/m`, {
            onSuccess: () => setMovingItem(null),
        });
    };

    const handleWarningClick = (item: PenerimaItem, warning: GuidelineWarning) => {
        const action = resolveWarningAction(warning.label, kategori.kode);
        if (action.kind === 'move' && kategori.allowed_transitions.includes(action.targetKategori)) {
            openMoveModal(item, action.targetKategori);
            return;
        }
        openEditDrawer(item, action.kind === 'focus' ? action.field : 'nik');
    };

    const handleDeleteOne = (item: PenerimaItem) => {
        setDeleteTarget({ kind: 'one', item });
    };

    const handleBulkDeleteSelected = () => {
        if (selectedIds.length === 0) return;
        setDeleteTarget({ kind: 'selected', count: selectedIds.length });
    };

    const confirmDeleteAction = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        if (deleteTarget.kind === 'one') {
            router.delete(`${baseUrl}/${deleteTarget.item.id}`, {
                preserveScroll: true,
                onFinish: () => {
                    setDeleting(false);
                    setDeleteTarget(null);
                },
            });
        } else {
            router.delete(baseUrl, {
                data: { mode: 'selected', ids: selectedIds },
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => {
                    setDeleting(false);
                    setDeleteTarget(null);
                },
            });
        }
    };

    const handleBulkDeleteAll = (e: FormEvent) => {
        e.preventDefault();
        if (deletingAll) return;
        router.delete(baseUrl, {
            data: {
                mode: 'all',
                dusun_id: filters.dusun_id,
                confirm_text: bulkConfirmText,
            },
            preserveScroll: true,
            onStart: () => setDeletingAll(true),
            onSuccess: () => {
                setBulkAllOpen(false);
                setBulkConfirmText('');
                setSelectedIds([]);
            },
            onFinish: () => setDeletingAll(false),
        });
    };

    const applyMasterIbu = (m: MasterIbuOpt) => {
        if (kategori.kode === 'bumil' || kategori.kode === 'busui') {
            saveForm.setData({
                ...saveForm.data,
                nama: m.nama,
                nik: m.nik,
                tanggal_lahir: m.tanggal_lahir || saveForm.data.tanggal_lahir,
                dusun_id: isPetugas ? saveForm.data.dusun_id : m.dusun_id,
            });
        } else {
            saveForm.setData({
                ...saveForm.data,
                nama_ibu: m.nama,
                nik_ibu: m.nik,
                tanggal_lahir_ibu: m.tanggal_lahir || '',
            });
        }
        setSelectedMasterLabel(`${m.nama} (${formatNikGroups(m.nik)})`);
    };

    const clearMasterIbu = () => {
        setSelectedMasterLabel(null);
        if (kategori.kode === 'batita' || kategori.kode === 'balita') {
            saveForm.setData({ ...saveForm.data, nama_ibu: '', nik_ibu: '', tanggal_lahir_ibu: '' });
        }
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === items.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(items.map((i) => i.id));
        }
    };

    const toggleSelectOne = (id: number) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
    const rowActionsRef = useRef({
        openEditDrawer,
        openMoveModal,
        handleWarningClick,
        handleDeleteOne,
        toggleSelectOne,
    });
    rowActionsRef.current = {
        openEditDrawer,
        openMoveModal,
        handleWarningClick,
        handleDeleteOne,
        toggleSelectOne,
    };

    const renderSeverityBadges = useCallback(
        (item: PenerimaItem) => {
            if (item.validation_severity === 'success') {
                return (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E8F3EC] text-[#1B4332] dark:bg-emerald-500/15 dark:text-emerald-300">
                        <CheckCircle2 size={12} /> Valid
                    </span>
                );
            }
            return (
                <div className="flex flex-wrap gap-1">
                    {item.guideline_warnings.map((w, idx) => {
                        const action = resolveWarningAction(w.label, kategori.kode);
                        const isMove =
                            action.kind === 'move' && kategori.allowed_transitions.includes(action.targetKategori);
                        return (
                            <button
                                key={idx}
                                type="button"
                                onClick={() => rowActionsRef.current.handleWarningClick(item, w)}
                                title={
                                    isMove
                                        ? 'Klik untuk langsung pindah kategori'
                                        : 'Klik untuk langsung perbaiki kolom'
                                }
                                className={`group inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-all hover:ring-2 cursor-pointer ${
                                    w.type === 'danger'
                                        ? 'bg-[#FBECEB] text-[#A63A32] hover:ring-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:ring-rose-500/40'
                                        : 'bg-[#FDF3E3] text-[#9C661F] hover:ring-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:ring-amber-500/40'
                                }`}
                            >
                                {isMove ? <ArrowRightLeft size={11} /> : <AlertCircle size={11} />}
                                <span>{w.label}</span>
                                <Wrench
                                    size={10}
                                    className="opacity-0 group-hover:opacity-100 -ml-0.5 transition-opacity"
                                />
                            </button>
                        );
                    })}
                </div>
            );
        },
        [kategori.kode, kategori.allowed_transitions],
    );

    const desktopRows = useMemo(
        () =>
            items.map((item) => {
                const age = formatAge(item.tanggal_lahir);
                const preg = kategori.kode === 'bumil' ? calcPregnancyInfo(item.hpht) : null;
                const childAge = kategori.kode === 'busui' ? formatAge(item.tanggal_lahir_anak) : null;
                return (
                    <tr
                        key={item.id}
                        className={`transition-colors hover:bg-[#FAF8F4] dark:hover:bg-white/[0.02] ${
                            item.validation_severity === 'danger'
                                ? 'bg-[#FFF8F8]/70 dark:bg-rose-500/[0.04]'
                                : item.validation_severity === 'warning'
                                  ? 'bg-[#FFFCF5]/70 dark:bg-amber-500/[0.04]'
                                  : ''
                        }`}
                    >
                        <td className="px-4 py-3">
                            <input
                                type="checkbox"
                                checked={selectedSet.has(item.id)}
                                onChange={() => rowActionsRef.current.toggleSelectOne(item.id)}
                                className="rounded accent-[#1B4332]"
                            />
                        </td>
                        <td className="px-4 py-3">
                            <div className="flex flex-col items-start">
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.openEditDrawer(item)}
                                    className="text-left font-bold text-[#1D211F] dark:text-[#F1EFEA] hover:text-[#1B4332] dark:hover:text-emerald-300 transition-colors cursor-pointer"
                                >
                                    {item.nama}
                                </button>
                                <div className="text-xs font-mono text-[#646B66] dark:text-[#98A29D] inline-flex items-center gap-1 mt-0.5">
                                    <span>{formatNikGroups(item.nik)}</span>
                                    <CopyNikButton nik={item.nik} />
                                </div>
                            </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#4B534E] dark:text-[#B4BDB8]">
                            {item.dusun_nama}
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums">
                            <div className="font-semibold text-[#1D211F] dark:text-[#E5E3DD]">
                                {formatIsoDateShort(item.tanggal_lahir) || item.tanggal_lahir}
                            </div>
                            <div className="text-[#646B66] dark:text-[#98A29D]">
                                {age ? `${age.text} • ` : ''}JK: {item.jenis_kelamin}
                            </div>
                        </td>
                        {kategori.kode === 'bumil' && (
                            <td className="px-4 py-3 text-xs tabular-nums">
                                <div className="font-medium text-[#1D211F] dark:text-[#E5E3DD]">
                                    HPHT: {item.hpht ? formatIsoDateShort(item.hpht) || item.hpht : '-'}
                                </div>
                                <div className="text-[#646B66] dark:text-[#98A29D]">
                                    {preg && !preg.future ? `HPL ${preg.hplLabel} • ` : ''}
                                    LILA: {item.lila || '-'}
                                </div>
                            </td>
                        )}
                        {kategori.kode === 'busui' && (
                            <td className="px-4 py-3 text-xs">
                                <div className="font-semibold text-[#1D211F] dark:text-[#E5E3DD]">
                                    {item.nama_anak || '-'}
                                </div>
                                <div className="font-mono text-[#646B66] dark:text-[#98A29D]">
                                    {item.nik_anak ? formatNikGroups(item.nik_anak) : '-'}
                                </div>
                                {item.tanggal_lahir_anak && (
                                    <div className="text-[#646B66] dark:text-[#98A29D] tabular-nums">
                                        {formatIsoDateShort(item.tanggal_lahir_anak) || item.tanggal_lahir_anak}
                                        {childAge ? ` (${childAge.text})` : ''}
                                    </div>
                                )}
                            </td>
                        )}
                        {(kategori.kode === 'batita' || kategori.kode === 'balita') && (
                            <td className="px-4 py-3 text-xs">
                                <div className="font-semibold text-[#1D211F] dark:text-[#E5E3DD]">
                                    {item.nama_ibu || '-'}
                                </div>
                                <div className="font-mono text-[#646B66] dark:text-[#98A29D]">
                                    {item.nik_ibu ? formatNikGroups(item.nik_ibu) : '-'}
                                </div>
                            </td>
                        )}
                        <td className="px-4 py-3">{renderSeverityBadges(item)}</td>
                        <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                                {kategori.allowed_transitions.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => rowActionsRef.current.openMoveModal(item)}
                                        className="p-1.5 rounded-lg text-[#1B4332] dark:text-emerald-400 hover:bg-[#E8F3EC] dark:hover:bg-emerald-500/10 cursor-pointer"
                                        title="Pindah Kategori"
                                    >
                                        <ArrowRightLeft size={15} />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.openEditDrawer(item)}
                                    className="p-1.5 rounded-lg text-[#4B534E] dark:text-[#B4BDB8] hover:bg-[#F2EFE7] dark:hover:bg-white/10 cursor-pointer"
                                    title="Edit di Panel Samping"
                                >
                                    <Edit3 size={15} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.handleDeleteOne(item)}
                                    className="p-1.5 rounded-lg text-[#A63A32] dark:text-rose-400 hover:bg-[#FBECEB] dark:hover:bg-rose-500/10 cursor-pointer"
                                    title="Hapus"
                                >
                                    <Trash2 size={15} />
                                </button>
                            </div>
                        </td>
                    </tr>
                );
            }),
        [items, selectedSet, kategori.kode, kategori.allowed_transitions, renderSeverityBadges],
    );

    const mobileCards = useMemo(
        () =>
            items.map((item) => {
                const age = formatAge(item.tanggal_lahir);
                return (
                    <div
                        key={item.id}
                        className={`rounded-2xl p-4 space-y-2.5 mbg-mobile-card-${item.validation_severity}`}
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                                <input
                                    type="checkbox"
                                    checked={selectedSet.has(item.id)}
                                    onChange={() => rowActionsRef.current.toggleSelectOne(item.id)}
                                    aria-label={`Pilih ${item.nama}`}
                                    className="mt-1 rounded accent-[#1B4332] w-4 h-4 shrink-0"
                                />
                                <div className="min-w-0">
                                    <div className="font-bold text-[#1D211F] dark:text-white leading-snug">
                                        {item.nama}
                                    </div>
                                    <div className="text-xs font-mono text-[#646B66] dark:text-[#98A29D] mt-0.5 inline-flex items-center gap-1 flex-wrap">
                                        <span>{formatNikGroups(item.nik)}</span>
                                        <CopyNikButton nik={item.nik} />
                                    </div>
                                </div>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#F2EFE7] dark:bg-[#262D29] text-[#4B534E] dark:text-[#B4BDB8] shrink-0">
                                {item.dusun_nama}
                            </span>
                        </div>
                        <div className="text-xs text-[#4B534E] dark:text-[#B4BDB8] flex flex-wrap gap-x-4 gap-y-1">
                            <span>
                                Lahir: {formatIsoDateShort(item.tanggal_lahir) || item.tanggal_lahir}
                                {age ? ` (${age.text})` : ''}
                            </span>
                            <span>JK: {item.jenis_kelamin}</span>
                            {kategori.kode === 'bumil' && item.hpht && (
                                <span>HPHT: {formatIsoDateShort(item.hpht) || item.hpht}</span>
                            )}
                            {kategori.kode === 'busui' && item.nama_anak && <span>Anak: {item.nama_anak}</span>}
                            {(kategori.kode === 'batita' || kategori.kode === 'balita') && item.nama_ibu && (
                                <span>Ibu: {item.nama_ibu}</span>
                            )}
                        </div>
                        <div>{renderSeverityBadges(item)}</div>
                        <div className="pt-2.5 border-t border-[#ECE8DE] dark:border-[#2C332F] flex items-center gap-2">
                            {kategori.allowed_transitions.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => rowActionsRef.current.openMoveModal(item)}
                                    className="flex-1 py-2 rounded-xl bg-[#E8F3EC] dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300 text-xs font-bold cursor-pointer"
                                >
                                    Pindah
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => rowActionsRef.current.openEditDrawer(item)}
                                className="flex-1 py-2 rounded-xl bg-[#F2EFE7] dark:bg-[#262D29] text-xs font-bold cursor-pointer"
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                onClick={() => rowActionsRef.current.handleDeleteOne(item)}
                                className="px-3.5 py-2 rounded-xl bg-[#FBECEB] dark:bg-rose-500/15 text-[#A63A32] dark:text-rose-300 text-xs font-bold cursor-pointer"
                            >
                                Hapus
                            </button>
                        </div>
                    </div>
                );
            }),
        [items, selectedSet, kategori.kode, kategori.allowed_transitions, renderSeverityBadges],
    );

    return (
        <AdminLayout
            title={`Data ${kategori.nama}`}
            subtitle={`Kelola penerima manfaat kategori ${kategori.nama} • Total ${severityCounts.all} data`}
            activePath={`/penerima/${kategori.kode}`}
        >
            <Head title={`${kategori.nama} — MBG DataReader`} />

            <div className="space-y-4">
                {/* Unified Command Bar: 1-Column Focused Search + Actions + Segmented Validation Strip */}
                <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(27,67,50,0.04)]">
                    {/* Row 1: Focused Single-Column Search + Primary Actions */}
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
                                placeholder={`Cari nama ${kategori.nama.toLowerCase()}, NIK, atau nama ibu/anak...`}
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
                                title="Filter lanjutan (Posyandu, JK, tampilan baris)"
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
                                onClick={() => {
                                    setBulkConfirmText('');
                                    setBulkAllOpen(true);
                                }}
                                className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl border border-rose-200/80 dark:border-rose-500/30 bg-[#FFF8F8] dark:bg-rose-500/10 text-xs font-bold text-[#A63A32] dark:text-rose-300 hover:bg-[#FBECEB] dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
                                title="Hapus data massal"
                            >
                                <Trash2 size={14} />
                                <span className="hidden sm:inline">Hapus</span>
                            </button>

                            <button
                                type="button"
                                onClick={openCreateDrawer}
                                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-[#0E1914] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                            >
                                <Plus size={15} />
                                <span>Tambah {kategori.nama}</span>
                            </button>
                        </div>
                    </div>

                    {/* Collapsible Secondary Filters (only opens when needed, keeps primary search clean) */}
                    <AnimatePresence initial={false}>
                        {filtersOpen && (
                            <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                                className="overflow-hidden border-t border-[#ECE8DE] dark:border-[#2C332F] bg-[#FAF8F4]/70 dark:bg-[#131615]/50"
                            >
                                <div className="p-3 sm:px-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                                    </div>

                                    {!isFemaleOnly && (
                                        <div>
                                            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#7A827D] mb-1">
                                                Jenis Kelamin
                                            </label>
                                            <select
                                                value={filters.jenis_kelamin || ''}
                                                onChange={(e) => applyFilters({ jenis_kelamin: e.target.value })}
                                                className="w-full h-10 px-3 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] text-base sm:text-xs font-semibold text-[#1D211F] dark:text-[#F1EFEA] outline-none focus:border-[#1B4332]"
                                            >
                                                <option value="">Semua Jenis Kelamin</option>
                                                <option value="P">Perempuan (P)</option>
                                                <option value="L">Laki-laki (L)</option>
                                            </select>
                                        </div>
                                    )}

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
                                                    {n} data / halaman
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Row 2: Integrated Segmented Validation Status Strip */}
                    <div className="px-3 sm:px-3.5 py-2.5 border-t border-[#ECE8DE] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615]/80 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFECE3]/85 dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] overflow-x-auto mbg-no-scrollbar max-w-full">
                            {[
                                {
                                    key: '',
                                    label: 'Semua',
                                    count: severityCounts.all,
                                    dotCls: 'bg-[#1D211F] dark:bg-[#F1EFEA]',
                                    activeBgCls:
                                        'bg-white dark:bg-[#262D29] shadow-xs ring-1 ring-[#DFD9CC] dark:ring-[#3A443E]',
                                    activeTextCls: 'text-[#1D211F] dark:text-white',
                                    activeCountCls: 'bg-[#1D211F] text-white dark:bg-[#F1EFEA] dark:text-[#131615]',
                                },
                                {
                                    key: 'merah',
                                    label: 'Merah',
                                    count: severityCounts.merah,
                                    dotCls: 'bg-[#C53030]',
                                    activeBgCls:
                                        'bg-[#FFF5F5] dark:bg-rose-500/20 shadow-xs ring-1 ring-rose-300 dark:ring-rose-500/40',
                                    activeTextCls: 'text-[#A63A32] dark:text-rose-200',
                                    activeCountCls: 'bg-[#C53030] text-white',
                                },
                                {
                                    key: 'kuning',
                                    label: 'Kuning',
                                    count: severityCounts.kuning,
                                    dotCls: 'bg-[#D97706]',
                                    activeBgCls:
                                        'bg-[#FFFAF0] dark:bg-amber-500/20 shadow-xs ring-1 ring-amber-300 dark:ring-amber-500/40',
                                    activeTextCls: 'text-[#9A5B13] dark:text-amber-200',
                                    activeCountCls: 'bg-[#D97706] text-white',
                                },
                                {
                                    key: 'bermasalah',
                                    label: 'Bermasalah',
                                    count: severityCounts.merah + severityCounts.kuning,
                                    dotCls: 'bg-[#B45309]',
                                    activeBgCls:
                                        'bg-[#FEF3E6] dark:bg-orange-500/20 shadow-xs ring-1 ring-orange-300 dark:ring-orange-500/40',
                                    activeTextCls: 'text-[#9A470B] dark:text-orange-200',
                                    activeCountCls: 'bg-[#B45309] text-white',
                                },
                                {
                                    key: 'valid',
                                    label: 'Valid',
                                    count: severityCounts.valid,
                                    dotCls: 'bg-[#1B4332] dark:bg-emerald-400',
                                    activeBgCls:
                                        'bg-[#E8F3EC] dark:bg-emerald-500/20 shadow-xs ring-1 ring-[#1B4332]/25 dark:ring-emerald-500/40',
                                    activeTextCls: 'text-[#1B4332] dark:text-emerald-200',
                                    activeCountCls: 'bg-[#1B4332] text-white dark:bg-emerald-400 dark:text-[#0E1914]',
                                },
                            ].map((tab) => {
                                const active = (filters.status_validasi || '') === tab.key;
                                return (
                                    <button
                                        key={tab.key || 'all'}
                                        type="button"
                                        onClick={() => applyFilters({ status_validasi: tab.key })}
                                        className={`relative shrink-0 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                            active
                                                ? tab.activeTextCls
                                                : 'text-[#5C645F] dark:text-[#98A29D] hover:text-[#1D211F] dark:hover:text-white'
                                        }`}
                                    >
                                        {active && (
                                            <motion.span
                                                layoutId="penerima-validasi-pill"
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

                        {/* Active Scope / Quick Reset Chips */}
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            {activeDusunName && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] font-semibold text-[#4B534E] dark:text-[#B4BDB8]">
                                    <MapPin size={11} className="text-[#1B4332] dark:text-emerald-400" />
                                    <span>{activeDusunName}</span>
                                </span>
                            )}
                            {filters.jenis_kelamin && (
                                <button
                                    type="button"
                                    onClick={() => applyFilters({ jenis_kelamin: '' })}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] font-semibold text-[#4B534E] dark:text-[#B4BDB8] hover:border-[#A63A32] cursor-pointer"
                                >
                                    <span>JK: {filters.jenis_kelamin}</span>
                                    <X size={11} />
                                </button>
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

                {/* Desktop Table (>= 768px) */}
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
                                    <th className="px-4 py-3 w-10">
                                        <input
                                            type="checkbox"
                                            checked={items.length > 0 && selectedIds.length === items.length}
                                            onChange={toggleSelectAll}
                                            className="rounded accent-[#1B4332]"
                                        />
                                    </th>
                                    <th className="px-4 py-3 font-semibold">Penerima &amp; NIK</th>
                                    <th className="px-4 py-3 font-semibold">Posyandu</th>
                                    <th className="px-4 py-3 font-semibold">Tgl Lahir &amp; Usia</th>
                                    {kategori.kode === 'bumil' && (
                                        <th className="px-4 py-3 font-semibold">HPHT / LILA</th>
                                    )}
                                    {kategori.kode === 'busui' && (
                                        <th className="px-4 py-3 font-semibold">Anak Pendamping</th>
                                    )}
                                    {(kategori.kode === 'batita' || kategori.kode === 'balita') && (
                                        <th className="px-4 py-3 font-semibold">Data Ibu</th>
                                    )}
                                    <th className="px-4 py-3 font-semibold">Validasi (Klik utk Perbaiki)</th>
                                    <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                                {items.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-5 py-12 text-center">
                                            <div className="flex flex-col items-center gap-2.5 max-w-sm mx-auto">
                                                {['merah', 'kuning', 'bermasalah'].includes(
                                                    filters.status_validasi || '',
                                                ) && !searchText.trim() ? (
                                                    <>
                                                        <div className="w-10 h-10 rounded-xl bg-[#E8F3EC] dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300 flex items-center justify-center">
                                                            <CheckCircle2 size={20} />
                                                        </div>
                                                        <div className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                                            Semua data {kategori.nama} bersih
                                                        </div>
                                                        <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                                            Tidak ditemukan catatan validasi pada filter ini.
                                                        </p>
                                                    </>
                                                ) : (
                                                    <>
                                                        <div className="w-10 h-10 rounded-xl bg-[#F2EFE7] dark:bg-[#262D29] text-[#646B66] dark:text-[#98A29D] flex items-center justify-center">
                                                            <Search size={18} />
                                                        </div>
                                                        <div className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                                            Tidak ada data {kategori.nama} yang sesuai
                                                        </div>
                                                    </>
                                                )}
                                                {hasAnyActiveFilter && (
                                                    <button
                                                        type="button"
                                                        onClick={resetAllFilters}
                                                        className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] text-xs font-bold text-[#1B4332] dark:text-emerald-300 hover:border-[#1B4332]/40 cursor-pointer"
                                                    >
                                                        <RotateCcw size={12} /> Tampilkan Semua Data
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

                {/* Mobile 3-Color Cards (< 768px) */}
                <div className="md:hidden space-y-3">
                    <div className="rounded-full overflow-hidden">
                        <TableLoadingBar active={isFiltering} />
                    </div>
                    {items.length === 0 ? (
                        <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-6 text-center space-y-2">
                            <div className="text-sm font-bold text-[#1D211F] dark:text-[#F1EFEA]">
                                {['merah', 'kuning', 'bermasalah'].includes(filters.status_validasi || '') &&
                                !searchText.trim()
                                    ? `Semua data ${kategori.nama} bersih`
                                    : `Tidak ada data ${kategori.nama} yang sesuai`}
                            </div>
                            {hasAnyActiveFilter && (
                                <button
                                    type="button"
                                    onClick={resetAllFilters}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F3EC] dark:bg-emerald-500/15 text-xs font-bold text-[#1B4332] dark:text-emerald-300 cursor-pointer"
                                >
                                    <RotateCcw size={12} /> Tampilkan Semua Data
                                </button>
                            )}
                        </div>
                    ) : (
                        mobileCards
                    )}
                </div>

                {/* Pagination */}
                {pagination.total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#646B66] dark:text-[#98A29D]">
                        <div className="tabular-nums">
                            Menampilkan{' '}
                            <strong className="text-[#1D211F] dark:text-[#F1EFEA]">{pagination.from}</strong>–
                            <strong className="text-[#1D211F] dark:text-[#F1EFEA]">{pagination.to}</strong> dari{' '}
                            <strong className="text-[#1D211F] dark:text-[#F1EFEA]">{pagination.total}</strong> data
                        </div>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={pagination.current_page <= 1}
                                onClick={() => applyFilters({ page: pagination.current_page - 1 })}
                                className="px-3 py-1.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] disabled:opacity-40 cursor-pointer"
                            >
                                Sebelumnya
                            </button>
                            <span className="px-2.5 font-semibold text-[#1D211F] dark:text-[#F1EFEA] tabular-nums">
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

            {/* Floating Bulk Action Dock */}
            <FloatingBulkDock
                count={selectedIds.length}
                onClear={() => setSelectedIds([])}
                onDeleteSelected={handleBulkDeleteSelected}
            />

            {/* Right Slide-Over Drawer for Create / Edit / Queue Fix Mode */}
            <PenerimaDrawer
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                kategori={kategori}
                editingItem={editingItem}
                focusField={focusField}
                isPetugas={isPetugas}
                dusuns={dusuns}
                koloms={koloms}
                masterIbus={masterIbus}
                selectedMasterLabel={selectedMasterLabel}
                onSelectMaster={applyMasterIbu}
                onClearMaster={clearMasterIbu}
                data={saveForm.data}
                errors={saveForm.errors}
                processing={saveForm.processing}
                setData={saveForm.setData}
                onPatchData={(patch) => saveForm.setData((prev) => ({ ...prev, ...patch }))}
                onSubmit={submitSave}
                queueIndex={editingQueueIndex}
                queueTotal={items.length}
                onNavigatePrev={() => {
                    if (editingQueueIndex > 0) openEditDrawer(items[editingQueueIndex - 1]);
                }}
                onNavigateNext={() => {
                    if (editingQueueIndex >= 0 && editingQueueIndex + 1 < items.length) {
                        openEditDrawer(items[editingQueueIndex + 1]);
                    }
                }}
                onSubmitAndNext={() => executeSave(true)}
            />

            {/* Move Category 1-Way Modal */}
            <PenerimaMoveModal
                item={movingItem}
                kategoriKode={kategori.kode}
                allowedTransitions={kategori.allowed_transitions}
                data={moveForm.data}
                errors={moveForm.errors}
                processing={moveForm.processing}
                setData={moveForm.setData}
                onClose={() => setMovingItem(null)}
                onSubmit={submitMove}
            />

            {/* Modern Confirm Dialog (single & bulk selected delete) */}
            <ConfirmDialog
                open={Boolean(deleteTarget)}
                title={
                    deleteTarget?.kind === 'selected'
                        ? `Hapus ${deleteTarget.count} Data Terpilih?`
                        : `Hapus Data ${kategori.nama}?`
                }
                description={
                    deleteTarget?.kind === 'selected'
                        ? `Seluruh ${deleteTarget.count} penerima terpilih akan dihapus secara permanen dari kategori ${kategori.nama}.`
                        : 'Data penerima ini akan dihapus secara permanen dari daftar aktif. Arsip Master Ibu tetap aman.'
                }
                detail={
                    deleteTarget?.kind === 'one'
                        ? `${deleteTarget.item.nama} • ${formatNikGroups(deleteTarget.item.nik)}`
                        : undefined
                }
                confirmLabel={deleteTarget?.kind === 'selected' ? `Hapus ${deleteTarget.count} Data` : 'Ya, Hapus'}
                processing={deleting}
                onConfirm={confirmDeleteAction}
                onClose={() => setDeleteTarget(null)}
            />

            {/* Bulk Delete All Modal */}
            <AnimatePresence>
                {bulkAllOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
                        onClick={() => {
                            if (!deletingAll) {
                                setBulkAllOpen(false);
                                setBulkConfirmText('');
                            }
                        }}
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Hapus Semua Data ${kategori.nama}`}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 10 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            className="bg-white dark:bg-[#1A1E1C] border border-rose-300 dark:border-rose-500/30 rounded-2xl max-w-md w-full p-6 shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <h2 className="text-base font-bold text-[#A63A32] dark:text-rose-300 mb-2">
                                Hapus Semua Data {kategori.nama}
                            </h2>
                            <p className="text-xs text-[#646B66] dark:text-[#98A29D] mb-4 leading-relaxed">
                                Tindakan ini akan menghapus seluruh penerima kategori {kategori.nama} sesuai cakupan
                                dusun aktif Anda. Ketik <strong>HAPUS</strong> untuk melanjutkan.
                            </p>
                            <form onSubmit={handleBulkDeleteAll} className="space-y-4">
                                <input
                                    type="text"
                                    value={bulkConfirmText}
                                    onChange={(e) => setBulkConfirmText(e.target.value)}
                                    disabled={deletingAll}
                                    placeholder="Ketik HAPUS"
                                    className="w-full px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-[#131615] text-sm font-bold"
                                    required
                                />
                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        disabled={deletingAll}
                                        onClick={() => {
                                            setBulkAllOpen(false);
                                            setBulkConfirmText('');
                                        }}
                                        className="px-4 py-2 rounded-xl border border-[#DFD9CC] dark:border-[#2C332F] text-xs font-semibold cursor-pointer disabled:opacity-40"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={deletingAll || bulkConfirmText !== 'HAPUS'}
                                        className="px-4 py-2 rounded-xl bg-[#C53030] hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                                    >
                                        {deletingAll ? 'Menghapus...' : 'Hapus Permanen'}
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </AdminLayout>
    );
}
