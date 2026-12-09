export interface AuthUser {
    id: number;
    name: string;
    email: string;
    role: 'super_admin' | 'petugas_dusun' | 'developer';
    dusun_id: number | null;
    dusun_nama: string | null;
    dev_full_access: boolean;
    can_manage_village: boolean;
}

export interface SidebarCounts {
    bumil: number;
    busui: number;
    batita: number;
    balita: number;
    master_ibu: number;
}

export interface FlashMessages {
    success?: string | null;
    warning?: string | null;
    error?: string | null;
    status?: string | null;
}

export interface AppRoutes {
    login: string;
    logout?: string;
    keepAlive?: string;
    dashboard?: string;
    penerima?: Record<string, string>;
    penerimaFilter?: Record<string, string>;
    penerimaTemplate?: Record<string, string>;
    masterIbu?: string;
    masterIbuFilter?: string;
    masterIbuSearch?: string;
    masterIbuSync?: string;
    import?: string;
    importFilter?: string;
    importTemplate04?: string;
    export?: string;
    exportFilter?: string;
    exportExcel?: string;
    exportPdf?: string;
    dusun?: string;
    kolom?: string;
    pengaturan?: string;
    pengaturanProfil?: string;
    pengaturanPassword?: string;
    pengaturanUsers?: string;
    devMonitor?: string;
    devToggleAccess?: string;
    devMaintenance?: string;
    devBackup?: string;
    devOptimize?: string;
    devTestAlert?: string;
    devClearLogs?: string;
}

export interface SharedPageProps {
    name: string;
    csrf_token?: string;
    routes: AppRoutes;
    auth: {
        user: AuthUser | null;
    };
    flash: FlashMessages;
    maintenance: {
        enabled: boolean;
    };
    sidebarCounts?: SidebarCounts | null;
    [key: string]: unknown;
}

export interface DusunCoverage {
    id: number;
    nama: string;
    keterangan: string | null;
    bumil: number;
    busui: number;
    batita: number;
    balita: number;
    total: number;
}

export interface PortalStats {
    total: number;
    bumil: number;
    busui: number;
    batita: number;
    balita: number;
    total_dusun: number;
    updated_label: string;
    dusuns: DusunCoverage[];
}

export interface VerifyNIKResult {
    ok: boolean;
    found: boolean;
    status: 'AKTIF' | 'VERIFIKASI' | 'BELUM_TERDAFTAR';
    status_label: string;
    masked_name?: string;
    masked_nik: string;
    kategori?: string;
    kategori_kode?: string;
    dusun?: string;
    checked_at: string;
    message: string;
}

export interface GuidelineWarning {
    type: 'danger' | 'warning';
    label: string;
}

export interface DusunOption {
    id: number;
    nama: string;
    keterangan?: string | null;
    penerima_count?: number;
    master_ibu_count?: number;
}

export interface KolomDinamisItem {
    id: number;
    kategori_id: number | null;
    kategori_nama?: string;
    nama_kolom: string;
    tipe_data: 'text' | 'number' | 'date' | 'select';
    opsi: string | null;
    options?: string[];
    wajib: boolean;
    urutan: number;
}
