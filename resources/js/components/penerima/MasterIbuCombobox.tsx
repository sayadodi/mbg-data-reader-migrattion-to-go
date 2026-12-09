import { Search, UserCheck, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { postJsonFetch, useAppRoutes } from '../../lib/routes';
import { formatNikGroups } from '../../lib/validation';
import type { MasterIbuOpt } from './types';

interface MasterIbuComboboxProps {
    initialOptions: MasterIbuOpt[];
    selectedLabel: string | null;
    onSelect: (m: MasterIbuOpt) => void;
    onClear: () => void;
}

export default function MasterIbuCombobox({
    initialOptions,
    selectedLabel,
    onSelect,
    onClear,
}: MasterIbuComboboxProps) {
    const routes = useAppRoutes();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<MasterIbuOpt[]>(initialOptions);
    const [openList, setOpenList] = useState(false);
    const [loading, setLoading] = useState(false);
    const [activeIdx, setActiveIdx] = useState(0);
    const boxRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setResults(initialOptions);
    }, [initialOptions]);

    useEffect(() => {
        const trimmed = query.trim();
        if (!trimmed || !routes.masterIbuSearch) {
            setResults(initialOptions);
            setLoading(false);
            return;
        }
        const searchUrl = routes.masterIbuSearch;
        const controller = new AbortController();
        setLoading(true);
        const timer = window.setTimeout(async () => {
            try {
                const res = await postJsonFetch(searchUrl, { q: trimmed, context: 'main' }, controller.signal);
                if (!res.ok) return;
                const data = (await res.json()) as { results?: MasterIbuOpt[] };
                if (data.results) {
                    setResults(data.results);
                    setActiveIdx(0);
                }
            } catch {
                if (controller.signal.aborted) return;
                // fallback to preloaded filtered options
                const q = trimmed.toLowerCase();
                setResults(initialOptions.filter((m) => m.nama.toLowerCase().includes(q) || m.nik.includes(trimmed)));
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }, 200);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query, initialOptions, routes.masterIbuSearch]);

    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
                setOpenList(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    const visible = results.slice(0, 7);

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (!openList && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            setOpenList(true);
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((idx) => (visible.length > 0 ? (idx + 1) % visible.length : 0));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((idx) => (visible.length > 0 ? (idx - 1 + visible.length) % visible.length : 0));
        } else if (e.key === 'Enter' && openList && visible[activeIdx]) {
            e.preventDefault();
            onSelect(visible[activeIdx]);
            setOpenList(false);
            setQuery('');
        } else if (e.key === 'Escape' && openList) {
            e.preventDefault();
            e.stopPropagation();
            setOpenList(false);
        }
    };

    return (
        <div
            ref={boxRef}
            className="p-3.5 rounded-xl bg-[#E8F3EC]/70 dark:bg-emerald-500/10 border border-[#1B4332]/20 dark:border-emerald-500/25 space-y-2"
        >
            <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1B4332] dark:text-emerald-300 flex items-center gap-1.5">
                    <UserCheck size={14} /> Tarik dari Master Data Ibu (Opsional)
                </span>
                {selectedLabel && (
                    <button
                        type="button"
                        onClick={() => {
                            onClear();
                            setQuery('');
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A63A32] dark:text-rose-400 hover:underline cursor-pointer"
                    >
                        <X size={12} /> Lepas
                    </button>
                )}
            </div>

            {selectedLabel ? (
                <div className="px-3 py-2 rounded-lg bg-white dark:bg-[#131615] border border-[#1B4332]/25 dark:border-emerald-500/30 text-xs font-semibold text-[#1B4332] dark:text-emerald-200 flex items-center justify-between gap-2">
                    <span className="truncate">{selectedLabel}</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#E8F3EC] dark:bg-emerald-500/20 shrink-0">
                        Terisi Otomatis
                    </span>
                    {openList && visible.length === 0 && !loading && query.trim() !== '' && (
                        <div className="mt-1.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] px-3 py-2.5 text-[11px] text-[#646B66] dark:text-[#98A29D]">
                            Tidak ada arsip Master Ibu yang cocok dengan &ldquo;{query.trim()}&rdquo;.
                        </div>
                    )}
                </div>
            ) : (
                <div className="relative">
                    <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#646B66] dark:text-[#98A29D] pointer-events-none"
                    />
                    <input
                        type="text"
                        value={query}
                        onFocus={() => setOpenList(true)}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setOpenList(true);
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder="Cari nama atau NIK ibu..."
                        className="w-full h-[40px] sm:h-[36px] pl-8 pr-14 rounded-lg border border-[#1B4332]/25 dark:border-emerald-500/30 bg-white dark:bg-[#131615] text-base sm:text-xs text-[#1D211F] dark:text-[#F1EFEA] outline-none focus:border-[#1B4332] dark:focus:border-emerald-400 box-border"
                    />
                    {loading && (
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-[#646B66]">
                            Cari...
                        </span>
                    )}

                    {openList && visible.length > 0 && (
                        <div className="mt-1.5 max-h-40 overflow-y-auto rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] shadow-lg p-1 space-y-0.5">
                            {visible.map((m, idx) => (
                                <button
                                    key={m.id}
                                    type="button"
                                    onMouseEnter={() => setActiveIdx(idx)}
                                    onClick={() => {
                                        onSelect(m);
                                        setOpenList(false);
                                        setQuery('');
                                    }}
                                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                        idx === activeIdx
                                            ? 'bg-[#1B4332] text-white dark:bg-emerald-500/20 dark:text-emerald-200'
                                            : 'text-[#1D211F] dark:text-[#E5E3DD] hover:bg-[#F2EFE7] dark:hover:bg-white/5'
                                    }`}
                                >
                                    <span className="font-semibold truncate">{m.nama}</span>
                                    <span
                                        className={`font-mono text-[11px] shrink-0 ${
                                            idx === activeIdx ? 'text-white/80 dark:text-emerald-300' : 'text-[#646B66]'
                                        }`}
                                    >
                                        {formatNikGroups(m.nik)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                    {openList && visible.length === 0 && !loading && query.trim() !== '' && (
                        <div className="mt-1.5 rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-white dark:bg-[#1A1E1C] px-3 py-2.5 text-[11px] text-[#646B66] dark:text-[#98A29D]">
                            Tidak ada arsip Master Ibu yang cocok dengan &ldquo;{query.trim()}&rdquo;.
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
