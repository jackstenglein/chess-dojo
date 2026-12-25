import type { JSX } from 'react';

/** The framed two by two board behind every picture. */
export const BOOK_BOARD = (
    <>
        <path d='M12 6H208V202H12z' fill='#f6ecd2' />
        <path
            d='M110 25L121 14M110 36L132 14M110 47L143 14M110 58L154 14M110 69L165 14M110 80L176 14M110 91L187 14M110 102L198 14M119 104L200 23M130 104L200 34M141 104L200 45M152 104L200 56M163 104L200 67M174 104L200 78M185 104L200 89M196 104L200 100M20 115L31 104M20 126L42 104M20 137L53 104M20 148L64 104M20 159L75 104M20 170L86 104M20 181L97 104M20 192L108 104M29 194L110 113M40 194L110 124M51 194L110 135M62 194L110 146M73 194L110 157M84 194L110 168M95 194L110 179M106 194L110 190'
            fill='none'
            stroke='#1d1a16'
            strokeWidth='2.6'
        />
        <path d='M20 14H200V194H20z' fill='none' stroke='#1d1a16' strokeWidth='5' />
    </>
);

/** Pictures of the tests, drawn like printed diagrams in an old chess book. */
export const BOOK_PICTURES = {
    queen: (
        <>
            <g
                strokeLinejoin='round'
                strokeLinecap='round'
                transform='translate(110 104) scale(0.9) translate(-110 -106)'
            >
                <g fill='#f6ecd2' stroke='#f6ecd2' strokeWidth='17'>
                    <path d='M66 146L48 84L78 114L78 60L102 108L110 50L118 108L142 60L142 114L172 84L154 146C128 138 92 138 66 146z' />
                    <path d='M33 74a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z' />
                    <path d='M65 48a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z' />
                    <path d='M101 38a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z' />
                    <path d='M137 48a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z' />
                    <path d='M169 74a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z' />
                    <path d='M66 146C92 138 128 138 154 146L150 163C126 155 94 155 70 163z' />
                    <path d='M70 163C94 155 126 155 150 163L156 184H64z' />
                </g>
                <path
                    d='M66 146L48 84L78 114L78 60L102 108L110 50L118 108L142 60L142 114L172 84L154 146C128 138 92 138 66 146z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M33 74a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M65 48a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M101 38a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M137 48a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M169 74a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M66 146C92 138 128 138 154 146L150 163C126 155 94 155 70 163z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M70 163C94 155 126 155 150 163L156 184H64z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
            </g>
        </>
    ),
    king: (
        <>
            <g
                strokeLinejoin='round'
                strokeLinecap='round'
                transform='translate(110 104) scale(0.9) translate(-110 -106)'
            >
                <g fill='#f6ecd2' stroke='#f6ecd2' strokeWidth='17'>
                    <path d='M110 60V30M97 41H123' fill='none' />
                    <path d='M110 104C96 86 98 68 110 58C122 68 124 86 110 104z' />
                    <path d='M110 98C100 70 62 62 49 88C40 110 60 128 70 146C94 138 126 138 150 146C160 128 180 110 171 88C158 62 120 70 110 98z' />
                    <path d='M110 98V138' fill='none' />
                    <path d='M62 94C68 82 88 86 98 104M158 94C152 82 132 86 122 104' fill='none' />
                    <path d='M70 146C94 138 126 138 150 146L148 163C124 155 96 155 72 163z' />
                    <path d='M72 163C96 155 124 155 148 163L154 184H66z' />
                </g>
                <path d='M110 60V30M97 41H123' fill='none' stroke='#1d1a16' strokeWidth='7' />
                <path
                    d='M110 104C96 86 98 68 110 58C122 68 124 86 110 104z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M110 98C100 70 62 62 49 88C40 110 60 128 70 146C94 138 126 138 150 146C160 128 180 110 171 88C158 62 120 70 110 98z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path d='M110 98V138' fill='none' stroke='#1d1a16' strokeWidth='5' />
                <path
                    d='M62 94C68 82 88 86 98 104M158 94C152 82 132 86 122 104'
                    fill='none'
                    stroke='#1d1a16'
                    strokeWidth='4'
                />
                <path
                    d='M70 146C94 138 126 138 150 146L148 163C124 155 96 155 72 163z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
                <path
                    d='M72 163C96 155 124 155 148 163L154 184H66z'
                    fill='#f6ecd2'
                    stroke='#1d1a16'
                    strokeWidth='6'
                />
            </g>
        </>
    ),
} satisfies Record<string, JSX.Element>;

/** The name of a chess book picture. */
export type BookPictureName = keyof typeof BOOK_PICTURES;
