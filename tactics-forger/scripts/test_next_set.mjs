#!/usr/bin/env node
// Tests how Continue solving picks sets. Usage: node scripts/test_next_set.mjs
// The functions come from app.js (the block between the "Next set" markers).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const block = app.match(/\/\/ ---- Next set \(scripts\/test_next_set\.mjs\) -- begin[\s\S]*?\/\/ ---- Next set -- end/);
if (!block) throw new Error('Next set block not found in app.js');
const { setBands, startBand, placeAfter, themeTurn, topSets, topDone, fromTop, tierTurn } = new Function(`${block[0]}\nreturn { setBands, startBand, placeAfter, themeTurn, topSets, topDone, fromTop, tierTurn };`)();

const PASS = 8;
// 400-2400 in 50-point stages of 5 sets. Rated 1500: starts at 1300-1350 (stage 19, sets 90-94).
const bands = setBands(Array.from({ length: 40 }, (_, i) => [400 + 50 * i, 5]), 50);
const start = startBand(bands, 1500);
const after = (flat, score, done = [], s = start) => placeAfter(bands, s, { flat, score }, PASS, (f) => f !== flat && !done.includes(f));

assert.equal(start, 18);
assert.equal(startBand(bands, 500), 0, 'low levels start at the bottom');
assert.equal(startBand(bands, 9000), 39, 'levels above the ladder start at the top stage');
assert.equal(after(90, 8), 90, 'plain clear at your start: carry on from that set');
assert.equal(after(90, 9), 95, 'strong clear: a stage up');
assert.equal(after(120, 10), 125, 'strong clear above your start: a stage up, no more');
assert.equal(after(199, 10), 199, 'strong clear at the very top: stay');
assert.equal(after(90, 9, [95, 96, 97, 98, 99]), 100, 'a finished stage is skipped');
assert.equal(after(85, 8), 90, 'clear just below your start: back to it');
assert.equal(after(50, 8), 70, 'clear far below your start: halfway back up');
assert.equal(after(120, 7), 121, 'near miss: another set in the same stage');
assert.equal(after(120, 6), 115, 'miss: one stage easier than the set you played');
assert.equal(after(90, 4), 80, 'bad miss: two stages easier');
assert.equal(after(150, 3), 90, 'bad miss far above your start: back to your start');
assert.equal(after(90, 6, [85, 86, 87, 88, 89]), 80, 'the easier stage is finished: the one below');
assert.equal(after(0, 3), 1, 'miss at the bottom: another set there');
assert.equal(after(0, 3, [1, 2, 3, 4]), 0, 'nothing easier: stay (the next playable set is found from here)');

// The hardest sets: 20, or half of a short ladder, in order; then the 20 below them.
const stars = (list) => ({ stars: Object.fromEntries(list.map((f) => [f, 1])) });
const span = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const next = (total, done) => fromTop(total, (f) => !done.includes(f));
assert.equal(next(100, [99]), 80);
assert.equal(next(100, [80, 81, 99]), 82);
assert.equal(next(100, span(80, 100)), 60, 'cleared: older sets are still offered, the harder ones first');
assert.equal(next(9, [8]), 4, 'a 9-set ladder: its top 5, not back to the first set');
assert.equal(next(9, span(0, 9)), -1);
assert.equal(topDone(stars(span(80, 100)), 100), true);
assert.equal(topDone(stars(span(81, 100)), 100), false);
assert.equal(topDone(undefined, 100), false);

// Turns: never the same theme twice in a row, everything comes up, the weakest about twice as often.
const play = (keys, value, n) => {
  const seen = [];
  for (let i = 0; i < n; i++) seen.push(themeTurn(keys, seen, value));
  return seen;
};
const three = play(['a', 'b', 'c'], (k) => ({ a: 1500, b: 1300, c: 1600 })[k], 40);
assert.ok(three.every((k, i) => k !== three[i - 1]));
const count = (xs, k) => xs.filter((x) => x === k).length;
assert.equal(count(three, 'b'), 20);
assert.ok(count(three, 'a') >= 9 && count(three, 'c') >= 9);
const many = play([...'abcdefghi'], () => null, 27);
for (const k of 'abcdefghi') assert.equal(count(many, k), 3, 'with no strengths yet, every theme gets the same turns');
assert.deepEqual(play(['a'], () => 1, 2), ['a', 'a']);

// Middlegames goes around its three tiers, so a strong player gets hard puzzles in the basic themes too.
assert.deepEqual(tierTurn([0, 1, 2], []), [0, 1, 2]);
assert.deepEqual(tierTurn([0, 1, 2], [2, 2, 2, 2]), [0, 1, 2], 'only advanced so far: basic and intermediate come first');
assert.deepEqual(tierTurn([0, 1, 2], [2, 2, 0, 1]), [2, 0, 1]);
const index = JSON.parse(fs.readFileSync(path.join(root, 'data/index.json'), 'utf8'));
for (const key of ['hangingPiece', 'fork', 'pin', 'deflection', 'mateIn2', 'quietMove']) {
  const meta = index.themes.find((t) => t.key === key);
  const b = setBands(meta.bandSets, index.bandSize);
  const at = meta.bandSets[startBand(b, 2450)][0]; // about 2000 on the Dojo scale
  assert.equal(at, 2250, `${key} starts a 2450 player at ${at}`);
}

// A player at their rating clears about half and settles; one much stronger than their rating is moved
// up within a few sets, even while the start (their level) stays put.
const solve = (rating, puzzle) => 1 / (1 + 10 ** ((puzzle - rating) / 400));
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function climb(skill, sets) {
  let cleared = 0, played = 0, last8 = 0;
  for (let g = 0; g < 400; g++) {
    const done = new Set(), waiting = new Set();
    let last = null;
    const ok = (f) => !done.has(f) && !waiting.has(f);
    for (let i = 0; i < sets; i++) {
      let f = last ? placeAfter(bands, start, last, PASS, ok) : bands[start].from;
      while (f < 199 && !ok(f)) f++;
      const level = 400 + 50 * bands.findIndex((x) => f < x.from + x.n) + 25;
      let score = 0;
      for (let q = 0; q < 10; q++) score += rnd() < solve(skill, level);
      if (score >= PASS) { done.add(f); cleared++; } else waiting.add(f);
      played++;
      if (i === 7) last8 += level;
      last = { flat: f, score };
    }
  }
  return { rate: cleared / played, at8: last8 / 400 };
}
const { rate } = climb(1500, 30);
assert.ok(rate > 0.4 && rate < 0.6, `clear rate ${rate}`);
const strong = climb(1800, 8);
assert.ok(strong.at8 > 1500, `an 1800 player rated 1500 is at ${strong.at8} by their 8th set`);
console.log(`All good. A 1500 player clears ${Math.round(rate * 100)}% of the sets offered; an 1800 player rated 1500 is on ${Math.round(strong.at8)} puzzles by set 8.`);
