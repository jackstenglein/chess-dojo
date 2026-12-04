/**
 * A stand-in for chess.com in the Playwright tests, so importing chess.com games
 * doesn't depend on chess.com (which blocks requests from CI). The frontend talks
 * to it when CHESSCOM_ORIGIN is set to its address.
 *
 * It serves the saved games in tests/fixtures/chesscom:
 * - /callback/{live|daily}/game/{id} returns {type}-{id}.json.
 * - /a/{id} and /analysis/game/pgn/{id} return a page with analysis-{id}.pgn, the way
 *   chess.com puts a saved analysis on window.chesscom.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tests/fixtures/chesscom');
const port = Number(process.env.CHESSCOM_SERVER_PORT ?? 3999);

function readFixture(name) {
    const file = path.join(fixtures, name);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
}

http.createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');

    if (pathname === '/health') {
        res.writeHead(200).end('ok');
        return;
    }

    const game = /^\/callback\/(live|daily)\/game\/(\d+)$/.exec(pathname);
    if (game) {
        const body = readFixture(`${game[1]}-${game[2]}.json`);
        if (body) {
            res.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
            return;
        }
    }

    const analysis = /^\/(?:a|analysis\/game\/pgn)\/(\w+)$/.exec(pathname);
    if (analysis) {
        const pgn = readFixture(`analysis-${analysis[1]}.pgn`);
        if (pgn) {
            const data = JSON.stringify({ analysis: { pgn } }).replaceAll('<', '\\u003c');
            res.writeHead(200, { 'Content-Type': 'text/html' }).end(
                `<!DOCTYPE html><html><head><script>window.chesscom = ${data};</script></head><body></body></html>`,
            );
            return;
        }
    }

    res.writeHead(404).end('Not found');
}).listen(port, () => console.log(`chess.com stand-in on http://localhost:${port}`));
