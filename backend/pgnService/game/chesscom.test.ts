'use strict';

import { describe, expect, it } from 'vitest';
import { parseChesscomGameUrl } from './chesscom';

describe('parseChesscomGameUrl', () => {
    it.each([
        ['https://www.chess.com/game/live/190360053898', 'live', '190360053898'],
        ['https://www.chess.com/live/game/190360053898', 'live', '190360053898'],
        ['https://www.chess.com/game/daily/926728269', 'daily', '926728269'],
        ['https://www.chess.com/daily/game/926728269', 'daily', '926728269'],
        [
            'https://www.chess.com/analysis/game/live/190360053898?tab=review',
            'live',
            '190360053898',
        ],
        ['https://www.chess.com/game/190360053898', 'live', '190360053898'],
        ['https://www.chess.com/game/190360053898?move=12', 'live', '190360053898'],
        ['https://chess.com/game/190360053898', 'live', '190360053898'],
        ['https://www.chess.com/live/190360053898', 'live', '190360053898'],
    ])('reads %s', (url, type, id) => {
        expect(parseChesscomGameUrl(url)).toEqual({ type, id });
    });

    it.each([
        undefined,
        '',
        'https://www.chess.com/game/live/',
        'https://www.chess.com/member/hikaru',
        'https://www.chess.com/analysis/game/pgn/3PWTRt1dQH',
        'https://lichess.org/game/12345678',
    ])('rejects %s', (url) => {
        expect(parseChesscomGameUrl(url)).toBeUndefined();
    });
});
