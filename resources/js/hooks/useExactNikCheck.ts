import { useEffect, useState } from 'react';

import { postJsonFetch, useAppRoutes } from '../lib/routes';
import { isDigits16, stripNik } from '../lib/validation';

export interface ExactMasterIbuHit {
    id: number;
    dusun_id: number;
    dusun: string;
    same_dusun: boolean;
    nik: string;
    nama: string;
    tanggal_lahir: string;
}

export interface ExactActiveRecipientHit {
    id: number;
    nama: string;
    kategori: string;
    kategori_kode: string;
    dusun: string;
    same_dusun: boolean;
}

export interface ExactNikCheckState {
    checking: boolean;
    checkedNik: string;
    masterIbu: ExactMasterIbuHit | null;
    activeRecipient: ExactActiveRecipientHit | null;
}

/**
 * Real-time unique-NIK lookup against /master-ibu/search?exact_nik=1.
 * Fires only when a full 16-digit NIK is entered (and differs from skipNik when editing).
 */
export function useExactNikCheck(nik: string, enabled: boolean, skipNik?: string | null): ExactNikCheckState {
    const routes = useAppRoutes();
    const searchUrl = routes.masterIbuSearch;
    const clean = stripNik(nik);
    const skipClean = skipNik ? stripNik(skipNik) : '';
    const shouldCheck = Boolean(searchUrl) && enabled && isDigits16(clean) && clean !== skipClean;

    const [state, setState] = useState<ExactNikCheckState>({
        checking: false,
        checkedNik: '',
        masterIbu: null,
        activeRecipient: null,
    });

    useEffect(() => {
        if (!shouldCheck) {
            setState({
                checking: false,
                checkedNik: '',
                masterIbu: null,
                activeRecipient: null,
            });
            return;
        }

        const controller = new AbortController();
        setState((prev) => ({
            ...prev,
            checking: true,
            masterIbu: prev.checkedNik === clean ? prev.masterIbu : null,
            activeRecipient: prev.checkedNik === clean ? prev.activeRecipient : null,
        }));

        const timer = window.setTimeout(async () => {
            try {
                const res = await postJsonFetch(searchUrl!, { q: clean, exact_nik: '1' }, controller.signal);
                if (!res.ok) {
                    setState({ checking: false, checkedNik: clean, masterIbu: null, activeRecipient: null });
                    return;
                }
                const payload = (await res.json()) as {
                    exact?: ExactMasterIbuHit | null;
                    active_recipient?: ExactActiveRecipientHit | null;
                };
                setState({
                    checking: false,
                    checkedNik: clean,
                    masterIbu: payload.exact ?? null,
                    activeRecipient: payload.active_recipient ?? null,
                });
            } catch {
                if (!controller.signal.aborted) {
                    setState({ checking: false, checkedNik: clean, masterIbu: null, activeRecipient: null });
                }
            }
        }, 160);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [clean, shouldCheck, searchUrl]);

    return state;
}
