import { describe, expect, it } from 'vitest';
import {
    ChesscomArchiveGame,
    chesscomOpeningName,
    fromChesscomGame,
    fromLichessGame,
    LichessExportGame,
    mergeResults,
} from './convert';

function lichessGame(overrides: Partial<LichessExportGame> = {}): LichessExportGame {
    return {
        id: 'abc123',
        rated: true,
        variant: 'standard',
        speed: 'classical',
        createdAt: 1000,
        lastMoveAt: 2000,
        status: 'resign',
        winner: 'white',
        players: {
            white: { user: { id: 'me', name: 'Me' }, rating: 1500 },
            black: { user: { id: 'opp', name: 'Opp' }, rating: 1600 },
        },
        opening: { eco: 'D02', name: "Queen's Pawn Game: London System" },
        clock: { initial: 3600, increment: 30 },
        ...overrides,
    };
}

describe('fromLichessGame', () => {
    it('converts a game with its details', () => {
        expect(fromLichessGame(lichessGame(), 'ME')).toEqual({
            id: 'abc123',
            url: 'https://lichess.org/abc123',
            date: 2000,
            opponent: 'Opp',
            opponentRating: 1600,
            myRating: 1500,
            color: 'white',
            outcome: 'win',
            timeClass: 'classical',
            rated: true,
            timeControl: '3600+30',
            opening: { eco: 'D02', name: "Queen's Pawn Game: London System" },
            termination: 'resign',
        });
    });

    it('reads draws and losses', () => {
        expect(fromLichessGame(lichessGame({ winner: undefined }), 'me')?.outcome).toBe('draw');
        expect(fromLichessGame(lichessGame({ winner: 'black' }), 'me')?.outcome).toBe('loss');
    });

    it('skips aborted games, other variants and speeds, and games of other players', () => {
        expect(fromLichessGame(lichessGame({ status: 'aborted' }), 'me')).toBeUndefined();
        expect(fromLichessGame(lichessGame({ variant: 'chess960' }), 'me')).toBeUndefined();
        expect(fromLichessGame(lichessGame({ speed: 'blitz' }), 'me')).toBeUndefined();
        expect(fromLichessGame(lichessGame(), 'someone')).toBeUndefined();
    });
});

function chesscomGame(myResult: string, overrides: Partial<ChesscomArchiveGame> = {}) {
    const opponentResult = myResult === 'win' ? 'resigned' : myResult;
    const game: ChesscomArchiveGame = {
        url: 'https://www.chess.com/game/live/1',
        uuid: 'uuid-1',
        pgn: '[Event "Live Chess"]\n[ECO "B23"]\n[ECOUrl "https://www.chess.com/openings/Closed-Sicilian-Defense-Grand-Prix-Attack-3...g6"]\n\n1. e4',
        time_control: '900+10',
        end_time: 1700000000,
        rated: true,
        time_class: 'rapid',
        rules: 'chess',
        white: { username: 'Me', rating: 1500, result: myResult },
        black: {
            username: 'Opp',
            rating: 1600,
            result: myResult === 'win' ? opponentResult : 'win',
        },
        ...overrides,
    };
    return game;
}

describe('fromChesscomGame', () => {
    it('converts a game with its details', () => {
        expect(fromChesscomGame(chesscomGame('win'), 'me')).toEqual({
            id: 'uuid-1',
            url: 'https://www.chess.com/game/live/1',
            date: 1700000000000,
            opponent: 'Opp',
            opponentRating: 1600,
            myRating: 1500,
            color: 'white',
            outcome: 'win',
            timeClass: 'rapid',
            rated: true,
            timeControl: '900+10',
            opening: { eco: 'B23', name: 'Closed Sicilian Defense Grand Prix Attack' },
            termination: 'resigned',
        });
    });

    it('reads draws and losses and how the game ended', () => {
        const draw = fromChesscomGame(chesscomGame('repetition'), 'me');
        expect(draw?.outcome).toBe('draw');
        expect(draw?.termination).toBe('repetition');
        const loss = fromChesscomGame(chesscomGame('timeout'), 'me');
        expect(loss?.outcome).toBe('loss');
        expect(loss?.termination).toBe('timeout');
    });

    it('skips other variants, time classes and players', () => {
        expect(fromChesscomGame(chesscomGame('win', { rules: 'chess960' }), 'me')).toBeUndefined();
        expect(
            fromChesscomGame(chesscomGame('win', { time_class: 'blitz' }), 'me'),
        ).toBeUndefined();
        expect(
            fromChesscomGame(chesscomGame('win', { time_class: 'daily' }), 'me'),
        ).toBeUndefined();
        expect(fromChesscomGame(chesscomGame('win'), 'someone')).toBeUndefined();
    });
});

describe('chesscomOpeningName', () => {
    it('drops the move list', () => {
        expect(
            chesscomOpeningName(
                'https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.d3',
            ),
        ).toBe('Italian Game Two Knights Defense');
        expect(chesscomOpeningName(undefined)).toBeUndefined();
        expect(chesscomOpeningName('https://www.chess.com/game/1')).toBeUndefined();
    });
});

describe('mergeResults', () => {
    it('keeps one copy per game, oldest first', () => {
        const a = fromLichessGame(lichessGame({ id: 'a', lastMoveAt: 300 }), 'me')!;
        const b = fromLichessGame(lichessGame({ id: 'b', lastMoveAt: 100 }), 'me')!;
        const a2 = { ...a, opponentRating: 1700 };
        const merged = mergeResults([a, b], [a2]);
        expect(merged.map((r) => r.id)).toEqual(['b', 'a']);
        expect(merged[1].opponentRating).toBe(1700);
    });
});
