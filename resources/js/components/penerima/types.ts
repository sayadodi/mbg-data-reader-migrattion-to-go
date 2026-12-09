import type { GuidelineWarning } from '../../types/mbg';

export interface PenerimaItem {
    id: number;
    dusun_id: number;
    dusun_nama: string;
    kategori_id: number;
    kategori_kode: string;
    nik: string;
    nama: string;
    tanggal_lahir: string;
    jenis_kelamin: string;
    hpht: string;
    lila: string;
    nama_anak: string;
    nik_anak: string;
    tanggal_lahir_anak: string;
    lila_anak: string;
    nama_ibu: string;
    nik_ibu: string;
    tanggal_lahir_ibu: string;
    updated_at_iso: string;
    guideline_warnings: GuidelineWarning[];
    validation_severity: 'success' | 'warning' | 'danger';
    nilai_kolom: Record<string, string>;
}

export interface MasterIbuOpt {
    id: number;
    dusun_id: number;
    nik: string;
    nama: string;
    tanggal_lahir: string | null;
}

export interface PenerimaSaveData {
    dusun_id: number;
    nik: string;
    nama: string;
    tanggal_lahir: string;
    jenis_kelamin: string;
    hpht: string;
    lila: string;
    nama_anak: string;
    nik_anak: string;
    tanggal_lahir_anak: string;
    lila_anak: string;
    nama_ibu: string;
    nik_ibu: string;
    tanggal_lahir_ibu: string;
    expected_updated_at: string;
    kolom: Record<string, string>;
}

export interface PenerimaMoveData {
    target_kategori: string;
    nama_anak: string;
    nik_anak: string;
    tanggal_lahir_anak: string;
    jenis_kelamin_anak: string;
    lila_anak: string;
}

export const KATEGORI_LABELS: Record<string, string> = {
    bumil: 'Ibu Hamil',
    busui: 'Ibu Menyusui',
    batita: 'Batita',
    balita: 'Balita',
};
