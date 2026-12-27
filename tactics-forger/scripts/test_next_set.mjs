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
const { setBands, startBand, placeAfter, themeTurn } = new Function(`${block[0]}\nreturn { setBands, startBand, placeAfter, themeTurn };`)();

const PASS = 8;
// 400-2400 in 50-point stages of 5 sets. Rated 1500: starts at 1250-1300 (stage 17, sets 85-89).
const bands = setBands(Array.from({ length: 40 }, (_, i) => [400 + 50 * i, 5]), 50);
const start = startBand(bands, 1500);
const after = (flat, score, done = [], s = start) => placeAfter(bands, s, { flat, score }, PASS, (f) => f !== flat && !done.includes(f));

assert.equal(start, 17);
assert.equal(startBand(bands, 500), 0, 'low ratings start at the bottom');
assert.equal(startBand(bands, 9000), 39, 'ratings above the ladder start at the top stage');
assert.equal(after(85, 8), 85, 'clear at your start: carry on from that set');
assert.equal(after(120, 10), 120, 'clear above your start: carry on, no jump');
assert.equal(after(75, 9), 80, 'clear below your start: one stage up');
assert.equal(after(75, 9, [80, 81, 82, 83, 84]), 85, 'a finished stage is skipped');
assert.equal(after(85, 7), 80, 'miss: one stage easier');
assert.equal(after(85, 5), 75, 'bad miss: two stages easier');
assert.equal(after(150, 7), 85, 'miss far above your start: back to your start');
assert.equal(after(85, 7, [80, 81, 82, 83, 84]), 75, 'the easier stage is finished: the one below');
assert.equal(after(0, 3), 1, 'miss at the bottom: another set there');
assert.equal(after(0, 3, [1, 2, 3, 4]), 0, 'nothing easier: stay (the next playable set is found from here)');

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

// A player at their rating clears about 6 in 10 and settles instead of sliding or running away.
const solve = (rating, puzzle) => 1 / (1 + 10 ** ((puzzle - rating) / 400));
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let cleared = 0, played = 0;
for (let g = 0; g < 400; g++) {
  const done = new Set();
  let last = null;
  for (let i = 0; i < 30; i++) {
    const waiting = last?.score < PASS ? last.flat : -1;
    const ok = (f) => !done.has(f) && f !== waiting;
    let f = last ? placeAfter(bands, start, last, PASS, ok) : bands[start].from;
    while (!ok(f)) f++;
    const b = bands.findIndex((x) => f < x.from + x.n);
    let score = 0;
    for (let q = 0; q < 10; q++) score += rnd() < solve(1500, 400 + 50 * b + 25);
    if (score >= PASS) { done.add(f); cleared++; }
    played++;
    last = { flat: f, score };
  }
}
const rate = cleared / played;
assert.ok(rate > 0.55 && rate < 0.75, `clear rate ${rate}`);
console.log(`All good. A 1500 player clears ${Math.round(rate * 100)}% of the sets offered.`);
