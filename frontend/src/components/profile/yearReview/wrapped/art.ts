import { DOJO } from './tokens';

/** What a part of a runner is filled with. */
export type RunnerTone = 'white' | 'shade' | 'belt' | 'ear' | 'ink';

export interface RunnerPart {
    d: string;
    tone: RunnerTone;
}

/**
 * The rabbit or the turtle, drawn back to front in a 240 by 180 box for the orange disc.
 * The story draws it as SVG and the saved image draws the same paths on its canvas.
 */
export interface RunnerArt {
    /** Flat shapes, each with an ink outline. */
    cells: RunnerPart[];
    /** Ink lines inside a shape. */
    lines: string[];
    /** Small fills with no outline. */
    marks: RunnerPart[];
    strokes: string[];
}

export const RUNNER_BOX = { width: 240, height: 180 } as const;

export const RUNNER_FILL: Record<RunnerTone, string> = {
    white: DOJO.white,
    shade: DOJO.muted,
    belt: DOJO.onOrange,
    ear: DOJO.orange,
    ink: DOJO.ink,
};

/** Ink lines, in the box's units. */
export const RUNNER_LINE = 3.2;

export const RUNNER_ART: Record<'rabbit' | 'turtle', RunnerArt> = {
    // A hare at full stretch, with a black belt round its middle.
    rabbit: {
        cells: [
            {
                tone: 'shade',
                d: 'M72 112C54 112 30 118 12 128C4 133 8 143 17 141C38 136 62 130 84 124Z',
            },
            {
                tone: 'shade',
                d: 'M176 100C194 106 214 110 232 106C240 104 238 94 230 95C214 97 200 96 188 90Z',
            },
            { tone: 'shade', d: 'M186 54C170 36 148 24 128 24C132 40 152 54 176 62Z' },
            { tone: 'white', d: 'M43 92a11 11 0 1 0 22 0a11 11 0 1 0-22 0Z' },
            {
                tone: 'white',
                d: 'M58 102C58 78 88 62 126 62C156 62 182 74 186 94C189 110 172 124 144 127C114 130 84 130 68 122C61 118 58 110 58 102Z',
            },
            { tone: 'belt', d: 'M124 126L112 143L120 146L131 129Z' },
            { tone: 'belt', d: 'M132 126L128 147L136 148L140 128Z' },
            {
                tone: 'belt',
                d: 'M122 61.5C117 82 118 106 124 128.5L143 127C137 106 136 82 141 62.5Z',
            },
            {
                tone: 'white',
                d: 'M64 98C72 80 104 80 114 100C120 114 110 128 94 132C74 142 48 152 26 160C17 163 12 152 20 147C36 138 52 130 62 122C58 114 60 106 64 98Z',
            },
            {
                tone: 'white',
                d: 'M166 106C182 116 204 124 224 124C233 124 233 113 225 112C208 110 192 104 180 94Z',
            },
            {
                tone: 'white',
                d: 'M172 76C168 60 180 48 197 48C213 48 226 58 228 71C229 82 221 92 206 94C190 96 176 90 172 76Z',
            },
            { tone: 'white', d: 'M197 52C192 28 172 8 152 3C150 22 164 44 184 58Z' },
        ],
        lines: [],
        marks: [
            { tone: 'ear', d: 'M190 49C185 33 173 18 160 12C161 27 171 41 183 51Z' },
            { tone: 'ink', d: 'M202.4 67a3.8 3.8 0 1 0 7.6 0a3.8 3.8 0 1 0-7.6 0Z' },
        ],
        strokes: [],
    },
    // A turtle mid-step, with a black belt along the rim of its shell.
    turtle: {
        cells: [
            { tone: 'shade', d: 'M84 124h24v24a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8Z' },
            { tone: 'shade', d: 'M168 124h24v24a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8Z' },
            { tone: 'white', d: 'M52 116L24 128L52 134Z' },
            {
                tone: 'white',
                d: 'M186 122C190 100 200 84 216 84C230 84 238 96 234 108C230 120 214 126 196 130Z',
            },
            { tone: 'white', d: 'M62 126h28v22a9 9 0 0 1-9 9h-10a9 9 0 0 1-9-9Z' },
            { tone: 'white', d: 'M146 126h28v22a9 9 0 0 1-9 9h-10a9 9 0 0 1-9-9Z' },
            { tone: 'white', d: 'M40 124C40 78 80 46 122 46C164 46 204 78 204 124Z' },
            { tone: 'belt', d: 'M113 130l-6 18h10l5-18Z' },
            { tone: 'belt', d: 'M124 130l3 18h10l-5-18Z' },
            {
                tone: 'belt',
                d: 'M40 110H204a6 6 0 0 1 6 6v6a6 6 0 0 1-6 6H40a6 6 0 0 1-6-6v-6a6 6 0 0 1 6-6Z',
            },
            { tone: 'belt', d: 'M111 106h22v26h-22Z' },
        ],
        lines: [
            'M88 110C90 86 102 62 122 46',
            'M156 110C154 86 142 62 122 46',
            'M60 96C92 80 152 80 184 96',
        ],
        marks: [{ tone: 'ink', d: 'M216.4 101a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0-7.2 0Z' }],
        strokes: ['M228 113q-6 3-11 1'],
    },
};
