import { Head, Link } from '@inertiajs/react';
import { RefreshCw, Wrench } from 'lucide-react';

interface Props {
    status: number;
    maintenance?: boolean;
    message?: string;
    eta?: string;
    enabled_at?: string;
}

const errorCopy: Record<number, { kicker: string; title: string; desc: string }> = {
    503: {
        kicker: 'PEMELIHARAAN SISTEM',
        title: 'Layanan Sedang Dalam Pemeliharaan',
        desc: 'Aplikasi Posyandu Desa Alastengah sedang menjalani pembaruan singkat agar layanan makin stabil.',
    },
    500: {
        kicker: 'KESALAHAN SERVER',
        title: 'Terjadi Gangguan Internal',
        desc: 'Sistem mengalami kendala sementara. Silakan muat ulang halaman beberapa saat lagi.',
    },
    404: {
        kicker: 'HALAMAN TIDAK DITEMUKAN',
        title: 'Halaman yang Anda Cari Tidak Tersedia',
        desc: 'Tautan mungkin sudah berubah atau Anda tidak memiliki akses ke alamat tersebut.',
    },
    403: {
        kicker: 'AKSES DITOLAK',
        title: 'Anda Tidak Memiliki Izin',
        desc: 'Halaman ini dibatasi sesuai peran pengguna pada sistem Posyandu Desa Alastengah.',
    },
    429: {
        kicker: 'BATAS PERMINTAAN',
        title: 'Terlalu Banyak Permintaan',
        desc: 'Mohon tunggu sejenak sebelum mencoba kembali.',
    },
};

export default function ErrorPage({ status, maintenance, message, eta, enabled_at }: Props) {
    const info = errorCopy[status] ?? {
        kicker: `STATUS ${status}`,
        title: 'Terjadi Kesalahan',
        desc: 'Silakan kembali ke halaman utama atau muat ulang halaman.',
    };

    const isMaint = status === 503 || maintenance;

    return (
        <div
            style={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '24px 16px',
                backgroundColor: '#F2EFE7',
                fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            }}
        >
            <Head title={`${status} — ${info.title}`} />

            <div
                style={{
                    width: '100%',
                    maxWidth: '520px',
                    background: '#FFFFFF',
                    border: '1px solid #D9D4C7',
                    borderRadius: '16px',
                    padding: '36px 32px',
                    textAlign: 'center',
                    boxShadow: '0 2px 6px rgba(27,67,50,.06), 0 8px 24px -8px rgba(27,67,50,.09)',
                }}
            >
                <img
                    src="/assets/brand/logo-emblem.png"
                    alt="Emblem Posyandu Desa Alastengah"
                    style={{ width: '72px', height: '72px', borderRadius: '50%', margin: '0 auto 16px' }}
                />

                <div
                    style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 12px',
                        borderRadius: '9999px',
                        backgroundColor: isMaint ? '#FDF3E3' : '#FBECEB',
                        color: isMaint ? '#9C661F' : '#A63A32',
                        fontSize: '12px',
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        marginBottom: '12px',
                    }}
                >
                    {isMaint && <Wrench size={13} />}
                    {info.kicker} • HTTP {status}
                </div>

                <h1
                    style={{
                        margin: '0 0 10px',
                        fontFamily: "'Playfair Display', Georgia, serif",
                        fontSize: '1.85rem',
                        fontWeight: 700,
                        color: '#1D211F',
                        lineHeight: 1.2,
                    }}
                >
                    {info.title}
                </h1>

                <p style={{ margin: '0 0 20px', fontSize: '15px', color: '#646B66', lineHeight: 1.6 }}>
                    {message || info.desc}
                </p>

                {isMaint && (eta || enabled_at) && (
                    <div
                        style={{
                            backgroundColor: '#F2EFE7',
                            borderRadius: '12px',
                            padding: '14px 16px',
                            marginBottom: '22px',
                            display: 'flex',
                            justifyContent: 'center',
                            gap: '24px',
                            flexWrap: 'wrap',
                            fontSize: '13.5px',
                            color: '#1D211F',
                        }}
                    >
                        {eta && (
                            <div>
                                <span style={{ color: '#646B66' }}>Estimasi Selesai: </span>
                                <strong>{eta}</strong>
                            </div>
                        )}
                        {enabled_at && (
                            <div>
                                <span style={{ color: '#646B66' }}>Mulai: </span>
                                <strong>{enabled_at}</strong>
                            </div>
                        )}
                    </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    {isMaint ? (
                        <button type="button" onClick={() => window.location.reload()} className="portal-btn-primary">
                            <RefreshCw size={15} />
                            Muat Ulang Halaman
                        </button>
                    ) : (
                        <Link href="/" className="portal-btn-primary">
                            Kembali ke Portal Utama
                        </Link>
                    )}
                </div>
            </div>
        </div>
    );
}
