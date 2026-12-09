import { AnimatePresence, motion } from 'motion/react';

interface TableLoadingBarProps {
    active: boolean;
}

export default function TableLoadingBar({ active }: TableLoadingBarProps) {
    return (
        <AnimatePresence>
            {active && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    aria-hidden="true"
                    className="relative h-[2.5px] w-full overflow-hidden bg-[#E8F3EC] dark:bg-emerald-500/15"
                >
                    <motion.span
                        initial={{ x: '-45%' }}
                        animate={{ x: '240%' }}
                        transition={{ repeat: Number.POSITIVE_INFINITY, duration: 0.95, ease: 'easeInOut' }}
                        className="block h-full w-2/5 rounded-full bg-[#1B4332] dark:bg-emerald-400"
                    />
                </motion.div>
            )}
        </AnimatePresence>
    );
}
