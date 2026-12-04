import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLichessChapter, getLichessGame, getLichessStudy } from './server';

const axiosGetMock = vi.hoisted(() => vi.fn());

vi.mock('axios', async (importOriginal) => {
    const actual = await importOriginal<typeof import('axios')>();
    return { ...actual, default: { ...actual.default, get: axiosGetMock } };
});

function redirectError(location: string) {
    return new AxiosError(
        'Request failed with status code 303',
        AxiosError.ERR_BAD_RESPONSE,
        undefined,
        undefined,
        {
            status: 303,
            statusText: 'See Other',
            headers: { location },
            config: { headers: new AxiosHeaders() },
            data: '',
        },
    );
}

/** Imports a fresh copy of the module, so the cached Lichess token is reset. */
async function importServer() {
    vi.resetModules();
    return import('./server');
}

beforeEach(() => {
    axiosGetMock.mockReset();
    vi.stubEnv('LICHESS_API_TOKEN', '');
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('getLichessGame', () => {
    it('sends the Lichess API token and does not follow redirects', async () => {
        vi.stubEnv('LICHESS_API_TOKEN', 'lip_token');
        axiosGetMock.mockResolvedValue({ data: '[Event "Test"]' });
        const { getLichessGame } = await importServer();

        await expect(getLichessGame('https://lichess.org/abcdefghWXYZ')).resolves.toEqual({
            data: '[Event "Test"]',
        });
        expect(axiosGetMock).toHaveBeenCalledWith(
            'https://lichess.org/game/export/abcdefgh?evals=0&clocks=1',
            {
                headers: { Accept: 'application/x-chess-pgn', Authorization: 'Bearer lip_token' },
                maxRedirects: 0,
            },
        );
    });

    it('exports anonymously when there is no token', async () => {
        axiosGetMock.mockResolvedValue({ data: '[Event "Test"]' });

        await getLichessGame('https://lichess.org/abcdefgh/black');

        expect(axiosGetMock).toHaveBeenCalledWith(
            'https://lichess.org/game/export/abcdefgh?evals=0&clocks=1',
            { headers: { Accept: 'application/x-chess-pgn' }, maxRedirects: 0 },
        );
    });

    it('explains when Lichess redirects the export to its sign up page', async () => {
        axiosGetMock.mockRejectedValue(redirectError('/signup'));

        await expect(getLichessGame('https://lichess.org/abcdefgh')).resolves.toEqual({
            error: {
                statusCode: 400,
                publicMessage:
                    'Lichess Game can only be downloaded by signed-in users. Download its PGN from Lichess and import that instead.',
            },
        });
    });
});

describe('getLichessChapter', () => {
    it('uses the study API', async () => {
        axiosGetMock.mockResolvedValue({ data: '[Event "Chapter"]' });

        await getLichessChapter('https://lichess.org/study/W67VW7nM/3wugVXBW');

        expect(axiosGetMock).toHaveBeenCalledWith(
            'https://lichess.org/api/study/W67VW7nM/3wugVXBW.pgn',
            { headers: {}, maxRedirects: 0 },
        );
    });
});

describe('getLichessStudy', () => {
    it('uses the study API', async () => {
        axiosGetMock.mockResolvedValue({ data: '[Event "Chapter 1"]\n\n1. e4 *' });

        await getLichessStudy('https://lichess.org/study/W67VW7nM');

        expect(axiosGetMock).toHaveBeenCalledWith('https://lichess.org/api/study/W67VW7nM.pgn', {
            headers: {},
            maxRedirects: 0,
        });
    });
});

describe('getChesscomGame', () => {
    /** Returns a saved chess.com game response from the Playwright fixtures. */
    async function fixture(name: string) {
        const fs = await import('fs');
        const path = await import('path');
        const file = path.join(process.cwd(), 'playwright/tests/fixtures/chesscom', name);
        return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    }

    it('turns a live game into a PGN with clocks', async () => {
        axiosGetMock.mockResolvedValue({ data: await fixture('live-107855985867.json') });
        const { getChesscomGame } = await importServer();

        const result = await getChesscomGame('https://www.chess.com/game/live/107855985867');
        expect(axiosGetMock).toHaveBeenCalledWith(
            'https://www.chess.com/callback/live/game/107855985867',
        );
        expect(result.data).toContain('[White "DojoWhite"]');
        expect(result.data).toContain('6. Nxf7 { [%clk 0:04:44] } 6... Kxf7 { [%clk 0:04:45] }');
    });

    it('fixes daily games castling onto the rook', async () => {
        axiosGetMock.mockResolvedValue({ data: await fixture('daily-926728269.json') });
        const { getChesscomGame } = await importServer();

        const result = await getChesscomGame('https://www.chess.com/game/daily/926728269');
        expect(result.data).toContain('10. O-O O-O 11. Re1 Bg4');
    });

    it('uses CHESSCOM_ORIGIN when it is set', async () => {
        vi.stubEnv('CHESSCOM_ORIGIN', 'http://localhost:3999');
        axiosGetMock.mockResolvedValue({ data: await fixture('live-108036079387.json') });
        const { getChesscomGame } = await importServer();

        await getChesscomGame('https://www.chess.com/analysis/game/live/108036079387');
        expect(axiosGetMock).toHaveBeenCalledWith(
            'http://localhost:3999/callback/live/game/108036079387',
        );
    });
});
