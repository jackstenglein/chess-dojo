import type { JSX } from 'react';

/** A folded-paper picture: its view box and shapes. */
interface PaperPicture {
    viewBox: string;
    shapes: JSX.Element;
}

/** A green 3D puzzle piece, for the heading of the tactics trainers. */
export const GREEN_PUZZLE_PIECE: PaperPicture = {
    viewBox: '20 8 196 196',
    shapes: (
        <>
            <defs>
                <linearGradient id='green-puzzle-face' x1='0' y1='0' x2='0.6' y2='1'>
                    <stop offset='0' stopColor='#a5e06a' />
                    <stop offset='1' stopColor='#5fae35' />
                </linearGradient>
                <clipPath id='green-puzzle-clip'>
                    <path d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z' />
                </clipPath>
            </defs>
            <path
                d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z'
                fill='#3a7a20'
                transform='translate(0 16)'
            />
            <path
                d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z'
                fill='#3a7a20'
                transform='translate(0 12)'
            />
            <path
                d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z'
                fill='#3a7a20'
                transform='translate(0 8)'
            />
            <path
                d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z'
                fill='#3a7a20'
                transform='translate(0 4)'
            />
            <path
                d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z'
                fill='url(#green-puzzle-face)'
            />
            <g clipPath='url(#green-puzzle-clip)' fill='none' strokeWidth='9'>
                <path
                    d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z'
                    stroke='#4c9429'
                    transform='translate(-2 -4)'
                    opacity='0.55'
                />
                <path
                    d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z'
                    stroke='#d6f7b0'
                    transform='translate(2 4)'
                    opacity='0.9'
                />
                <path
                    d='M40 62H78C84 62 86 57 82 52C72 38 82 18 100 18C118 18 128 38 118 52C114 57 116 62 122 62H152Q160 62 160 70V98C160 104 165 106 170 102C184 92 204 102 204 120C204 138 184 148 170 138C165 134 160 136 160 142V172Q160 180 152 180H40Q32 180 32 172V142C32 136 37 134 42 138C56 148 74 138 74 120C74 102 56 92 42 102C37 106 32 104 32 98V70Q32 62 40 62z'
                    fill='url(#green-puzzle-face)'
                    transform='translate(110 104) scale(0.93) translate(-110 -104)'
                />
            </g>
        </>
    ),
};

/** The colorful folded-paper pictures of the Puzzles page, drawn to sit on a colored tile. */
export const PAPER_PICTURES = {
    rush: {
        viewBox: '0 0 220 200',
        shapes: (
            <>
                <path d='M134 2 52 112 112 96z' fill='#ffe26a' />
                <path d='M52 112 100 112 112 96z' fill='#f7bd22' />
                <path d='M134 2 122 80 112 96z' fill='#f7bd22' />
                <path d='M122 80 172 80 112 96z' fill='#fff0a8' />
                <path d='M172 80 82 198 112 96z' fill='#ffd53a' />
                <path d='M82 198 100 112 112 96z' fill='#d98e0c' />
                <g fill='none' stroke='#ffc9a3' strokeWidth='6' strokeLinecap='round'>
                    <path d='M22 62H58' />
                    <path d='M10 92H38' />
                    <path d='M28 146H64' />
                </g>
            </>
        ),
    },
    forger: {
        viewBox: '0 0 220 200',
        shapes: (
            <>
                <path
                    d='M58 116 200 116 188 136 150 142 144 160 92 160 84 142 58 136z'
                    fill='#dfe6ef'
                />
                <path d='M129 116 200 116 188 136 150 142 144 160 129 160z' fill='#a9b6c8' />
                <path d='M14 116 58 116 58 136Q28 136 14 116z' fill='#ffffff' />
                <path d='M58 116 200 116 197 122 58 122z' fill='#ffffff' />
                <path d='M82 160 118 160 118 190 66 190 70 174z' fill='#cdd7e3' />
                <path d='M118 160 154 160 166 174 170 190 118 190z' fill='#8b9ab0' />
                <g transform='translate(104 66) rotate(-34)'>
                    <path d='M8 -8 100 -8 100 0 8 0z' fill='#e0a35c' />
                    <path d='M8 0 100 0 100 8 8 8z' fill='#a8652a' />
                    <path d='M-20 -34 0 -34 0 34 -20 34z' fill='#ffffff' />
                    <path d='M0 -34 18 -26 18 26 0 34z' fill='#b8c4d4' />
                    <path d='M-20 34 18 26 14 44 -16 44z' fill='#7d8ca3' />
                    <path d='M-20 -34 18 -26 12 -42 -14 -42z' fill='#e9eef5' />
                </g>
                <path
                    d='M44 68 49.6 78.4 60 84 49.6 89.6 44 100 38.4 89.6 28 84 38.4 78.4z'
                    fill='#ffd23f'
                />
                <path d='M44 68 49.6 78.4 60 84 49.6 89.6 44 100z' fill='#e0a21b' />
                <path
                    d='M24 44 27.5 50.5 34 54 27.5 57.5 24 64 20.5 57.5 14 54 20.5 50.5z'
                    fill='#ffd23f'
                />
                <path d='M24 44 27.5 50.5 34 54 27.5 57.5 24 64z' fill='#e0a21b' />
                <path
                    d='M150 88 153.5 94.5 160 98 153.5 101.5 150 108 146.5 101.5 140 98 146.5 94.5z'
                    fill='#ffd23f'
                />
                <path d='M150 88 153.5 94.5 160 98 153.5 101.5 150 108z' fill='#e0a21b' />
            </>
        ),
    },
    cagedKing: {
        viewBox: '4 0 212 210',
        shapes: (
            <>
                <path
                    d='M110 6a15 15 0 1 0 .01 0zM110 14a7 7 0 1 1-.01 0z'
                    fill='#ffd23f'
                    fillRule='evenodd'
                />
                <path
                    d='M44 178V104C44 58 74 36 110 36C146 36 176 58 176 104V178z'
                    fill='#6d1420'
                />
                <path d='M110 36C146 36 176 58 176 104V178H110z' fill='#560d18' />
                <g transform='translate(110 180) scale(0.87) translate(-110 -180)'>
                    <g fill='#160b26' stroke='#160b26' strokeWidth='6' strokeLinejoin='round'>
                        <path d='M104 50h12v10h11v10h-11v24h-12V70H93V60h11z' fill='#ffd23f' />
                        <path d='M110 50h6v10h11v10h-11v24h-6z' fill='#f0ab1c' />
                        <path
                            d='M110 108L98 86L74 82L66 100L86 136H134L154 100L146 82L122 86z'
                            fill='#ffffff'
                        />
                        <path d='M110 108L122 86L146 82L154 100L134 136H110z' fill='#f3c3c9' />
                        <path d='M110 78L101 90L110 112L119 90z' fill='#ffd23f' />
                        <path d='M110 78L119 90L110 112z' fill='#f0ab1c' />
                        <path d='M92 144H128L138 170H82z' fill='#ffffff' />
                        <path d='M110 144H128L138 170H110z' fill='#f3c3c9' />
                        <path d='M84 134H136V147H84z' fill='#ffd23f' />
                        <path d='M110 134H136V147H110z' fill='#f0ab1c' />
                        <path d='M74 167H146V180H74z' fill='#ffffff' />
                        <path d='M110 167H146V180H110z' fill='#f3c3c9' />
                    </g>
                    <path d='M104 50h12v10h11v10h-11v24h-12V70H93V60h11z' fill='#ffd23f' />
                    <path d='M110 50h6v10h11v10h-11v24h-6z' fill='#f0ab1c' />
                    <path
                        d='M110 108L98 86L74 82L66 100L86 136H134L154 100L146 82L122 86z'
                        fill='#ffffff'
                    />
                    <path d='M110 108L122 86L146 82L154 100L134 136H110z' fill='#f3c3c9' />
                    <path d='M110 78L101 90L110 112L119 90z' fill='#ffd23f' />
                    <path d='M110 78L119 90L110 112z' fill='#f0ab1c' />
                    <path d='M92 144H128L138 170H82z' fill='#ffffff' />
                    <path d='M110 144H128L138 170H110z' fill='#f3c3c9' />
                    <path d='M84 134H136V147H84z' fill='#ffd23f' />
                    <path d='M110 134H136V147H110z' fill='#f0ab1c' />
                    <path d='M74 167H146V180H74z' fill='#ffffff' />
                    <path d='M110 167H146V180H110z' fill='#f3c3c9' />
                </g>
                <path
                    d='M110 34C77.5 40 57.5 62 57.5 104V180H64.5V104C64.5 62 81.8 40 110 34z'
                    fill='#ffe26a'
                />
                <path
                    d='M110 34C79.6 40 61.0 62 61.0 104V180H64.5V104C64.5 62 81.8 40 110 34z'
                    fill='#f0ab1c'
                />
                <path
                    d='M110 34C138.2 40 155.5 62 155.5 104V180H162.5V104C162.5 62 142.6 40 110 34z'
                    fill='#ffe26a'
                />
                <path
                    d='M110 34C140.4 40 159.0 62 159.0 104V180H162.5V104C162.5 62 142.6 40 110 34z'
                    fill='#f0ab1c'
                />
                <path
                    d='M38 180V104C38 54 72 28 110 28C148 28 182 54 182 104V180H171V104C171 62 142 39 110 39C78 39 49 62 49 104V180z'
                    fill='#ffd23f'
                />
                <path
                    d='M110 28C148 28 182 54 182 104V180H171V104C171 62 142 39 110 39z'
                    fill='#f0ab1c'
                />
                <path d='M96 22H124L130 36H90z' fill='#ffe26a' />
                <path d='M110 22H124L130 36H110z' fill='#f0ab1c' />
                <path d='M28 178H192V204H28z' fill='#ffd23f' />
                <path d='M110 178H192V204H110z' fill='#f0ab1c' />
                <path d='M28 178H192V185H28z' fill='#ffe26a' />
                <path d='M110 178H192V185H110z' fill='#ffc531' />
                <path d='M28 197H192V204H28z' fill='#f0ab1c' />
                <path d='M110 197H192V204H110z' fill='#c47f0a' />
            </>
        ),
    },
    puzzlePiece: {
        viewBox: '0 0 220 200',
        shapes: (
            <>
                <path
                    d='M40 62 82 62C70 34 86 16 104 16V184H40V146C16 158 4 142 4 124S16 92 40 104z'
                    fill='#ffffff'
                />
                <path
                    d='M104 16C124 16 138 34 126 62H168V104C192 92 206 106 206 124S192 158 168 146V184H104z'
                    fill='#ecc9a8'
                />
                <path d='M40 62 104 62 40 104z' fill='#fff4e8' />
                <path d='M104 184 168 184 168 146z' fill='#cf9d70' />
            </>
        ),
    },
    blindfoldKnight: {
        viewBox: '8 -8 208 214',
        shapes: (
            <>
                <path d='M120 26 140 2 143 44z' fill='#ab95de' />
                <path d='M98 24 110 -6 127 28z' fill='#ffffff' />
                <path d='M112 12 78 40 34 92 88 86 118 54z' fill='#ffffff' />
                <path d='M34 92 20 118 38 138 76 126 88 86z' fill='#f1ecff' />
                <path d='M88 86 76 126 102 118 118 54z' fill='#d9cdf5' />
                <path d='M118 54 102 118 62 162 54 184 122 184z' fill='#f1ecff' />
                <path d='M118 54 122 184 148 122z' fill='#d9cdf5' />
                <path d='M112 12 130 28 154 56 148 122 118 54z' fill='#c5b4ec' />
                <path d='M154 56 174 114 168 184 122 184 148 122z' fill='#ab95de' />
                <path d='M44 184 178 184 184 200 38 200z' fill='#ffffff' />
                <path d='M111 184 178 184 184 200 111 200z' fill='#d9cdf5' />
                <path d='M30 112 38 110 36 118 29 119z' fill='#8f78c9' />
                <path d='M150 62 204 34 196 64 208 72 156 80z' fill='#5b21b6' />
                <path d='M152 74 200 104 182 112 184 128 148 88z' fill='#43128f' />
                <path d='M66 54 44 80 88 96 118 92 118 58 92 62z' fill='#5b21b6' />
                <path d='M118 58 156 54 164 84 118 92z' fill='#43128f' />
                <path d='M146 56 166 58 168 84 148 88z' fill='#8b5cf6' />
            </>
        ),
    },
    slippingKing: {
        viewBox: '-3 14 226 198',
        shapes: (
            <>
                <path d='M34.0 104 84.7 104 81.5 133.4 24.4 133.4z' fill='#0f3f28' />
                <path d='M84.7 104 135.3 104 138.5 133.4 81.5 133.4z' fill='#eaf4ee' />
                <path d='M135.3 104 186.0 104 195.6 133.4 138.5 133.4z' fill='#0f3f28' />
                <path d='M24.4 133.4 81.5 133.4 77.9 165.7 13.8 165.7z' fill='#eaf4ee' />
                <path d='M81.5 133.4 138.5 133.4 142.1 165.7 77.9 165.7z' fill='#0f3f28' />
                <path d='M138.5 133.4 195.6 133.4 206.2 165.7 142.1 165.7z' fill='#eaf4ee' />
                <path d='M13.8 165.7 77.9 165.7 74.0 202 2.0 202z' fill='#0f3f28' />
                <path d='M77.9 165.7 142.1 165.7 146.0 202 74.0 202z' fill='#eaf4ee' />
                <path d='M142.1 165.7 206.2 165.7 218.0 202 146.0 202z' fill='#0f3f28' />
                <path d='M2 202 218 202 218 209 2 209z' fill='#0a2c1c' />
                <ellipse
                    cx='58.0'
                    cy='192.24'
                    rx='47.84'
                    ry='7.800000000000001'
                    fill='#06190f'
                    opacity='.35'
                />
                <g transform='translate(6 134) scale(0.52)'>
                    <path d='M96 40C66 50 40 70 6 100C34 104 66 96 92 78z' fill='#f3dc98' />
                    <path d='M104 40C134 50 160 70 196 98C168 104 134 96 108 78z' fill='#f3dc98' />
                    <path d='M92 56C66 66 40 84 6 100C34 104 66 96 92 78z' fill='#fff4cc' />
                    <path d='M108 56C134 66 160 82 196 98C168 104 134 96 108 78z' fill='#fff4cc' />
                    <path
                        d='M98 26C64 24 26 48 2 92C0 97 2 101 6 100C32 82 62 70 92 64z'
                        fill='#ffd53a'
                    />
                    <path d='M98 26C64 24 26 48 2 92C30 60 62 44 96 42z' fill='#ffe26a' />
                    <path
                        d='M102 26C138 24 174 48 198 90C200 95 200 99 196 98C168 82 138 70 108 64z'
                        fill='#f7bd22'
                    />
                    <path
                        d='M108 64C138 70 168 82 196 98C200 99 200 95 198 90C168 66 138 54 104 50z'
                        fill='#dd9a12'
                    />
                    <path d='M2 92C0 97 2 101 6 100L16 93L10 80z' fill='#6b4517' />
                    <path d='M198 90C200 95 200 99 196 98L184 91L190 78z' fill='#6b4517' />
                    <path
                        d='M116 60C122 84 132 104 156 118C150 128 138 132 126 130C112 116 106 92 108 66z'
                        fill='#fff4cc'
                    />
                    <path
                        d='M116 60C122 84 132 104 156 118L151 124C130 112 116 92 112 64z'
                        fill='#f3dc98'
                    />
                    <path
                        d='M80 40C62 62 58 92 78 114C94 130 122 138 150 126C126 116 114 92 122 36C110 50 92 52 80 40z'
                        fill='#ffd53a'
                    />
                    <path
                        d='M103 48C92 78 100 112 128 131C136 131 143 129 150 126C126 116 114 92 122 36C117 44 110 47 103 48z'
                        fill='#f7bd22'
                    />
                    <path
                        d='M80 40C62 62 58 92 78 114C72 90 76 64 90 47C86 46 83 43 80 40z'
                        fill='#ffe26a'
                    />
                    <path
                        d='M136 130C143 129 151 128 157 118L146 112C142 116 138 122 136 130z'
                        fill='#6b4517'
                    />
                    <path
                        d='M80 40C84 30 80 16 70 4L84 -6C98 6 108 20 122 36C114 50 92 52 80 40z'
                        fill='#ffd53a'
                    />
                    <path
                        d='M79 -2L84 -6C98 6 108 20 122 36C117 44 110 47 103 48C102 30 92 12 79 -2z'
                        fill='#f7bd22'
                    />
                    <path d='M70 6L64 -4Q71 -14 82 -14L87 -4Q76 -2 70 6z' fill='#6b4517' />
                </g>
                <g transform='translate(97 85) rotate(47) scale(0.68) translate(-64 -86)'>
                    <path
                        d='M56 -30 72 -30 72 -17 87 -17 87 -1 72 -1 72 26 56 26 56 -1 41 -1 41 -17 56 -17z'
                        fill='#ffd23f'
                    />
                    <path d='M64 30 64 74 36 74 8 34 14 14 38 10z' fill='#ffffff' />
                    <path d='M64 30 90 10 114 14 120 34 92 74 64 74z' fill='#cfe0d6' />
                    <path d='M64 8 78 30 64 66 50 30z' fill='#ffd23f' />
                    <path d='M64 8 78 30 64 66z' fill='#e0a21b' />
                    <path d='M30 72 64 72 64 90 38 90z' fill='#ffd23f' />
                    <path d='M64 72 98 72 90 90 64 90z' fill='#e0a21b' />
                    <path d='M46 90 64 90 64 158 24 158 42 128z' fill='#ffffff' />
                    <path d='M64 90 82 90 86 128 104 158 64 158z' fill='#cfe0d6' />
                    <path d='M16 158 64 158 64 176 10 176z' fill='#e9f3ec' />
                    <path d='M64 158 112 158 118 176 64 176z' fill='#b5cbbe' />
                </g>
                <g fill='none' stroke='#a9e8c6' strokeWidth='6' strokeLinecap='round'>
                    <path d='M22 96Q20 72 36 54' />
                    <path d='M176 92Q190 82 194 66' />
                </g>
            </>
        ),
    },
    mysterySquare: {
        viewBox: '0 -4 220 212',
        shapes: (
            <>
                <g transform='rotate(-8 110 104)'>
                    <path d='M26 20 194 20 194 200 26 200z' fill='#4a0d33' />
                    <path d='M32 26h52v52h-52z' fill='#ffffff' />
                    <path d='M84 26v52h-52z' fill='#f6d3e6' />
                    <path d='M84 26h52v52h-52z' fill='#7d1c56' />
                    <path d='M136 26v52h-52z' fill='#651244' />
                    <path d='M136 26h52v52h-52z' fill='#ffffff' />
                    <path d='M188 26v52h-52z' fill='#f6d3e6' />
                    <path d='M32 78h52v52h-52z' fill='#7d1c56' />
                    <path d='M84 78v52h-52z' fill='#651244' />
                    <path d='M136 78h52v52h-52z' fill='#7d1c56' />
                    <path d='M188 78v52h-52z' fill='#651244' />
                    <path d='M32 130h52v52h-52z' fill='#ffffff' />
                    <path d='M84 130v52h-52z' fill='#f6d3e6' />
                    <path d='M84 130h52v52h-52z' fill='#7d1c56' />
                    <path d='M136 130v52h-52z' fill='#651244' />
                    <path d='M136 130h52v52h-52z' fill='#ffffff' />
                    <path d='M188 130v52h-52z' fill='#f6d3e6' />
                    <path d='M26 188 194 188 194 200 26 200z' fill='#35082f' />
                    <path d='M76 70 144 70 144 138 76 138z' fill='#ffd23f' />
                    <path d='M144 70 144 138 76 138z' fill='#f0b429' />
                    <path d='M76 138 144 138 144 146 76 146z' fill='#b97a0a' />
                    <path
                        d='M97 93A13.500 13.500 0 1 1 116 105Q110 108 110 115'
                        fill='none'
                        stroke='#4a0d33'
                        strokeWidth='8'
                        strokeLinecap='round'
                    />
                    <circle cx='110' cy='128' r='5' fill='#4a0d33' />
                </g>
            </>
        ),
    },
    target: {
        viewBox: '4 -12 214 216',
        shapes: (
            <>
                <path
                    d='M185.0 143.2 135.2 193.0 64.8 193.0 15.0 143.2 15.0 72.8 64.8 23.0 135.2 23.0 185.0 72.8z'
                    fill='#ffffff'
                />
                <path
                    d='M100.0 23.0 135.2 23.0 185.0 72.8 185.0 143.2 135.2 193.0 100.0 193.0z'
                    fill='#f0dcae'
                />
                <path
                    d='M162.8 134.0 126.0 170.8 74.0 170.8 37.2 134.0 37.2 82.0 74.0 45.2 126.0 45.2 162.8 82.0z'
                    fill='#c33a3a'
                />
                <path
                    d='M100.0 45.2 126.0 45.2 162.8 82.0 162.8 134.0 126.0 170.8 100.0 170.8z'
                    fill='#992626'
                />
                <path
                    d='M140.7 124.8 116.8 148.7 83.2 148.7 59.3 124.8 59.3 91.2 83.2 67.3 116.8 67.3 140.7 91.2z'
                    fill='#ffffff'
                />
                <path
                    d='M100.0 67.3 116.8 67.3 140.7 91.2 140.7 124.8 116.8 148.7 100.0 148.7z'
                    fill='#f0dcae'
                />
                <path
                    d='M119.4 116.0 108.0 127.4 92.0 127.4 80.6 116.0 80.6 100.0 92.0 88.6 108.0 88.6 119.4 100.0z'
                    fill='#c33a3a'
                />
                <path
                    d='M100.0 88.6 108.0 88.6 119.4 100.0 119.4 116.0 108.0 127.4 100.0 127.4z'
                    fill='#992626'
                />
                <path d='M99 104 168 34 174 40 104 110z' fill='#3c2a08' />
                <path d='M101 107 171 37 174 40 104 110z' fill='#1f1503' />
                <path d='M160 42 164 14 192 -8 190 20z' fill='#6fb7ff' />
                <path d='M166 48 190 20 214 18 194 46z' fill='#2f7fd6' />
            </>
        ),
    },
} satisfies Record<string, PaperPicture>;

/** The name of a folded-paper picture. */
export type PaperPictureName = keyof typeof PAPER_PICTURES;
