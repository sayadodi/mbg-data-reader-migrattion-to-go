import type { VerifyNIKResult } from '../../types/mbg';

export type PortalCategoryKode = 'bumil' | 'busui' | 'batita' | 'balita';

export interface PortalCategoryInfo {
    kode: PortalCategoryKode;
    stepNum: string;
    stepLabel: string;
    name: string;
    shortName: string;
    desc: string;
    img: string;
    hex: string;
    softBg: string;
    borderHex: string;
    textHex: string;
    criteria: string;
    documents: string[];
    nextStageNote: string;
}

export const PORTAL_CATEGORIES: PortalCategoryInfo[] = [
    {
        kode: 'bumil',
        stepNum: '01',
        stepLabel: 'Tahap 1',
        name: 'Ibu Hamil',
        shortName: 'Bumil',
        desc: 'Pemantauan gizi ibu sejak awal masa kehamilan',
        img: '/assets/illustrations/cat-ibu-hamil.webp',
        hex: '#C05C46',
        softBg: '#FBF0ED',
        borderHex: '#EAC5BC',
        textHex: '#9A3D29',
        criteria: 'Ibu hamil yang berdomisili & terdata di Posyandu Desa Alastengah dengan pencatatan HPHT dan LILA.',
        documents: ['KTP-el / KK (16 digit NIK Ibu)', 'Buku KIA / catatan HPHT terakhir'],
        nextStageNote: 'Setelah melahirkan, kader memindahkan kepesertaan satu arah ke tahap Ibu Menyusui.',
    },
    {
        kode: 'busui',
        stepNum: '02',
        stepLabel: 'Tahap 2',
        name: 'Ibu Menyusui',
        shortName: 'Busui',
        desc: 'Dukungan nutrisi ibu bersama anak pendamping',
        img: '/assets/illustrations/cat-ibu-menyusui.webp',
        hex: '#C68B43',
        softBg: '#FCF5E8',
        borderHex: '#EBD6B1',
        textHex: '#8E5B1C',
        criteria:
            'Ibu menyusui dengan anak pendamping usia di bawah 2 tahun. NIK ibu maupun NIK anak pendamping dapat dicek mandiri.',
        documents: ['KTP-el Ibu & Kartu Keluarga terbaru', 'NIK & tanggal lahir anak pendamping'],
        nextStageNote: 'Saat anak berusia di atas 2 tahun, anak berpindah menjadi penerima mandiri di tahap Batita.',
    },
    {
        kode: 'batita',
        stepNum: '03',
        stepLabel: 'Tahap 3',
        name: 'Batita',
        shortName: 'Batita',
        desc: 'Anak usia di bawah 3 tahun (terhubung NIK Ibu)',
        img: '/assets/illustrations/cat-batita.webp',
        hex: '#2F6F5E',
        softBg: '#EBF5F1',
        borderHex: '#BDDAD0',
        textHex: '#215346',
        criteria:
            'Anak usia 6 bulan hingga di bawah 3 tahun (< 36 bulan) yang identitasnya tertaut dengan arsip Master Data Ibu.',
        documents: ['Kartu Keluarga (16 digit NIK Anak & NIK Ibu)', 'Buku KIA untuk pemantauan tumbuh kembang'],
        nextStageNote: 'Saat usia anak mencapai 3 tahun (36 bulan), kader memindahkan data ke tahap Balita.',
    },
    {
        kode: 'balita',
        stepNum: '04',
        stepLabel: 'Tahap 4',
        name: 'Balita',
        shortName: 'Balita',
        desc: 'Anak usia 3 hingga di bawah 5 tahun (≤ 59 bulan)',
        img: '/assets/illustrations/cat-balita.webp',
        hex: '#1B4332',
        softBg: '#E8F3EC',
        borderHex: '#B6D5C1',
        textHex: '#1B4332',
        criteria:
            'Anak usia 3 tahun hingga di bawah 5 tahun (< 60 bulan) sebagai tahap lanjutan pemantauan gizi MBG Posyandu.',
        documents: ['Kartu Keluarga (16 digit NIK Anak & NIK Ibu)', 'Catatan penimbangan Posyandu bulanan'],
        nextStageNote: 'Tahap akhir siklus balita Posyandu sebelum anak memasuki usia sekolah dasar/PAUD.',
    },
];

export function getCategoryThumb(kode?: string): string {
    const match = PORTAL_CATEGORIES.find((c) => c.kode === kode);
    return match ? match.img : '/assets/brand/logo-emblem.png';
}

export function getStatusVisual(status: VerifyNIKResult['status']) {
    if (status === 'AKTIF') {
        return {
            img: '/assets/status/status-aktif.webp',
            pill: 'Terdaftar Aktif',
            title: 'Kepesertaan MBG Aktif',
            accent: '#1B4332',
            softBg: '#E8F3EC',
            borderCls: 'border-[#B6D5C1]',
            headerBgCls: 'bg-[#E8F3EC]',
            pillCls: 'bg-[#1B4332] text-white',
            stampText: 'TERVERIFIKASI',
        };
    }
    if (status === 'VERIFIKASI') {
        return {
            img: '/assets/status/status-verifikasi.webp',
            pill: 'Proses Verifikasi',
            title: 'Data Dalam Verifikasi Kader',
            accent: '#9C661F',
            softBg: '#FDF3E3',
            borderCls: 'border-[#EBD2A7]',
            headerBgCls: 'bg-[#FDF3E3]',
            pillCls: 'bg-[#9C661F] text-white',
            stampText: 'VERIFIKASI',
        };
    }
    return {
        img: '/assets/status/status-belum.webp',
        pill: 'Belum Terdaftar',
        title: 'NIK Belum Tercatat',
        accent: '#A63A32',
        softBg: '#FBECEB',
        borderCls: 'border-[#EAC1BE]',
        headerBgCls: 'bg-[#FBECEB]',
        pillCls: 'bg-[#A63A32] text-white',
        stampText: 'BELUM TERDATA',
    };
}

/**
 * Renders a crisp high-DPI PNG proof pass on an offscreen Canvas for download or native Web Share.
 */
export async function renderProofPngBlob(result: VerifyNIKResult): Promise<Blob | null> {
    const visual = getStatusVisual(result.status);
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 680;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Warm paper background
    ctx.fillStyle = '#F2EFE7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Main civic pass card
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#D9D4C7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(40, 40, 1000, 600, 24);
    ctx.fill();
    ctx.stroke();

    // Header band
    ctx.fillStyle = visual.softBg;
    ctx.beginPath();
    ctx.roundRect(41, 41, 998, 152, [23, 23, 0, 0]);
    ctx.fill();

    // Emblem
    await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            ctx.save();
            ctx.beginPath();
            ctx.arc(118, 117, 42, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(img, 76, 75, 84, 84);
            ctx.restore();
            resolve();
        };
        img.onerror = () => resolve();
        img.src = '/assets/brand/logo-emblem.png';
    });

    // Header copy
    ctx.fillStyle = visual.accent;
    ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('BUKTI PENGECEKAN STATUS MBG — POSYANDU DESA ALASTENGAH', 184, 96, 820);

    ctx.fillStyle = '#1D211F';
    ctx.font = '700 36px "Playfair Display", Georgia, serif';
    ctx.fillText(result.status_label, 184, 146, 820);

    // Header separator
    ctx.strokeStyle = '#DDD7C9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(40, 193);
    ctx.lineTo(1040, 193);
    ctx.stroke();

    // Structured fields
    const drawField = (label: string, val: string, x: number, y: number, maxWidth = 440) => {
        ctx.fillStyle = '#646B66';
        ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(label.toUpperCase(), x, y, maxWidth);
        ctx.fillStyle = '#1D211F';
        ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(val || '-', x, y + 34, maxWidth);
    };

    drawField('NIK Tersamarkan', result.masked_nik, 86, 256);
    drawField('Nama Penerima (Tersamarkan)', result.masked_name || '-', 560, 256);
    drawField('Kategori Kepesertaan', result.kategori || '-', 86, 366);
    drawField('Wilayah Posyandu / Dusun', result.dusun || '-', 560, 366);
    drawField('Waktu Pengecekan', result.checked_at, 86, 476);
    drawField('Kode Status', result.status, 560, 476);

    // Footer divider & disclaimer
    ctx.strokeStyle = '#EAE6DC';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(86, 550);
    ctx.lineTo(994, 550);
    ctx.stroke();

    ctx.fillStyle = '#646B66';
    ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
        'Identitas disamarkan demi perlindungan privasi warga. Verifikasi resmi dilakukan melalui kader posyandu dusun.',
        86,
        590,
        908,
    );

    return new Promise<Blob | null>((resolve) => {
        canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
}
