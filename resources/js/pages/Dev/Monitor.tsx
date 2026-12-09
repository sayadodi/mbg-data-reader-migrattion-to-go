import { Head, router, useForm } from '@inertiajs/react';
import {
    Activity,
    Bell,
    Clock,
    Cpu,
    Database,
    HardDrive,
    Lock,
    RefreshCw,
    ShieldAlert,
    Terminal,
    Trash2,
    Unlock,
    Wrench,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';

import ConfirmDialog from '../../components/ConfirmDialog';
import AdminLayout from '../../layouts/AdminLayout';
import { useAppRoutes } from '../../lib/routes';

interface Props {
    health: {
        db_status: string;
        db_ok: boolean;
        db_dialect: string;
        db_latency_ms: string;
        go_version: string;
        laravel_version: string;
        heap_mb: string;
        sys_mb: string;
        goroutines: number;
        telegram_configured: boolean;
        backup_count: number;
        backup_total_kb: string;
        backup_encrypted: boolean;
        server_time_wib: string;
    };
    maintenanceState: {
        enabled: boolean;
        message: string;
        eta: string;
        enabled_at: string;
        enabled_by: string;
    };
    backupSchedule: {
        enabled: boolean;
        frequency: string;
        time: string;
        day_of_week: number;
        last_auto_run_date: string;
        last_tick_at: string;
    };
    backupArchives: Array<{
        name: string;
        size_bytes: number;
        created_at: string;
        encrypted: boolean;
    }>;
    devFullAccess: boolean;
    activities: Array<{
        id: number;
        user_name: string;
        user_role: string;
        dusun_nama: string | null;
        action: string;
        summary: string;
        created_at: string;
    }>;
    logViewer: {
        file: string;
        content: string;
    };
}

export default function DevMonitor({
    health,
    maintenanceState,
    backupSchedule,
    backupArchives,
    devFullAccess,
    activities,
    logViewer,
}: Props) {
    const routes = useAppRoutes();
    const [busyAction, setBusyAction] = useState<
        'full-access' | 'backup' | 'optimize' | 'test-alert' | 'clear-logs' | null
    >(null);
    const [confirmAction, setConfirmAction] = useState<'full-access' | 'clear-logs' | null>(null);

    const maintForm = useForm({
        enabled: false,
        message: maintenanceState.message || '',
        eta: maintenanceState.eta || '±10 menit',
    });

    useEffect(() => {
        maintForm.setData({
            enabled: !maintenanceState.enabled,
            message: maintenanceState.message || '',
            eta: maintenanceState.eta || '±10 menit',
        });
    }, [maintenanceState.enabled, maintenanceState.message, maintenanceState.eta]);

    const toggleMaintenance = (e: FormEvent) => {
        e.preventDefault();
        if (!routes.devMaintenance) return;
        maintForm.transform((d) => ({
            ...d,
            enabled: !maintenanceState.enabled,
        }));
        maintForm.post(routes.devMaintenance, {
            preserveScroll: true,
        });
    };

    const runAction = (action: 'full-access' | 'backup' | 'optimize' | 'test-alert' | 'clear-logs', url?: string) => {
        if (!url) return;
        setBusyAction(action);
        router.post(
            url,
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setBusyAction(null);
                    setConfirmAction(null);
                },
            },
        );
    };

    const handleToggleFullAccess = () => {
        if (!devFullAccess) {
            setConfirmAction('full-access');
            return;
        }
        runAction('full-access', routes.devToggleAccess);
    };

    return (
        <AdminLayout
            title="Panel Pantau Developer"
            subtitle={`Kesehatan sistem murni (Nol data pribadi warga) • ${health.server_time_wib}`}
            activePath="/dev/monitor"
        >
            <Head title="Panel Pantau Developer — MBG DataReader" />

            <div className="space-y-6">
                {/* System Health 4 Cards (2x2 on phone) */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                    <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-3.5 sm:p-5">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] sm:text-xs font-bold uppercase text-[#646B66] dark:text-[#98A29D] truncate">
                                Database ({health.db_dialect})
                            </span>
                            <Database
                                size={16}
                                className={health.db_ok ? 'text-emerald-600 shrink-0' : 'text-rose-600 shrink-0'}
                            />
                        </div>
                        <div className="text-base sm:text-lg font-bold text-[#1D211F] dark:text-white truncate">
                            {health.db_status}
                        </div>
                        <div className="text-[11px] sm:text-xs text-[#646B66] dark:text-[#98A29D] mt-1 tabular-nums">
                            Latensi: {health.db_latency_ms} ms
                        </div>
                    </div>

                    <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-3.5 sm:p-5">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] sm:text-xs font-bold uppercase text-[#646B66] dark:text-[#98A29D]">
                                Runtime Go
                            </span>
                            <Cpu size={16} className="text-sky-600 shrink-0" />
                        </div>
                        <div className="text-base sm:text-lg font-bold text-[#1D211F] dark:text-white truncate">
                            {health.go_version}
                        </div>
                        <div className="text-[11px] sm:text-xs text-[#646B66] dark:text-[#98A29D] mt-1 tabular-nums">
                            Heap {health.heap_mb} MB • {health.goroutines} goroutines
                        </div>
                    </div>

                    <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-3.5 sm:p-5">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] sm:text-xs font-bold uppercase text-[#646B66] dark:text-[#98A29D] truncate">
                                Backup ZIP
                            </span>
                            <HardDrive size={16} className="text-emerald-600 shrink-0" />
                        </div>
                        <div className="text-base sm:text-lg font-bold text-[#1D211F] dark:text-white tabular-nums">
                            {health.backup_count} arsip
                        </div>
                        <div className="text-[11px] sm:text-xs text-[#646B66] dark:text-[#98A29D] mt-1 tabular-nums">
                            {health.backup_total_kb} KB • AES: <strong>{health.backup_encrypted ? 'On' : 'Off'}</strong>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-3.5 sm:p-5">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[10px] sm:text-xs font-bold uppercase text-[#646B66] dark:text-[#98A29D] truncate">
                                Bot TG &amp; Cron
                            </span>
                            <Clock size={16} className="text-amber-600 shrink-0" />
                        </div>
                        <div className="text-base sm:text-lg font-bold text-[#1D211F] dark:text-white truncate">
                            {health.telegram_configured ? 'Aktif' : 'Belum Diatur'}
                        </div>
                        <div className="text-[11px] sm:text-xs text-[#646B66] dark:text-[#98A29D] mt-1 truncate">
                            Cron: {backupSchedule.last_tick_at || 'Belum ada'}
                        </div>
                    </div>
                </div>

                {/* Controls Grid: Full-Access Privacy Gate + Maintenance 503 + Quick Ops */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Maintenance Mode 503 */}
                    <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
                                    <Wrench size={18} />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold">Mode Pemeliharaan HTTP 503</h2>
                                    <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                        Status:{' '}
                                        <strong
                                            className={maintenanceState.enabled ? 'text-rose-600' : 'text-emerald-600'}
                                        >
                                            {maintenanceState.enabled ? 'AKTIF (503)' : 'NORMAL (200)'}
                                        </strong>
                                    </p>
                                </div>
                            </div>
                        </div>

                        <form onSubmit={toggleMaintenance} className="space-y-3">
                            <div>
                                <label className="block text-xs font-bold mb-1">Pesan Pemeliharaan untuk Warga</label>
                                <textarea
                                    rows={2}
                                    value={maintForm.data.message}
                                    onChange={(e) => maintForm.setData('message', e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-base sm:text-xs outline-none focus:border-[#1B4332]"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold mb-1">Estimasi Selesai (ETA)</label>
                                <input
                                    type="text"
                                    value={maintForm.data.eta}
                                    onChange={(e) => maintForm.setData('eta', e.target.value)}
                                    placeholder="±10 menit"
                                    className="w-full px-3 py-2 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-base sm:text-xs outline-none focus:border-[#1B4332]"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={maintForm.processing}
                                className={`w-full py-2.5 rounded-xl text-xs font-bold text-white disabled:opacity-50 cursor-pointer transition-colors ${
                                    maintenanceState.enabled
                                        ? 'bg-[#1B4332] hover:bg-[#143326]'
                                        : 'bg-[#C53030] hover:bg-rose-700'
                                }`}
                            >
                                {maintForm.processing
                                    ? 'Memproses...'
                                    : maintenanceState.enabled
                                      ? 'Matikan Mode 503 (Buka Layanan)'
                                      : 'Aktifkan Mode Pemeliharaan 503'}
                            </button>
                        </form>
                    </section>

                    {/* Privacy Gate + Quick Ops */}
                    <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-emerald-600/15 text-emerald-600 flex items-center justify-center">
                                    <ShieldAlert size={18} />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold">Isolasi Privasi &amp; Aksi Operasional</h2>
                                    <p className="text-xs text-[#646B66] dark:text-[#98A29D]">
                                        Default sesi Developer tidak menampilkan data warga (Monitor-Only).
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={handleToggleFullAccess}
                                className={`w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors ${
                                    devFullAccess
                                        ? 'bg-amber-400 text-[#1D211F] hover:bg-amber-500'
                                        : 'bg-[#1D211F] dark:bg-emerald-500 dark:text-[#0E1914] text-white hover:opacity-90'
                                }`}
                            >
                                {devFullAccess ? <Lock size={15} /> : <Unlock size={15} />}
                                {busyAction === 'full-access'
                                    ? 'Memperbarui akses...'
                                    : devFullAccess
                                      ? 'Tutup Akses Penuh (Kembali Monitor-Only)'
                                      : 'Buka Semua Akses Data Posyandu'}
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#E4DFD3] dark:border-[#2C332F]">
                            <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => runAction('backup', routes.devBackup)}
                                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                            >
                                <HardDrive size={14} /> {busyAction === 'backup' ? 'Membuat ZIP...' : 'Backup Manual'}
                            </button>
                            <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => runAction('optimize', routes.devOptimize)}
                                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] text-xs font-bold hover:border-[#1B4332] disabled:opacity-50 cursor-pointer"
                            >
                                <RefreshCw size={14} className={busyAction === 'optimize' ? 'animate-spin' : ''} />{' '}
                                {busyAction === 'optimize' ? 'Menyegarkan...' : 'Refresh Cache'}
                            </button>
                            <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => runAction('test-alert', routes.devTestAlert)}
                                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] text-xs font-bold hover:border-[#1B4332] disabled:opacity-50 cursor-pointer"
                            >
                                <Bell size={14} /> {busyAction === 'test-alert' ? 'Mengirim...' : 'Tes Alert TG'}
                            </button>
                            <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => setConfirmAction('clear-logs')}
                                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 text-[#A63A32] dark:text-rose-400 text-xs font-bold hover:bg-[#FBECEB] dark:hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer"
                            >
                                <Trash2 size={14} /> Bersihkan Log
                            </button>
                        </div>
                    </section>
                </div>

                {/* Backup Archives */}
                {backupArchives.length > 0 && (
                    <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl p-5">
                        <h2 className="text-sm font-bold mb-3">Arsip Backup Terakhir</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {backupArchives.slice(0, 9).map((a) => (
                                <div
                                    key={a.name}
                                    className="p-3 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#F7F5F0] dark:bg-[#131615] text-xs"
                                >
                                    <div className="font-mono font-bold truncate">{a.name}</div>
                                    <div className="text-[#646B66] dark:text-[#98A29D] mt-0.5">
                                        {(a.size_bytes / 1024).toFixed(1)} KB • {a.created_at}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Log Viewer (256 KB Tail) */}
                <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden">
                    <div className="px-4 sm:px-5 py-3.5 border-b border-[#E4DFD3] dark:border-[#2C332F] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-bold min-w-0">
                            <Terminal size={16} className="text-emerald-600 shrink-0" />
                            <span className="truncate">Log Viewer ({logViewer.file})</span>
                        </div>
                        <span className="text-xs text-[#646B66] dark:text-[#98A29D]">Maks. 256 KB terakhir</span>
                    </div>
                    <pre className="p-4 bg-[#111513] text-emerald-300 text-[11px] font-mono overflow-x-auto max-h-72 whitespace-pre-wrap">
                        {logViewer.content}
                    </pre>
                </section>

                {/* Activity Logs (Latest 100, Zero PII) */}
                <section className="bg-white dark:bg-[#1A1E1C] border border-[#E4DFD3] dark:border-[#2C332F] rounded-2xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#E4DFD3] dark:border-[#2C332F] flex items-center gap-2">
                        <Activity size={16} className="text-emerald-600" />
                        <h2 className="text-sm font-bold">
                            Riwayat 100 Aktivitas Terbaru (Retensi 500 Baris, Nihil PII)
                        </h2>
                    </div>
                    {/* Mobile Activity Feed (< md) */}
                    <div className="md:hidden divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                        {activities.length === 0 ? (
                            <div className="px-4 py-6 text-center text-xs text-[#646B66] dark:text-[#98A29D]">
                                Belum ada catatan aktivitas.
                            </div>
                        ) : (
                            activities.map((a) => (
                                <div key={a.id} className="p-3.5 space-y-1 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono font-bold text-[#1B4332] dark:text-emerald-400">
                                            {a.action}
                                        </span>
                                        <span className="font-mono text-[10px] text-[#646B66] dark:text-[#98A29D] shrink-0">
                                            {a.created_at}
                                        </span>
                                    </div>
                                    <div className="text-[#1D211F] dark:text-[#E5E3DD]">{a.summary}</div>
                                    <div className="text-[11px] text-[#646B66] dark:text-[#98A29D]">
                                        {a.user_name} ({a.user_role})
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="bg-[#F7F5F0] dark:bg-[#131615] text-left uppercase text-[#646B66] dark:text-[#98A29D] border-b border-[#E4DFD3] dark:border-[#2C332F]">
                                    <th className="px-4 py-2.5">Waktu WIB</th>
                                    <th className="px-4 py-2.5">Aktor</th>
                                    <th className="px-4 py-2.5">Aksi</th>
                                    <th className="px-4 py-2.5">Ringkasan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECE8DE] dark:divide-[#2C332F]">
                                {activities.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="px-4 py-6 text-center text-[#646B66] dark:text-[#98A29D]"
                                        >
                                            Belum ada catatan aktivitas.
                                        </td>
                                    </tr>
                                ) : (
                                    activities.map((a) => (
                                        <tr key={a.id}>
                                            <td className="px-4 py-2.5 whitespace-nowrap font-mono text-[#646B66] dark:text-[#98A29D]">
                                                {a.created_at}
                                            </td>
                                            <td className="px-4 py-2.5 font-semibold">
                                                {a.user_name}{' '}
                                                <span className="text-[10px] font-normal text-[#646B66] dark:text-[#98A29D]">
                                                    ({a.user_role})
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-[#1B4332] dark:text-emerald-400">
                                                {a.action}
                                            </td>
                                            <td className="px-4 py-2.5 text-[#4B534E] dark:text-[#B4BDB8]">
                                                {a.summary}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            <ConfirmDialog
                open={confirmAction !== null}
                title={
                    confirmAction === 'clear-logs'
                        ? 'Bersihkan Semua File Log?'
                        : 'Aktifkan Mode Akses Penuh Data Posyandu?'
                }
                description={
                    confirmAction === 'clear-logs'
                        ? 'Seluruh file .log di storage/logs akan dikosongkan. Tindakan ini tidak dapat dibatalkan.'
                        : 'Sesi Developer Anda akan diizinkan membuka data operasional warga Posyandu. Seluruh aktivasi dicatat di activity_logs.'
                }
                confirmLabel={confirmAction === 'clear-logs' ? 'Ya, Kosongkan Log' : 'Aktifkan Akses Penuh'}
                tone={confirmAction === 'clear-logs' ? 'danger' : 'warning'}
                processing={busyAction === confirmAction}
                onConfirm={() => {
                    if (confirmAction === 'clear-logs') {
                        runAction('clear-logs', routes.devClearLogs);
                    } else if (confirmAction === 'full-access') {
                        runAction('full-access', routes.devToggleAccess);
                    }
                }}
                onClose={() => setConfirmAction(null)}
            />
        </AdminLayout>
    );
}
