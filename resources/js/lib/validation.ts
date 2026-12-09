export type KategoriKode = 'bumil' | 'busui' | 'batita' | 'balita';

export type FocusField =
    | 'nik'
    | 'tanggal_lahir'
    | 'jenis_kelamin'
    | 'hpht'
    | 'lila'
    | 'nama_anak'
    | 'nik_anak'
    | 'tanggal_lahir_anak'
    | 'nama_ibu'
    | 'nik_ibu'
    | 'tanggal_lahir_ibu';

export interface LiveWarning {
    type: 'danger' | 'warning';
    label: string;
    field?: FocusField;
}

export interface PenerimaFormSnapshot {
    nik: string;
    tanggal_lahir: string;
    jenis_kelamin: string;
    hpht: string;
    nama_anak: string;
    nik_anak: string;
    tanggal_lahir_anak: string;
    nama_ibu: string;
    nik_ibu: string;
    tanggal_lahir_ibu: string;
}

const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function stripNik(raw: string): string {
    return raw.replace(/\D/g, '').slice(0, 16);
}

export function formatNikGroups(raw: string): string {
    const clean = stripNik(raw);
    if (clean.length <= 6) return clean;
    if (clean.length <= 12) return `${clean.slice(0, 6)} ${clean.slice(6)}`;
    return `${clean.slice(0, 6)} ${clean.slice(6, 12)} ${clean.slice(12)}`;
}

export function formatNik4444(raw: string): string {
    const clean = stripNik(raw);
    return clean.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export interface DecodedNikParts {
    clean: string;
    wilayah: string;
    prov: string;
    kab: string;
    kec: string;
    dobSegment: string;
    urut: string;
    dobValid: boolean;
    dobIso: string | null;
    dobLabel: string | null;
    gender: 'L' | 'P' | null;
    genderLabel: string | null;
    rawDay: number | null;
}

/**
 * Decodes Indonesia's 16-digit NIK anatomy:
 * - Digits 1-6: Kode Wilayah (PP KK CC)
 * - Digits 7-12: Tanggal Lahir & Jenis Kelamin (DDMMYY; DD+40 for female)
 * - Digits 13-16: Nomor Urut (NNNN)
 */
export function decodeNikParts(raw: string, now: Date = new Date()): DecodedNikParts {
    const clean = stripNik(raw);
    const wilayah = clean.slice(0, 6);
    const prov = clean.slice(0, 2);
    const kab = clean.slice(2, 4);
    const kec = clean.slice(4, 6);
    const dobSegment = clean.slice(6, 12);
    const urut = clean.slice(12, 16);

    const base: DecodedNikParts = {
        clean,
        wilayah,
        prov,
        kab,
        kec,
        dobSegment,
        urut,
        dobValid: false,
        dobIso: null,
        dobLabel: null,
        gender: null,
        genderLabel: null,
        rawDay: null,
    };

    if (dobSegment.length < 6) {
        return base;
    }

    const rawDay = Number.parseInt(dobSegment.slice(0, 2), 10);
    const month = Number.parseInt(dobSegment.slice(2, 4), 10);
    const yy = Number.parseInt(dobSegment.slice(4, 6), 10);
    base.rawDay = rawDay;

    let day = rawDay;
    let gender: 'L' | 'P' | null = null;
    if (rawDay >= 41 && rawDay <= 71) {
        day = rawDay - 40;
        gender = 'P';
    } else if (rawDay >= 1 && rawDay <= 31) {
        gender = 'L';
    } else {
        return base;
    }

    if (month < 1 || month > 12) {
        return base;
    }

    const curYY = now.getFullYear() % 100;
    const year = yy <= curYY ? 2000 + yy : 1900 + yy;
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
        return base;
    }

    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const label = `${day} ${BULAN_ID[month - 1]} ${year}`;

    return {
        ...base,
        dobValid: true,
        dobIso: iso,
        dobLabel: label,
        gender,
        genderLabel: gender === 'P' ? 'Perempuan (P)' : 'Laki-laki (L)',
    };
}

export function formatIsoDateShort(iso: string): string {
    const dt = parseIsoDate(iso);
    if (!dt) return '';
    return `${dt.getDate()} ${BULAN_ID[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function isDigits16(val: string): boolean {
    return /^\d{16}$/.test(val.trim());
}

export function parseIsoDate(iso: string): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
        return null;
    }
    return dt;
}

function addMonths(dt: Date, months: number): Date {
    const targetMonth = dt.getMonth() + months;
    const result = new Date(dt.getFullYear(), targetMonth, dt.getDate());
    // Clamp overflow like Go time.AddDate semantics closely enough for calendar months
    if (result.getDate() !== dt.getDate()) {
        result.setDate(0);
    }
    return result;
}

export function expectedDobSegment(dobIso: string, jk: string): string {
    const dt = parseIsoDate(dobIso);
    if (!dt) return '';
    let day = dt.getDate();
    if (jk.toUpperCase() === 'P') {
        day += 40;
    }
    const dd = String(day).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const yy = String(dt.getFullYear() % 100).padStart(2, '0');
    return `${dd}${mm}${yy}`;
}

export function formatAge(dobIso: string, now: Date = new Date()): { text: string; totalMonths: number } | null {
    const dob = parseIsoDate(dobIso);
    if (!dob) return null;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (dob > today) return null;

    let years = today.getFullYear() - dob.getFullYear();
    let months = today.getMonth() - dob.getMonth();
    if (today.getDate() < dob.getDate()) {
        months -= 1;
    }
    if (months < 0) {
        years -= 1;
        months += 12;
    }

    const totalMonths = years * 12 + months;
    if (years <= 0) {
        return { text: `${months} bln`, totalMonths };
    }
    if (years >= 10 || months === 0) {
        return { text: `${years} thn`, totalMonths };
    }
    return { text: `${years} thn ${months} bln`, totalMonths };
}

export function calcPregnancyInfo(
    hphtIso: string,
    now: Date = new Date(),
): { weeks: number; days: number; hplLabel: string; overdue: boolean; future: boolean } | null {
    const hpht = parseIsoDate(hphtIso);
    if (!hpht) return null;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffMs = today.getTime() - hpht.getTime();
    const diffDays = Math.floor(diffMs / 86_400_000);

    const hpl = new Date(hpht.getTime());
    hpl.setDate(hpl.getDate() + 280);
    const hplLabel = `${hpl.getDate()} ${BULAN_ID[hpl.getMonth()]} ${hpl.getFullYear()}`;

    if (diffDays < 0) {
        return { weeks: 0, days: 0, hplLabel, overdue: false, future: true };
    }
    const weeks = Math.floor(diffDays / 7);
    const days = diffDays % 7;
    const overdue = hpht < addMonths(today, -11);

    return { weeks, days, hplLabel, overdue, future: false };
}

/**
 * Mirrors models/penerima.go GuidelineWarnings 1-to-1 for real-time form feedback.
 */
export function evaluateLivePenerimaWarnings(
    kode: KategoriKode,
    data: PenerimaFormSnapshot,
    now: Date = new Date(),
): LiveWarning[] {
    const warnings: LiveWarning[] = [];
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const nik = data.nik.trim();
    const dob = parseIsoDate(data.tanggal_lahir);
    const jk = (kode === 'bumil' || kode === 'busui' ? 'P' : data.jenis_kelamin).toUpperCase();

    if (nik.length > 0 && dob) {
        const exp = expectedDobSegment(data.tanggal_lahir, jk);
        if (!isDigits16(nik) || !exp || nik.slice(6, 12) !== exp) {
            warnings.push({ type: 'danger', label: 'NIK ≠ Tgl Lahir/JK', field: 'nik' });
        }
    } else if (nik.length > 0 && !isDigits16(nik)) {
        warnings.push({ type: 'danger', label: `NIK ${nik.length}/16 digit`, field: 'nik' });
    }

    const nikAnak = data.nik_anak.trim();
    const nikIbu = data.nik_ibu.trim();
    if (nik !== '' && ((nikAnak !== '' && nik === nikAnak) || (nikIbu !== '' && nik === nikIbu))) {
        warnings.push({
            type: 'danger',
            label: 'NIK sama dengan pendamping',
            field: kode === 'busui' ? 'nik_anak' : 'nik_ibu',
        });
    }

    if ((kode === 'bumil' || kode === 'busui') && jk !== 'P') {
        warnings.push({ type: 'danger', label: 'Gender wajib P', field: 'jenis_kelamin' });
    }

    if (dob && dob > addMonths(today, -6)) {
        warnings.push({ type: 'danger', label: 'Usia < 6 bln', field: 'tanggal_lahir' });
    }

    if (kode === 'bumil') {
        const hpht = parseIsoDate(data.hpht);
        if (hpht && (hpht > today || hpht < addMonths(today, -11))) {
            warnings.push({ type: 'danger', label: 'HPHT > 11 bln • Pindah ke Busui', field: 'hpht' });
        }
    }

    if (kode === 'busui') {
        if (!data.nama_anak.trim() || !nikAnak || !parseIsoDate(data.tanggal_lahir_anak)) {
            warnings.push({
                type: 'warning',
                label: 'Data Anak belum lengkap',
                field: !data.nama_anak.trim() ? 'nama_anak' : !nikAnak ? 'nik_anak' : 'tanggal_lahir_anak',
            });
        }
        const dobAnak = parseIsoDate(data.tanggal_lahir_anak);
        if (dobAnak) {
            if (dobAnak < addMonths(today, -24)) {
                warnings.push({
                    type: 'danger',
                    label: 'Anak > 2 thn • Pindah ke Batita',
                    field: 'tanggal_lahir_anak',
                });
            }
            if (dob && dobAnak <= dob) {
                warnings.push({ type: 'danger', label: 'Tgl lahir anak ≤ ibu', field: 'tanggal_lahir_anak' });
            }
        }
    }

    if (kode === 'batita' || kode === 'balita') {
        if (!data.nama_ibu.trim() || !nikIbu) {
            warnings.push({
                type: 'warning',
                label: 'Data Ibu belum lengkap',
                field: !data.nama_ibu.trim() ? 'nama_ibu' : 'nik_ibu',
            });
        }
        const dobIbu = parseIsoDate(data.tanggal_lahir_ibu);
        if (isDigits16(nikIbu) && dobIbu) {
            const expIbu = expectedDobSegment(data.tanggal_lahir_ibu, 'P');
            if (nikIbu.slice(6, 12) !== expIbu) {
                warnings.push({ type: 'danger', label: 'NIK Ibu ≠ Tgl Lahir Ibu', field: 'nik_ibu' });
            }
        }
        if (dob) {
            if (dob <= addMonths(today, -60)) {
                warnings.push({ type: 'danger', label: 'Usia ≥ 60 bln (> 59 bln)', field: 'tanggal_lahir' });
            } else if (kode === 'batita' && dob <= addMonths(today, -36)) {
                warnings.push({ type: 'warning', label: 'Usia ≥ 3 thn • Pindah ke Balita', field: 'tanggal_lahir' });
            }
        }
    }

    return warnings;
}

export type WarningQuickAction = { kind: 'move'; targetKategori: KategoriKode } | { kind: 'focus'; field: FocusField };

/**
 * Maps any Go GuidelineWarning label to a 1-click corrective action (either open Move Modal or focus the exact field in Drawer).
 */
export function resolveWarningAction(label: string, kode: KategoriKode): WarningQuickAction {
    const lower = label.toLowerCase();
    if (lower.includes('pindah ke busui')) {
        return { kind: 'move', targetKategori: 'busui' };
    }
    if (lower.includes('pindah ke batita')) {
        return { kind: 'move', targetKategori: 'batita' };
    }
    if (lower.includes('pindah ke balita')) {
        return { kind: 'move', targetKategori: 'balita' };
    }
    if (lower.includes('nik ibu')) {
        return { kind: 'focus', field: 'nik_ibu' };
    }
    if (lower.includes('data ibu')) {
        return { kind: 'focus', field: 'nama_ibu' };
    }
    if (lower.includes('data anak')) {
        return { kind: 'focus', field: 'nama_anak' };
    }
    if (lower.includes('tgl lahir anak')) {
        return { kind: 'focus', field: 'tanggal_lahir_anak' };
    }
    if (lower.includes('hpht')) {
        return { kind: 'focus', field: 'hpht' };
    }
    if (lower.includes('gender')) {
        return { kind: 'focus', field: 'jenis_kelamin' };
    }
    if (lower.includes('usia')) {
        return { kind: 'focus', field: 'tanggal_lahir' };
    }
    if (lower.includes('pendamping')) {
        return { kind: 'focus', field: kode === 'busui' ? 'nik_anak' : 'nik_ibu' };
    }
    return { kind: 'focus', field: 'nik' };
}
