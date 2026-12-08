import { ReactNode } from 'react';

/* Drawn for this page in one stroke weight. No icon set from any call product. */
function Icon({ d, children }: { d?: string; children?: ReactNode }) {
    return (
        <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth={1.7}
            strokeLinecap='round'
            strokeLinejoin='round'
            aria-hidden
        >
            {d && <path d={d} />}
            {children}
        </svg>
    );
}

export const IconMic = () => (
    <Icon d='M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21'>
        <rect x={9} y={3} width={6} height={11} rx={3} />
    </Icon>
);
export const IconCamera = () => (
    <Icon d='M15.5 10.5 21 7.5v9l-5.5-3'>
        <rect x={3} y={6.5} width={12.5} height={11} rx={2.2} />
    </Icon>
);
export const IconCaptions = () => (
    <Icon d='M10.2 10.6a2 2 0 1 0 0 2.8M16.4 10.6a2 2 0 1 0 0 2.8'>
        <rect x={3} y={5} width={18} height={14} rx={2.4} />
    </Icon>
);
export const IconHand = () => (
    <Icon d='M8.5 12V6.2a1.4 1.4 0 0 1 2.8 0V11m0-.4V4.6a1.4 1.4 0 0 1 2.8 0V11m0-4.6a1.4 1.4 0 0 1 2.8 0v7.8M8.5 9.4a1.4 1.4 0 0 0-2.8 0v5.2a6.2 6.2 0 0 0 11.9 2.4l1.6-4.4a1.4 1.4 0 0 0-2.3-1.5' />
);
export const IconShare = () => (
    <Icon d='M12 13V8m-2.4 2.2L12 7.8l2.4 2.4M8.5 20h7'>
        <rect x={3} y={4} width={18} height={12.5} rx={2.2} />
    </Icon>
);
export const IconMore = () => (
    <Icon>
        <circle cx={12} cy={5.5} r={0.9} fill='currentColor' />
        <circle cx={12} cy={12} r={0.9} fill='currentColor' />
        <circle cx={12} cy={18.5} r={0.9} fill='currentColor' />
    </Icon>
);
export const IconLeave = () => (
    <Icon d='M3.6 14.6c4.9-4.6 11.9-4.6 16.8 0l-1.7 2.7-3.9-1.5v-2.5c-1.8-.6-3.8-.6-5.600 0v2.500l-3.900 1.500z' />
);
export const IconPeople = () => (
    <Icon d='M3.2 19c0-3.100 2.500-4.900 5.800-4.900s5.800 1.800 5.800 4.900M15.800 14.300c2.900.1 5 1.600 5 4.500'>
        <circle cx={9} cy={8} r={3.1} />
        <circle cx={16.6} cy={9} r={2.4} />
    </Icon>
);
export const IconChat = () => <Icon d='M4 5h16v11.500H9.500L4 20.500z' />;
export const IconPlay = () => (
    <svg viewBox='0 0 24 24' aria-hidden>
        <path d='M8 5.500v13l11-6.500z' fill='currentColor' />
    </svg>
);
/** A check that draws itself: give the path `pathLength={1}` styles in CSS. */
export const IconCheck = () => (
    <svg viewBox='0 0 16 16' aria-hidden>
        <path d='M3.5 8.500 6.700 11.500 12.500 5' pathLength={1} />
    </svg>
);
