#!/usr/bin/env node
/**
 * Builds the puzzle pack for the tactics test on the /tactics landing page.
 *
 * Source: the Tactics Forger puzzle data the site already serves, at
 * public/static/tactics-forger/<version>/data (Lichess puzzles, CC0). This script
 * only reads it. The Forger's own source is the separate tactics-forger repo.
 *
 * The test rates three areas, and each puzzle goes to one of them:
 *   - opening:    a Forger Openings ladder puzzle whose first move for the solver
 *                 comes before move 15 of the source game,
 *   - middlegame: a Forger Tactics ladder puzzle from move 15 on, with more than
 *                 six pieces besides kings and pawns on the board,
 *   - endgame:    a Forger Endgames ladder puzzle.
 * Every puzzle has at most three moves for the solver, so the test stays short.
 *
 * Each area keeps up to PER_BAND puzzles per 100-point band. Puzzles enough Dojoers
 * have met come first (see below), then the rest by a stable hash of the puzzle id,
 * so the pack only changes when the data does.
 *
 * Dojoer stats: when src/app/[locale]/tactics/assessment/puzzleStats.json exists
 * (written by backend/tacticsTrainerService/puzzleStats.ts from players' saved Forger
 * progress), each puzzle that at least MIN_SOLVES players solved on their first try
 * gets their median solve time as its reference time, and the fitted time curve goes
 * into the pack for the rest.
 *
 * Usage, from the frontend folder:
 *     node scripts/build-tactics-assessment-pack.mjs
 */
/* eslint-disable no-console -- a command-line script reports its result on stdout */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = /TACTICS_FORGER_VERSION = '([^']+)'/.exec(
    readFileSync(
        path.join(FRONTEND, 'src/app/[locale]/(scoreboard)/tactics-forger/version.ts'),
        'utf8',
    ),
)[1];
const DATA = path.join(FRONTEND, 'public/static/tactics-forger', VERSION, 'data');
const OUTPUT = path.join(FRONTEND, 'src/app/[locale]/tactics/assessment/pack.json');
const STATS = path.join(FRONTEND, 'src/app/[locale]/tactics/assessment/puzzleStats.json');
/** First-try solves a puzzle needs before its own median time is trusted. */
const MIN_SOLVES = 8;

const stats = existsSync(STATS) ? JSON.parse(readFileSync(STATS, 'utf8')) : undefined;
/** The puzzle's median first-try solve time in seconds, when enough Dojoers solved it. */
function referenceSeconds(id) {
    const stat = stats?.puzzles?.[id];
    return stat && stat[1] >= MIN_SOLVES && stat[2] ? Math.round(stat[2] / 100) / 10 : undefined;
}

const BAND = 100;
const PER_BAND = 12;
const MAX_SOLVER_MOVES = 3;
/** Opening puzzles must start before this move of the source game. */
const OPENING_BEFORE_MOVE = 15;
/** Pieces besides kings and pawns. More than this is a middlegame. */
const ENDGAME_MAX_PIECES = 6;

/** The move number of the solver's first move: the FEN is before the opponent's move. */
export function solverMoveNumber(fen) {
    const [, side, , , , fullmove] = fen.split(' ');
    return side === 'w' ? Number(fullmove) : Number(fullmove) + 1;
}

function pieceCount(fen) {
    return (fen.split(' ')[0].match(/[nbrqNBRQ]/g) ?? []).length;
}

function solverMoves(moves) {
    return Math.floor(moves.split(' ').length / 2);
}

function readLadders(folder) {
    return readdirSync(folder)
        .filter(
            (file) => file.endsWith('.json') && !['index.json', 'layout-v1.json'].includes(file),
        )
        .flatMap((file) => {
            const ladder = JSON.parse(readFileSync(path.join(folder, file), 'utf8'));
            return ladder.bands.flatMap((band) => band.puzzles);
        });
}

function hash(id) {
    return createHash('sha1').update(id).digest('hex');
}

function sample(puzzles, used) {
    const bands = new Map();
    // A puzzle can sit in more than one ladder, so each id is taken once.
    const seen = new Set();
    for (const puzzle of puzzles) {
        const [id, , moves, rating] = puzzle;
        if (used.has(id) || seen.has(id) || solverMoves(moves) > MAX_SOLVER_MOVES) continue;
        seen.add(id);
        const band = Math.floor(rating / BAND) * BAND;
        bands.set(band, [...(bands.get(band) ?? []), puzzle]);
    }
    const kept = [...bands.keys()]
        .sort((a, b) => a - b)
        .flatMap((band) =>
            bands
                .get(band)
                .map((puzzle) => ({
                    puzzle,
                    reference: referenceSeconds(puzzle[0]),
                    key: hash(puzzle[0]),
                }))
                .sort(
                    (a, b) =>
                        Number(b.reference !== undefined) - Number(a.reference !== undefined) ||
                        a.key.localeCompare(b.key),
                )
                .slice(0, PER_BAND),
        );
    kept.forEach(({ puzzle }) => used.add(puzzle[0]));
    return kept.map(({ puzzle: [id, fen, moves, rating], reference }) =>
        reference === undefined ? [id, fen, moves, rating] : [id, fen, moves, rating, reference],
    );
}

const used = new Set();
const pack = {
    source: `tactics-forger/${VERSION}`,
    stats: stats
        ? { generatedAt: stats.generatedAt, players: stats.players, firstTries: stats.firstTries }
        : null,
    /** Median solve time per move at 1500 and its doubling, fitted to Dojoers' solves. */
    timeCurve: stats?.curve ?? null,
    opening: sample(
        readLadders(path.join(DATA, 'openings')).filter(
            ([, fen]) => solverMoveNumber(fen) < OPENING_BEFORE_MOVE,
        ),
        used,
    ),
    middlegame: sample(
        readLadders(DATA).filter(
            ([, fen]) =>
                solverMoveNumber(fen) >= OPENING_BEFORE_MOVE &&
                pieceCount(fen) > ENDGAME_MAX_PIECES,
        ),
        used,
    ),
    endgame: sample(
        readLadders(path.join(DATA, 'endgames')).filter(
            ([, fen]) => pieceCount(fen) <= ENDGAME_MAX_PIECES,
        ),
        used,
    ),
};

writeFileSync(OUTPUT, JSON.stringify(pack) + '\n');
for (const area of ['opening', 'middlegame', 'endgame']) {
    const ratings = pack[area].map((puzzle) => puzzle[3]);
    const withStats = pack[area].filter((puzzle) => puzzle[4] !== undefined).length;
    console.log(
        `${area}: ${ratings.length} puzzles, ${Math.min(...ratings)}-${Math.max(...ratings)}, ${withStats} with Dojoer times`,
    );
}
console.log(
    stats
        ? `Dojoer stats from ${stats.players} players, ${stats.generatedAt}`
        : 'No Dojoer stats yet: puzzleStats.json is missing',
);
console.log(`Wrote ${path.relative(FRONTEND, OUTPUT)}`);
