#!/usr/bin/env node
/**
 * Builds the puzzle pack for the tactics test on the /tactics landing page.
 *
 * Source: the Tactics Forger puzzle data the site already serves, at
 * public/static/tactics-forger/<version>/data (Lichess puzzles, CC0). This script
 * only reads it. The Forger's own source is the separate tactics-forger repo.
 *
 * There are three tests, one per Forger tab, each in its own pack file:
 *   - pack.json, Middlegames: two areas, the two halves of the Forger's Middlegames
 *     tab, and each puzzle goes to one of them:
 *   - themes: a Forger tactical-theme ladder puzzle (forks, pins, deflections...),
 *   - mates:  a Forger checkmate ladder puzzle (mate in 1-4, back-rank mate...).
 * Both only take puzzles from move 15 on, with more than six pieces besides kings and
 * pawns on the board, so they are middlegame positions.
 *   - pack-openings.json, Openings: the Forger's opening puzzles (data/openings)
 *     whose solver moves first before move 12, so they are early opening positions,
 *   - pack-endgames.json, Endgames: the Forger's endgame puzzles (data/endgames).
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
/** A one-area test (Openings, Endgames) keeps twice as many per band. */
const PER_BAND_SINGLE = 24;
const MAX_SOLVER_MOVES = 3;
/** Middlegame puzzles start at this move of the source game or later. */
const MIDDLEGAME_FROM_MOVE = 15;
/** Opening test puzzles: the solver's first move comes before this move. */
const OPENING_BEFORE_MOVE = 12;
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

/** The Forger's checkmate ladders: mateIn1-4 and the named mates (backRankMate...). */
function isMateLadder(file) {
    return /^mateIn\d\.json$|Mate\.json$/.test(file);
}

function readLadders(folder, keep = () => true) {
    return readdirSync(folder)
        .filter(
            (file) =>
                file.endsWith('.json') &&
                !['index.json', 'layout-v1.json'].includes(file) &&
                keep(file),
        )
        .flatMap((file) => {
            const ladder = JSON.parse(readFileSync(path.join(folder, file), 'utf8'));
            return ladder.bands.flatMap((band) => band.puzzles);
        });
}

function hash(id) {
    return createHash('sha1').update(id).digest('hex');
}

function sample(puzzles, used, perBand = PER_BAND) {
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
                .slice(0, perBand),
        );
    kept.forEach(({ puzzle }) => used.add(puzzle[0]));
    return kept.map(({ puzzle: [id, fen, moves, rating], reference }) =>
        reference === undefined ? [id, fen, moves, rating] : [id, fen, moves, rating, reference],
    );
}

function isOpening([, fen]) {
    return solverMoveNumber(fen) < OPENING_BEFORE_MOVE;
}

function isMiddlegame([, fen]) {
    return solverMoveNumber(fen) >= MIDDLEGAME_FROM_MOVE && pieceCount(fen) > ENDGAME_MAX_PIECES;
}

const mates = readLadders(DATA, isMateLadder);
const mateIds = new Set(mates.map(([id]) => id));
const used = new Set();
const pack = {
    source: `tactics-forger/${VERSION}`,
    stats: stats
        ? { generatedAt: stats.generatedAt, players: stats.players, firstTries: stats.firstTries }
        : null,
    /** Median solve time per move at 1500 and its doubling, fitted to Dojoers' solves. */
    timeCurve: stats?.curve ?? null,
    // A puzzle on a mate ladder is a mate, even when a theme ladder has it too.
    themes: sample(
        readLadders(DATA, (file) => !isMateLadder(file)).filter(
            (puzzle) => isMiddlegame(puzzle) && !mateIds.has(puzzle[0]),
        ),
        used,
    ),
    mates: sample(mates.filter(isMiddlegame), used),
};

const header = { source: pack.source, stats: pack.stats, timeCurve: pack.timeCurve };
const single = (area, keep = () => true) => ({
    ...header,
    [area]: sample(readLadders(path.join(DATA, area)).filter(keep), new Set(), PER_BAND_SINGLE),
});
const packs = [
    [OUTPUT, pack, ['themes', 'mates']],
    [
        OUTPUT.replace('pack.json', 'pack-openings.json'),
        single('openings', isOpening),
        ['openings'],
    ],
    [OUTPUT.replace('pack.json', 'pack-endgames.json'), single('endgames'), ['endgames']],
];
for (const [file, contents, areas] of packs) {
    writeFileSync(file, JSON.stringify(contents) + '\n');
    for (const area of areas) {
        const ratings = contents[area].map((puzzle) => puzzle[3]);
        const withStats = contents[area].filter((puzzle) => puzzle[4] !== undefined).length;
        console.log(
            `${area}: ${ratings.length} puzzles, ${Math.min(...ratings)}-${Math.max(...ratings)}, ${withStats} with Dojoer times`,
        );
    }
}
console.log(
    stats
        ? `Dojoer stats from ${stats.players} players, ${stats.generatedAt}`
        : 'No Dojoer stats yet: puzzleStats.json is missing',
);
console.log(`Wrote ${packs.map(([file]) => path.relative(FRONTEND, file)).join(', ')}`);
