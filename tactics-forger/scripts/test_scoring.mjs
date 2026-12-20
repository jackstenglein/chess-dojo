#!/usr/bin/env node
// Blind test of puzzle-scoring formulas (rating notes §9).
//
// Usage: node scripts/test_scoring.mjs export1.json [export2.json ...]
//   Each file is a player's "Download sessions" export (dojo-tactics-progression/sessions). Players'
//   chess ratings are never used.
//
// For every candidate formula: score each saved attempt again from its raw moves and timings, then for
// each player take the first half of their attempts (in time order) to estimate their ability, and
// predict their scores on the second half from the puzzles' ratings. The better a formula predicts the
// unseen half, the more it measures real skill rather than noise. Reported as R² (share of the
// second-half variation explained; higher is better), for all puzzles and for puzzles not seen before.
//
// The scoring functions come from app.js (the block between the "Puzzle scoring" markers), so this
// always tests what the app records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const block = app.match(/\/\/ ---- Puzzle scoring \(rating notes §7\) -- begin[\s\S]*?\/\/ ---- Puzzle scoring -- end/);
if (!block) throw new Error('Scoring block not found in app.js');
const { SCORING, scoreAttempt } = new Function(`${block[0]}\nreturn { SCORING, scoreAttempt };`)();

const files = process.argv.slice(2);
if (!files.length) {
  console.log('Usage: node scripts/test_scoring.mjs export1.json [export2.json ...]');
  process.exit(1);
}

// Moves per puzzle, for attempts saved before the app stored it: look the puzzle up in the data files.
let movesById = null;
function puzzleMoves(id) {
  if (!movesById) {
    movesById = new Map();
    const walk = (dir) => {
      for (const f of fs.readdirSync(dir)) {
        const p = path.join(dir, f);
        if (fs.statSync(p).isDirectory()) walk(p);
        else if (f.endsWith('.json') && f !== 'index.json') {
          try {
            for (const b of JSON.parse(fs.readFileSync(p, 'utf8')).bands || [])
              for (const [pid, , mv] of b.puzzles) movesById.set(pid, Math.floor(mv.split(' ').length / 2));
          } catch {}
        }
      }
    };
    walk(path.join(root, 'data'));
  }
  return movesById.get(id);
}

// ---- Load players -------------------------------------------------------------------------------
const players = [];
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const rows = [];
  const seen = new Set();
  for (const s of d.sessions || []) {
    for (const a of s.attempts || []) {
      if (!a.moves?.length || a.msTotal == null) continue; // needs the raw move log
      const n = a.yourMoves ?? puzzleMoves(a.puzzleId);
      if (!n) continue;
      rows.push({
        at: a.at ?? s.start, id: a.puzzleId, rating: a.puzzleRating, n, ok: a.firstTryCorrect,
        moves: a.moves.map((m) => [m.uci, m.thinkMs, m.correct ? 1 : 0]),
        total: a.msTotal, first: a.msToFirstMove, idle: a.idleMs || 0,
      });
    }
  }
  rows.sort((x, y) => x.at - y.at);
  for (const r of rows) {
    r.repeat = seen.has(r.id);
    seen.add(r.id);
  }
  if (rows.length >= 20) players.push({ name: path.basename(f), rows });
  else console.log(`Skipping ${path.basename(f)}: only ${rows.length} attempts with move data (need 20+)`);
}
if (!players.length) process.exit(1);
const nAll = players.reduce((n, p) => n + p.rows.length, 0);
console.log(`${players.length} player${players.length === 1 ? '' : 's'}, ${nAll} attempts with move data`);
if (nAll < 500) console.log('Note: under ~500 attempts the differences below are mostly noise.\n');

// ---- Candidate formulas ---------------------------------------------------------------------------
// score = (1 - speedWeight) * accuracy + speedWeight * speed × (1 + Thinking Bonus), capped at 1
const formulas = [{ name: 'solved first try (today\'s rating input)', score: (r) => (r.ok ? 1 : 0) }];
for (const firstMove of [0.5, 0.6, 0.7])
  for (const sw of [0, 0.2, 0.3])
    for (const tb of [false, true]) {
      if (!sw && tb) continue; // the bonus is a speed-side reward; test it with speed on
      const cfg = { ...SCORING, firstMove, maxBonus: tb ? SCORING.maxBonus : 0 };
      formulas.push({
        name: `first move ${firstMove * 100}%, speed ${sw * 100}%${tb ? ', Thinking Bonus' : ''}`,
        score: (r) => {
          const s = scoreAttempt(r, cfg);
          return Math.min(1, (1 - sw) * s.acc + sw * Math.min(1, s.speed * (1 + s.bonus)));
        },
      });
    }

// ---- Evaluate -------------------------------------------------------------------------------------
const expected = (R, pr, slope) => 1 / (1 + 10 ** ((pr - R) / slope));
function fitAbility(rows, slope) {
  let best = 1500, err = Infinity;
  for (let R = 200; R <= 3200; R += 10) {
    let e = 0;
    for (const r of rows) e += (r.s - expected(R, r.rating, slope)) ** 2;
    if (e < err) [best, err] = [R, e];
  }
  return best;
}
const r2 = (pairs) => {
  if (pairs.length < 2) return NaN;
  const mean = pairs.reduce((a, [y]) => a + y, 0) / pairs.length;
  const v = pairs.reduce((a, [y]) => a + (y - mean) ** 2, 0);
  const e = pairs.reduce((a, [y, p]) => a + (y - p) ** 2, 0);
  return v ? 1 - e / v : NaN;
};

const out = [];
for (const f of formulas) {
  const split = players.map((p) => {
    const rows = p.rows.map((r) => ({ ...r, s: f.score(r) }));
    const h = Math.floor(rows.length / 2);
    return { train: rows.slice(0, h), test: rows.slice(h) };
  });
  // The curve's steepness is picked on the first halves only.
  let slope = 400, bestErr = Infinity;
  for (const sl of [200, 300, 400, 600, 800, 1200]) {
    let e = 0;
    for (const { train } of split) {
      const R = fitAbility(train, sl);
      for (const r of train) e += (r.s - expected(R, r.rating, sl)) ** 2;
    }
    if (e < bestErr) [slope, bestErr] = [sl, e];
  }
  const all = [], fresh = [];
  for (const { train, test } of split) {
    const R = fitAbility(train, slope);
    const trainIds = new Set(train.map((r) => r.id));
    for (const r of test) {
      const pair = [r.s, expected(R, r.rating, slope)];
      all.push(pair);
      if (!r.repeat && !trainIds.has(r.id)) fresh.push(pair);
    }
  }
  out.push({ name: f.name, all: r2(all), fresh: r2(fresh), nFresh: fresh.length });
}
out.sort((a, b) => (b.fresh || -9) - (a.fresh || -9));
const fmt = (x) => (Number.isNaN(x) ? '   –  ' : x.toFixed(3).padStart(6));
console.log('R² predicting the second half (higher is better)\n');
console.log('unseen  all     formula');
for (const o of out) console.log(`${fmt(o.fresh)}  ${fmt(o.all)}  ${o.name}`);
console.log(`\n"unseen" = second-half puzzles the player hadn't played before (${out[0].nFresh} attempts).`);
