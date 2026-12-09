import { router, usePage } from '@inertiajs/react';

import type { AppRoutes, SharedPageProps } from '../types/mbg';

export function useAppRoutes(): AppRoutes {
    const { props } = usePage<SharedPageProps>();
    return props.routes;
}

export function penerimaPath(routes: AppRoutes, kode: string): string {
    return routes.penerima?.[kode] ?? routes.dashboard ?? '/';
}

export function penerimaFilterPath(routes: AppRoutes, kode: string): string {
    return routes.penerimaFilter?.[kode] ?? penerimaPath(routes, kode);
}

export function penerimaTemplatePath(routes: AppRoutes, kode: string): string {
    return routes.penerimaTemplate?.[kode] ?? penerimaPath(routes, kode);
}

export function readXsrfToken(): string {
    if (typeof document === 'undefined') return '';
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    if (!match) return '';
    try {
        return decodeURIComponent(match[1]);
    } catch {
        return match[1];
    }
}

export async function postJsonFetch(
    url: string,
    payload: Record<string, unknown>,
    signal?: AbortSignal,
): Promise<Response> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
    };
    const xsrf = readXsrfToken();
    if (xsrf) {
        headers['X-XSRF-TOKEN'] = xsrf;
    }
    return fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify(payload),
        signal,
    });
}

export function visitFiltered(
    filterUrl: string,
    payload: Record<string, string | number | boolean>,
    options?: {
        preserveState?: boolean;
        preserveScroll?: boolean;
        replace?: boolean;
        onStart?: () => void;
        onFinish?: () => void;
    },
): void {
    router.post(filterUrl, payload, {
        preserveState: options?.preserveState ?? false,
        preserveScroll: options?.preserveScroll ?? false,
        replace: options?.replace ?? false,
        onStart: options?.onStart,
        onFinish: options?.onFinish,
    });
}

export function submitPostDownload(
    url: string,
    fields: Record<string, string | number>,
    csrfToken: string,
    openNewTab = false,
): void {
    if (typeof document === 'undefined') return;
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = url;
    form.style.display = 'none';
    if (openNewTab) {
        form.target = '_blank';
        form.rel = 'noopener noreferrer';
    }

    const addField = (name: string, value: string) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.appendChild(input);
    };

    if (csrfToken) {
        addField('_token', csrfToken);
    }
    for (const [k, v] of Object.entries(fields)) {
        addField(k, String(v));
    }

    document.body.appendChild(form);
    form.submit();
    document.body.removeChild(form);
}
