#!/usr/bin/env node
// Tests that saved stars carry over when opening ladders change size. Usage: node scripts/test_resize.mjs
// The functions come from app.js; the ladders are the real ones in data/openings/index.json.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8').replace(/\r\n/g, '\n');
const block = app.match(/const RESIZED = [\s\S]*?\nfunction resizeLadder\([\s\S]*?\n}\n/);
if (!block) throw new Error('resizeLadders not found in app.js');
const openings = JSON.parse(fs.readFileSync(path.join(root, 'data/openings/index.json'), 'utf8'));
const { stageMap, resizeLadders } = new Function('catalogs', 'TRACKS', 'sessionKey', 'lowestUncleared',
  `${block[0]}\nreturn { stageMap, resizeLadders };`)(
  { openings }, { tactics: { store: 'themes' }, openings: { store: 'openings' } },
  (k, tr) => (tr === 'openings' ? 'op:' : '') + k,
  (tp, total) => { let f = 0; while (f < total && tp.stars[f] > 0) f++; return f; });

const m = stageMap([[400, 3], [450, 4], [500, 2]], [[400, 3], [500, 1]]);
assert.deepEqual([0, 1, 2].map((f) => m(f).f), [0, 1, 2], 'a stage of the same size keeps its numbers');
assert.ok(m(3).gone && m(3).f === 3, 'a removed stage points at the next one up');
assert.deepEqual([m(7).f, m(8).f], [3, 3], 'a smaller stage is scaled');

let checked = 0;
for (const t of openings.themes.filter((x) => x.was)) {
  const old = t.was.reduce((a, [, n]) => a + n, 0);
  const minOf = (bands, f) => { for (const [min, n] of bands) { if (f < n) return min; f -= n; } return null; };
  const map = stageMap(t.was, t.bandSets);
  for (let f = 0; f < old; f++) {
    if (!map(f).gone) assert.equal(minOf(t.bandSets, map(f).f), minOf(t.was, f), `${t.key} set ${f} keeps its stage`);
  }
  // Everything cleared before: everything is cleared now.
  const all = { openings: { [t.key]: { stars: Object.fromEntries(Array.from({ length: old }, (_, f) => [f, 2])), at: old - 1 } },
    sessions: [{ sets: [[`op:${t.key}`, old - 1, 0, 10, 3], ['fork', 5, 0, 10, 3]] }], openSets: { [`op:${t.key}#4`]: {}, 'fork#4': {} } };
  resizeLadders(all);
  const tp = all.openings[t.key];
  assert.equal(Object.keys(tp.stars).length, t.sets, `${t.key} stays fully cleared`);
  assert.equal(tp.frontier, t.sets);
  assert.ok(tp.at < t.sets && all.sessions[0].sets[0][1] < t.sets);
  assert.equal(all.sessions[0].sets[1][1], 5, 'other ladders are untouched');
  assert.deepEqual(Object.keys(all.openSets), ['fork#4']);
  const once = JSON.stringify(all);
  resizeLadders(all);
  assert.equal(JSON.stringify(all), once, 'only done once');
  checked++;
}
assert.ok(checked > 0);
console.log(`ok: ${checked} opening ladders`);
