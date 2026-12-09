/**
 * Official Kemendagri/Dukcapil region lookup for the first 6 digits of Indonesian NIK (PP KK CC).
 * Covers all 38 provinces, all 38 East Java kab/kota (+ key regions), all 24 Kab. Probolinggo
 * districts, all 5 Kota Probolinggo districts, and neighboring districts present in local records.
 */

const PROVINSI: Record<string, string> = {
    '11': 'Aceh',
    '12': 'Sumatera Utara',
    '13': 'Sumatera Barat',
    '14': 'Riau',
    '15': 'Jambi',
    '16': 'Sumatera Selatan',
    '17': 'Bengkulu',
    '18': 'Lampung',
    '19': 'Kep. Bangka Belitung',
    '21': 'Kepulauan Riau',
    '31': 'DKI Jakarta',
    '32': 'Jawa Barat',
    '33': 'Jawa Tengah',
    '34': 'DI Yogyakarta',
    '35': 'Jawa Timur',
    '36': 'Banten',
    '51': 'Bali',
    '52': 'Nusa Tenggara Barat',
    '53': 'Nusa Tenggara Timur',
    '61': 'Kalimantan Barat',
    '62': 'Kalimantan Tengah',
    '63': 'Kalimantan Selatan',
    '64': 'Kalimantan Timur',
    '65': 'Kalimantan Utara',
    '71': 'Sulawesi Utara',
    '72': 'Sulawesi Tengah',
    '73': 'Sulawesi Selatan',
    '74': 'Sulawesi Tenggara',
    '75': 'Gorontalo',
    '76': 'Sulawesi Barat',
    '81': 'Maluku',
    '82': 'Maluku Utara',
    '91': 'Papua',
    '92': 'Papua Barat',
    '93': 'Papua Selatan',
    '94': 'Papua Tengah',
    '95': 'Papua Pegunungan',
    '96': 'Papua Barat Daya',
};

const KAB_KOTA: Record<string, string> = {
    // Jawa Timur (35.01 - 35.79, lengkap 38 Kab/Kota)
    '3501': 'Kab. Pacitan',
    '3502': 'Kab. Ponorogo',
    '3503': 'Kab. Trenggalek',
    '3504': 'Kab. Tulungagung',
    '3505': 'Kab. Blitar',
    '3506': 'Kab. Kediri',
    '3507': 'Kab. Malang',
    '3508': 'Kab. Lumajang',
    '3509': 'Kab. Jember',
    '3510': 'Kab. Banyuwangi',
    '3511': 'Kab. Bondowoso',
    '3512': 'Kab. Situbondo',
    '3513': 'Kab. Probolinggo',
    '3514': 'Kab. Pasuruan',
    '3515': 'Kab. Sidoarjo',
    '3516': 'Kab. Mojokerto',
    '3517': 'Kab. Jombang',
    '3518': 'Kab. Nganjuk',
    '3519': 'Kab. Madiun',
    '3520': 'Kab. Magetan',
    '3521': 'Kab. Ngawi',
    '3522': 'Kab. Bojonegoro',
    '3523': 'Kab. Tuban',
    '3524': 'Kab. Lamongan',
    '3525': 'Kab. Gresik',
    '3526': 'Kab. Bangkalan',
    '3527': 'Kab. Sampang',
    '3528': 'Kab. Pamekasan',
    '3529': 'Kab. Sumenep',
    '3571': 'Kota Kediri',
    '3572': 'Kota Blitar',
    '3573': 'Kota Malang',
    '3574': 'Kota Probolinggo',
    '3575': 'Kota Pasuruan',
    '3576': 'Kota Mojokerto',
    '3577': 'Kota Madiun',
    '3578': 'Kota Surabaya',
    '3579': 'Kota Batu',

    // Beberapa Kab/Kota luar Jatim yang sering muncul
    '3171': 'Jakarta Pusat',
    '3172': 'Jakarta Utara',
    '3173': 'Jakarta Barat',
    '3174': 'Jakarta Selatan',
    '3175': 'Jakarta Timur',
    '5103': 'Kab. Badung',
    '5171': 'Kota Denpasar',
    '5204': 'Kab. Sumbawa',
    '5271': 'Kota Mataram',
};

const KECAMATAN: Record<string, string> = {
    // Kab. Probolinggo — lengkap 24 Kecamatan (35.13.01 - 35.13.24)
    '351301': 'Kec. Sukapura',
    '351302': 'Kec. Sumber',
    '351303': 'Kec. Kuripan',
    '351304': 'Kec. Bantaran',
    '351305': 'Kec. Leces',
    '351306': 'Kec. Banyuanyar',
    '351307': 'Kec. Tiris',
    '351308': 'Kec. Krucil',
    '351309': 'Kec. Gading',
    '351310': 'Kec. Pakuniran',
    '351311': 'Kec. Kotaanyar',
    '351312': 'Kec. Paiton',
    '351313': 'Kec. Besuk',
    '351314': 'Kec. Kraksaan',
    '351315': 'Kec. Krejengan',
    '351316': 'Kec. Pajarakan',
    '351317': 'Kec. Maron',
    '351318': 'Kec. Gending',
    '351319': 'Kec. Dringu',
    '351320': 'Kec. Tegalsiwalan',
    '351321': 'Kec. Sumberasih',
    '351322': 'Kec. Wonomerto',
    '351323': 'Kec. Tongas',
    '351324': 'Kec. Lumbang',

    // Kota Probolinggo — lengkap 5 Kecamatan (35.74.01 - 35.74.05)
    '357401': 'Kec. Kademangan',
    '357402': 'Kec. Wonoasih',
    '357403': 'Kec. Mayangan',
    '357404': 'Kec. Kanigaran',
    '357405': 'Kec. Kedopok',

    // Kecamatan sekitar Jatim & NTB yang tercatat di data posyandu
    '350503': 'Kec. Srengat',
    '350909': 'Kec. Bangsalsari',
    '351005': 'Kec. Muncar',
    '351018': 'Kec. Wongsorejo',
    '351107': 'Kec. Curahdami',
    '351112': 'Kec. Wringin',
    '351202': 'Kec. Besuki',
    '351412': 'Kec. Gempol',
    '351512': 'Kec. Balongbendo',
    '352415': 'Kec. Solokuro',
    '520408': 'Kec. Sumbawa',
};

// Kab/Kota whose full kecamatan list we have, so unknown codes can be flagged as typos
const COMPLETE_KEC_KAB = new Set(['3513', '3574']);

export interface ResolvedWilayah {
    provinsi: string | null;
    kabKota: string | null;
    kecamatan: string | null;
    primary: string;
    secondary: string;
    invalidCode: boolean;
}

export function resolveNikWilayah(wilayah6: string): ResolvedWilayah {
    const clean = wilayah6.replace(/\D/g, '').slice(0, 6);
    if (clean.length < 2) {
        return {
            provinsi: null,
            kabKota: null,
            kecamatan: null,
            primary: 'PP·KK·CC',
            secondary: 'Provinsi · Kab/Kota · Kec',
            invalidCode: false,
        };
    }

    const provCode = clean.slice(0, 2);
    const kabCode = clean.length >= 4 ? clean.slice(0, 4) : '';
    const kecCode = clean.length === 6 ? clean : '';

    const provinsi = PROVINSI[provCode] ?? null;
    const kabKota = kabCode ? (KAB_KOTA[kabCode] ?? null) : null;
    const kecamatan = kecCode ? (KECAMATAN[kecCode] ?? null) : null;

    if (!provinsi) {
        return {
            provinsi: null,
            kabKota: null,
            kecamatan: null,
            primary: `Prov ${provCode} tidak dikenal`,
            secondary: [provCode, clean.slice(2, 4), clean.slice(4, 6)].filter(Boolean).join('·'),
            invalidCode: true,
        };
    }

    if (kecCode && COMPLETE_KEC_KAB.has(kabCode) && !kecamatan) {
        return {
            provinsi,
            kabKota,
            kecamatan: null,
            primary: `Kec. ${clean.slice(4, 6)} tidak ada`,
            secondary: `${kabKota}, ${provinsi} (${provCode}·${clean.slice(2, 4)}·${clean.slice(4, 6)})`,
            invalidCode: true,
        };
    }

    if (kabCode && provCode === '35' && !kabKota) {
        return {
            provinsi,
            kabKota: null,
            kecamatan: null,
            primary: `Kab/Kota ${clean.slice(2, 4)} tidak ada`,
            secondary: `${provinsi} (${provCode}·${clean.slice(2, 4)})`,
            invalidCode: true,
        };
    }

    if (kecamatan && kabKota) {
        return {
            provinsi,
            kabKota,
            kecamatan,
            primary: kecamatan,
            secondary: `${kabKota}, ${provinsi}`,
            invalidCode: false,
        };
    }

    if (kabKota) {
        return {
            provinsi,
            kabKota,
            kecamatan: null,
            primary: kabKota,
            secondary: kecCode ? `${provinsi} (Kec. ${clean.slice(4, 6)})` : provinsi,
            invalidCode: false,
        };
    }

    return {
        provinsi,
        kabKota: null,
        kecamatan: null,
        primary: provinsi,
        secondary:
            clean.length > 2
                ? `Kode ${[provCode, clean.slice(2, 4), clean.slice(4, 6)].filter(Boolean).join('·')}`
                : `Kode Provinsi ${provCode}`,
        invalidCode: false,
    };
}
