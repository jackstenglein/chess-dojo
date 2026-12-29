import { describe, expect, it } from 'vitest';
import { getHomeworkPositions } from './homeworkPositions';

const position = (tags: Record<string, string>, moves = '*') =>
    Object.entries({ Event: 'HW 1', SetUp: '1', ...tags })
        .map(([key, value]) => `[${key} "${value}"]`)
        .join('\n') + `\n\n${moves}\n\n`;

const WHITE = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
const BLACK = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1';

describe('getHomeworkPositions', () => {
    it('splits the homework, keeping the prompts', () => {
        const positions = getHomeworkPositions(
            position({ FEN: WHITE }) + position({ FEN: BLACK }, '{ Calculate 1...Kd7 } *'),
        );
        expect(positions).toHaveLength(2);
        expect(positions.map((p) => p.toMove)).toEqual(['white', 'black']);
        expect(positions[1].pgn).toContain(BLACK);
        expect(positions[1].pgn).toContain('{ Calculate 1...Kd7 }');
    });

    it('reads files with Windows line endings', () => {
        const pgn = (position({ FEN: WHITE }) + position({ FEN: BLACK })).replace(/\n/g, '\r\n');
        expect(getHomeworkPositions(pgn)).toHaveLength(2);
    });

    it.each([
        [
            { White: 'Carlsen, Magnus', Black: 'Lodici, Lorenzo' },
            'Carlsen, Magnus - Lodici, Lorenzo',
        ],
        [{ White: '?', Black: '?', ChapterName: 'Topalov vs Svidler' }, 'Topalov vs Svidler'],
        [{ White: 'Zinar, Mikhail', Black: '?' }, 'Zinar, Mikhail'],
        [{ White: 'White to move', Black: '?', ChapterName: 'EX 3' }, undefined],
        [{ White: '?', Black: '?', ChapterName: 'Chapter 9' }, undefined],
        [{}, undefined],
    ])('names the position with headers %j', (tags: Record<string, string>, name) => {
        expect(getHomeworkPositions(position({ ...tags, FEN: WHITE }))[0].name).toBe(name);
    });

    it('uses the orientation of the file, or the side to move', () => {
        const [set, unset] = getHomeworkPositions(
            position({ FEN: BLACK, Orientation: 'white' }) + position({ FEN: BLACK }),
        );
        expect(set.orientation).toBe('white');
        expect(unset.orientation).toBe('black');
    });
});
