import { AlertCircle, CheckCircle2, Info, MapPin, Sparkles } from 'lucide-react';
import {
    forwardRef,
    useLayoutEffect,
    useMemo,
    useRef,
    type ChangeEvent,
    type ClipboardEvent,
    type KeyboardEvent,
} from 'react';

import {
    decodeNikParts,
    expectedDobSegment,
    formatIsoDateShort,
    formatNik4444,
    formatNikGroups,
    isDigits16,
    stripNik,
} from '../lib/validation';
import { resolveNikWilayah } from '../lib/wilayah';

export interface NikInputProps {
    id?: string;
    value: string;
    onChange: (cleanDigits: string) => void;
    grouping?: '6-6-4' | '4-4-4-4';
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    autoComplete?: string;
    className?: string;
    /** Optional form values to compare against NIK digits 7-12 */
    expectedDob?: string;
    expectedGender?: string;
    /** Optional callback to copy valid decoded DOB & gender from NIK into form */
    onSyncFromNik?: (decoded: { dobIso: string; gender: 'L' | 'P' }) => void;
    /** Restrict sync button to female-only categories (e.g. bumil/busui/master ibu) */
    femaleOnly?: boolean;
    /** Show the compact 3-part NIK anatomy helper under the input */
    showBreakdown?: boolean;
    /** Optional compact helper variant for secondary fields (e.g. NIK Anak / NIK Ibu) */
    compact?: boolean;
}

function formatByGrouping(clean: string, grouping: '6-6-4' | '4-4-4-4'): string {
    return grouping === '4-4-4-4' ? formatNik4444(clean) : formatNikGroups(clean);
}

function digitCountToCaretPos(digitCount: number, grouping: '6-6-4' | '4-4-4-4'): number {
    if (digitCount <= 0) return 0;
    if (grouping === '4-4-4-4') {
        return digitCount + Math.floor((digitCount - 1) / 4);
    }
    // 6-6-4: spaces after 6th and 12th digit
    if (digitCount <= 6) return digitCount;
    if (digitCount <= 12) return digitCount + 1;
    return digitCount + 2;
}

const NikInput = forwardRef<HTMLInputElement, NikInputProps>(function NikInput(
    {
        id,
        value,
        onChange,
        grouping = '6-6-4',
        placeholder,
        required,
        disabled,
        autoComplete = 'off',
        className = '',
        expectedDob,
        expectedGender,
        onSyncFromNik,
        femaleOnly = false,
        showBreakdown = false,
        compact = false,
    },
    forwardedRef,
) {
    const innerRef = useRef<HTMLInputElement | null>(null);
    const pendingDigitCaretRef = useRef<number | null>(null);

    const clean = stripNik(value);
    const formatted = formatByGrouping(clean, grouping);

    const setRefs = (el: HTMLInputElement | null) => {
        innerRef.current = el;
        if (typeof forwardedRef === 'function') {
            forwardedRef(el);
        } else if (forwardedRef) {
            forwardedRef.current = el;
        }
    };

    // Restore exact caret position synchronously after React commits formatted value
    useLayoutEffect(() => {
        const targetDigits = pendingDigitCaretRef.current;
        if (targetDigits === null) return;
        pendingDigitCaretRef.current = null;

        const el = innerRef.current;
        if (!el || document.activeElement !== el) return;
        const pos = Math.min(digitCountToCaretPos(targetDigits, grouping), formatted.length);
        try {
            el.setSelectionRange(pos, pos);
        } catch {
            // ignore browsers that disallow selectionRange on certain input states
        }
    }, [formatted, grouping]);

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        const el = innerRef.current;
        if (!el) return;
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;

        // If pressing Backspace right after a formatting space, delete the digit before that space
        if (e.key === 'Backspace' && start === end && start > 0 && formatted[start - 1] === ' ') {
            e.preventDefault();
            const digitsBefore = formatted.slice(0, start).replace(/\D/g, '').length;
            if (digitsBefore > 0) {
                const delIdx = digitsBefore - 1;
                const nextClean = clean.slice(0, delIdx) + clean.slice(delIdx + 1);
                pendingDigitCaretRef.current = delIdx;
                onChange(nextClean);
            }
            return;
        }

        // If pressing Delete right before a formatting space, delete the digit after that space
        if (e.key === 'Delete' && start === end && start < formatted.length && formatted[start] === ' ') {
            e.preventDefault();
            const digitsBefore = formatted.slice(0, start).replace(/\D/g, '').length;
            if (digitsBefore < clean.length) {
                const nextClean = clean.slice(0, digitsBefore) + clean.slice(digitsBefore + 1);
                pendingDigitCaretRef.current = digitsBefore;
                onChange(nextClean);
            }
        }
    };

    const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
        const pastedDigits = e.clipboardData.getData('text').replace(/\D/g, '');
        if (!pastedDigits) {
            e.preventDefault();
            return;
        }
        e.preventDefault();
        const el = innerRef.current;
        if (!el) {
            onChange(pastedDigits.slice(0, 16));
            return;
        }

        // If user pastes a full 16-digit NIK, replace the whole value cleanly
        if (pastedDigits.length >= 16) {
            const nextClean = pastedDigits.slice(0, 16);
            pendingDigitCaretRef.current = nextClean.length;
            onChange(nextClean);
            return;
        }

        const start = el.selectionStart ?? formatted.length;
        const end = el.selectionEnd ?? formatted.length;
        const beforeDigits = formatted.slice(0, start).replace(/\D/g, '').length;
        const afterDigits = formatted.slice(0, end).replace(/\D/g, '').length;
        const merged = (clean.slice(0, beforeDigits) + pastedDigits + clean.slice(afterDigits)).slice(0, 16);
        pendingDigitCaretRef.current = Math.min(beforeDigits + pastedDigits.length, merged.length);
        onChange(merged);
    };

    const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        const rawCaret = e.target.selectionStart ?? raw.length;
        const allDigits = raw.replace(/\D/g, '');
        const digitsBeforeCaret = raw.slice(0, rawCaret).replace(/\D/g, '').length;

        // If input is already 16 digits and user typed an extra digit in the middle,
        // reject the overflow without corrupting trailing digits AND keep caret in place!
        if (allDigits.length > 16 && clean.length === 16) {
            const keepDigits = Math.max(0, digitsBeforeCaret - (allDigits.length - 16));
            const el = innerRef.current;
            if (el) {
                const pos = Math.min(digitCountToCaretPos(keepDigits, grouping), formatted.length);
                window.requestAnimationFrame(() => {
                    if (document.activeElement === el) {
                        try {
                            el.setSelectionRange(pos, pos);
                        } catch {
                            // ignore
                        }
                    }
                });
            }
            return;
        }

        const nextClean = allDigits.slice(0, 16);
        pendingDigitCaretRef.current = Math.min(digitsBeforeCaret, nextClean.length);
        onChange(nextClean);
    };

    const decoded = useMemo(() => decodeNikParts(clean), [clean]);
    const wilayahInfo = useMemo(() => resolveNikWilayah(decoded.wilayah), [decoded.wilayah]);

    const targetGender = femaleOnly ? 'P' : expectedGender ? expectedGender.toUpperCase() : '';
    const expectedSeg = useMemo(() => {
        if (!expectedDob || !targetGender) return '';
        return expectedDobSegment(expectedDob, targetGender);
    }, [expectedDob, targetGender]);

    const hasExpectedDob = Boolean(expectedDob && formatIsoDateShort(expectedDob));
    const hasExactExpected = expectedSeg !== '';
    const isMatched =
        isDigits16(clean) &&
        hasExpectedDob &&
        (hasExactExpected ? decoded.dobSegment === expectedSeg : decoded.dobValid && decoded.dobIso === expectedDob);
    const isMismatch =
        decoded.dobSegment.length === 6 &&
        hasExpectedDob &&
        (hasExactExpected ? decoded.dobSegment !== expectedSeg : !decoded.dobValid || decoded.dobIso !== expectedDob);
    const isGenderOnlyMismatch =
        isMismatch &&
        hasExactExpected &&
        decoded.dobValid &&
        decoded.dobIso === expectedDob &&
        decoded.gender !== targetGender;
    const isDobSegmentBad = decoded.dobSegment.length === 6 && !decoded.dobValid;
    const canSyncFromNik =
        Boolean(onSyncFromNik) &&
        isMismatch &&
        decoded.dobValid &&
        decoded.dobIso !== null &&
        decoded.gender !== null &&
        (!femaleOnly || decoded.gender === 'P');

    const defaultPlaceholder = grouping === '4-4-4-4' ? '3513 1251 0304 0004' : '351312 110924 0001';

    return (
        <div className="space-y-2">
            <input
                ref={setRefs}
                id={id}
                type="text"
                inputMode="numeric"
                autoComplete={autoComplete}
                required={required}
                disabled={disabled}
                placeholder={placeholder ?? defaultPlaceholder}
                value={formatted}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                onChange={handleChange}
                className={className}
            />

            {showBreakdown && (
                <div className="rounded-xl border border-[#E4DFD3] dark:border-[#2C332F] bg-[#FAF8F4] dark:bg-[#131615] p-2.5 space-y-2">
                    {/* 3-Part Semantic NIK Guide */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                        {/* Segment 1-6: Wilayah (Auto-detected Kemendagri) */}
                        <div
                            className={`px-2.5 py-1.5 rounded-lg border ${
                                wilayahInfo.invalidCode
                                    ? 'bg-[#FFF8F8] dark:bg-rose-500/10 border-rose-300 dark:border-rose-500/35'
                                    : wilayahInfo.kecamatan || wilayahInfo.kabKota
                                      ? 'bg-[#E8F3EC]/50 dark:bg-emerald-500/10 border-[#1B4332]/20 dark:border-emerald-500/25'
                                      : 'bg-white dark:bg-[#1A1E1C] border-[#ECE8DE] dark:border-[#2C332F]'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-[#7A827D]">
                                <span className="inline-flex items-center gap-1">
                                    <MapPin size={10} /> 1–6 Wilayah
                                </span>
                                {decoded.wilayah && (
                                    <span className="font-mono text-[10px] text-[#646B66] dark:text-[#98A29D]">
                                        {[decoded.prov, decoded.kab, decoded.kec].filter(Boolean).join('·')}
                                    </span>
                                )}
                            </div>
                            <div
                                className={`text-xs font-bold mt-0.5 truncate ${
                                    wilayahInfo.invalidCode
                                        ? 'text-[#A63A32] dark:text-rose-300'
                                        : 'text-[#1D211F] dark:text-[#F1EFEA]'
                                }`}
                                title={`${wilayahInfo.primary} — ${wilayahInfo.secondary}`}
                            >
                                {wilayahInfo.primary}
                            </div>
                            <div
                                className="text-[10px] text-[#646B66] dark:text-[#98A29D] truncate"
                                title={wilayahInfo.secondary}
                            >
                                {wilayahInfo.secondary}
                            </div>
                        </div>

                        {/* Segment 7-12: Tgl Lahir & JK */}
                        <div
                            className={`px-2.5 py-1.5 rounded-lg border ${
                                isMismatch || isDobSegmentBad
                                    ? 'bg-[#FFF8F8] dark:bg-rose-500/10 border-rose-300 dark:border-rose-500/35'
                                    : isMatched || (decoded.dobValid && !hasExpectedDob)
                                      ? 'bg-[#E8F3EC]/70 dark:bg-emerald-500/10 border-[#1B4332]/25 dark:border-emerald-500/30'
                                      : 'bg-white dark:bg-[#1A1E1C] border-[#ECE8DE] dark:border-[#2C332F]'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-[#7A827D]">
                                <span>7–12 Tgl &amp; JK</span>
                                {decoded.dobSegment ? (
                                    <span className="font-mono text-[10px] text-[#646B66] dark:text-[#98A29D]">
                                        {decoded.dobSegment}
                                    </span>
                                ) : hasExactExpected ? (
                                    <span className="font-mono text-[10px] text-[#1B4332] dark:text-emerald-400">
                                        Target {expectedSeg}
                                    </span>
                                ) : null}
                            </div>
                            <div
                                className={`text-xs font-bold mt-0.5 tabular-nums ${
                                    isMismatch || isDobSegmentBad
                                        ? 'text-[#A63A32] dark:text-rose-300'
                                        : isMatched || (decoded.dobValid && !hasExpectedDob)
                                          ? 'text-[#1B4332] dark:text-emerald-300'
                                          : 'text-[#1D211F] dark:text-[#F1EFEA]'
                                }`}
                            >
                                {decoded.dobValid
                                    ? `${decoded.dobLabel} · ${decoded.genderLabel}`
                                    : decoded.dobSegment.length === 6
                                      ? `${decoded.dobSegment} (Invalid)`
                                      : decoded.dobSegment || (hasExactExpected ? `Target: ${expectedSeg}` : 'DDMMYY')}
                            </div>
                            <div className="text-[10px] text-[#646B66] dark:text-[#98A29D] truncate">
                                {decoded.dobValid && decoded.rawDay !== null
                                    ? decoded.gender === 'P'
                                        ? `Digit 7–8 = ${decoded.rawDay} (tgl ${decoded.rawDay - 40} + 40)`
                                        : `Digit 7–8 = ${String(decoded.rawDay).padStart(2, '0')} (tgl asli, tanpa +40)`
                                    : hasExactExpected
                                      ? `Pembanding: ${formatIsoDateShort(expectedDob || '')} (${targetGender})`
                                      : 'L: 01–31 • P: tgl + 40 (41–71)'}
                            </div>
                        </div>

                        {/* Segment 13-16: No Urut */}
                        <div className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#1A1E1C] border border-[#ECE8DE] dark:border-[#2C332F]">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A827D]">
                                13–16 No. Urut
                            </div>
                            <div className="text-xs font-mono font-bold text-[#1D211F] dark:text-[#F1EFEA] mt-0.5 tabular-nums">
                                {decoded.urut || '0001'}
                            </div>
                            <div className="text-[10px] text-[#646B66] dark:text-[#98A29D]">
                                {decoded.urut.length === 4 ? 'Nomor urut registrasi' : '4 digit terakhir'}
                            </div>
                        </div>
                    </div>

                    {/* Explicit Male vs Female Rule Reminder */}
                    {!compact && (
                        <div className="flex items-start gap-1.5 text-[10.5px] text-[#646B66] dark:text-[#98A29D] leading-snug">
                            <Info size={12} className="shrink-0 mt-0.5 text-[#1B4332] dark:text-emerald-400" />
                            <span>
                                <strong>Pembeda Laki-laki &amp; Perempuan ada di digit 7–8 (tanggal lahir):</strong>{' '}
                                Laki-laki memakai tanggal asli (<code className="font-mono">01–31</code>), sedangkan
                                Perempuan <strong>ditambah 40</strong> (<code className="font-mono">41–71</code>).
                            </span>
                        </div>
                    )}

                    {/* Match / Mismatch Actionable Feedback */}
                    {isMatched && (
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1B4332] dark:text-emerald-400">
                            <CheckCircle2 size={13} className="shrink-0" />
                            <span>
                                Cocok dengan form ({formatIsoDateShort(expectedDob || '')}
                                {targetGender ? ` • ${targetGender}` : decoded.gender ? ` • ${decoded.gender}` : ''})
                            </span>
                        </div>
                    )}

                    {(isMismatch || isDobSegmentBad) && (
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-0.5">
                            <div className="flex items-start gap-1.5 text-[11px] font-semibold text-[#A63A32] dark:text-rose-300 leading-snug">
                                <AlertCircle size={13} className="shrink-0 mt-0.5" />
                                <span>
                                    {isDobSegmentBad
                                        ? `Segmen 7–12 (${decoded.dobSegment}) bukan tanggal valid.${hasExactExpected ? ` Form mengharapkan ${expectedSeg}.` : ''}`
                                        : isGenderOnlyMismatch && decoded.rawDay !== null
                                          ? targetGender === 'P'
                                              ? `Beda jenis kelamin! Digit 7–8 NIK = ${String(decoded.rawDay).padStart(2, '0')} (Laki-laki), sedangkan Perempuan harus tgl + 40 = ${expectedSeg.slice(0, 2)} (seharusnya ${expectedSeg}).`
                                              : `Beda jenis kelamin! Digit 7–8 NIK = ${decoded.rawDay} (Perempuan, +40), sedangkan Laki-laki harus tgl asli = ${expectedSeg.slice(0, 2)} (seharusnya ${expectedSeg}).`
                                          : hasExactExpected
                                            ? `Segmen 7–12 (${decoded.dobSegment}) tidak cocok — Form ${formatIsoDateShort(expectedDob || '')} (${targetGender}) seharusnya ${expectedSeg}.`
                                            : `Tanggal lahir di NIK (${decoded.dobLabel || decoded.dobSegment}) berbeda dengan form (${formatIsoDateShort(expectedDob || '')}).`}
                                </span>
                            </div>
                            {canSyncFromNik && onSyncFromNik && decoded.dobIso && decoded.gender && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        onSyncFromNik({
                                            dobIso: decoded.dobIso!,
                                            gender: decoded.gender!,
                                        })
                                    }
                                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-[#1B4332] hover:bg-[#143326] dark:bg-emerald-500 dark:text-[#0E1914] text-white text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                                >
                                    <Sparkles size={11} /> Pakai Tgl/JK dari NIK
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
});

export default NikInput;
