import { animate, useInView } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

interface Props {
    value: number;
    className?: string;
    duration?: number;
}

export default function AnimatedNumber({ value, className, duration = 0.7 }: Props) {
    const ref = useRef<HTMLSpanElement>(null);
    const inView = useInView(ref, { once: true, margin: '-24px' });
    const [display, setDisplay] = useState(() => {
        if (typeof window === 'undefined' || value === 0) return value;
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? value : 0;
    });
    const prevValueRef = useRef(display);

    useEffect(() => {
        if (!inView) return;
        const prefersReduced =
            typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced || prevValueRef.current === value) {
            setDisplay(value);
            prevValueRef.current = value;
            return;
        }

        const from = prevValueRef.current;
        const controls = animate(from, value, {
            duration,
            ease: [0.22, 1, 0.36, 1],
            onUpdate: (latest) => setDisplay(Math.round(latest)),
            onComplete: () => {
                setDisplay(value);
                prevValueRef.current = value;
            },
        });

        return () => controls.stop();
    }, [inView, value, duration]);

    return (
        <span ref={ref} className={`tabular-nums ${className ?? ''}`}>
            {display.toLocaleString('id-ID')}
        </span>
    );
}
