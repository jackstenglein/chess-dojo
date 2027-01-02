import { Chessground } from './vendor/chessground/chessground.js';
import { Chess } from './vendor/chess.js/chess.js';
import { rankIcon, LOGO_SVG, LOGO_DATA_URI } from './icons.js';

// Small line icons (SF Symbols style) used in place of emoji and text glyphs.
const ICON = {
  chevron: '<svg class="ic" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
  list: '<svg class="ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="4.5" cy="17.5" r="1.2" fill="currentColor" stroke="none"/></svg>',
  flame: '<svg class="ic" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12.6 2.2c.3 2.9-1 4.6-2.4 6.2-1.5 1.7-3.2 3.5-3.2 6.4C7 18.4 9.3 21 12.2 21s5.3-2.5 5.3-6c0-2.4-1-4.2-2.3-5.5-.3 1.3-1 2.4-2.1 2.9.6-3.7-.1-7.4-.5-10.2z"/></svg>',
  check: '<svg class="ic" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  download: '<svg class="ic" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>',
  offline: '<svg class="ic" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2.5 9a14 14 0 0119 0M6 12.5a9 9 0 0112 0M9.5 16a4 4 0 015 0M3 3l18 18"/></svg>',
  back: '<svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  lock: '<svg class="ic" viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M7 10V8a5 5 0 0110 0v2h.5A1.5 1.5 0 0119 11.5v8a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 015 19.5v-8A1.5 1.5 0 016.5 10H7zm2.2 0h5.6V8a2.8 2.8 0 00-5.6 0v2z"/></svg>',
};
// A small progress ring (Activity style) for a tier's header.
const miniRing = (f) => {
  const r = 15, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><circle cx="20" cy="20" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".22" stroke-width="5"/>${f > 0
    ? `<circle cx="20" cy="20" r="${r}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(c * Math.min(1, Math.max(f, 0.02))).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 20 20)"/>` : ''}</svg>`;
};

// ---- Rules -------------------------------------------------------------
const SET_SIZE = 10;
const PASS_SCORE = 8; // first-try solves needed to clear a set
// Sets you left partway, by "<session key>#<set>": where you were, so opening the set again picks
// up there (see playRun's run.resume). Cleared when the set is finished.
const openSetId = (sk, flat) => `${sk}#${flat}`;
const openSet = (sk, flat) => progress.openSets?.[openSetId(sk, flat)] ?? null;
const starsFor = (score) => (score >= 10 ? 3 : score >= 9 ? 2 : score >= PASS_SCORE ? 1 : 0);
const SET_CLEAR_XP = 50;
const PERFECT_XP = 100;

// ---- Storage (per-viewer, best effort) ---------------------------------
// ?sandbox keeps a separate copy of your progress for trying things out (local testing only).
// ?sandbox=name keeps another separate copy (e.g. ?sandbox=weekly for a made-up weekly history).
const SANDBOX = new URLSearchParams(location.search).get('sandbox');
const STORE_KEY = SANDBOX == null ? 'tacticsLadder.v1' : SANDBOX ? `tacticsLadder.sandbox.${SANDBOX}` : 'tacticsLadder.sandbox';
// Inside chessdojo.club (/tactics-forger) the app runs in a frame and saves to the player's Dojo
// account through the page around it; on its own it only uses this browser's storage.
if (new URLSearchParams(location.search).has('embed')) document.documentElement.classList.add('embed'); // for scripts/host-test.html
const HOSTED = window.parent !== window && document.documentElement.classList.contains('embed');
// On the site the app runs in a same-origin frame, whose own #/page is lost on a refresh. So the page
// is mirrored into the site's address bar (/tactics-forger#/leaderboard) and read back at start.
function siteLocation() {
  try {
    return HOSTED ? window.parent.location : null;
  } catch {
    return null;
  }
}
// On chessdojo.club each page has its own address: #/leaderboard/dojo here is
// chessdojo.club/tactics-forger/leaderboard/dojo there (old #/… links still work).
const SITE_BASE = '/tactics-forger';
function sitePath(loc = siteLocation()) {
  if (!loc) return null;
  const i = loc.pathname.indexOf(SITE_BASE);
  return i < 0 ? null : { base: loc.pathname.slice(0, i + SITE_BASE.length), rest: loc.pathname.slice(i + SITE_BASE.length).replace(/^\/+|\/+$/g, '') };
}
function mirrorPageToSite() {
  const loc = siteLocation();
  const sp = sitePath(loc);
  if (!sp) return;
  const page = location.hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  const url = `${sp.base}${page ? `/${page}` : ''}${loc.search}`;
  if (`${loc.pathname}${loc.search}${loc.hash}` === url) return;
  try {
    window.parent.history.replaceState(window.parent.history.state, '', url);
  } catch {}
}
const cloud = { ready: false, loadTried: false, version: 0, username: null, cohort: null, free: false, admin: false, pictures: null, timer: 0, saving: false, again: false };
// Offline play (see the Offline section).
const UNSYNCED_KEY = 'tacticsLadder.unsynced';
let activeNav = null; // the side-nav item for the current page (a tab key on tab pages)
const PENDING_TIME_KEY = 'tacticsLadder.pendingTime';
const offline = {
  sw: false,
  online: navigator.onLine,
  ready: false, // every file in offlineUrls() is cached
  dl: null, // { done, total } while downloading
  failed: false,
  unsynced: (() => { try { return !!localStorage.getItem(UNSYNCED_KEY); } catch { return false; } })(),
  open: false,
};
function loadProgress() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const saved = raw && JSON.parse(raw);
    if (saved && !(SANDBOX === 'weekly' && !saved.sessions?.length)) return saved; // an empty demo save gets the demo
  } catch {}
  if (SANDBOX === 'weekly') return demoWeeklyProgress();
  return { xp: 0, themes: {}, streak: 0, lastDay: null, solved: 0 };
}
// ?sandbox=weekly (local testing only): a made-up player who finished placement before weekly
// updates began, then trained for five weeks: some components improving, some slipping, and two
// endgame sections left alone (so inactivity decay shows). Open with &weeks=5 to see the report.
function demoWeeklyProgress() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const D = 864e5, W = 7 * D, start = Date.UTC(2026, 11, 11, 13) - 5 * D; // Sun before the first update
  const plan = { // true skill: week 0 -> week 4
    fork: [1600, 1780], sacrifice: [1600, 1780], attraction: [1600, 1760], clearance: [1550, 1720],
    mateIn2: [1780, 1820], mateIn3: [1780, 1840], arabianMate: [1750, 1800],
    'op:w_e4': [1460, 1590], 'op:b_e5': [1400, 1410], 'op:b_qgd': [1470, 1360],
    'eg:pawnEndgame': [1150, 1280], 'eg:rookEndgame': [1350, 1420], 'eg:bishopEndgame': [1420, 1400],
    'eg:knightEndgame': [1560, 1560], 'eg:queenRookEndgame': [1350, 1450], 'eg:passedPawns': [1300, 1380], 'eg:endgameMates': [1250, 1330],
  };
  const placement = { ...plan, 'eg:queenEndgame': [1650, 1650], 'eg:endgameTactics': [1600, 1600] };
  let id = 0;
  const attempt = (k, skill, at, cal) => {
    const pr = Math.round(skill - 250 + rnd() * 500);
    const ok = rnd() < 1 / (1 + 10 ** ((pr - skill) / 400));
    const first = Math.round(3000 + rnd() * 20000), total = first + Math.round(rnd() * 15000);
    return [k, pr, ok ? 1 : 0, total, `demo${id++}`, { at, run: at, moves: [['a1a2', first, ok ? 1 : 0]], first, total, solved: ok ? 1 : 0, sol: 0, seen: 0, wrong: ok ? 0 : 1, idle: 0, ...(cal ? { cal: 1 } : {}) }];
  };
  const sessions = [];
  // Placement, two weeks before: enough rating puzzles in every component.
  const p0 = start - 14 * D;
  const ps = { id: p0, start: p0, end: p0, xp: 0, attempts: [], sets: [] };
  const need = (k) => (k.startsWith('op:') ? 20 : k.startsWith('eg:') ? 10 : 25);
  const groups = [['fork', 'sacrifice', 'attraction', 'clearance'], ['mateIn2', 'mateIn3', 'arabianMate'], ...Object.keys(placement).filter((k) => k.includes(':')).map((k) => [k])];
  let t = p0;
  for (const g of groups) for (let i = 0; i < need(g[0]); i++) { const k = g[i % g.length]; t += 30e3; ps.attempts.push(attempt(k, placement[k][0], t, true)); }
  ps.end = t;
  sessions.push(ps);
  const perWeek = [55, 90, 40, 120, 85];
  for (let w = 0; w < 5; w++) {
    for (let d = 0; d < 4; d++) {
      const t0 = start + w * W + d * 1.6 * D;
      const s = { id: t0, start: t0, end: t0, xp: 0, attempts: [], sets: [] };
      let at = t0;
      for (let i = 0; i < Math.round(perWeek[w] / 4); i++) {
        const ks = Object.keys(plan), k = ks[Math.floor(rnd() * ks.length)], [a, b] = plan[k];
        at += 25e3;
        s.attempts.push(attempt(k, a + (b - a) * (w / 4), at, false));
      }
      s.end = at;
      sessions.push(s);
    }
  }
  return { xp: 0, themes: {}, streak: 0, lastDay: null, solved: 0, ratingV2: p0 - D, specialty: { white: 'w_e4', e4: 'b_e5', d4: 'b_qgd' },
    seed: { cohort: '1200-1300' }, sessions, puzzles: {} };
}
function saveProgress() {
  progress.savedAt = Date.now();
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(progress));
  } catch {}
  if (HOSTED) markUnsynced(true);
  if (cloud.ready) cloudSaveSoon();
}
let progress = loadProgress();
// Where a ladder starts for you: placement's floor, your Rating start, and once the tab is rated
// the set around your rating (as Continue solving picks it). Sets below it stay open.
function ladderStart(meta, tp, tr = track) {
  let s = tp?.floor ?? 0;
  const sr = tr !== 'tactics' ? progress.start?.[tr]?.rating : null;
  if (sr != null) { let f = 0; for (const [min, n] of meta.bandSets) if (min < sr) f += n; s = Math.max(s, f); }
  const rt = trackRating(tr);
  if (rt.calibrated) {
    const target = liveLevel(tr, meta.key);
    let f = 0;
    for (const [min, n, max] of meta.bandSets) { if ((max ?? min + index.bandSize) > target - 50) break; f += n; }
    s = Math.max(s, f);
  }
  return Math.min(s, meta.sets - 1);
}
// Your place on a ladder is always the lowest set you haven't cleared yet.
const lowestUncleared = (tp, total) => {
  let f = 0;
  while (f < total && tp.stars[f] > 0) f++;
  return f;
};
// Every stage is open to everyone. Your place (tp.at) is the last set you played; the next set is the
// first uncleared one from there. With nothing left above, it's the theme's hardest sets (topSets) in order.
// Failing a set you haven't cleared (under PASS_SCORE) starts a 24-hour wait: you can still play
// it as practice, but it can't be cleared until the wait is over. tp.failed[set] = when it failed.
const CLEAR_WAIT_MS = 24 * 3600e3;
const waitLeft = (tp, flat) => (!tp || tp.stars?.[flat] > 0 ? 0 : Math.max(0, (tp.failed?.[flat] ?? 0) + CLEAR_WAIT_MS - Date.now()));
const fmtWait = (ms) => {
  const m = Math.ceil(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
};
const nextSet = (tp, total) => {
  if (!tp) return 0;
  let f = Math.max(0, Math.min(tp.at ?? tp.frontier ?? 0, total));
  while (f < total && (tp.stars[f] > 0 || waitLeft(tp, f) > 0)) f++; // skip sets you're waiting on
  if (f < total) return f;
  const g = fromTop(total, (x) => !(tp.stars[x] > 0) && !waitLeft(tp, x));
  return g >= 0 ? g : lowestUncleared(tp, total);
};
const nextFlat = (tp, total) => Math.min(nextSet(tp, total), total - 1);
// ---- Next set (scripts/test_next_set.mjs) -- begin ----------------------------------------------
// Which set Continue solving opens once a tab is rated, worked out from the sets you've played:
//  - a theme you haven't played lately starts NEXT.ease below your level in it (liveLevel: your rating
//    plus this week's puzzles, so it doesn't wait for the weekly update);
//  - 9 or 10: a stage up. A plain clear (8): the next set. Below your start both move up faster;
//  - a near miss (7): another set in the same stage;
//  - 6 or less: one stage easier than the set you played; 4 or less: two, and never above your start.
// Ratings here are on the puzzle scale. A band (stage) is { from, n, max }: its first set and size.
const NEXT = { ease: 175, days: 30, strong: 9, near: 7, bigMiss: 4 };
function setBands(bandSets, size) {
  let from = 0;
  return bandSets.map(([min, n, max]) => {
    const b = { from, n, max: max ?? min + size };
    from += n;
    return b;
  });
}
const startBand = (bands, rating) => {
  const i = bands.findIndex((b) => b.max > rating - NEXT.ease);
  return i < 0 ? bands.length - 1 : i;
};
// playable(flat): not cleared, and not waiting after a miss.
function placeAfter(bands, start, { flat, score }, pass, playable) {
  const b = bands.findIndex((x) => flat < x.from + x.n);
  const openIn = (i) => {
    const { from, n } = bands[i];
    for (let f = from; f < from + n; f++) if (playable(f)) return f;
    return -1;
  };
  const up = (from) => {
    for (let i = from; i < bands.length; i++) if (openIn(i) >= 0) return openIn(i);
    return flat;
  };
  if (score >= pass) {
    if (b < start) return up(b + Math.max(1, Math.ceil((start - b) / 2))); // halfway back up to your start
    return score >= NEXT.strong ? up(b + 1) : flat; // flat: the next playable set from here
  }
  if (score >= NEXT.near && openIn(b) >= 0) return openIn(b);
  const to = score <= NEXT.bigMiss ? Math.min(b - 2, start) : b - 1;
  for (let i = Math.max(0, to); i >= 0; i--) if (openIn(i) >= 0) return openIn(i);
  return flat;
}
// A theme counts as cleared once its hardest sets are: the top 20, or the top half of a short ladder.
const TOP_SETS = 20;
const topSets = (total) => Math.min(TOP_SETS, Math.ceil(total / 2));
const topDone = (tp, total) => {
  for (let f = total - topSets(total); f < total; f++) if (!(tp?.stars[f] > 0)) return false;
  return true;
};
// The first playable set among the hardest ones, lowest first (80, 81, 82...), then the same in the
// block of sets below them, and so on down. -1 if there's none.
function fromTop(total, playable) {
  const n = topSets(total);
  for (let end = total; end > 0; end -= n) {
    for (let f = Math.max(0, end - n); f < end; f++) if (playable(f)) return f;
  }
  return -1;
}
// Whose turn it is: a different theme after every set, the weakest third coming up twice as often.
// recent: theme keys of the sets you've played, oldest first. value(k): strength, or null if unknown.
function themeTurn(keys, recent, value) {
  const mine = recent.filter((k) => keys.includes(k));
  const last = mine.at(-1);
  const lately = mine.slice(-4 * keys.length);
  const known = keys.filter((k) => value(k) != null).sort((a, b) => value(a) - value(b));
  const weak = new Set(known.slice(0, Math.ceil(keys.length / 3)));
  const due = (k) => (lately.filter((x) => x === k).length + 1) / (weak.has(k) ? 2 : 1);
  const val = (k) => value(k) ?? Infinity;
  const pool = keys.length > 1 ? keys.filter((k) => k !== last) : keys;
  // Ties: the one you played longest ago, then the weaker.
  return pool.reduce((a, b) => ((due(b) - due(a) || mine.lastIndexOf(b) - mine.lastIndexOf(a) || (val(b) < val(a) ? -1 : 0)) < 0 ? b : a));
}
// Middlegames goes around its tiers (Basic, Intermediate, Advanced), so everyone keeps training all three
// at their own level: the one you played longest ago first, the others in case it has nothing left to play.
const tierTurn = (tiers, recent) => [...tiers].sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b));
// ---- Next set -- end ----------------------------------------------------------------------------
// Every set you've played through, oldest first (not sets cleared by puzzles solved elsewhere).
let setRunsMemo = { of: null, n: -1 };
function setRuns() {
  const n = progress.sessions.reduce((a, s) => a + s.sets.length, 0);
  if (setRunsMemo.of !== progress || setRunsMemo.n !== n) {
    const list = progress.sessions.flatMap((s) => s.sets.filter((x) => x[5]).map(([sk, flat, , score, , t]) => ({ sk, flat, score, at: t.end ?? s.end })));
    setRunsMemo = { of: progress, n, list, last: new Map(list.map((r) => [r.sk, r])) };
  }
  return setRunsMemo;
}
// The set to play next on one of this tab's ladders. Before the tab is rated: the next one from your place.
function goFlat(meta) {
  const tp = store()[meta.key];
  const rt = trackRating(track);
  if (!rt.calibrated) return nextFlat(tp, meta.sets);
  const sk = sessionKey(meta.key);
  const last = setRuns().last.get(sk);
  const left = tp?.at != null && openSet(sk, tp.at); // a set you left partway
  let at;
  if (tp?.own || (left && (left.at ?? 0) > (last?.at ?? 0))) at = tp.at;
  else {
    const bands = setBands(meta.bandSets, index.bandSize);
    const start = startBand(bands, liveLevel(track, meta.key));
    // Been to the top stage: clear the hardest sets in order from here.
    const top = meta.sets - topSets(meta.sets);
    const reached = Object.keys(tp?.stars ?? {}).some((f) => f >= bands.at(-1).from && tp.stars[f] > 0);
    if (last && last.score >= PASS_SCORE && last.flat >= top && reached && !topDone(tp, meta.sets)) at = meta.sets;
    else at = last && last.at > Date.now() - NEXT.days * 864e5
      ? placeAfter(bands, start, last, PASS_SCORE, (f) => !(tp?.stars[f] > 0) && !waitLeft(tp, f))
      : bands[start].from;
    at = Math.max(at, easySets(meta)); // not back among the stages far below you
    // After a clear, never down a stage while this one (or a higher one) has sets left.
    if (last?.score >= PASS_SCORE) {
      const open = (f) => !(tp?.stars[f] > 0) && !waitLeft(tp, f);
      const firstFrom = (f) => { while (f < meta.sets && !open(f)) f++; return f; };
      if (firstFrom(at) >= meta.sets) at = firstFrom(bands.find((b) => last.flat < b.from + b.n).from);
    }
  }
  return nextFlat({ ...(tp ?? { stars: {} }), at }, meta.sets);
}
const themeProgress = (key) =>
  (store()[key] ??= { frontier: 0, stars: {}, start: 0 });

// ---- Per-puzzle records -------------------------------------------------------
// Every puzzle you've played: id -> { k: theme key ('op:'/'eg:' prefix for openings/endgames), r: rating,
//   n: times played, ok: first-try solves, best: fastest first-try solve (ms), last: epoch ms,
//   rev: 1 while it's in your review queue, due: when it's next due for review (epoch ms),
//   step: how many spaced reviews in a row you've solved first try (see REVIEW_DAYS) }.
// "Puzzles solved" counts unique puzzles, so a puzzle solved in Practice and again in its
// ladder set only counts once.
progress.puzzles ??= {};
let solvedMemo = { v: -1, n: {} };
let puzzlesVersion = 0;
// Unique puzzles solved: all tabs, or one track ('tactics' | 'openings' | 'endgames').
function solvedCount(tr = 'all') {
  if (solvedMemo.v !== puzzlesVersion) {
    const n = { all: 0, tactics: 0, openings: 0, endgames: 0 };
    for (const r of Object.values(progress.puzzles)) {
      if (!(r.ok > 0)) continue;
      n.all++;
      n[splitKey(r.k)[0]]++;
    }
    solvedMemo = { v: puzzlesVersion, n };
  }
  return solvedMemo.n[tr] ?? 0;
}
const puzzleRec = (id) => progress.puzzles[id];
const isSolved = (id) => (progress.puzzles[id]?.ok ?? 0) > 0;
const reviewIds = () => Object.entries(progress.puzzles).filter(([, r]) => r.rev).sort((a, b) => (a[1].last ?? 0) - (b[1].last ?? 0)).map(([id]) => id);
// Spaced review: a missed puzzle comes back 1 day later, then 3 days, 1 week and 1 month after
// each first-try solve. Solving it when it isn't due doesn't move it on; missing it starts over.
// After the last step it leaves the queue.
const REVIEW_DAYS = [1, 3, 7, 30];
const DAY_MS = 864e5;
const WARMUP_SIZE = 5;
// Reviews come in by the day: everything due on a date is ready from its start, your local time.
const dayStart = (t) => new Date(t).setHours(0, 0, 0, 0);
const daysOn = (t, n) => { const d = new Date(t); return d.setDate(d.getDate() + n); };
// Puzzles missed before spaced review came in have no due date: due a day after you last played them.
const dueAt = (r) => dayStart(r.due ?? (r.last ?? 0) + DAY_MS);
// Puzzles due for review now, the longest overdue first.
const dueIds = (now = Date.now()) => Object.entries(progress.puzzles).filter(([, r]) => r.rev && dueAt(r) <= now)
  .sort((a, b) => dueAt(a[1]) - dueAt(b[1])).map(([id]) => id);
// Moves a puzzle along the review schedule after a play.
function scheduleReview(rec, firstTryOk, now = Date.now()) {
  if (!firstTryOk) {
    rec.rev = 1;
    rec.step = 0;
    rec.due = daysOn(now, REVIEW_DAYS[0]);
    return;
  }
  if (!rec.rev || dueAt(rec) > now) return; // not in the queue, or solved before it's due
  rec.step = (rec.step ?? 0) + 1;
  if (rec.step >= REVIEW_DAYS.length) {
    rec.rev = 0;
    delete rec.due;
    delete rec.step;
  } else rec.due = daysOn(now, REVIEW_DAYS[rec.step]);
}
// Returns what changed so the play screen can celebrate it.
function recordPuzzle(p, sk, firstTryOk, ms) {
  const rec = (progress.puzzles[p.id] ??= { k: sk, r: p.rating, n: 0, ok: 0, best: null, rev: 0 });
  const wasSolved = rec.ok > 0;
  rec.n++;
  rec.last = Date.now();
  let newBest = false;
  if (firstTryOk) {
    rec.ok++;
    if (rec.best == null || ms < rec.best) {
      newBest = rec.best != null;
      rec.best = ms;
    }
  }
  scheduleReview(rec, firstTryOk, rec.last);
  puzzlesVersion++;
  return { firstSolve: firstTryOk && !wasSolved, newBest, rec };
}
// One-time: build records from the sessions you've already played.
function backfillPuzzles() {
  if (progress.puzzlesBuilt) return;
  for (const s of progress.sessions) {
    for (const [k, r, ok, ms, id, d] of s.attempts) {
      if (!id) continue;
      const rec = (progress.puzzles[id] ??= { k, r, n: 0, ok: 0, best: null, rev: 0 });
      rec.n++;
      rec.last = d?.at ?? s.end;
      const t = d?.total ?? ms;
      if (ok) {
        rec.ok++;
        if (rec.best == null || t < rec.best) rec.best = t;
        rec.rev = 0;
      } else rec.rev = 1;
    }
  }
  progress.puzzlesBuilt = true;
  puzzlesVersion++;
}

// ---- Sessions -------------------------------------------------------------
// A session is a run of activity; 30+ minutes idle starts a new one.
const SESSION_GAP = 30 * 60 * 1000;
progress.sessions ??= [];
function currentSession(create = true) {
  const last = progress.sessions.at(-1);
  const ago = last ? Date.now() - last.end : Infinity;
  if (ago >= -60e3 && ago < SESSION_GAP) return last; // a session dated in the future (clock change, demo data) isn't "this session"
  if (!create) return null;
  const s = { id: Date.now(), start: Date.now(), end: Date.now(), xp: 0, attempts: [], sets: [] };
  progress.sessions.push(s);
  return s;
}
// attempt: [themeKey, rating, firstTryOk 0/1, ms, puzzleId]
// attempt detail (index 5): { run, moves: [[uci, thinkMs, correct 0/1], ...], first: ms to first move,
//   total: ms from your first turn to the end, solved: finished the line, sol: viewed solution, at: epoch ms,
//   seen: times you'd played this puzzle before, wrong: wrong moves, idle: ms the tab was hidden mid-puzzle,
//   n: your moves in the puzzle, acc / spd / tb: scoreAttempt accuracy, speed and Thinking Bonus (0-1, rounded to 0.001) }
// ---- Puzzle scoring (rating notes §7) -- begin --------------------------------------------------
// Everything between the begin/end markers is pure (no app state), so scripts/test_scoring.mjs can
// load it and re-score saved attempts with other weights. Scores are recorded with each attempt and
// shown after placement puzzles; ratings don't use them yet (they still use solved first try / missed).
const SCORING = {
  firstMove: 0.6, // §7A: share of accuracy for the first move (candidates to test: 0.5, 0.6, 0.7)
  // §7B: typical time per move of yours at puzzle rating 1500, doubling every 400 points up.
  moveMs: 12000, doubleEvery: 400,
  speedCurve: 1.5, // how sharply speed falls off: at the typical time you score 50%
  // §7C: Thinking Bonus, up to +maxBonus of your speed score (so it can make up a small speed gap but
  // not a large one). You qualify with the first move right on the first try and more than frontFrom
  // of your time spent before it; the rest must then go faster than typical.
  maxBonus: 0.25, frontFrom: 0.5, frontFull: 0.9,
};
// §7A accuracy, 0-1: each of your moves counts only if it was right on the first try (a retry can't
// win it back). The first move is worth cfg.firstMove; the other moves share the rest equally. A
// one-move puzzle is scored on that move alone. Moves never reached (gave up, viewed the solution)
// score 0. moveLog: [[uci, thinkMs, correct 0/1], ...] in the order played.
function puzzleAccuracy(moveLog, nMoves, cfg = SCORING) {
  if (!nMoves) return 0;
  const ft = firstTries(moveLog, nMoves);
  if (nMoves === 1) return ft[0] ? 1 : 0;
  let a = ft[0] ? cfg.firstMove : 0;
  for (let i = 1; i < nMoves; i++) if (ft[i]) a += (1 - cfg.firstMove) / (nMoves - 1);
  return Math.min(1, a);
}
// For each of your moves: was it right on the first try? (undefined: never reached)
function firstTries(moveLog, nMoves) {
  const out = [];
  let k = 0;
  for (const [, , ok] of moveLog || []) {
    if (k >= nMoves) break;
    out[k] ??= !!ok;
    if (ok) k++;
  }
  return out;
}
const typicalMs = (rating, nMoves, cfg = SCORING) => cfg.moveMs * Math.max(1, nMoves) * 2 ** (((rating || 1500) - 1500) / cfg.doubleEvery);
// One attempt's scores, all 0-1 (bonus 0-cfg.maxBonus, a share added to speed: speed × (1 + bonus)):
//  acc   §7A accuracy;
//  speed §7B: your time against the typical time for the puzzle's rating and length (50% at typical,
//        more when faster), times your accuracy, so fast wrong guesses earn little;
//  bonus §7C Thinking Bonus: first move right on the first try, a large share of your time spent before
//        it, then the rest played faster than typical for those moves (and right). One-move puzzles get
//        none. Notes' example (5 moves, rated 2000): A 10:00 + 0:05 gets speed 10% +24% = 12%, still
//        below B 1:00 + 7:00 at 14%, as B was over two minutes faster.
// a: { moves: moveLog, n: your moves in the puzzle, rating, total: ms from your first turn to the end,
//      first: ms before your first move, idle: ms the tab was hidden (left out of the times) }
function scoreAttempt(a, cfg = SCORING) {
  const acc = puzzleAccuracy(a.moves, a.n, cfg);
  const idle = Math.max(0, a.idle || 0);
  const total = Math.max(1, (a.total || 0) - idle);
  const first = Math.max(0, Math.min(total, (a.first ?? total) - idle)); // a pause most likely came before move one
  const typ = typicalMs(a.rating, a.n, cfg);
  const speed = acc / (1 + (total / typ) ** cfg.speedCurve);
  let bonus = 0;
  const ft = firstTries(a.moves, a.n);
  if (a.n > 1 && ft[0]) {
    const front = Math.min(1, Math.max(0, (first / total - cfg.frontFrom) / (cfg.frontFull - cfg.frontFrom)));
    const restTyp = (typ * (a.n - 1)) / a.n;
    const quick = Math.min(1, Math.max(0, 1 - (total - first) / restTyp));
    bonus = cfg.maxBonus * front * quick * acc;
  }
  return { acc, speed, bonus };
}
// ---- Puzzle scoring -- end ----------------------------------------------------------------------
// Time the page is hidden (switched tab, locked phone) so timing-based scores can leave it out.
const dotsOn = () => progress.settings.dots !== false;
const idleClock = { since: document.visibilityState === 'hidden' ? performance.now() : null, ms: 0 };
document.addEventListener('visibilitychange', () => {
  const now = performance.now();
  if (document.visibilityState === 'hidden') idleClock.since ??= now;
  else if (idleClock.since != null) { idleClock.ms += now - idleClock.since; idleClock.since = null; }
});
const idleSince = (mark) => Math.round(idleClock.ms - mark + (idleClock.since != null ? performance.now() - idleClock.since : 0));
function recordAttempt(theme, rating, ok, ms, id, detail = null) {
  const s = currentSession();
  s.attempts.push([theme, rating, ok ? 1 : 0, Math.round(ms), id, detail]);
  s.end = Date.now();
  saveProgress();
}
// set timing (index 5): { run, start, end, ms: wall-clock duration, puzzleMs: [per puzzle total ms] }
function recordSet(theme, flat, min, score, stars, xp, timing = null) {
  const s = currentSession();
  s.sets.push([theme, flat, min, score, stars, timing]);
  s.xp += xp;
  s.end = Date.now();
  saveProgress();
  refreshCalCard({ live: true }); // a finished set moves the calibration bars, with everyone's latest
  loadFeed(); // and brings in others' latest activity (yours follows once it's saved: feedAfterSave)
}
function addSessionXp(xp) {
  const s = currentSession();
  s.xp += xp;
}
function sessionSummary(s) {
  const a = s.attempts;
  const ok = a.filter((x) => x[2]).length;
  const themes = {};
  for (const [k, r, good, ms] of a) {
    const t = (themes[k] ??= { n: 0, ok: 0, ms: 0, rating: 0 });
    t.n++; t.ok += good; t.ms += ms; t.rating += r;
  }
  const moveTimes = a.flatMap((x) => (x[5]?.moves || []).map((m) => m[1]));
  const firstMoves = a.map((x) => x[5]?.first).filter((v) => v != null);
  return {
    moveN: moveTimes.length,
    avgMoveMs: moveTimes.length ? sum(moveTimes) / moveTimes.length : 0,
    avgFirstMs: firstMoves.length ? sum(firstMoves) / firstMoves.length : 0,
    n: a.length, ok, acc: a.length ? ok / a.length : 0,
    avgMs: a.length ? sum(a.map((x) => x[3])) / a.length : 0,
    avgRating: a.length ? shownAvg(a) : 0,
    duration: s.end - s.start,
    themes,
    setsPlayed: s.sets.length,
    setsCleared: s.sets.filter((x) => x[4] > 0).length,
    perfect: s.sets.filter((x) => x[4] === 3).length,
  };
}

// ---- Board look (ChessDojo board assets) --------------------------------------------
// Where board backgrounds, pieces and sounds live: ./assets locally, or the site's own
// /static/board when served from chessdojo.club (set by <meta name="asset-base"> in index.html).
const ASSETS = document.querySelector('meta[name="asset-base"]')?.content || 'assets';
const BOARDS = {
  standard: ['Standard', 'standard.png', '#7296ac', '#fff'],
  ocean: ['Ocean', 'ocean.png', '#5477ca', '#bbcfff'],
  cherry: ['Cherry Blossom', 'cherry-blossom.png', '#f37a7a', '#f1f1c9'],
  moon: ['Moon', 'moon.jpg', '#424242', '#e0e0e0'],
  summer: ['Summer', 'summer.png', '#59935d', '#f1f6b2'],
  walnut: ['Walnut', 'walnut.jpg', '#9f6853', '#e0c498'],
  wood: ['Wood', 'wood.jpg', '#88471d', '#d9a55a'],
};
const PIECES = {
  standard: ['Standard', 'standard', '.webp'],
  cburnett: ['Cburnett', 'cburnett', '.svg'],
  chessnut: ['Chessnut', 'chessnut', '.svg'],
  threed: ['3D', 'three-d-basic', '.png'],
};
progress.settings ??= { board: 'standard', pieces: 'standard', sound: true };
// Pause after each puzzle is on unless you've turned it off (or answered No when first asked).
const pauseOn = () => progress.settings.pauseAfter !== false;
function applyBoardLook(node) {
  const [, bg, light, dark] = BOARDS[progress.settings.board] ?? BOARDS.standard;
  const [, dir, ext] = PIECES[progress.settings.pieces] ?? PIECES.standard;
  node.style.setProperty('--board-background', `url('${ASSETS}/backgrounds/${bg}')`);
  node.style.setProperty('--light-square-coord-color', light);
  node.style.setProperty('--dark-square-coord-color', dark);
  const names = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
  for (const [c, color] of [['w', 'white'], ['b', 'black']]) {
    for (const [p, name] of Object.entries(names)) {
      node.style.setProperty(`--${color}-${name}`, `url('${ASSETS}/pieces/${dir}/${c}${p}${ext}')`);
    }
  }
}
// Sounds are short effects played through Web Audio, which mixes with music from other apps
// instead of pausing it (an <audio> element counts as media playback, so phones pause Spotify for
// it). Safari/iOS also gets audioSession 'ambient' for the same reason. Files are fetched whole,
// so the offline cache can serve them.
try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {}
let audioCtx = null;
const sounds = {};
const loadSound = (name) =>
  (sounds[name] ??= fetch(`${ASSETS}/sounds/${name}.mp3`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
    .catch(() => { delete sounds[name]; return null; }));
function playSound(name) {
  if (!progress.settings.sound) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { return; }
  loadSound(name).then(async (data) => {
    if (!data) return;
    const cache = (playSound.decoded ??= {});
    try {
      cache[name] ??= await audioCtx.decodeAudioData(data.slice(0));
      const src = audioCtx.createBufferSource();
      const gain = audioCtx.createGain();
      gain.gain.value = 0.6;
      src.buffer = cache[name];
      src.connect(gain).connect(audioCtx.destination);
      src.start();
    } catch {}
  });
}
const fmtDur = (ms) => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
};
const fmtSec = (ms) => `${(ms / 1000).toFixed(1)}s`;
const fmtClock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}`;

// ---- Data ---------------------------------------------------------------
// Three tracks share the same ladder mechanics: Tactics (by theme), Openings (by opening) and Endgames.
const TRACKS = {
  // Shown in this order everywhere. The Middlegames tab keeps the key 'tactics' (saved progress uses it).
  openings: { dir: 'data/openings', store: 'openings', prefix: '/o', label: 'Openings', nounPl: 'openings', kp: 'op:' },
  tactics: { dir: 'data', store: 'themes', prefix: '', label: 'Middlegames', nounPl: 'themes' },
  endgames: { dir: 'data/endgames', store: 'endgames', prefix: '/e', label: 'Endgames', nounPl: 'endgames', kp: 'eg:' },
};
// Session/puzzle keys carry the track as a prefix ('op:', 'eg:'); tactics keys have none.
// Ladders that moved to another tab: old key -> new key. Their puzzles, sets and stars move with them
// (see moveLadders); old votes and links still carry the old key.
const MOVED = { zugzwang: 'eg:zugzwang' }; // nearly all of it is endgame positions
function splitKey(k) {
  k = MOVED[k] ?? k;
  for (const [tr, t] of Object.entries(TRACKS)) if (t.kp && k.startsWith(t.kp)) return [tr, k.slice(t.kp.length)];
  return ['tactics', k];
}
let track = 'tactics';
const indexes = {};
let index = null;
const T = () => TRACKS[track];
// '#' is the Dashboard; Middlegames lives at '#/m'.
const hrefHome = (tr = track) => (TRACKS[tr].prefix ? `#${TRACKS[tr].prefix}` : '#/m');
const hrefTheme = (k, tr = track) => `#${TRACKS[tr].prefix}/theme/${k}`;
const hrefPlay = (k, f, tr = track) => `#${TRACKS[tr].prefix}/play/${k}/${f}`;
const store = (tr = track) => (progress[TRACKS[tr].store] ??= {});
const sessionKey = (k, tr = track) => (TRACKS[tr].kp || '') + k;
// Full theme lists per track. For Openings, indexes.openings is narrowed to your specialty
// (one White opening, one defence vs 1.e4, one vs 1.d4); catalogs.openings has every option.
const catalogs = {};
const catalog = (tr) => catalogs[tr] ?? indexes[tr];
function specialtyKeys() {
  const cat = catalogs.openings;
  const sp = progress.specialty || {};
  if (!cat) return [];
  return cat.slots.map((s) => sp[s.key]).filter((k) => cat.themes.some((t) => t.key === k));
}
const specialtyDone = () => catalogs.openings && specialtyKeys().length === catalogs.openings.slots.length;
function refreshSpecialty() {
  const cat = catalogs.openings;
  if (!cat) return;
  indexes.openings = { ...cat, themes: specialtyKeys().map((k) => cat.themes.find((t) => t.key === k)) };
  if (track === 'openings') index = indexes.openings; // a pick swapped on the Openings page is looked up in it
}
function setTrack(tr) {
  track = tr;
  if (tr === 'openings') refreshSpecialty();
  index = indexes[tr];
  STAGES = tr === 'tactics' ? TACTIC_STAGES : groupStages(tr);
}
const themeCache = new Map();
// Each release on chessdojo.club has its own folder and the old one goes away, so a page left open
// across an update can't find puzzle files it hasn't loaded yet. Then the site page is reloaded: it
// opens the new version on the same page (see mirrorPageToSite). Not in the middle of a puzzle, and
// not twice in a row, in case the reload still brings the old version.
const RELOADED_KEY = 'tacticsLadder.reloadedAt';
function reloadForUpdate() {
  if (!HOSTED || runState || review) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_KEY) ?? 0) < 60e3) return false;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    window.parent.location.reload();
    return true;
  } catch {
    return false;
  }
}
async function loadPuzzleFile(url) {
  try {
    let res = await fetch(url);
    if (res.status === 404) res = await fetch(url, { cache: 'reload' }); // the browser may have kept an old 404
    if (res.status === 404 && reloadForUpdate()) return await new Promise(() => {}); // the page is going away
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return await res.json();
  } catch (err) {
    throw Object.assign(err, { puzzlesNotLoaded: true });
  }
}
function showLoadError() {
  const page = el(`<div class="result"><div class="result-card">
    <h1>Couldn't load the puzzles</h1>
    <p>${navigator.onLine ? 'Something went wrong. Try again, or refresh the page.' : "You're offline, and these puzzles aren't downloaded on this device."}</p>
    <div class="controls center"><button type="button" class="btn primary">Try again</button> <a class="btn ghost" href="#">Dashboard</a></div></div></div>`);
  page.querySelector('button').onclick = () => route();
  $app.replaceChildren(page);
}
// Puzzles asked for from a button on a page (e.g. Custom): the page stays, with a message.
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason?.puzzlesNotLoaded) toast("Couldn't load the puzzles. Try again, or refresh the page.");
});
async function loadTheme(key, tr = track) {
  const ck = `${tr}:${key}`;
  if (!themeCache.has(ck)) {
    const data = await loadPuzzleFile(`${TRACKS[tr].dir}/${key}.json`);
    const sets = [];
    data.bands.forEach((band, bi) => {
      for (let i = 0; i < band.puzzles.length; i += SET_SIZE) {
        sets.push({
          band: bi,
          min: band.min,
          max: band.max,
          n: i / SET_SIZE,
          puzzles: band.puzzles.slice(i, i + SET_SIZE).map(([id, fen, moves, rating]) => ({
            id, fen, moves: moves.split(' '), rating,
          })),
        });
      }
    });
    themeCache.set(ck, { ...data, sets });
  }
  return themeCache.get(ck);
}

// ---- Helpers --------------------------------------------------------------
const $app = document.getElementById('app');
const el = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const starStr = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const today = () => new Date().toISOString().slice(0, 10);
// Ranks: [rating needed, icon key (icons.js), name, description, Tactics puzzles solved].
// Tactics, Openings and Endgames each have their own rank on this same ladder: a rank needs BOTH
// that tab's rating and a number of that tab's puzzles solved (first try). The counts are fixed,
// so you can reach any rank from wherever you start; Openings and Endgames are smaller tabs and
// need RANK_SCALE of the Tactics count (Wizard: Tactics 10,000, Endgames 6,000).
// The ratings line up with the cohort starting ratings (see Rating start): Ninja 1600 is where a
// 1600-1700 player starts. Everyone starts as a Grasshopper; a strong player climbs the lower
// ranks quickly because their puzzles count extra toward them (see creditWeight).
const RANKS = [
  [0, 'grasshopper', 'Grasshopper', 'Starting out', 0],
  [600, 'jester', 'Jester', 'Knows some tricks', 250],
  [800, 'apprentice', 'Apprentice', 'Learning the craft', 500],
  [1000, 'squire', 'Squire', 'Getting better', 1000],
  [1200, 'rogue', 'Rogue', 'Sneaky and quick', 1500],
  [1400, 'monk', 'Monk', 'Calm and focused', 2000],
  [1600, 'ninja', 'Ninja', 'Strikes from the shadows', 3000],
  [1800, 'mage', 'Mage', 'Sees hidden patterns', 4000],
  [2000, 'warrior', 'Warrior', 'Battle-tested', 5500],
  [2200, 'beast', 'Beast', 'Ready to pounce', 7500],
  [2400, 'wizard', 'Wizard', 'Tactical master', 10000],
];
const tabPuzzles = (tr) => sum((indexes[tr]?.themes || []).map((t) => t.puzzles));
const RANK_SCALE = { tactics: 1, openings: 0.6, endgames: 0.6 };

// ---- Rating start ---------------------------------------------------------------
// Every tab's puzzle rating starts at the bottom of your ChessDojo cohort, at least 400: 0-300
// and 300-400 start at 400 (the easiest puzzles), 1200-1300 at 1200, 2400+ at 2400. That's below
// the Lichess rating conversion for most cohorts, on purpose, so players build their fundamentals first.
// The optional placement test replaces it, up or down: the placement result minus 200, rounded to
// the nearest 100, at least 400.
// progress.seed = { cohort } is kept from the first time the cohort is known, so a later cohort
// change doesn't rewrite the rating history. Off chessdojo.club (no cohort) the start is 400.
const RATING_FLOOR = 400;
const RECENT_N = 100; // accuracy on the dashboard and leaderboard: your last 100 puzzles per tab
function cohortBottom(cohort) {
  const nums = String(cohort ?? '').match(/\d+/g)?.map(Number) ?? [];
  return nums.length ? nums[0] : null; // "1200-1300" -> 1200, "2400+" -> 2400
}
const cohortSeed = (cohort) => Math.max(RATING_FLOOR, cohortBottom(cohort) ?? RATING_FLOOR);
function keepSeedCohort() {
  if (!cloud.cohort || progress.seed?.cohort) return;
  progress.seed = { cohort: cloud.cohort };
  engineCache = { n: -1 };
  saveProgress();
}
const placementStart = (perf) => Math.max(RATING_FLOOR, Math.round((perf - 200) / 100) * 100);
function seedRating() {
  const fromCohort = cohortSeed(progress.seed?.cohort ?? cloud.cohort);
  const pl = progress.placement;
  // The latest placement test sets the start (up or down) for tabs you haven't played yet.
  return pl ? placementStart(pl.perf) : fromCohort;
}

// ---- Starting point ---------------------------------------------------------------
// Where in each tab's ladder you start. On chessdojo.club it's set for you the first time you open
// a tab, from your rating start (cohort or placement test): Tactics starts at the tier for it
// (under 1000 -> Basic, 1000-1500 -> Intermediate, 1500+ -> Advanced), and Openings and Endgames
// start every ladder at the band of your rating start. A "change" link lets you move it (every
// stage stays open). Off the site (no cohort) each tab asks: 400, 1000 or 1500.
// It only moves your place; the rating starts from Rating start.
// progress.start[tab] = { rating: the point, auto: true when it was set for you }.
const START_POINTS = [400, 1000, 1500];
const startOpen = {}; // tabs where "change starting point" is open
const knowsStart = () => !!(progress.seed?.cohort || cloud.cohort || progress.placement);
const tierStart = (r) => (r < 1000 ? 400 : r < 1500 ? 1000 : 1500);
function cohortStart(cohort) {
  if (!cohort && !knowsStart()) return null;
  return tierStart(seedRating());
}
// The place a tab starts at when it's set for you.
const autoStartPoint = (tr) => (tr === 'tactics' ? tierStart(seedRating()) : seedRating());
const needsStart = (tr) => !progress.start?.[tr] && trackRating(tr).games === 0 && !knowsStart();
// Sets the starting place for a tab you haven't played yet, from your rating start. With
// force, also re-places one that was set for you (after a placement test lowers the start).
function ensureStart(tr, force = false) {
  if (!knowsStart() || trackRating(tr).games > 0) return false;
  const cur = progress.start?.[tr];
  if (cur && !(force && cur.auto)) return false;
  const r = autoStartPoint(tr);
  if (cur?.rating === r) return false;
  placeStart(tr, r, true);
  saveProgress();
  return true;
}
const startName = (tr, r) => (tr === 'tactics' ? TACTIC_STAGES[Math.max(0, START_POINTS.indexOf(tierStart(r)))].name : r <= 400 ? 'The whole ladder' : `From ${shownEdge(tr, r)}`);
function startCard(tr) {
  const asked = needsStart(tr);
  if (!asked && (!startOpen[tr] || trackRating(tr).calibrated)) return '';
  const sug = knowsStart() ? autoStartPoint(tr) : null;
  const cur = progress.start?.[tr]?.rating;
  const points = tr === 'tactics' || !sug || START_POINTS.includes(sug) ? START_POINTS : [...START_POINTS, sug].sort((a, b) => a - b);
  const sub = (r) => tr === 'tactics' ? TACTIC_STAGES[START_POINTS.indexOf(r)].blurb : r === 400 ? 'Every stage' : `Skip the stages below ${shownEdge(tr, r)}`;
  return `<section class="start-card">
    <h2>${asked ? 'Where do you want to start?' : 'Change your starting point'}</h2>
    <p>${sug ? `Suggested for you: <b>${startName(tr, sug)}</b>. ` : ''}Every stage stays open, so you can always go back to the easier ones.</p>
    <div class="start-opts">${points.map((r) => `<button type="button" class="start-opt ${r === sug ? 'sug' : ''} ${r === cur ? 'cur' : ''}" data-start-pick="${tr}:${r}">
      <b>${startName(tr, r)}</b><small>${sub(r)}</small>${r === sug ? '<em>Suggested</em>' : r === cur ? '<em>Current</em>' : ''}</button>`).join('')}</div>
    ${asked ? '' : `<button type="button" class="btn small ghost" data-start-cancel="${tr}">Cancel</button>`}
  </section>`;
}
// Only before the tab is rated: after that your results decide.
const startLink = (tr) => (needsStart(tr) || startOpen[tr] || trackRating(tr).calibrated ? '' :
  `<button type="button" class="start-link" data-start-open="${tr}">Starting point: <b>${startName(tr, progress.start?.[tr]?.rating ?? 400)}</b> · change</button>`);
function applyStart(tr, rating) {
  placeStart(tr, rating, false);
  saveProgress();
  renderStats();
  route();
}
function placeStart(tr, rating, auto) {
  progress.start ??= {};
  // Only your place moves; the rating starts from your cohort (Rating start).
  progress.start[tr] = auto ? { rating, auto: true } : { rating };
  if (tr !== 'tactics') {
    for (const meta of catalog(tr)?.themes ?? []) {
      let flat = 0;
      for (const [min, n] of meta.bandSets) if (min < rating) flat += n;
      if (flat >= meta.sets) continue;
      const tp = (store(tr)[meta.key] ??= { frontier: 0, stars: {}, start: 0 });
      tp.at = flat;
      if (auto) delete tp.own;
      else tp.own = true; // you picked it: Continue solving starts here
    }
  }
  ringView[tr] = undefined;
  startOpen[tr] = false;
  engineCache = { n: -1 };
}
// When a tab's placement finishes, move its start up to your new rating so you skip puzzles far
// below you: Middlegames jumps to the tier for it, and each Openings/Endgames section moves its
// ladder to just under that section's rating. It only ever moves you up (your progress is kept),
// and the easier stages stay open.
const placedStarts = {}; // unit -> where its ladder now starts (shown on the placement-done screen)
function placeFromPlacement(tr) {
  const r = trackRating(tr).rating;
  if (r == null) return;
  const eng = ratingEngine();
  progress.start ??= {};
  let moved = '';
  if (tr === 'tactics') {
    const s = tierStart(placementStart(r));
    if (s > (progress.start.tactics?.rating ?? 400)) {
      progress.start.tactics = { rating: s, auto: true };
      moved = 'Your themes now start near your rating.';
    }
  } else {
    const s = placementStart(r);
    if (s > (progress.start[tr]?.rating ?? 400)) progress.start[tr] = { rating: s, auto: true };
    for (const meta of catalog(tr)?.themes ?? []) {
      const u = unitOf(tr, meta.key);
      const from = placementStart(eng.units[u]?.games.length ? eng.estOf(u) : r);
      let flat = 0;
      for (const [min, n] of meta.bandSets) if (min < from) flat += n;
      if (flat >= meta.sets) flat = Math.max(0, meta.sets - meta.bandSets.at(-1)[1]); // keep the top rung
      const tp = (store(tr)[meta.key] ??= { frontier: 0, stars: {}, start: 0 });
      if ((tp.floor ?? 0) < flat) tp.floor = flat;
      if ((tp.at ?? 0) < flat) { tp.at = flat; delete tp.own; placedStarts[u] = bandOfFlat(meta, flat).min; moved = `Your ${TRACKS[tr].label} sections now start near your rating.`; }
    }
  }
  (progress.placedFrom ??= {})[tr] = placementStart(r); // the rating step this placed you at
  ringView[tr] = undefined;
  engineCache = { n: -1 };
  saveProgress();
  return moved ? `${moved} Easier stages stay open.` : '';
}
// Moves ladders up to your rating once placement is done, and again each time your rating climbs
// to a new 100 (only ever up), so a rising rating doesn't leave you on sets far below you.
function catchUpPlacement(tr) {
  if (!catalog(tr) || !trackRating(tr).calibrated) return;
  const done = progress.placedFrom?.[tr];
  if (typeof done === 'number' && placementStart(trackRating(tr).rating ?? 0) <= done) return;
  placeFromPlacement(tr);
}
document.addEventListener('click', (e) => {
  const pick = e.target.closest('[data-start-pick]');
  const open = e.target.closest('[data-start-open]');
  const cancel = e.target.closest('[data-start-cancel]');
  if (pick) {
    const [tr, r] = pick.dataset.startPick.split(':');
    applyStart(tr, Number(r));
  } else if (open || cancel) {
    startOpen[(open || cancel).dataset[open ? 'startOpen' : 'startCancel']] = !!open;
    route();
  }
});
// ---- XP and ranks --------------------------------------------------------------------
// XP is what you earn by training; it never moves your rating. A first-try solve earns XP by how
// hard the puzzle is for you: its rating minus your rating in that unit at the time (XP_TABLE).
// 10 XP at your level, more for harder puzzles, much less for easy ones, so grinding easy puzzles
// is slow. A puzzle you've already solved earns a quarter; misses earn nothing. Clearing a set adds
// SET_CLEAR_XP and a first perfect set PERFECT_XP. XP is recomputed from your saved history (see
// ratingEngine), so it's the same on every device.
// Ranks run on XP only, one per tab. RANK_XP is the Middlegames XP for each rank; at your level a
// puzzle averages about 12 XP with set bonuses, so Jester is ~100 puzzles, Monk ~2,000 and Wizard
// ~10,000. Openings and Endgames need RANK_SCALE of it (they're smaller tabs).
const XP_TABLE = [[300, 16], [150, 13], [-150, 10], [-300, 6], [-500, 3], [-Infinity, 1]];
const xpForSolve = (puzzleRating, level, repeat) => {
  const base = XP_TABLE.find(([min]) => puzzleRating - level >= min)[1];
  return repeat ? Math.ceil(base / 4) : base;
};
// About 12 XP a puzzle: 100, 250, 500, 1,000, 2,000, 3,000, 4,000, 5,000, 7,500 and 10,000 puzzles.
const RANK_XP = [0, 1200, 3000, 6000, 12000, 24000, 36000, 48000, 60000, 90000, 120000];
// XP a rank needs in a tab. Openings and Endgames: 60, 150, 300, 600, 1,200, 1,800, 2,400, 3,000,
// 4,500 and 6,000 puzzles.
const rankXp = (i, tr = track) => Math.round(RANK_XP[i] * (RANK_SCALE[tr] ?? 1));
// Rating-only lookup (used for labelling rating levels, e.g. ladder milestones).
const rankFor = (rating) => [...RANKS].reverse().find(([r]) => rating >= r);
const tabXp = (tr = track) => ratingEngine().state[tr]?.xp ?? 0;
const totalXp = () => Math.round(sum(Object.keys(TRACKS).map((tr) => tabXp(tr))));
const userRank = (tr = track) => {
  const xp = tabXp(tr);
  return [...RANKS].reverse().find((rk) => xp >= rankXp(RANKS.indexOf(rk), tr));
};
// XP the puzzle on the board earns if you solve it first try now.
function xpPreview(p) {
  const tr = p.track ?? track;
  return xpForSolve(p.rating, ratingEngine().estOf(unitOf(tr, p.key)), isSolved(p.id));
}
// Rating, rank and XP per track, taken before a run so the result screen can show what changed.
const ratingSnap = () => Object.fromEntries(Object.keys(TRACKS).map((tr) => {
  const r = trackRating(tr);
  return [tr, { rating: r.rating, shown: r.shown, calibrated: r.calibrated, rank: userRank(tr), xp: tabXp(tr) }];
}));
// Rating changes, XP earned and rank-ups for every track the run touched.
function ratingChanges(before, skipXp) {
  let html = '';
  for (const tr of Object.keys(TRACKS)) {
    const b = before[tr];
    if (!b) continue;
    const xpHere = tr !== skipXp; // skipXp: that tab's XP and rank-up play in the animated XP bar
    const L = TRACKS[tr].label;
    const r = trackRating(tr);
    if (r.calibrated && !b.calibrated) html += `<div class="rating-change">${L} rating unlocked: <b>${r.shown}</b></div>`;
    else if (r.calibrated && r.rating !== b.rating && r.shown !== (b.shown ?? shownRating(tr, b.rating))) {
      const d = r.shown - (b.shown ?? shownRating(tr, b.rating));
      html += `<div class="rating-change">${L} rating <b>${r.shown}</b> <span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}</span></div>`;
    }
    const gained = Math.round(tabXp(tr) - b.xp);
    if (gained > 0 && xpHere) html += `<div class="rating-change">${L} XP <span class="up">+${gained.toLocaleString()}</span></div>`;
    const rk = userRank(tr);
    if (xpHere && RANKS.indexOf(rk) > RANKS.indexOf(b.rank)) {
      toast(`New ${L} rank: ${rk[2]}!`);
      html += `<div class="rankup inline-rank">${rankIcon(rk[1], 28)} New ${L} rank: <b>${rk[2]}</b> — ${rk[3].toLowerCase()}</div>`;
    }
  }
  return html;
}
// Animated XP bar on the result screens, for the tab that earned the most XP this run: your rank on
// the left, the next one (faded, a mystery) on the right. The bar fills from where you were and the
// +XP counts up; crossing a rank pauses, flashes, reveals the new rank and carries on.
function xpBar(before, after = {}) { // after: XP to show per tab (tests); default your XP now
  const xpOf = (tr) => after[tr] ?? tabXp(tr);
  let best = null;
  for (const tr of Object.keys(TRACKS)) {
    if (!before[tr]) continue;
    const g = xpOf(tr) - before[tr].xp;
    if (g > 0.5 && (!best || g > best.g)) best = { tr, g };
  }
  if (!best) return { tr: null, html: '', play() {} };
  const { tr } = best;
  const from = before[tr].xp, to = xpOf(tr);
  const L = TRACKS[tr].label;
  const idxAt = (xp) => RANKS.reduce((i, _, j) => (xp >= rankXp(j, tr) ? j : i), 0);
  const html = `<div class="xp-card" style="--cat:${CAT_LOOK[tr].color}">
    <div class="xp-head"><span>${L} XP</span><b class="xp-gain">+0</b></div>
    <div class="xp-row">
      <div class="xp-rank xp-cur"><span class="xp-ic"></span><small></small></div>
      <div class="xp-track"><div class="xp-fill"></div></div>
      <div class="xp-rank xp-next"><span class="xp-ic"></span><small></small></div>
    </div>
    <div class="xp-foot"></div>
    <div class="xp-rankup"></div>
  </div>`;
  function play(root) {
    const card = root.querySelector('.xp-card');
    if (!card) return;
    const q = (c) => card.querySelector(c);
    let shown = -1;
    const setRank = (i) => {
      shown = i;
      const rk = RANKS[i], nx = RANKS[i + 1];
      q('.xp-cur .xp-ic').innerHTML = rankIcon(rk[1], 40);
      q('.xp-cur small').textContent = rk[2];
      q('.xp-next').classList.toggle('xp-max', !nx);
      q('.xp-next .xp-ic').innerHTML = nx ? `${rankIcon(nx[1], 40)}<i>?</i>` : '';
      q('.xp-next small').textContent = nx ? '???' : 'Top rank';
    };
    const draw = (xp) => {
      const i = idxAt(xp);
      if (i !== shown) {
        const up = shown >= 0;
        setRank(i);
        if (up) {
          const rk = RANKS[i];
          card.classList.remove('xp-levelup');
          void card.offsetWidth;
          card.classList.add('xp-levelup');
          q('.xp-rankup').innerHTML = `<div class="rankup inline-rank">${rankIcon(rk[1], 28)} New ${L} rank: <b>${rk[2]}</b> — ${rk[3].toLowerCase()}</div>`;
          toast(`New ${L} rank: ${rk[2]}!`);
          confetti();
        }
      }
      const lo = rankXp(i, tr), hi = RANKS[i + 1] ? rankXp(i + 1, tr) : null;
      q('.xp-fill').style.width = `${hi ? Math.min(100, ((xp - lo) / (hi - lo)) * 100) : 100}%`;
      q('.xp-gain').textContent = `+${Math.round(xp - from).toLocaleString()}`;
      q('.xp-foot').textContent = hi ? `${Math.round(xp).toLocaleString()} / ${hi.toLocaleString()} XP · ${Math.ceil(hi - xp).toLocaleString()} to next rank` : `${Math.round(xp).toLocaleString()} XP`;
    };
    draw(from);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(to);
    // Steady speed like a game XP bar: about 1.2 s per bar's worth of XP, 0.8–3.5 s in all.
    const span = RANKS[idxAt(from) + 1] ? rankXp(idxAt(from) + 1, tr) - rankXp(idxAt(from), tr) : to - from;
    const dur = Math.max(800, Math.min(3500, ((to - from) / Math.max(1, span)) * 1200 + 600));
    let t0 = null, xpNow = from, pauseTill = 0, last = idxAt(from);
    const step = (ts) => {
      if (!card.isConnected) return;
      if (t0 == null) t0 = ts;
      if (ts < pauseTill) return requestAnimationFrame(step);
      const t = Math.min(1, (ts - t0) / dur);
      xpNow = from + (to - from) * (t < 0.85 ? t / 0.85 * 0.95 : 0.95 + (1 - Math.pow(1 - (t - 0.85) / 0.15, 2)) * 0.05);
      const i = idxAt(xpNow);
      if (i > last) { // fill the old bar to the end, then pause on the rank-up
        xpNow = rankXp(i, tr);
        last = i;
        pauseTill = ts + 900;
        t0 += 900;
      }
      draw(xpNow);
      if (t < 1) requestAnimationFrame(step);
      else draw(to);
    };
    setTimeout(() => requestAnimationFrame(step), 450);
  }
  return { tr, html, play };
}
// ---- Ratings ----------------------------------------------------------------------
// Your rating measures how well you solve, against the puzzles' Lichess ratings. It comes only from
// rating puzzles: your calibration puzzles, plus everything you played before ratings worked this
// way (progress.ratingV2 = when this version first ran), so players with a history don't start
// over. Only the first time you played a puzzle counts.
// Weekly updates: placement puzzles count right away (that's your starting rating). Every other
// puzzle you play for the first time counts too, but only from the next weekly update, when
// everyone's ratings are recalculated together (WEEKLY). In between, ratings stay frozen.
// Ratings are estimated per unit: Tactics has two (tactical themes and checkmates), Openings one
// per repertoire, Endgames one per section. A unit's rating is the one that best explains its first-try results (Elo curve,
// maximum likelihood), pulled toward your cohort's midpoint by a weak prior, with recent puzzles
// counting more (CAL.halfLife). A unit is calibrated at CAL.need[tab] rating puzzles. Each tab's
// rating is the average of its units: Tactics of its two, Openings of your three repertoires (one
// you switch away from keeps its rating), Endgames of the nine sections. Overall averages the tabs. All ratings are provisional for now.
const CAL = { need: { tactics: 25, openings: 20, endgames: 10 }, batch: 10, priorSd: 300, halfLife: 120 };
const ENDGAME_SECTIONS = ['pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame',
  'queenRookEndgame', 'passedPawns', 'endgameTactics', 'endgameMates'];
// ---- Dojo scale -- begin
// Ratings are worked out, saved and sent to the leaderboard on the puzzles' Lichess scale, and shown on
// the Dojo scale, where a typical 1200-1300 player is about 1250. Puzzle ratings are shown on it too: a
// 1250 puzzle is one that player solves about half the time. Only what's shown is converted: picking
// puzzles, starting places and XP all work on the Lichess scale underneath.
// Each tab's line, puzzle scale = [0] + [1] × Dojo rating, was fitted on every rated player's cohort
// (December 26, 2026: 130 players rated in at least one tab). Refit it as more players get rated.
const DOJO_SCALE = { openings: [1097, 0.627], tactics: [1143, 0.654], endgames: [773, 0.806] };
// The line has almost no players under 300 to go by and would run far below 0, so puzzle ratings from
// RATING_FLOOR up to there spread evenly over 100-300 instead.
const DOJO_LOW = { from: 300, min: 100 };
function dojoRating(tr, r) {
  const [at0, per] = DOJO_SCALE[tr];
  const dojo = (r - at0) / per;
  if (dojo >= DOJO_LOW.from) return dojo;
  const share = (r - RATING_FLOOR) / (at0 + per * DOJO_LOW.from - RATING_FLOOR);
  return DOJO_LOW.min + Math.max(0, share) * (DOJO_LOW.from - DOJO_LOW.min);
}
// ---- Dojo scale -- end
// A tab (or one of its parts) as shown: rounded, on the Dojo scale. null stays null.
const shownRating = (tr, r) => (r == null ? null : Math.round(dojoRating(tr, r)));
// A stage's edge or range ("780–860"), to the nearest 10.
const shownEdge = (tr, r) => Math.round(dojoRating(tr, r) / 10) * 10;
const shownRange = (tr, b) => `${shownEdge(tr, b.min)}–${shownEdge(tr, b.max)}`;
// The average rating of some saved attempts ([theme key, puzzle rating, ...]), as shown.
const shownAvg = (atts) => Math.round(sum(atts.map((a) => dojoRating(splitKey(a[0])[0], a[1]))) / atts.length);
const eloExpected = (r, puzzleRating) => 1 / (1 + 10 ** ((puzzleRating - r) / 400));
// "1200-1300" -> 1250, "2400+" -> 2450, at least RATING_FLOOR.
function cohortMid(cohort) {
  const n = String(cohort ?? '').match(/\d+/g)?.map(Number) ?? [];
  if (!n.length) return null;
  return Math.max(RATING_FLOOR, n.length > 1 ? (n[0] + n[1]) / 2 : n[0] + 50);
}
function ratingPrior() {
  return cohortMid(progress.seed?.cohort ?? cloud.cohort) ?? 1000;
}
// games: [[puzzle rating, solved 0/1, weight (default 1)], ...] oldest first.
function estimateRating(games, prior) {
  const k = Math.LN10 / 400;
  const s2 = CAL.priorSd ** 2;
  const n = games.length;
  const w = games.map((x, i) => 0.5 ** ((n - 1 - i) / CAL.halfLife) * (x[2] ?? 1));
  let t = prior;
  for (let it = 0; it < 50; it++) {
    let g = -(t - prior) / s2;
    let h = -1 / s2;
    for (let i = 0; i < n; i++) {
      const p = eloExpected(t, games[i][0]);
      g += w[i] * k * (games[i][1] - p);
      h -= w[i] * k * k * p * (1 - p);
    }
    const step = Math.max(-300, Math.min(300, g / h));
    t -= step;
    if (Math.abs(step) < 0.01) break;
  }
  return Math.max(RATING_FLOOR, Math.min(3200, t));
}
// Tactics splits into checkmate themes (every stage's mates list) and all other tactical themes.
let mateKeys = null;
const isMateKey = (k) => (mateKeys ??= new Set(TACTIC_STAGES.flatMap((st) => st.mates))).has(k);
// Endgame ladders that count toward another section's rating instead of having their own, so adding
// one doesn't send everyone back to placement.
const SHARED_UNIT = { zugzwang: 'endgameTactics' };
const unitOf = (tr, key) => (tr === 'endgames' ? `endgames:${SHARED_UNIT[key] ?? key}` : tr === 'tactics' ? (isMateKey(key) ? 'tactics:mates' : 'tactics:themes') : `${tr}:${key}`);
function unitName(u) {
  if (u === 'tactics:themes') return 'Tactical themes';
  if (u === 'tactics:mates') return 'Checkmates';
  const [tr, key] = u.split(':');
  return themeName(sessionKey(key, tr));
}
// The units a tab's rating averages. Openings: one per repertoire slot (null until picked).
function tabUnits(tr) {
  if (tr === 'tactics') return ['tactics:themes', 'tactics:mates'];
  if (tr === 'openings') return (catalogs.openings?.slots ?? []).map((s) => (progress.specialty?.[s.key] ? unitOf('openings', progress.specialty[s.key]) : null));
  return [...new Set((catalog('endgames')?.themes.map((t) => t.key) ?? ENDGAME_SECTIONS).map((k) => unitOf('endgames', k)))];
}
// ---- Weekly rating updates ----------------------------------------------------------------
// One fixed time for everyone: Fridays 13:00 UTC (8am New York in winter, 9am in summer), the first on WEEKLY.start. Before that, only
// placement puzzles count (as before). ?sandbox&weeks=N moves the sandbox clock N weeks ahead.
const WEEKLY = { start: Date.UTC(2026, 11, 11, 13), every: 7 * 864e5 };
// A puzzle you've played before still counts at the weekly update, at a quarter of a new one, and
// only once per puzzle per week (so replaying a puzzle you know can't pile up).
const REPEAT_WEIGHT = 0.25;
const clockNow = () => Date.now() + (SANDBOX != null ? (Number(new URLSearchParams(location.search).get('weeks')) || 0) * WEEKLY.every : 0);
// The latest update that has happened (null before the first), and the next one.
const lastUpdate = (now = clockNow()) => (now < WEEKLY.start ? null : WEEKLY.start + Math.floor((now - WEEKLY.start) / WEEKLY.every) * WEEKLY.every);
const nextUpdate = (now = clockNow()) => (lastUpdate(now) ?? WEEKLY.start - WEEKLY.every) + WEEKLY.every;
// The update before `upd` (null = the placement-only ratings from before weekly updates began).
const prevUpdate = (upd) => (upd == null || upd - WEEKLY.every < WEEKLY.start ? null : upd - WEEKLY.every);
// Inactivity decay: a component (unit) you haven't played for two full weeks starts drifting back
// toward its tab's rating at the third week's update, and keeps going each week until you play it
// again. Coming back doesn't undo it at once: it fades out over your next DECAY.fadePuzzles puzzles
// in that component. Only ratings above the tab's rating move (below-average ones aren't raised),
// and ones with fewer rating puzzles behind them move faster. A first guess (1% of the gap a week, up to 3% for
// thin ones); the exact numbers still need testing.
const DECAY = { graceWeeks: 2, rate: 0.01, maxRate: 0.03, solidGames: 30, fadePuzzles: 10 };
function decaySteps(lastPlayed, upd) {
  if (upd == null || lastPlayed == null) return 0;
  // Updates after your last play, up to and including upd (the first is the week you played in).
  const first = Math.max(WEEKLY.start, WEEKLY.start + Math.ceil((lastPlayed - WEEKLY.start) / WEEKLY.every) * WEEKLY.every);
  if (first > upd) return 0;
  const n = Math.floor((upd - first) / WEEKLY.every) + 1;
  return Math.max(0, n - 1 - DECAY.graceWeeks);
}
function decayed(est, base, games, steps) {
  if (!steps || est <= base) return est;
  const rate = DECAY.rate * Math.min(DECAY.maxRate / DECAY.rate, Math.max(1, DECAY.solidGames / Math.max(1, games)));
  return base + (est - base) * (1 - rate) ** steps;
}
// How much decay a unit carries at upd, given when you played it (times, oldest first, before upd):
// { steps, fade } = weeks of decay and how much of it is left (1 = all, while you're still away).
function unitDecay(times, upd) {
  if (upd == null || !times?.length) return { steps: 0, fade: 0 };
  const now = decaySteps(times.at(-1), upd);
  if (now) return { steps: now, fade: 1 };
  for (let i = times.length - 2; i >= 0; i--) {
    const steps = decaySteps(times[i], lastUpdate(times[i + 1]));
    if (steps) return { steps, fade: Math.max(0, 1 - (times.length - 1 - i) / DECAY.fadePuzzles) };
    if (times.length - 1 - i >= DECAY.fadePuzzles) break;
  }
  return { steps: 0, fade: 0 };
}
// Replays every puzzle in order. Returns per-track { xp, exact, calibrated, games, units },
// per attempt (in session order) [track, your rating then, same, 1], and estOf(unit).
// upd: the weekly update the ratings are as of (regular puzzles before it count). pending: first-time
// puzzles waiting for the next update.
let engineCache = { n: -1 };
function ratingEngine(upd = lastUpdate()) {
  const sessions = progress.sessions;
  let count = 0;
  for (const s of sessions) count += s.attempts.length + s.sets.length;
  const prior = ratingPrior();
  const spec = JSON.stringify([progress.ratingV2 ?? null, prior, progress.specialty || {}, !!catalogs.openings, !!catalog('endgames'), upd]);
  const live = upd === lastUpdate();
  if (live && engineCache.n === count && engineCache.spec === spec) return engineCache.value;
  let pending = 0;
  const played = {};
  const cut = progress.ratingV2 ?? Infinity;
  const seen = new Set();
  const repeatWeeks = new Set();
  const rows = [];
  const legacy = {};
  for (const [si, s] of sessions.entries()) {
    for (const a of s.attempts) {
      const d = a[5];
      const at = d?.at ?? s.start;
      const [tr, key] = splitKey(a[0]);
      const first = !a[4] || !seen.has(a[4]);
      if (a[4]) seen.add(a[4]);
      const old = at < cut;
      const unit = unitOf(tr, key);
      if (upd != null && at < upd) (played[unit] ??= []).push(at);
      const regular = first && !old && !d?.cal;
      // A repeat (after ratings switched to calibration): once per puzzle per weekly window.
      const weekKey = `${a[4]}@${Math.floor((at - WEEKLY.start) / WEEKLY.every)}`;
      const repeat = !first && !old && !d?.cal && !!a[4] && !repeatWeeks.has(weekKey);
      if (repeat) repeatWeeks.add(weekKey);
      const due = upd != null && at < upd;
      const counts = (first && (old || !!d?.cal || due)) || (repeat && due);
      const pend = (regular || repeat) && !counts;
      if (pend) pending++;
      rows.push({ a, tr, unit, counts, old, si, pend, wt: first ? 1 : REPEAT_WEIGHT });
      if (counts && old) (legacy[unit] ??= []).push([a[1], a[2] ? 1 : 0]);
    }
  }
  // Puzzles from before the switch earn XP against the rating that history gives.
  const legacyEst = Object.fromEntries(Object.entries(legacy).map(([u, g]) => [u, estimateRating(g, prior)]));
  const units = {};
  const estOf = (u) => {
    const us = units[u];
    if (!us) return prior;
    if (us.dirty) {
      us.est = estimateRating(us.games, prior);
      us.dirty = false;
    }
    return us.est;
  };
  const state = Object.fromEntries(Object.keys(TRACKS).map((tr) => [tr, { xp: 0 }]));
  const per = [];
  const solvedIds = new Set();
  for (const { a, tr, unit, counts, old, wt } of rows) {
    const level = old ? legacyEst[unit] ?? prior : estOf(unit);
    if (a[2] && state[tr]) state[tr].xp += xpForSolve(a[1], level, !!a[4] && solvedIds.has(a[4]));
    if (a[2] && a[4]) solvedIds.add(a[4]);
    if (counts) {
      const us = (units[unit] ??= { games: [], est: prior, dirty: false });
      us.games.push(wt === 1 ? [a[1], a[2] ? 1 : 0] : [a[1], a[2] ? 1 : 0, wt]);
      us.dirty = true;
    }
    per.push([tr, level, level, 1]);
  }
  const cleared = new Set();
  const perfect = new Set();
  for (const s of sessions) {
    for (const [k, flat, , , stars] of s.sets) {
      const [tr] = splitKey(k);
      if (!state[tr]) continue;
      const id = `${k}#${flat}`;
      if (stars > 0 && !cleared.has(id)) { cleared.add(id); state[tr].xp += SET_CLEAR_XP; }
      if (stars === 3 && !perfect.has(id)) { perfect.add(id); state[tr].xp += PERFECT_XP; }
    }
  }
  for (const tr of Object.keys(TRACKS)) {
    const list = tabUnits(tr);
    const need = CAL.need[tr];
    const have = (u) => (u && units[u]?.games.length) || 0;
    const raw = list.map((u) => (u ? estOf(u) : prior));
    const base = raw.length ? sum(raw) / raw.length : prior;
    const info = list.map((u, i) => {
      const { steps, fade } = u && have(u) >= need ? unitDecay(played[u]?.sort((a, b) => a - b), upd) : { steps: 0, fade: 0 };
      const est = steps && fade ? raw[i] + (decayed(raw[i], base, have(u), steps) - raw[i]) * fade : raw[i];
      return { unit: u, n: Math.min(need, have(u)), est, ...(est !== raw[i] ? { raw: raw[i], decay: est - raw[i], idleWeeks: steps + DECAY.graceWeeks } : {}) };
    });
    const calibrated = list.length > 0 && list.every((u) => u && have(u) >= need);
    const exact = info.length ? sum(info.map((x) => x.est)) / info.length : prior;
    Object.assign(state[tr], { units: info, need, calibrated, exact, games: sum(list.map(have)) });
  }
  const value = { state, per, units, estOf, rows, prior, pending, upd };
  if (live) engineCache = { n: count, spec, value };
  return value;
}
function trackRating(tr = track, eng = ratingEngine()) {
  const st = eng.state[tr];
  // rating, exact: puzzle scale (for picking puzzles and the leaderboard save). shown: Dojo scale.
  return { rating: Math.round(st.exact), exact: st.exact, shown: shownRating(tr, st.exact), games: st.games, calibrated: st.calibrated, provisional: true };
}
// Since the last weekly update, per tab: puzzles that will count at the next one, and your
// performance on them (the rating that best explains just those results, starting from your
// current rating, so a handful of puzzles only nudges it).
function sinceUpdate(tr) {
  const eng = ratingEngine();
  const games = eng.rows.filter((r) => r.pend && r.tr === tr).map((r) => [r.a[1], r.a[2] ? 1 : 0, r.wt]);
  return { n: games.length, perf: games.length ? shownRating(tr, estimateRating(games, trackRating(tr, eng).exact)) : null };
}
// Your performance on one set, as a result tile with how far it is from your rating: what just these
// puzzles point to, worked out like the dashboard's Performance (from your current rating, so one set
// only moves it so far). Mixed sets average their tabs by puzzles. Under PERF_MIN puzzles: no tile.
function perfTile(puzzles, results) {
  if (puzzles.length < PERF_MIN) return '';
  const by = {};
  puzzles.forEach((p, i) => (by[p.track ?? track] ??= []).push([p.rating, results[i] ? 1 : 0]));
  const avg = (fn) => Math.round(sum(Object.entries(by).map(([tr, g]) => fn(tr, g) * g.length)) / puzzles.length);
  const perf = avg((tr, g) => dojoRating(tr, estimateRating(g, trackRating(tr).exact)));
  const placed = Object.keys(by).every((tr) => trackRating(tr).calibrated);
  const d = placed ? perf - avg((tr) => trackRating(tr).shown) : 0;
  return `<div class="rt-perf" title="The rating these ${puzzles.length} puzzles point to."><b>${perf}${d ? `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</span>` : ''}</b><small>performance</small></div>`;
}
// Your level right now, for picking puzzles only: the rating plus the puzzles waiting for the weekly
// update, so a good (or bad) week changes what you get straight away. One theme's level, or without a
// key the whole tab's. The rating you see still moves once a week.
let liveMemo = { eng: null, by: {} };
function liveLevel(tr, key = null) {
  const eng = ratingEngine();
  if (liveMemo.eng !== eng) liveMemo = { eng, by: {} };
  const one = (u) => (liveMemo.by[u] ??= (() => {
    const games = [...(eng.units[u]?.games ?? []), ...eng.rows.filter((x) => x.pend && x.unit === u).map((x) => [x.a[1], x.a[2] ? 1 : 0, x.wt])];
    return games.length ? estimateRating(games, eng.prior) : null;
  })());
  const tab = trackRating(tr, eng).rating ?? 0;
  if (key) return one(unitOf(tr, key)) ?? tab;
  const all = tabUnits(tr).map((u) => u && one(u)).filter((x) => x != null);
  return all.length ? sum(all) / all.length : tab;
}
// During placement: a provisional rating from that tab's placement puzzles so far (all of them
// pooled, so a few in each section already say something), once there are PROV_MIN. Shown as
// "~1450?"; never sent to the leaderboard. null once placed (the real rating shows) or too early.
const PROV_MIN = 10;
function provisionalRating(tr, eng = ratingEngine()) {
  if (eng.state[tr].calibrated) return null;
  const games = tabUnits(tr).flatMap((u) => (u && eng.units[u]?.games) || []);
  return games.length >= PROV_MIN ? shownRating(tr, estimateRating(games, eng.prior)) : null;
}
const provText = (r) => `~${r}?`;
const PROV_TIP = 'Provisional: from your placement puzzles so far. It settles as you finish placement.';
const ratingText = (tr = track) => (trackRating(tr).calibrated ? `${trackRating(tr).shown}` : provisionalRating(tr) != null ? provText(provisionalRating(tr)) : '–');
// The overall rating for display: the real one, or "~1450?" while every tab has at least a provisional one.
function overallText() {
  const ov = overallRating();
  if (ov != null) return `${ov}`;
  const rs = Object.keys(TRACKS).map((tr) => (trackRating(tr).calibrated ? dojoRating(tr, trackRating(tr).exact) : provisionalRating(tr)));
  return rs.every((r) => r != null) ? provText(Math.round(sum(rs) / rs.length)) : '–';
}
// The overall rating: the average of the three tab ratings, once all three are calibrated.
const overallRating = () => (Object.keys(TRACKS).every((tr) => trackRating(tr).calibrated)
  ? Math.round(sum(Object.keys(TRACKS).map((tr) => dojoRating(tr, trackRating(tr).exact))) / Object.keys(TRACKS).length) : null);
// How the overall rating moved at the last weekly update: { at: that update, overall: points }.
// null before the first update, or if you weren't rated in all three tabs by the one before.
let changeMemo = { eng: null, value: null };
function lastRatingChange() {
  const eng = ratingEngine();
  if (changeMemo.eng === eng) return changeMemo.value;
  const at = lastUpdate();
  const overall = (e) => {
    const rs = Object.keys(TRACKS).map((tr) => trackRating(tr, e));
    return rs.every((x) => x.calibrated) ? Math.round(sum(Object.keys(TRACKS).map((tr, i) => dojoRating(tr, rs[i].exact))) / rs.length) : null;
  };
  const now = at == null ? null : overall(eng);
  const before = now == null ? null : overall(ratingEngine(prevUpdate(at)));
  const value = before == null ? null : { at, overall: now - before };
  changeMemo = { eng, value };
  return value;
}
// How close you are to the next rank.
function rankProgress(tr = track) {
  const xp = tabXp(tr);
  const rank = userRank(tr);
  const i = RANKS.indexOf(rank);
  const next = RANKS[i + 1] ?? null;
  if (!next) return { rank, next, xp, need: 0, frac: 1, toGo: 0 };
  const lo = rankXp(i, tr);
  const need = rankXp(i + 1, tr);
  return { rank, next, xp, need, frac: Math.min(1, Math.max(0, (xp - lo) / (need - lo))), toGo: Math.max(0, Math.ceil(need - xp)) };
}
const reqBar = (label, have, need, frac, done) => `<div class="req ${done ? 'met' : ''}">
  <div class="req-top"><span>${label}</span><span>${done ? '✓ ' : ''}<b>${have.toLocaleString()}</b> / ${need.toLocaleString()}</span></div>
  <div class="rr-bar"><div style="width:${frac > 0 ? Math.max(1.5, frac * 100) : 0}%"></div></div></div>`;
function ratingHelp(trk) {
  const L = TRACKS[trk].label;
  const avg = trk === 'tactics' ? ' It is the average of your tactical themes and checkmates ratings.' : trk === 'openings' ? ' It is the average of your three repertoire ratings.' : trk === 'endgames' ? ' It is the average of your nine endgame section ratings.' : '';
  return `Your ${L} rating starts from your placement puzzles. After that, puzzles you play count at the weekly update (Fridays): new ones in full, repeats at ${Math.round(REPEAT_WEIGHT * 100)}%.${avg} It's on the Dojo scale, so it lines up with cohorts. Provisional while the community data is still small.`;
}
function rankRoad(trk = track) {
  const tr = trackRating(trk);
  const L = TRACKS[trk].label;
  const rp = rankProgress(trk);
  const ri = RANKS.indexOf(rp.rank);
  return `<div class="rank-road">
    ${tr.calibrated ? unitSummary(trk) : ''}
    <div class="rr-main"><div class="rr-left">
    <div class="rr-head">
      <span class="rank-icon" title="${rp.rank[2]}: ${rp.rank[3]}">${rankIcon(rp.rank[1], 40)}</span>
      <div class="rr-title"><small>Your ${L} rank</small><b>${rp.rank[2]}</b></div>
      ${tr.calibrated ? '' : `<div class="rr-rating" title="${provisionalRating(trk) != null ? PROV_TIP : ratingHelp(trk)}">
        <small>${L} rating${provisionalRating(trk) != null ? ' · in placement' : ''}</small><b>${provisionalRating(trk) != null ? provText(provisionalRating(trk)) : 'In placement'}</b></div>`}
      <div class="rr-next">${rp.next
        ? `<span title="${rp.toGo.toLocaleString()} XP to go"><small>Next rank</small><b class="inline-rank">${rankIcon(rp.next[1], 22)} ${rp.next[2]}</b></span>`
        : '<b>Top rank reached</b>'}</div>
    </div>
    ${rp.next ? `<div class="reqs">
      <div class="pp-wrap" tabindex="0">${reqBar(`<b class="xp-togo">${rp.toGo.toLocaleString()} XP</b> to ${rp.next[2]} <span class="pp-i" aria-hidden="true">ⓘ</span>`, Math.round(rp.xp), rp.need, rp.frac, false)}${xpHelp(L)}</div>
    </div>` : ''}
    </div>${trk === track ? nextUpBox() : ''}</div>
    <details class="rr-all" data-tr="${trk}" ${lsGet(`${ALL_RANKS_KEY}.${trk}`) === '1' ? 'open' : ''}><summary>All ranks</summary>
      <div class="rr-steps">${RANKS.map((rk, i) => rankStep(rk, i, ri, trk)).join('')}</div></details>
  </div>`;
}
// What XP is, for the hover card on the rank bar.
function xpHelp(L) {
  const row = (label, xp) => `<li><span>${label}</span><b>${xp} XP</b></li>`;
  return `<div class="pp-pop" role="tooltip">
    <b>XP</b>
    <p>Every ${L.toLowerCase()} puzzle you solve on the first try earns XP toward your ${L} rank, by how hard it is for you:</p>
    <ul>
      ${row('Much harder than your level', 16)}${row('Harder', 13)}${row('Around your level', 10)}
      ${row('Easier', 6)}${row('Much easier', 3)}${row('Far below your level', 1)}
    </ul>
    <p>A puzzle you've already solved earns a quarter. Clearing a set adds ${SET_CLEAR_XP}, a perfect set ${PERFECT_XP}. XP never changes your rating.</p>
  </div>`;
}
// One rank on the rank bar. Hover (or focus) lights it up and shows the XP it needs.
function rankStep(rk, i, ri, trk) {
  const [, ic, nm, desc] = rk;
  const need = rankXp(i, trk);
  const have = Math.min(need, tabXp(trk));
  const ok = have >= need;
  const state = i < ri ? 'done' : i === ri ? 'cur' : i === ri + 1 ? 'next' : '';
  const left = Math.ceil((need - have) / 10);
  const pop = `<div class="rr-pop" role="tooltip">
      <div class="rp-head">${rankIcon(ic, 28)}<div><b>${nm}</b><small>${desc}</small></div>${state === 'done' || state === 'cur' ? '<em>✓ Reached</em>' : ''}</div>
      ${need ? `<div class="rp-line ${ok ? 'ok' : ''}">
        <div class="rp-top"><span>XP</span><span>${ok ? '✓ ' : ''}<b>${Math.round(have).toLocaleString()}</b> / ${need.toLocaleString()}</span></div>
        <div class="rp-bar"><i style="width:${Math.min(100, (have / need) * 100)}%"></i></div></div>
      ${ok ? '' : `<p class="rp-left">About ${left.toLocaleString()} more puzzle${left === 1 ? '' : 's'} at your level (10 XP each)</p>`}`
        : '<p class="rp-left">Where everyone starts.</p>'}
    </div>`;
  return `<div class="rr-step ${state}" tabindex="0" aria-label="${nm}">
      <span>${rankIcon(ic, 26)}</span><small>${nm}</small>${pop}</div>`;
}
// One decimal under 10% so a single cleared set never shows as 0%.
const pct = (a, b) => {
  if (!a || !b) return 0;
  const v = (a / b) * 100;
  return v < 10 ? Math.max(0.1, Math.round(v * 10) / 10) : Math.round(v);
};
const sum = (a) => a.reduce((x, y) => x + y, 0);
// Learning path: themes in the order they should be learned.
const TACTIC_STAGES = [
  {
    name: 'Basic Tactics', icon: '🌱',
    blurb: 'The core tactics every player needs.',
    tactics: ['hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'attackingF2F7'],
    mates: ['mateIn1', 'backRankMate', 'smotheredMate'],
  },
  {
    name: 'Intermediate Tactics', icon: '⚔️',
    blurb: 'Combining ideas — remove defenders, lure pieces, attack the king.',
    tactics: ['trappedPiece', 'promotion', 'doubleCheck', 'capturingDefender', 'deflection', 'attraction', 'sacrifice', 'exposedKing', 'kingsideAttack', 'advancedPawn', 'enPassant'],
    mates: ['mateIn2', 'anastasiaMate', 'arabianMate', 'hookMate', 'operaMate', 'cornerMate', 'killBoxMate', 'triangleMate'],
  },
  {
    name: 'Advanced Tactics', icon: '🧠',
    blurb: 'Subtle and deep — quiet moves, in-between moves, line clearance and long mates.',
    tactics: ['clearance', 'interference', 'intermezzo', 'xRayAttack', 'quietMove', 'defensiveMove', 'queensideAttack', 'underPromotion', 'castling'],
    mates: ['mateIn3', 'mateIn4', 'bodenMate', 'doubleBishopMate', 'dovetailMate', 'vukovicMate', 'pillsburysMate', 'balestraMate', 'blindSwineMate', 'epauletteMate', 'morphysMate', 'swallowstailMate'],
  },
];
const tacticTier = (key) => {
  const i = TACTIC_STAGES.findIndex((st) => st.tactics.includes(key) || st.mates.includes(key));
  return i < 0 ? TACTIC_STAGES.length - 1 : i;
};
let STAGES = TACTIC_STAGES;
const GROUP_ICONS = { material: '♜', skills: '♚' };
function groupStages(tr) {
  if (tr === 'openings') {
    return [{
      name: 'Your Specialty', icon: '🎯',
      blurb: 'Tactics from real games in the openings you play.',
      groups: [['Your openings', index.themes.map((t) => t.key)]],
    }];
  }
  return (index.groups || []).map((g) => ({
    name: g.name, icon: GROUP_ICONS[g.key] || '♟', blurb: `${g.sub.replace(/\.$/, '')}.`,
    groups: [[TRACKS[tr].label, index.themes.filter((t) => t.group === g.key).map((t) => t.key)]],
  }));
}
const shortName = (t) => t.name;
const stageGroups = (st) => st.groups ?? [['Tactics', st.tactics], ['Checkmate patterns', st.mates]];

// ---- Rings ------------------------------------------------------------------------
// Each stage is a ring; each theme is a segment that fills as you clear its sets.
const STAGE_COLORS = ['#30d158', '#0a84ff', '#bf5af2', '#ff9f0a'];
function stageKeys(si) {
  const st = STAGES[si];
  const keys = stageGroups(st).flatMap(([, ks]) => ks);
  if (si === STAGES.length - 1) {
    const placed = new Set(STAGES.flatMap((x) => stageGroups(x).flatMap(([, ks]) => ks)));
    keys.push(...index.themes.filter((t) => !placed.has(t.key)).map((t) => t.key));
  }
  return keys.filter((k) => index.themes.some((t) => t.key === k));
}
const themeMeta = (k) => index.themes.find((t) => t.key === k);
// Stages EASY_GAP or more below your rating (both as shown) are hidden: you don't have to do them, and
// they don't count in how far along you are, unless you cleared them. Your rating in that section, once
// the tab is rated. A theme's top stage always stays.
const EASY_GAP = 400;
const easyLevel = (tr, key) => {
  const rt = trackRating(tr);
  if (!rt.calibrated) return -Infinity;
  const eng = ratingEngine(), u = unitOf(tr, key);
  return dojoRating(tr, eng.units[u]?.games.length ? eng.estOf(u) : rt.exact) - EASY_GAP;
};
// How many of a ladder's sets are hidden: always the first ones.
function easySets(meta, tr = track) {
  const level = easyLevel(tr, meta.key);
  let n = 0;
  for (const b of setBands(meta.bandSets, catalog(tr).bandSize).slice(0, -1)) {
    if (dojoRating(tr, b.max) > level) break;
    n += b.n;
  }
  return n;
}
// The sets a ladder has for you: all of them, less the hidden ones you haven't cleared.
function needSets(meta, tr = track) {
  const stars = store(tr)[meta.key]?.stars ?? {};
  let n = meta.sets;
  for (let f = easySets(meta, tr) - 1; f >= 0; f--) if (!(stars[f] > 0)) n--;
  return n;
}
// Leaves out themes whose hardest puzzles are that far below you, unless that's all there is.
function notEasy(keys, tr = track) {
  const left = keys.filter((k) => dojoRating(tr, setBands(themeMeta(k).bandSets, index.bandSize).at(-1).max) > easyLevel(tr, k));
  return left.length ? left : keys;
}
const themeCleared = (k) => topDone(store()[k], themeMeta(k).sets);
function clearedCount(key) {
  const tp = store()[key];
  return tp ? Object.values(tp.stars).filter((x) => x > 0).length : 0;
}
function stageProgress(si) {
  const keys = stageKeys(si);
  const sets = sum(keys.map((k) => needSets(themeMeta(k))));
  const cleared = sum(keys.map(clearedCount));
  const done = keys.filter((k) => clearedCount(k) >= needSets(themeMeta(k))).length;
  return { keys, sets, cleared, frac: sets ? cleared / sets : 0, themesDone: done };
}
const stageOf = (key) => STAGES.findIndex((_, si) => stageKeys(si).includes(key));
const activeStage = () => {
  // Tactics: the ring for the tier you chose to start in, unless it's done.
  const from = track === 'tactics' ? Math.max(0, START_POINTS.indexOf(progress.start?.tactics?.rating ?? 400)) : 0;
  let i = STAGES.findIndex((_, si) => si >= from && stageProgress(si).frac < 1);
  if (i < 0) i = STAGES.findIndex((_, si) => stageProgress(si).frac < 1);
  return i < 0 ? STAGES.length - 1 : i;
};
// Ring percentages are tiny early on, so show more precision when small.
const ringPct = (f) => {
  const v = f * 100;
  return v === 0 ? '0' : v < 1 ? v.toFixed(2) : v < 10 ? v.toFixed(1) : Math.round(v).toString();
};
const polar = (c, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
};
function arcD(c, r, a0, a1) {
  const [x0, y0] = polar(c, r, a0);
  const [x1, y1] = polar(c, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
const visFrac = (f) => (f > 0 ? Math.max(f, 0.035) : 0); // keep a sliver visible once started
/**
 * stages: stage indexes, innermost first. before: {themeKey: fraction} to start from
 * (for the fill-up animation); highlight: theme key to mark.
 */
function ringsSvg({ stages, size = 300, stroke = 20, gap = 8, highlight = null, before = null, links = true, dim = [], labels = false, pad = 3, mode = 'progress' }) {
  const sg = mode === 'strengths' ? strengths() : null;
  const c = size / 2;
  const rOuter = c - stroke / 2 - pad;
  let out = `<svg class="rings" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Progress rings">`;
  stages.forEach((si, k) => {
    const r = rOuter - (stages.length - 1 - k) * (stroke + gap);
    const keys = stageKeys(si);
    const color = STAGE_COLORS[si];
    const span = 360 / keys.length;
    const gapDeg = Math.min(span * 0.3, (stroke * 0.35 * 180) / (Math.PI * r));
    out += `<g class="ring ring-${si + 1} ${dim.includes(si) ? 'dim' : ''}">`;
    keys.forEach((key, j) => {
      const t = themeMeta(key);
      const a0 = j * span + gapDeg / 2;
      const a1 = (j + 1) * span - gapDeg / 2;
      const len = (r * (a1 - a0) * Math.PI) / 180;
      const cl = clearedCount(key), need = needSets(t);
      const st = sg?.[key];
      // Strengths: a scored slice is filled in its score's colour; no score yet = empty track.
      const frac = sg ? (st?.score != null ? 1 : 0) : cl / need;
      const col = sg ? (st?.score != null ? strengthColor(st.score) : '#3a3a3c') : color;
      const start = before && key in before ? before[key] : frac;
      const d = arcD(c, r, a0, a1);
      const seg = `<path class="track" d="${d}" stroke="${col}" stroke-width="${stroke}"/>
        <path class="fill ${frac >= 1 ? 'full' : ''}" d="${d}" stroke="${col}" stroke-width="${stroke}"
          data-len="${len.toFixed(2)}" data-frac="${visFrac(frac)}" stroke-dasharray="${(len * visFrac(start)).toFixed(2)} ${(len + 2).toFixed(2)}"/>
        ${key === highlight ? `<path class="hl" d="${d}" stroke-width="${stroke + 6}"/>` : ''}
        <title>${esc(t.name)} — ${sg ? (st?.score != null ? `${st.label} (${st.score}) · ${Math.round(st.acc * 100)}% first try · ${fmtSec(st.med)} median` : `not enough puzzles yet (${st?.n ?? 0}/${STRENGTH.min})`) : `${cl}/${need} sets (${ringPct(frac)}%)`}</title>`;
      let label = '';
      if (labels) {
        const mid = (a0 + a1) / 2;
        const [lx, ly] = polar(c, r + stroke / 2 + 10, mid);
        const anchor = mid < 4 || mid > 356 || (mid > 176 && mid < 184) ? 'middle' : mid < 180 ? 'start' : 'end';
        const base = mid > 100 && mid < 260 ? 'hanging' : mid < 80 || mid > 280 ? 'auto' : 'middle';
        const sn = shortName(t);
        const nm = sn.length > 17 ? `${sn.slice(0, 16)}…` : sn;
        label = `<text class="seg-label ${sg ? '' : frac >= 1 ? 'done' : cl ? 'started' : ''}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="${base}">${esc(nm)}</text>`;
      }
      const attrs = `data-key="${key}" data-name="${esc(shortName(t))}" data-cl="${cl}" data-sets="${need}"`;
      // Clicking a slice starts that theme's next set (its ladder once complete).
      const go = hrefTheme(key); // a slice opens that theme's ladder
      out += links ? `<a href="${go}" class="seg-link" ${attrs}>${seg}${label}</a>` : `<g ${attrs}>${seg}${label}</g>`;
    });
    out += '</g>';
  });
  return out + '</svg>';
}
// Animate fills from their starting value to their real value.
function animateRings(root) {
  requestAnimationFrame(() => setTimeout(() => {
    root.querySelectorAll('path.fill').forEach((p) => {
      const len = Number(p.dataset.len);
      p.setAttribute('stroke-dasharray', `${(len * Number(p.dataset.frac)).toFixed(2)} ${(len + 2).toFixed(2)}`);
    });
  }, 250));
}

// Stages are index.bandSize wide unless a theme's bandSets gives their top ([min, sets, max]).
function bandOfFlat(theme, flat) {
  let acc = 0;
  for (const [min, n, max] of theme.bandSets) {
    if (flat < acc + n) return { min, max: max ?? min + index.bandSize, n: flat - acc, count: n };
    acc += n;
  }
  const [min, n, max] = theme.bandSets.at(-1);
  return { min, max: max ?? min + index.bandSize, n: n - 1, count: n, done: true };
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 2600);
}

function confetti() {
  const colors = ['#f7941f', '#30d158', '#0a84ff', '#bf5af2', '#f5f5f7'];
  const box = el('<div class="confetti"></div>');
  for (let i = 0; i < 80; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.5}s`;
    p.style.animationDuration = `${1.6 + Math.random() * 1.4}s`;
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3600);
}

// Today's puzzles (every attempt, any tab or mode) and time spent, for the header.
function todayTotals() {
  const key = ymd(new Date());
  let n = 0, ok = 0, ms = 0;
  for (const s of progress.sessions) {
    if (s.end && ymd(new Date(s.end)) < key) continue; // whole session before today
    for (const a of s.attempts) {
      if (ymd(new Date(a[5]?.at ?? s.start)) !== key) continue;
      n++; ok += a[2] ? 1 : 0; ms += a[5]?.total ?? a[3];
    }
  }
  return { n, ok, ms };
}
const fmtShortDur = (ms) => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
};
function todayChip() {
  const t = todayTotals();
  return `<a class="stat today-stat" href="#/stats" title="Today: ${t.n} puzzles${t.n ? ` (${Math.round((t.ok / t.n) * 100)}% first try)` : ''}, ${fmtDur(t.ms)} spent solving. Click for daily, weekly, monthly and yearly totals.">
    <span class="rs-txt"><small>Today</small><b>${t.n} <i>puzzles</i> · ${fmtShortDur(t.ms)}</b></span></a>`;
}
// The Today box beside every page: puzzles, time, accuracy, new solves, sets and rating moves.
function renderToday() {
  const box = document.getElementById('todayBox');
  if (!box) return;
  const key = ymd(new Date());
  const { attempts, sets } = statsModel();
  const today = attempts.filter((a) => ymd(new Date(a.t)) === key);
  const setsToday = sets.filter((x) => ymd(new Date(x.t)) === key);
  const n = today.length;
  const ok = today.filter((a) => a.ok).length;
  const ms = sum(today.map((a) => a.ms));
  const fresh = today.filter((a) => a.firstSolve).length;
  const cleared = setsToday.filter((x) => x.stars > 0).length;
  const acc = n ? ok / n : 0;
  const { snaps } = sessionHistory();
  const day0 = new Date(new Date().toDateString()).getTime();
  const byTab = Object.keys(TRACKS).map((tr) => {
    const a = today.filter((x) => x.tr === tr);
    if (!a.length) return '';
    // Rating change today: now vs the end of your last session before today (once rated).
    const list = snaps[tr];
    const before = list.filter((x) => x.t < day0).at(-1);
    const d = list.length && before ? list.at(-1).r - before.r : null;
    return `<li><span>${TRACKS[tr].label}</span><b>${a.length}</b>${d == null ? '<em></em>' : `<em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${d}</em>`}</li>`;
  }).join('');
  refreshCalCard();
  box.innerHTML = `<div class="tp-card">
    <div class="tp-head"><b>Today</b><span>${new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span></div>
    <div class="tp-big"><b>${n}</b><span>puzzle${n === 1 ? '' : 's'}<br><em>${fmtDur(ms)}</em></span></div>
    <div class="tp-acc"><div class="tp-acc-top"><span>First try</span><b>${n ? `${Math.round(acc * 100)}%` : '–'}</b></div>
      <div class="rr-bar small"><div style="width:${acc * 100}%"></div></div></div>
    <div class="tp-grid">
      <div><b>${fresh}</b><small>new solves</small></div>
      <div><b>${cleared}<i>/${setsToday.length}</i></b><small>sets cleared</small></div>
    </div>
    ${byTab ? `<ul class="tp-tabs">${byTab}</ul>` : '<p class="tp-empty">Nothing yet today. Solve a set to get going!</p>'}
    ${isFreePlan() ? `<div class="tp-free"><span>Free plan</span><b>${Math.ceil(freeMsLeft() / 60e3)} of 30 min left</b><div class="rr-bar small"><div style="width:${(freeMsLeft() / FREE_DAILY_MS) * 100}%"></div></div></div>` : ''}
    <a class="tp-link" href="#/stats">All stats ${ICON.chevron}</a>
  </div>${totalsCard(attempts)}`;
}
// Rating calibration beside every page: the Dojo-wide and your cohort's progress toward accurate
// ratings (ACCURACY_TIERS: rated players per cohort). Everyone else comes from their latest saves (refetched every 2 minutes and
// after each set you finish); your own puzzles are live, so each one you play moves both bars.
const calPeople = { list: null, loading: false, last: null, fetchedAt: 0 };
const CAL_POLL_MS = 2 * 60e3;
// Pinned at the top of the right column (#calBox). live: fetch everyone's latest numbers first
// (each player's save lands a few seconds after their puzzles).
const DOJO_VIEWS = ['players', 'puzzles'];
document.addEventListener('click', (e) => {
  if (!e.target.closest?.('.cal-card .cp-switch')) return;
  calPeople.dojoView = ((calPeople.dojoView ?? 0) + 1) % DOJO_VIEWS.length;
  refreshCalCard();
});
function refreshCalCard({ live = false } = {}) {
  if (live) return void loadCalPeople(true);
  const box = document.getElementById('calBox');
  if (box) box.innerHTML = calibrationProgressCard();
  else calibrationProgressCard(); // still fills the phone strip
}
function loadCalPeople(live) {
  if (calPeople.loading) return;
  // On chessdojo.club, wait until the site has signed you in (cloudLoad asks again then): asked
  // earlier, the request fails and only your own row would come back.
  if (HOSTED && !cloud.ready) return;
  calPeople.loading = true;
  calPeople.triedAt = Date.now();
  COHORT_SOURCES[COHORT_SOURCE].load({ live })
    .then((ps) => {
      // Only your own row (the request failed): not the Dojo. Keep what we had and try again later.
      if (ps.partial) return;
      const fresh = calPeople.list != null;
      calPeople.list = ps; calPeople.fetchedAt = Date.now();
      if (fresh && live) rerenderCommunityViews();
    })
    .catch(() => {})
    .finally(() => { calPeople.loading = false; refreshCalCard(); });
}
// The dashboard and Leaderboard redraw with the new numbers (from the shared fetch, no extra request),
// keeping your scroll position. Never while a board is on screen.
function rerenderCommunityViews() {
  const h = location.hash.replace(/^#\/?/, '');
  if (document.querySelector('.board-frame') || !(h === '' || h === 'leaderboard' || h === 'leaderboard/dojo')) return;
  if (document.activeElement?.matches?.('input, select, textarea')) return;
  const y = scrollY;
  route();
  requestAnimationFrame(() => scrollTo(0, y));
  setTimeout(() => scrollTo(0, y), 300);
}
// Others' sets show up every couple of minutes, but not while you're mid-set on the board.
setInterval(() => {
  if (document.hidden || document.querySelector('.board-frame')) return;
  if (Date.now() - calPeople.fetchedAt >= CAL_POLL_MS) loadCalPeople(true);
}, 30e3);
function calibrationProgressCard() {
  if (!calPeople.list) {
    if (Date.now() - (calPeople.triedAt ?? 0) > 30e3) loadCalPeople(true); // no retry storm on failure
    return '';
  }
  const me = { ...calPeople.list.find((p) => p.me), ...myProfile() };
  const players = calPeople.list.map((p) => (p.me ? me : p));
  const inCohort = (c) => players.filter((p) => p.cohort === c);
  const cl = me.cohort ? cohortLevel(players, me.cohort) : null;
  const cal0 = Object.keys(TRACKS).map((tr) => calibrationStatus(tr));
  const dl = dojoLevel(players, sum(cal0.map((c) => c.total)) || 200);
  const n = me.attempts || 0;
  // Bars pulse when your last puzzle moved them.
  if (calPeople.last != null && n > calPeople.last) calPeople.bumpAt = Date.now();
  calPeople.last = n;
  const bump = Date.now() - (calPeople.bumpAt ?? 0) < 600;
  const pct = (v, g) => (g ? Math.min(100, (v / g) * 100) : 0);
  const fmtPct = (v, g) => { const x = pct(v, g); return x >= 10 || x === 0 ? `${Math.round(x)}%` : `${x.toFixed(1)}%`; };
  // You're rated (and count toward your cohort) once placement is done in all three tabs.
  const cal = Object.keys(TRACKS).map((tr) => calibrationStatus(tr));
  const left = Math.max(0, sum(cal.map((c) => c.total)) - sum(cal.map((c) => c.have)));
  const rated = isCalibrated(me);
  const intro = rated ? `<b>✓ You're rated</b> and count toward your cohort's rating.`
    : left ? `Solve <b>${left} more puzzle${left === 1 ? '' : 's'}</b> to get rated and help your cohort.`
    : 'Finish placement to get rated and help your cohort.';
  const cGoal = cl ? (cl.next ?? cl.level).per : 0;
  // Compact rows: the detail line ("N players to go · next level") shows on hover.
  const tip = (h) => esc(h.replace(/<[^>]+>/g, ''));
  const cohortRow = cl ? `<div class="cp-row" title="${tip(cl.next ? `${cl.next.per - cl.rated} players to go · next level: ${cl.next.name}` : `Top level reached: ${cl.level.name}`)}">
      <div class="cp-top"><span>Cohort · ${esc(cl.group)}</span><b>${cl.next ? `${cl.rated} / ${cl.next.per}` : cl.rated}</b></div>
      <div class="cp-bar ${bump ? 'bump' : ''}"><div style="width:${pct(cl.rated, cGoal)}%"></div></div></div>`
    : `<div class="cp-row" title="Your cohort isn't set yet, so it can't be shown.">
      <div class="cp-top"><span>Cohort</span><b>–</b></div>
      <div class="cp-bar"><div style="width:0"></div></div></div>`;
  // Dojo-wide progress two ways; clicking switches players <-> puzzles.
  const dv = DOJO_VIEWS[calPeople.dojoView ?? 0];
  const [dHave, dGoal, dText] = dv === 'puzzles'
    ? [dl.puzzlesGoal - dl.puzzlesLeft, dl.puzzlesGoal, dl.puzzlesLeft ? `About <b>${dl.puzzlesLeft.toLocaleString()}</b> puzzles to go · next level: <b>${dl.tier.name}</b>` : `Top level reached: <b>${dl.tier.name}</b>`]
    : [Math.min(dl.players, dl.playersGoal), dl.playersGoal, dl.done ? `Top level reached: <b>${dl.tier.name}</b>` : `<b>${(dl.playersGoal - dl.players).toLocaleString()}</b> players to go · next level: <b>${dl.tier.name}</b>`];
  const nextView = DOJO_VIEWS[((calPeople.dojoView ?? 0) + 1) % DOJO_VIEWS.length];
  const dojoRow = `<button type="button" class="cp-row cp-switch" title="${tip(dText)}. Click to show ${nextView}." aria-label="Dojo-wide calibration by ${dv}. Click to show ${nextView}.">
      <div class="cp-top"><span>Dojo-wide · ${dv} <span class="cp-next" aria-hidden="true">›</span></span><b>${dHave.toLocaleString()} / ${dGoal.toLocaleString()}</b></div>
      <div class="cp-bar ${bump ? 'bump' : ''}"><div style="width:${pct(dHave, dGoal)}%"></div></div></button>`;
  // Phones: the right column is hidden, so a slim strip under the header shows the same two bars.
  const strip = document.getElementById('calStrip');
  if (strip) {
    const mini = (label, have, goal) => `<span class="cs-item"><span class="cs-label">${label}</span><span class="cp-bar ${bump ? 'bump' : ''}"><span style="width:${pct(have, goal)}%"></span></span><b>${fmtPct(have, goal)}</b></span>`;
    strip.innerHTML = `<span class="cs-title">Calibration</span>${cl ? mini('Cohort', cl.rated, cGoal) : ''}${mini('Dojo', dl.players, dl.playersGoal)}`;
    strip.title = `Rating calibration${cl ? `: your cohort ${cl.level?.name ?? 'Unrated'}` : ''}, Dojo-wide ${dl.players} / ${dl.playersGoal} rated players for ${dl.tier.name}. ${rated ? "You're rated." : left ? `Solve ${left} more puzzles to get rated.` : ''}`;
    strip.hidden = false;
  }
  // The Dojo's rank and the next one, with the totals it takes (everyone's sets and puzzles).
  const totals = dojoGoalHtml({ sets: sum(players.map((p) => p.setsCleared || 0)), solved: sum(players.map((p) => p.solved || 0)) }, { bump });
  return `<div class="tp-card cal-card">
    <div class="tp-head"><b>Rating calibration</b><a class="tp-link cp-comm" href="#/leaderboard">Community ${ICON.chevron}</a>${infoIcon('calibration-and-the-leaderboard', 'Ratings get more accurate as more players in each cohort get rated. Every puzzle you solve helps.')}</div>
    <p class="cp-intro">${intro}</p>
    ${cohortRow}
    ${dojoRow}
    <a class="cp-totals" href="#/leaderboard/dojo" title="Dojo Milestones">${totals}</a>
  </div>`;
}
// Puzzles solved (and time spent) today, this week, month, year and in all, under Today.
function totalsCard(attempts) {
  const now = new Date();
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const week0 = new Date(day0);
  week0.setDate(day0.getDate() - ((day0.getDay() + 6) % 7)); // weeks start on Monday
  const periods = [
    ['Today', day0.getTime()],
    ['This week', week0.getTime()],
    ['This month', new Date(now.getFullYear(), now.getMonth(), 1).getTime()],
    ['This year', new Date(now.getFullYear(), 0, 1).getTime()],
    ['Lifetime', 0],
  ];
  const rows = periods.map(([label, from]) => {
    const a = attempts.filter((x) => x.t >= from);
    const solved = a.filter((x) => x.ok).length;
    return `<li><span>${label}</span><b>${solved.toLocaleString()}</b><em>${fmtDur(sum(a.map((x) => x.ms)))}</em></li>`;
  }).join('');
  return `<div class="tp-totals"><div class="tt-head"><b>Puzzles solved</b><span>time</span></div><ul>${rows}</ul></div>`;
}
function renderStats() {
  renderToday();
  const rb = document.getElementById('reviewBadge');
  if (rb) {
    const n = dueIds().length; // the badge counts what's due now, not the whole queue
    rb.hidden = !n;
    rb.textContent = n > 999 ? '999+' : n;
    rb.title = `${n} due for review`;
  }
  const statsHtml = `
    <div class="stat overall-stat" title="Overall rating: the average of your Openings, Middlegames and Endgames ratings">Overall <b>${overallText()}</b></div>
    ${Object.entries(TRACKS).filter(([tr]) => indexes[tr]).map(([tr, t]) => `<a class="stat rank-stat ${tr === activeNav ? 'cur' : ''}" data-tr="${tr}" style="--cat:${CAT_LOOK[tr].color}" href="${hrefHome(tr)}" title="${t.label}: ${userRank(tr)[2]} · rating ${ratingText(tr)}${trackRating(tr).calibrated ? ' (provisional)' : provisionalRating(tr) != null ? ' (provisional, in placement)' : ' (in placement)'} · ${solvedCount(tr).toLocaleString()} solved">${rankIcon(userRank(tr)[1], 22)}<span class="rs-txt"><small>${t.label}</small><b>${ratingText(tr)}</b></span></a>`).join('')}
    ${todayChip()}
    ${offlineChip()}
    <div class="stat streak-stat" title="Day streak">${ICON.flame}<b>${progress.streak || 0}</b></div>
    <div class="stat solved-stat" title="Puzzles solved">${ICON.check}<b>${solvedCount().toLocaleString()}</b></div>`;
  // Same stats in the top bar (narrow screens) and at the top of the right column (wide screens).
  document.getElementById('stats').innerHTML = statsHtml;
  const side = document.getElementById('sideStats');
  // Own SVG ids for the side copy: the top-bar copy is display:none on wide screens, and icons that
  // point at gradients inside a hidden element render blank.
  if (side) side.innerHTML = infoIcon('ratings', 'Overall is the average of your Openings, Middlegames and Endgames ratings. Ranks come from XP.') + statsHtml.replace(/(["#(])(bg|clip)-/g, '$1s$2-');
}

// ---- News feed (left column) -------------------------------------------------------
// Set clears and rank-ups from everyone on chessdojo.club (or only people you follow), newest
// first. Checked every 30 s; while you're solving it pauses (new items wait until you're done).
// It can be minimized anytime; that's remembered per browser.
// Dojo-wide milestone tiers (same as the backend's tacticsForgerDojoTiers): [name, puzzles solved, sets cleared].
const DOJO_TIERS = [['Pebble', 20000, 2000], ['Wood', 50000, 5000], ['Stone', 100000, 10000], ['Copper', 200000, 20000], ['Bronze', 350000, 35000],
  ['Iron', 500000, 50000], ['Silver', 750000, 75000], ['Gold', 1000000, 100000], ['Platinum', 1500000, 150000], ['Diamond', 2500000, 250000],
  ['Emerald', 3500000, 350000], ['Ruby', 5000000, 500000], ['Sapphire', 7500000, 750000], ['Crystal', 10000000, 1000000], ['Legend', 15000000, 1500000]];
const DOJO_TIER_COLOR = { Pebble: '#c2b49a', Wood: '#9a6b3f', Stone: '#7f8a8c', Copper: '#e07a3f', Bronze: '#b8863b', Iron: '#6f7d8c',
  Silver: '#dfe6ee', Gold: '#f5c542', Platinum: '#a8e6cf', Diamond: '#4fc3f7',
  Emerald: '#2ecc71', Ruby: '#e8336d', Sapphire: '#3d6fe0', Crystal: '#d6f4ff', Legend: '#c77dff' };
const DOJO_TIER_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h10l-2.5 6h-5z"/><circle cx="12" cy="15" r="5.5"/><path d="M12 12.3l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z" fill="currentColor" stroke="none"/></svg>';
const FEED_MIN_KEY = 'tacticsLadder.feedMin';
const FEED_TAB_KEY = 'tacticsLadder.feedTab';
const FEED_POLL_MS = 5 * 60e3; // also on page load, and whenever you finish a set or another run
const feed = { items: null, shown: null, following: null, loading: false, fetchedAt: 0, drawn: '', room: 0, seen: new Set(), noPicture: new Set() };
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const feedSolving = () => !!document.querySelector('.board-frame');
function feedAgo(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
}
// The time on a card. Redraws update just this text, from data-at.
const feedTime = (iso) => `<time data-at="${esc(iso)}">${feedAgo(iso)}</time>`;
// Two lines per card: who + what on the first, where (and the time) on the second. A long name
// is cut short with "…" so neither line wraps.
function feedText(it) {
  // On chessdojo.club the name opens the player's Dojo profile in a new tab (so you keep your place).
  const name = esc(it.displayName || it.username);
  const who = HOSTED && it.username && it.username !== 'dojo'
    ? `<a class="fd-who" href="/profile/${encodeURIComponent(it.username)}" target="_blank" rel="noopener">${name}</a>`
    : `<b class="fd-who">${name}</b>`;
  const tab = TRACKS[it.track]?.label ?? '';
  if (it.type === 'rank') {
    const rk = RANKS.find((r) => r[2] === it.rank);
    return [rk ? rankIcon(rk[1], 22) : '', `${who}<span class="fd-act">just earned the</span>`, `<b>${tab ? `${tab} ` : ''}${esc(it.rank)}</b> rank!`];
  }
  // Every set card shows its accuracy; if it's missing, the stars give the score (3★ = 10/10, 2★ = 9, 1★ = 8).
  const acc = it.accuracy ?? [0, PASS_SCORE, 9, 10][it.stars] / SET_SIZE;
  return [feedAvatar(it), `${who}<span class="fd-act">completed a set</span>`, `${tab ? `in <b>${tab}</b>` : ''} <span class="fd-acc">${Math.round(acc * 100)}%</span>`];
}
// A Dojo-wide milestone: its own showy card in the tier's colour.
const feedId = (it) => `${it.createdAt}|${it.username}|${it.type}`;
// What a milestone took: both totals for a rank ('both'), or one total on older cards.
function milestoneWhat(it) {
  const t = DOJO_TIERS.find((x) => x[0] === it.tier);
  if (it.stat === 'both' && t) return `${t[1].toLocaleString()} puzzles and ${t[2].toLocaleString()} sets`;
  return `${Number(it.value).toLocaleString()} ${it.stat === 'solved' ? 'puzzles solved' : 'sets cleared'}`;
}
function milestoneCard(it, fresh) {
  const color = DOJO_TIER_COLOR[it.tier] ?? '#f2c14e';
  const k = DOJO_TIERS.findIndex((t) => t[0] === it.tier);
  const tier = DOJO_TIERS[k];
  const next = k >= 0 ? DOJO_TIERS[k + 1] : undefined; // undefined at the top (or an unknown tier)
  const both = it.stat === 'both' && tier;
  return `<li class="fd-milestone ${fresh ? 'fd-new' : ''}" style="--tier:${color}" data-fid="${esc(feedId(it))}" role="button" tabindex="0" title="See the Dojo's stats">
    <div class="ms-top"><span class="ms-eyebrow">Dojo milestone</span>${feedTime(it.createdAt)}</div>
    <div class="ms-body">
      <span class="ms-medal">${DOJO_TIER_ICON}</span>
      <div class="ms-head">The Dojo ${Date.now() - Date.parse(it.createdAt) < 864e5 ? 'just ' : ''}reached <span>${esc(it.tier)}</span> rank!!</div>
    </div>
    ${next ? (() => {
      // Progress from this rank to the next, using the Dojo's totals now (from the live leaderboard).
      // The bar shows puzzles; a rank also needs its sets (in the hover text).
      const total = (stat, fallback) => (calPeople.list ? sum(calPeople.list.map((p) => p[stat] || 0)) : fallback);
      const part = (stat, col) => {
        const from = both ? tier[col] : it.value;
        const now = total(stat, from);
        return { now, frac: Math.max(0, Math.min(1, (now - from) / (next[col] - from))), goal: next[col] };
      };
      const parts = both ? [part('solved', 1), part('setsCleared', 2)] : [part(it.stat, it.stat === 'solved' ? 1 : 2)];
      const frac = parts[0].frac;
      const tip = both
        ? `${parts[0].now.toLocaleString()} / ${parts[0].goal.toLocaleString()} puzzles · ${parts[1].now.toLocaleString()} / ${parts[1].goal.toLocaleString()} sets`
        : `${Math.max(0, parts[0].now).toLocaleString()} / ${parts[0].goal.toLocaleString()} ${it.stat === 'solved' ? 'puzzles solved' : 'sets cleared'}`;
      const label = (col) => (col === 'from' ? (both ? tier[1] : Number(it.value)) : parts[0].goal).toLocaleString();
      return `<div class="ms-next" style="--next:${DOJO_TIER_COLOR[next[0]]}" title="${tip}">
        <small class="ms-from"><b>${label('from')}</b></small>
        <div class="ms-bar"><div style="width:${(frac * 100).toFixed(1)}%"></div></div>
        <small class="ms-to"><b>${label('to')}</b></small></div>
        <div class="ms-cap" style="--next:${DOJO_TIER_COLOR[next[0]]}"><b>${esc(it.tier)}</b><span>${next[0]}</span></div>`;
    })() : `<div class="ms-count">${milestoneWhat(it)} · Top rank!</div>`}
  </li>`;
}
// The player's Dojo profile picture, or their initials when they have none.
function feedAvatar(it) {
  const name = (it.displayName || it.username || '?').trim();
  const initials = (name.replace(/\(.*?\)/g, '').match(/\p{L}+/gu) ?? [name]).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const img = cloud.pictures && it.username && !feed.noPicture.has(it.username) ? `<img src="${esc(cloud.pictures)}/profile/${encodeURIComponent(it.username)}?c=1" data-user="${esc(it.username)}" alt="" loading="lazy" crossorigin="anonymous">` : '';
  return `<span class="fd-av">${esc(initials)}${img}</span>`;
}
// ---- Dojo-wide stats (milestone card popup and the Leaderboard's Dojo tab) -------------------
// Everyone's latest saves (calPeople, your own row live): totals, accuracy, top cohorts and solvers.
function dojoStats() {
  if (!calPeople.list) return null;
  const me = { ...calPeople.list.find((p) => p.me), ...myProfile(), username: cloud.username };
  const players = calPeople.list.map((p) => (p.me ? me : { ...p, username: p.id }));
  const solved = sum(players.map((p) => p.solved || 0));
  const sets = sum(players.map((p) => p.setsCleared || 0));
  const tries = sum(players.map((p) => (p.accuracy != null ? p.attempts || 0 : 0)));
  const accuracy = tries ? sum(players.map((p) => (p.accuracy != null ? p.accuracy * (p.attempts || 0) : 0))) / tries : null;
  const byCohort = new Map();
  for (const p of players) {
    if (!p.cohort || !p.solved) continue;
    const c = byCohort.get(p.cohort) ?? { cohort: p.cohort, solved: 0, players: 0 };
    c.solved += p.solved; c.players++;
    byCohort.set(p.cohort, c);
  }
  const cohorts = [...byCohort.values()].sort((a, b) => b.solved - a.solved);
  const solvers = players.filter((p) => p.solved > 0).sort((a, b) => b.solved - a.solved);
  return { players, solved, sets, accuracy, cohorts, solvers, active: solvers.length };
}
// The Dojo's rank: the highest tier whose puzzles and sets are both reached.
function dojoRank(st) {
  let i = -1;
  DOJO_TIERS.forEach((t, k) => { if (st.solved >= t[1] && st.sets >= t[2]) i = k; });
  return i;
}
const dojoTierIcon = (name, size = 16) => `<span class="dj-medal" style="--tier:${DOJO_TIER_COLOR[name] ?? (name ? '#f2c14e' : 'var(--faint)')};--s:${size}px">${DOJO_TIER_ICON}</span>`;
// The Dojo's rank now, the next rank, and a bar for each thing the next rank needs. Gold
// bars, so it doesn't read as rating calibration (orange).
function dojoGoalHtml(st, { size = 15, bump = false } = {}) {
  const at = dojoRank(st);
  const next = DOJO_TIERS[at + 1];
  const tier = (t, label) => `<span class="dg-tier" style="--tier:${t ? DOJO_TIER_COLOR[t[0]] : 'var(--faint)'}">${dojoTierIcon(t?.[0], size)}<span><small>${label}</small><b>${t ? t[0] : 'Unranked'}</b></span></span>`;
  const bar = (label, v, goal) => `<span class="dg-row"><span class="cp-top"><span>${label}</span><b>${v >= goal ? '<i>✓</i> ' : ''}${v.toLocaleString()}${next ? ` / ${goal.toLocaleString()}` : ''}</b></span>
      <span class="cp-bar ${bump ? 'bump' : ''}"><span style="width:${Math.min(100, (v / goal) * 100).toFixed(1)}%"></span></span></span>`;
  const [, solvedGoal, setsGoal] = next ?? DOJO_TIERS[at];
  return `<span class="dg-head">${tier(DOJO_TIERS[at], 'Dojo rank')}${next ? `<span class="dg-arrow" aria-hidden="true">→</span>${tier(next, 'Next rank')}` : ''}</span>
    ${bar('Sets cleared', st.sets, setsGoal)}${bar('Puzzles solved', st.solved, solvedGoal)}`;
}
function dojoStatsHtml(st, { top = 5 } = {}) {
  const pct = st.accuracy == null ? '–' : `${Math.round(st.accuracy * 100)}%`;
  const share = (v) => (st.solved ? `${Math.round((v / st.solved) * 100)}%` : '');
  const who = (p) => {
    const name = esc(p.name || p.username || '?');
    const link = HOSTED && p.username ? `<a href="/profile/${encodeURIComponent(p.username)}" target="_blank" rel="noopener">${name}</a>` : name;
    return `${feedAvatar({ username: p.username, displayName: p.name })}<span class="dj-name">${link}${p.me ? ' <small>(you)</small>' : ''}</span>`;
  };
  return `<div class="dj-tiles">
      <div><b>${st.solved.toLocaleString()}</b><small>puzzles solved</small></div>
      <div><b>${st.sets.toLocaleString()}</b><small>sets cleared</small></div>
      <div><b>${pct}</b><small>Dojo-wide accuracy</small></div>
      <div><b>${st.active.toLocaleString()}</b><small>Dojoers solving</small></div>
    </div>
    <div class="dj-lists">
      <section><h3>Top cohorts</h3><ol>${st.cohorts.slice(0, top).map((c) => `<li><span class="dj-name">${esc(c.cohort)} <small>· ${c.players} ${c.players === 1 ? 'player' : 'players'}</small></span><b>${c.solved.toLocaleString()}</b><small class="dj-share">${share(c.solved)}</small></li>`).join('') || '<li class="dj-none">No cohorts yet</li>'}</ol></section>
      <section><h3>Top solvers</h3><ol>${st.solvers.slice(0, top).map((p) => `<li class="${p.me ? 'me' : ''}">${who(p)}<b>${p.solved.toLocaleString()}</b><small class="dj-share">${share(p.solved)}</small></li>`).join('') || '<li class="dj-none">No one yet</li>'}</ol></section>
    </div>`;
}
// Clicking a Dojo milestone in the newsfeed: the Dojo's numbers in a popup.
function showDojoPopup(it) {
  document.querySelector('.dj-pop')?.remove();
  const st = dojoStats();
  const color = DOJO_TIER_COLOR[it.tier] ?? '#f2c14e';
  const pop = el(`<div class="dj-pop" role="dialog" aria-modal="true" aria-label="Dojo stats"><div class="dj-card" style="--tier:${color}">
    <button type="button" class="dj-x" aria-label="Close">✕</button>
    <div class="dj-head">${dojoTierIcon(it.tier, 30)}<div><span class="ms-eyebrow">Dojo milestone · ${feedAgo(it.createdAt)}</span>
      <h2>The Dojo reached <span>${esc(it.tier)}</span> rank</h2>
      <small>${milestoneWhat(it)}</small></div></div>
    ${st ? dojoStatsHtml(st) : '<div class="empty-card">Loading the Dojo’s numbers…</div>'}
    <a class="dj-more" href="#/leaderboard/dojo">All Dojo Milestones ${ICON.chevron}</a>
  </div></div>`);
  const close = () => { pop.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  pop.onclick = (e) => { if (e.target === pop || e.target.closest('.dj-x, .dj-more')) close(); };
  document.addEventListener('keydown', onKey);
  document.body.append(pop);
  if (!st) loadCalPeople(true);
}
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.fd-milestone')) { e.preventDefault(); e.target.click(); } });
document.addEventListener('click', (e) => {
  const li = e.target.closest?.('.fd-milestone');
  if (!li || e.target.closest('a')) return;
  const it = (feed.shown ?? []).find((x) => feedId(x) === li.dataset.fid);
  if (it) showDojoPopup(it);
});
// Leaderboard → Dojo: the same numbers, plus every Dojo rank, reached or still ahead.
let dojoMilestones = null;
function showDojo() {
  const page = el(`<div class="practice-page dojo-page">
    <div class="sessions-head"><h1>Leaderboard</h1>${leaderboardTabs('dojo')}</div>
    <div id="djBody"><div class="empty-card">Loading the Dojo’s numbers…</div></div></div>`);
  $app.replaceChildren(page);
  const fill = () => {
    const st = dojoStats();
    if (!st || !page.isConnected) return;
    const at = dojoRank(st);
    const when = new Map([...(feed.items ?? []), ...(dojoMilestones ?? [])].filter((x) => x.type === 'milestone').map((x) => [`${x.tier}|${x.stat}`, x.createdAt]));
    const cell = (tier, col, stat, have) => {
      const goal = tier[col];
      const t = when.get(`${tier[0]}|both`) ?? when.get(`${tier[0]}|${stat}`);
      if (have >= goal) return `<td class="dj-done"><b>✓</b> ${goal.toLocaleString()}${t ? `<small>${new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small>` : ''}</td>`;
      return `<td><span class="dj-goal">${goal.toLocaleString()}</span><span class="cp-bar"><span style="width:${Math.min(100, (have / goal) * 100).toFixed(1)}%"></span></span></td>`;
    };
    const rows = DOJO_TIERS.map((t, k) => `<tr class="${k <= at ? 'reached' : ''} ${k === at ? 'current' : ''} ${k === at + 1 ? 'next' : ''}" style="--tier:${DOJO_TIER_COLOR[t[0]]}">
        <th>${dojoTierIcon(t[0], 18)}<span>${t[0]}</span>${k === at ? '<em>Current rank</em>' : k === at + 1 ? '<em>Next</em>' : ''}</th>
        ${cell(t, 1, 'solved', st.solved)}${cell(t, 2, 'setsCleared', st.sets)}</tr>`).join('');
    page.querySelector('#djBody').innerHTML = `
      <div class="dj-rank" style="--tier:${at >= 0 ? DOJO_TIER_COLOR[DOJO_TIERS[at][0]] : 'var(--faint)'}">${at >= 0 ? dojoTierIcon(DOJO_TIERS[at][0], 34) : ''}
        <div><span class="ms-eyebrow">The Dojo’s rank</span><h2>${at >= 0 ? DOJO_TIERS[at][0] : 'Unranked'}</h2>
        <small>Everyone’s puzzles and sets on chessdojo.club, added up. A rank needs both its puzzles <i>and</i> its sets.</small></div></div>
      <section class="panel dj-panel">${dojoStatsHtml(st, { top: 10 })}</section>
      <h2 class="vt-h2">Dojo Milestones</h2>
      <section class="panel"><table class="dj-ladder"><thead><tr><th>Rank</th><th>Puzzles solved</th><th>Sets cleared</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  };
  // When each rank was reached (Dojo milestones are kept for good).
  if (HOSTED && cloud.ready && !dojoMilestones) askHost('feed', { kind: 'milestones', limit: 60 }).then((r) => { if (r?.ok) { dojoMilestones = r.data.items; fill(); } }).catch(() => {});
  if (calPeople.list) fill();
  else {
    loadCalPeople(true);
    // Fill once everyone's numbers arrive; if the request fails, ask again every few seconds.
    const t = setInterval(() => {
      if (calPeople.list || !page.isConnected) { clearInterval(t); fill(); }
      else if (!calPeople.loading && Date.now() - (calPeople.triedAt ?? 0) > 5e3) loadCalPeople(true);
    }, 300);
  }
}
// A missing picture: drop the image so the initials show, and don't ask for it again until the page reloads.
document.addEventListener('error', (e) => {
  if (!e.target?.matches?.('.fd-av img')) return;
  if (navigator.onLine) feed.noPicture.add(e.target.dataset.user);
  e.target.remove();
}, true);
async function loadFeed() {
  if (!cloud.ready || feed.loading) return;
  feed.loading = true;
  feed.fetchedAt = Date.now(); // from when it asked, so a slow answer doesn't push the next check back
  try {
    const [res, fol] = await Promise.all([
      askHost('feed').catch(() => null),
      feed.following ? null : askHost('following').catch(() => null),
    ]);
    if (fol?.ok) feed.following = new Set(fol.data);
    if (res?.ok) { feed.items = res.data.items; feed.next = res.data.next; }
  } finally {
    feed.loading = false;
  }
  renderFeed();
  feed.onLoad?.(); // the full page (#/feed), while it's open
  if (feed.again) { feed.again = false; loadFeed(); }
}
// A save posts your cleared sets and new ranks to the feed: fetch it again right after one that had any.
const feedKey = (summary) => JSON.stringify([summary.setsCleared, Object.values(summary.tracks).map((t) => t.rank)]);
function feedAfterSave(summary) {
  const key = feedKey(summary);
  const changed = feed.posted != null && feed.posted !== key;
  feed.posted = key;
  if (!changed) return;
  if (feed.loading) feed.again = true;
  else loadFeed();
}
// One feed entry (the sidebar and the full page).
function feedRow(it, fresh = false, pin = false) {
  if (it.type === 'milestone') return milestoneCard(it, fresh);
  const [icon, line1, line2] = feedText(it);
  // The time goes on whichever line has room: line 1 for rank-ups, line 2 for set clears.
  const time = feedTime(it.createdAt);
  return `<li class="${fresh ? 'fd-new' : ''} fd-${it.type} ${pin ? 'fd-pin' : ''}"><span class="fd-ic">${icon}</span><span class="fd-txt"><span class="fd-l1">${line1}${it.type === 'rank' ? time : ''}</span><span class="fd-l2"><span>${line2}</span>${it.type === 'rank' ? '' : time}</span></span></li>`;
}
// The full newsfeed (#/feed): everything ever, newest first, by day, a page at a time.
// Everyone / Friends / Dojo Milestones (milestones only in their own tab, from their own list).
function showFullFeed() {
  const tabs = [['all', 'Everyone'], ['friends', 'Friends'], ['milestones', 'Dojo Milestones']];
  let tab = 'all';
  let items = [], next, loading = false, done = false;
  const page = el(`<div class="practice-page full-feed">
    <div class="sessions-head"><h1>Activity</h1><div class="seg-tabs stats-tabs head-tabs">${tabs.map(([k, l]) => `<button type="button" data-ft="${k}">${l}</button>`).join('')}</div></div>
    <div id="ffBody"></div>
    <div class="ff-more"><button type="button" class="btn ghost" id="ffMore">Load more</button></div></div>`);
  $app.replaceChildren(page);
  const me = cloud.username?.toLowerCase();
  const dayName = (t) => {
    const d = new Date(t), today = new Date();
    const d0 = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((d0(today) - d0(d)) / 864e5);
    return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
  };
  const draw = (fresh) => {
    page.querySelectorAll('[data-ft]').forEach((b) => b.classList.toggle('on', b.dataset.ft === tab));
    // Dojo milestones have their own tab.
    const shown = tab === 'milestones' ? items : items.filter((it) => it.type !== 'milestone' && (tab === 'all' || it.username?.toLowerCase() === me || feed.following?.has(it.username)));
    const days = [];
    for (const it of shown) {
      const name = dayName(it.createdAt);
      if (days.at(-1)?.[0] !== name) days.push([name, []]);
      days.at(-1)[1].push(it);
    }
    const body = page.querySelector('#ffBody');
    body.innerHTML = days.map(([name, its]) => `<h2 class="vt-h2 ff-day">${esc(name)}</h2><ul class="fd-list ff-list">${its.map((it) => feedRow(it, fresh?.has(feedId(it)))).join('')}</ul>`).join('')
      || `<div class="empty-card">${loading ? 'Loading…' : tab === 'friends' && !feed.following?.size ? 'Follow people on ChessDojo to see them here.' : 'Nothing here yet.'}</div>`;
    fitFeedLines(body);
    const more = page.querySelector('#ffMore');
    more.hidden = done;
    more.disabled = loading;
    more.textContent = loading ? 'Loading…' : 'Load more';
  };
  const load = async () => {
    if (loading || done) return;
    loading = true; draw();
    const res = await askHost('feed', { kind: tab === 'milestones' ? 'milestones' : 'all', limit: 60, ...(next ? { before: next } : {}) }).catch(() => null);
    loading = false;
    if (!page.isConnected) return;
    if (res?.ok) { items = items.concat(res.data.items); next = res.data.next; done = !next; } else done = true;
    draw();
  };
  page.querySelectorAll('[data-ft]').forEach((b) => b.onclick = () => {
    if (b.dataset.ft === tab) return;
    const kind = (t) => (t === 'milestones' ? 'm' : 'a');
    const reset = kind(b.dataset.ft) !== kind(tab);
    tab = b.dataset.ft;
    if (reset) { items = []; next = undefined; done = false; load(); } else draw();
  });
  page.querySelector('#ffMore').onclick = load;
  // Stays current while open: each time the feed is fetched (see FEED_POLL_MS), new entries go on top.
  const addNew = () => {
    if (!page.isConnected) return void (feed.onLoad === addNew && (feed.onLoad = null));
    if (loading || !items.length || !feed.items) return;
    const have = new Set(items.map(feedId));
    const latest = tab === 'milestones' ? feed.items.filter((it) => it.type === 'milestone') : feed.items;
    const add = latest.filter((it) => !have.has(feedId(it)) && it.createdAt >= items[0].createdAt);
    // A whole page of new entries (e.g. back after hours away): there may be more between, so start over from them.
    if (tab !== 'milestones' && add.length && add.length === latest.length) { items = add; next = feed.next; done = !next; } else items = add.concat(items);
    // Nothing new: only the times move on (redrawing would ask for every picture again).
    if (!add.length) return updateFeedTimes(page);
    const y = scrollY, h = document.documentElement.scrollHeight;
    draw(new Set(add.map(feedId)));
    if (y > 0) scrollTo(0, y + document.documentElement.scrollHeight - h); // keep what you were reading in place
  };
  feed.onLoad = addNew;
  if (!HOSTED || !cloud.ready) { done = true; return void (page.querySelector('#ffBody').innerHTML = '<div class="empty-card">Activity is on chessdojo.club.</div>'); }
  load();
}
// Runs every few seconds. It only rebuilds the cards (and their pictures) when something in them
// changed; otherwise it just updates the times. `force` rebuilds anyway.
function renderFeed(force = false) {
  const box = document.getElementById('newsFeed');
  if (!box) return;
  if (!cloud.ready || !feed.items) return void (box.hidden = true);
  box.hidden = false;
  const min = lsGet(FEED_MIN_KEY) === '1';
  const tab = lsGet(FEED_TAB_KEY) === 'friends' ? 'friends' : 'all';
  const paused = feedSolving();
  // While solving, keep showing what was there; new items wait.
  if (!paused || !feed.shown) feed.shown = feed.items;
  const fid = feedId;
  const me = cloud.username?.toLowerCase();
  // Dojo milestones show under Everyone (not Friends) and stay pinned on top for a day.
  const pinned = (it) => it.type === 'milestone' && Date.now() - Date.parse(it.createdAt) < 864e5;
  const list = feed.shown.filter((it) => tab === 'all' || (it.type !== 'milestone' && (it.username?.toLowerCase() === me || feed.following?.has(it.username))));
  list.sort((a, b) => pinned(b) - pinned(a));
  const firstRender = !feed.seen.size;
  // The last day here (scroll for all of it); older ones only to fill the room left, not to
  // scroll to (fitFeedHeight drops them). Everything ever is on the full page.
  const isOld = (it) => Date.now() - Date.parse(it.createdAt) >= 864e5;
  const rowsHtml = (fresh) => list.map((it) => feedRow(it, fresh(it), pinned(it)).replace(/^<li class="/, `<li class="${isOld(it) ? 'fd-old ' : ''}`)).join('');
  const empty = tab === 'friends'
    ? (feed.following?.size ? 'Nothing from people you follow yet.' : 'Follow people on ChessDojo to see them here.')
    : 'Nothing yet. Clear a set to get things going!';
  // What's on screen, without the times, the new-card animation or pictures found missing since.
  const drawn = JSON.stringify([min, tab, paused, empty, rowsHtml(() => false).replace(/(<time[^>]*>)[^<]*/g, '$1').replace(/<img src=[^>]*data-user=[^>]*>/g, '')]);
  if (!force && feed.drawn === drawn && box.childElementCount && !feedRoomChanged(box)) return updateFeedTimes(box);
  feed.drawn = drawn;
  const rows = rowsHtml((it) => !firstRender && !feed.seen.has(fid(it)));
  for (const it of feed.shown) feed.seen.add(fid(it));
  // Redraws keep where you'd scrolled to, unless the tab changed.
  const keepScroll = box.dataset.tab === tab ? box.querySelector('.fd-list')?.scrollTop ?? 0 : 0;
  box.dataset.tab = tab;
  box.className = `news-feed ${min ? 'min' : ''} ${paused ? 'paused' : ''}`; // paused: every animation in it stops
  box.innerHTML = `<div class="fd-head">
      ${min ? '<b class="fd-title">Activity</b>' : `<a class="fd-title" href="#/feed" title="See all activity"><b>Activity</b></a>`}${paused ? '<span class="fd-paused" title="Paused while you solve" aria-label="Paused while you solve"><i></i><i></i></span>' : '<span class="fd-live" title="Live"></span>'}
      <button type="button" class="fd-min" aria-expanded="${!min}" title="${min ? 'Show' : 'Minimize'} activity"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${min ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6'}"/></svg></button>
    </div>
    ${min ? '' : `<ul class="fd-list">${rows || `<li class="fd-empty">${empty}</li>`}</ul>
    <div class="fd-tabs" role="tablist">
      <button type="button" role="tab" data-tab="all" aria-selected="${tab === 'all'}" title="Everyone" aria-label="Everyone"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/></svg></button>
      <button type="button" role="tab" data-tab="friends" aria-selected="${tab === 'friends'}" title="Friends (people you follow)" aria-label="Friends"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2"/><path d="M15.5 5.6a3 3 0 010 5.8M17.5 14.6c2 .7 3.2 2.4 3.5 4.9"/></svg></button>
    </div>`}`;
  fitFeedLines(box);
  fitFeedHeight(box);
  const ul = box.querySelector('.fd-list');
  if (ul && keepScroll) ul.scrollTop = keepScroll;
}
// A second line that's too long (e.g. "Middlegames Apprentice rank!") shrinks a little to fit, down to 10px.
// The feed's list ends on a whole card (none half cut off at the bottom); the rest scroll, a card at a time.
const FEED_SHOWN = 5;
function fitFeedHeight(box = document.getElementById('newsFeed')) {
  const list = box?.querySelector('.fd-list');
  if (!list) return;
  list.style.maxHeight = '';
  list.style.gap = '';
  box.classList.remove('fitted');
  const room = feed.room = list.clientHeight;
  // Older-than-a-day entries only fill the room: drop the ones that would need scrolling.
  const bottomOf = (li) => li.getBoundingClientRect().bottom - list.getBoundingClientRect().top + list.scrollTop;
  for (const li of [...list.querySelectorAll(':scope > li.fd-old')].reverse()) {
    if (bottomOf(li) <= room + 0.5) break;
    li.remove();
  }
  // Once fitted the feed ends at its last card (tabs right under it); the logo below takes the rest.
  if (!room) return;
  // At most FEED_SHOWN cards show at once (milestones included); the rest scroll.
  if (list.scrollHeight <= room + 1 && list.children.length <= FEED_SHOWN) return void box.classList.add('fitted');
  let fit = 0, n = 0;
  for (const li of list.children) {
    const bottom = bottomOf(li);
    if (bottom > room + 0.5 || n === FEED_SHOWN) break;
    fit = bottom; n++;
  }
  if (!fit) return;
  // Short on room: spread what's left under the last whole card between the cards (a few px
  // each), so the list ends flush with the tabs below it.
  const extra = n > 1 && n < FEED_SHOWN ? Math.min(8, (room - fit) / (n - 1)) : 0;
  if (extra > 0.5) list.style.gap = `${parseFloat(getComputedStyle(list).rowGap) + extra}px`;
  list.style.maxHeight = `${fit + extra * (n - 1)}px`;
  box.classList.add('fitted');
}
// Whether the sidebar now has more or less room for the list than when it was last fitted.
function feedRoomChanged(box) {
  const list = box.querySelector('.fd-list');
  if (!list) return false;
  const { maxHeight, gap } = list.style, fitted = box.classList.contains('fitted'), top = list.scrollTop;
  list.style.maxHeight = list.style.gap = '';
  box.classList.remove('fitted');
  const changed = Math.abs(list.clientHeight - feed.room) > 1;
  Object.assign(list.style, { maxHeight, gap });
  box.classList.toggle('fitted', fitted);
  if (list.scrollTop !== top) list.scrollTop = top;
  return changed;
}
function updateFeedTimes(box) {
  let changed = false;
  for (const t of box.querySelectorAll('time[data-at]')) {
    const ago = feedAgo(t.dataset.at);
    if (t.textContent !== ago) { t.textContent = ago; changed = true; }
  }
  if (changed) fitFeedLines(box); // a longer time leaves its line less room
}
let feedResizeT = 0;
window.addEventListener('resize', () => { clearTimeout(feedResizeT); feedResizeT = setTimeout(() => renderFeed(true), 150); }); // redraw: a taller window has room for more
function fitFeedLines(box) {
  for (const sp of box.querySelectorAll('.fd-l2 > span')) {
    let px = 12;
    sp.style.fontSize = '';
    while (sp.scrollWidth > sp.clientWidth + 0.5 && px > 10) sp.style.fontSize = `${(px -= 0.5)}px`;
  }
}
document.addEventListener('click', (e) => {
  const box = e.target.closest?.('#newsFeed');
  if (!box) return;
  // Minimized it's a tab: a click anywhere on it opens it.
  if (e.target.closest('.fd-min') || (box.classList.contains('min') && e.target.closest('.fd-head'))) {
    lsSet(FEED_MIN_KEY, lsGet(FEED_MIN_KEY) === '1' ? '0' : '1');
    return renderFeed();
  }
  const t = e.target.closest('[data-tab]');
  if (t) {
    lsSet(FEED_TAB_KEY, t.dataset.tab);
    renderFeed();
  }
});
setInterval(() => {
  if (document.hidden || !cloud.ready) return;
  // While solving it still fetches (so "N new · paused" is right) but renderFeed holds the list.
  if (Date.now() - feed.fetchedAt >= FEED_POLL_MS - 500) loadFeed(); // -500: timers can run a touch early
  else renderFeed(); // times ("2m"), the paused label and leaving pause
  const full = document.querySelector('.full-feed');
  if (full) updateFeedTimes(full);
}, 5e3);

// ---- Router ----------------------------------------------------------------
// Phones show the menu as a sideways-scrolling tab row: keep the current tab in view.
function revealActiveTab() {
  const a = document.querySelector('.nav a.active');
  const row = a?.closest('.nav');
  if (!row || row.scrollWidth <= row.clientWidth) return;
  const ar = a.getBoundingClientRect(), rr = row.getBoundingClientRect();
  const left = row.scrollLeft + ar.left - rr.left - (row.clientWidth - ar.width) / 2;
  row.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
}

function route() {
  const at = location.hash;
  Promise.resolve(openPage()).catch((err) => {
    if (!err?.puzzlesNotLoaded) throw err;
    if (location.hash === at) showLoadError();
  });
}
function openPage() {
  let h = location.hash.replace(/^#\/?/, '');
  const isHub = h === ''; // '#' is the Dashboard ('#/o' strips to '' below but is Openings)
  let tr = 'tactics';
  for (const [t, def] of Object.entries(TRACKS)) {
    const p = def.prefix.slice(1);
    if (p && (h === p || h.startsWith(`${p}/`))) {
      tr = t;
      h = h.slice(p.length + 1);
    }
  }
  const [view, key, flat] = h.split('/');
  cleanupBoard();
  mirrorPageToSite();
  document.documentElement.classList.remove('panel-off');
  document.documentElement.classList.toggle('on-hub', isHub); // the dashboard shows your ratings itself
  if (view === 'standing') return (location.hash = '#/leaderboard'); // old name
  if (view === 'practice') return (location.hash = '#/custom'); // old name
  const nav = isHub || view === 'next' ? 'home' : view === 'weekly' ? 'stats'
    : ['sessions', 'leaderboard', 'custom', 'review', 'stats', 'about', 'info', 'top', 'feed'].includes(view) ? view
    : ['placement', 'calibrate', 'placed'].includes(view) && TRACKS[key] ? key : tr; // placement: light up the tab being placed
  document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === nav));
  activeNav = nav; // the tab ratings in the top bar and side panel light up only on that tab's pages
  document.querySelectorAll('.rank-stat[data-tr]').forEach((a) => a.classList.toggle('cur', a.dataset.tr === nav));
  revealActiveTab();
  if (isHub) {
    renderStats();
    return showHub();
  }
  if (view === 'sessions') return void location.replace('#/stats/sessions'); // Sessions now lives under Stats
  if (view === 'stats' && key === 'sessions') return showSessions();
  if (view === 'leaderboard' && key === 'puzzles') return showTopPuzzles();
  if (view === 'leaderboard' && key === 'dojo') return showDojo();
  if (view === 'leaderboard') return showStanding();
  if (view === 'about') return location.replace(`#/info${key ? `/${key}` : ''}`); // old address
  if (view === 'info') return showAbout(key);
  if (view === 'feed') return showFullFeed();
  if (view === 'top') return void location.replace('#/leaderboard/puzzles'); // Top Puzzles now lives under Leaderboard
  if (view === 'stats' && key === 'weekly') return showWeekly(flat ? Number(flat) : null);
  if (view === 'stats') return showStats();
  if (view === 'weekly') return (location.hash = '#/stats/weekly'); // old address
  // Custom shows your last settings, which come with your account: wait for it.
  if (view === 'custom') return HOSTED && !cloud.ready && !cloud.loadTried ? showAccountLoading() : showPractice();
  if (view === 'next') return startNextRun();
  if (view === 'review') return showReview();
  if (view === 'placement' || view === 'calibrate') return showCalibration(key || 'tactics');
  if (view === 'placement-history') return showPlacementHistory();
  // Sandbox only: preview the placement-done screen (#/placed/<tab>).
  if (view === 'placed' && SANDBOX != null && TRACKS[key]) return unlockResult(key, placeFromPlacement(key));
  if (!indexes[tr]) tr = 'tactics';
  setTrack(tr);
  ensureStart(tr); // first visit: start the ladder at your rating start
  catchUpPlacement(tr);
  renderStats(); // header highlights this tab's rank
  if (tr === 'openings') {
    // You start with just a White opening; Black ladders ask for your Black pick first.
    if (view === 'choose') return showSpecialtyPicker(key ? { slot: key } : {});
    // On chessdojo.club, wait for the account before asking for a repertoire: a pick made on a
    // blank profile while the account is still loading used to replace the saved one.
    if (HOSTED && !cloud.ready && !cloud.loadTried && (view === 'choose' || !progress.specialty?.white || view === 'theme' || view === 'play')) return showAccountLoading();
    if (!progress.specialty?.white && view !== 'theme' && view !== 'play') return showSpecialtyPicker();
    const m = (view === 'theme' || view === 'play') && key && catalog('openings').themes.find((t) => t.key === key);
    if (m && m.slot !== 'white' && !progress.specialty?.[m.slot]) return showSpecialtyPicker({ slot: m.slot, want: key, then: location.hash });
  }
  if (tabLocked(tr) && (view === 'theme' || view === 'play')) return (location.hash = hrefHome(tr));
  if (view === 'theme' && key) return showLadder(key);
  if (view === 'play' && key) return showPlay(key, Number(flat));
  return showHome();
}
// A new page starts at the top (e.g. the board, after picking a set far down a ladder).
window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  route();
});
document.getElementById('homeBtn').onclick = () => (location.hash = '');

// ---- Home -----------------------------------------------------------------------
const ringView = {}; // which ring each tab is showing
const ringMode = {}; // 'progress' (default) or 'strengths', per tab

// ---- Strengths ----------------------------------------------------------------------
// How strong you are in each theme, from your last STRENGTH.recent puzzles in it (any mode):
//  - accuracy: first-try solves compared with what's expected at those puzzles' ratings for your
//    rating at the time (so harder themes aren't marked weak just for being harder);
//  - speed: your median solve time in the theme compared with your median across the whole tab
//    (twice as fast scores full marks, twice as slow scores zero).
// Score = 70% accuracy + 30% speed, 0-100. Strong is 60+, weak is under 40. Themes with fewer than
// STRENGTH.min puzzles have no score yet.
const STRENGTH = { recent: 60, min: 30, acc: 0.7 };
let strengthMemo = { n: -1 };
function strengths(tr = track) {
  const { attempts } = statsModel();
  if (strengthMemo.n !== attempts.length) strengthMemo = { n: attempts.length, by: {} };
  if (strengthMemo.by[tr]) return strengthMemo.by[tr];
  const mine = attempts.filter((a) => a.tr === tr);
  const median = (xs) => {
    if (!xs.length) return 0;
    const v = [...xs].sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  const allMed = median(mine.filter((a) => a.ok && a.ms > 0).map((a) => a.ms));
  const byKey = {};
  for (const a of mine) (byKey[a.key] ??= []).push(a);
  const out = {};
  for (const [key, list] of Object.entries(byKey)) {
    const recent = list.slice(-STRENGTH.recent);
    if (recent.length < STRENGTH.min) { out[key] = { n: recent.length }; continue; }
    const acc = recent.filter((a) => a.ok).length / recent.length;
    const expected = sum(recent.map((a) => eloExpected(a.solver, a.rating))) / recent.length;
    const accScore = Math.min(1, Math.max(0, 0.5 + (acc - expected)));
    const med = median(recent.filter((a) => a.ok && a.ms > 0).map((a) => a.ms));
    const speedScore = med && allMed ? Math.min(1, Math.max(0, 0.5 + 0.5 * Math.log2(allMed / med))) : 0.5;
    const score = Math.round(100 * (STRENGTH.acc * accScore + (1 - STRENGTH.acc) * speedScore));
    out[key] = { n: recent.length, acc, med, score, label: score >= 60 ? 'Strong' : score < 40 ? 'Weak' : 'OK' };
  }
  strengthMemo.by[tr] = out;
  return out;
}
// Red (weak) -> amber -> green (strong).
const strengthColor = (score) => `hsl(${Math.round(Math.min(100, Math.max(0, score)) * 1.2)} 62% 52%)`;
// Not ladders that start well above your level (Advanced themes and Zugzwang start at 1500).
const inReach = (meta, level) => meta.min <= Math.max(RATING_FLOOR, level) + 100;
// The next set to play in this tab. Once the tab is rated: the set you left partway, or the next set
// (goFlat) of the theme whose turn it is. Themes take turns within your repertoire (Openings), the
// three tiers and then within the tier (Middlegames), or all sections (Endgames). Before that: where you left off.
function nextUp() {
  const rt = trackRating(track);
  if (track === 'openings' && !rt.calibrated) return null;
  if (rt.calibrated) {
    const eng = ratingEngine();
    const r = liveLevel(track);
    const at = (key, flat) => ({ key, flat, meta: themeMeta(key), band: bandOfFlat(themeMeta(key), flat) });
    const runs = setRuns().list.map((x) => ({ ...x, tr: splitKey(x.sk)[0], key: splitKey(x.sk)[1] })).filter((x) => x.tr === track);
    const left = Object.entries(progress.openSets ?? {}).map(([id, o]) => {
      const [sk, flat] = id.split('#');
      const [tr, key] = splitKey(sk);
      return { tr, key, flat: Number(flat), t: o.at ?? 0 };
    }).filter((o) => o.tr === track && o.t > (runs.at(-1)?.at ?? 0) && o.flat < (themeMeta(o.key)?.sets ?? 0)).sort((x, y) => y.t - x.t)[0];
    if (left) return at(left.key, left.flat);
    const tiers = [...STAGES.keys()];
    const groups = track === 'openings' ? [[...new Set(Object.values(progress.specialty ?? {}))].filter((k) => k && themeMeta(k))]
      : track === 'endgames' ? [tiers.flatMap(stageKeys)]
      : tierTurn(tiers, runs.map((x) => stageOf(x.key))).map((si) => notEasy(stageKeys(si).filter((k) => inReach(themeMeta(k), r))));
    const st = strengths();
    const value = (k) => (track === 'tactics' ? st[k]?.score ?? null : eng.units[unitOf(track, k)]?.games.length ? eng.estOf(unitOf(track, k)) : null);
    // Themes you haven't cleared yet; once they all are, the sets left in them.
    for (const [keys, all] of [...groups.map((g) => [g, false]), ...groups.map((g) => [g, true])]) {
      const open = keys.filter((k) => {
        if (!all && themeCleared(k)) return false;
        const tp = store()[k], f = goFlat(themeMeta(k));
        return !(tp?.stars[f] > 0) && !waitLeft(tp, f);
      });
      if (open.length) {
        const key = themeTurn(open, runs.map((x) => x.key), value);
        return at(key, goFlat(themeMeta(key)));
      }
    }
  }
  const si = activeStage();
  const key = stageProgress(si).keys.find((k) => clearedCount(k) < needSets(themeMeta(k)));
  if (!key) return null;
  const meta = themeMeta(key);
  const flat = nextFlat(store()[key], meta.sets);
  return { key, flat, meta, band: bandOfFlat(meta, flat) };
}
// In each tab's rank card, right of your rank and XP: the next set, one button to play it.
function nextUpBox() {
  if (!trackRating(track).calibrated) return '';
  const n = nextUp();
  if (!n) return '';
  return `<div class="rr-up" style="--cat:${CAT_LOOK[track].color}">
    <small>Next up</small><b>${esc(n.meta.opening ?? n.meta.name)}</b><span>Puzzles ${shownRange(track, n.band)} · set ${n.band.n + 1} of ${n.band.count}</span>
    <a class="btn primary" href="${hrefPlay(n.key, n.flat)}">${openSet(sessionKey(n.key), n.flat) ? 'Resume set' : 'Continue solving'}</a>
  </div>`;
}
// Top of the Middlegames / Endgames page: one button that picks up where you left off.
function continueBar() {
  const n = nextUp();
  if (!n) return '';
  return `<section class="continue-bar" style="--cat:${CAT_LOOK[track].color}">
    <span class="cc-icon">${CAT_LOOK[track].icon}</span>
    <div class="cb-text"><small>Next up</small><b>${esc(n.meta.name)}</b><span>Puzzles ${shownRange(track, n.band)} · set ${n.band.n + 1} of ${n.band.count}</span></div>
    <a class="btn primary" href="${hrefPlay(n.key, n.flat)}">${openSet(sessionKey(n.key), n.flat) ? 'Resume set' : solvedCount(track) ? 'Continue solving' : 'Start solving'}</a>
  </section>`;
}
function showHome() {
  if (track === 'openings') return showOpeningsHome();
  const totals = index.themes.map((t) => {
    const tp = store()[t.key];
    return {
      sets: needSets(t),
      cleared: tp ? Object.values(tp.stars).filter((s) => s > 0).length : 0,
      stars: tp ? sum(Object.values(tp.stars)) : 0,
      started: !!tp,
      rating: tp ? bandOfFlat(t, goFlat(t)).min : 0,
    };
  });
  const allSets = sum(totals.map((t) => t.sets));
  const allCleared = sum(totals.map((t) => t.cleared));
  const allStars = sum(totals.map((t) => t.stars));
  const started = totals.filter((t) => t.started);
  const HERO = {
    tactics: ['', ''], // the app name lives in the left column
    endgames: ['', ''],
  };
  // The ladders open once this tab's placement is done (a blurred preview until then).
  const locked = tabLocked(track);
  const page = el(`<div class="home ${locked ? 'locked' : ''}">
    <section class="hero">
      <header class="page-head"><h1>${T().label}</h1><p>Clear a set with ${PASS_SCORE}/${SET_SIZE} first-try solves to unlock the next one.</p></header>
      ${HERO[track][0] ? `<div class="hero-text">
        <h1>${HERO[track][0]}</h1>
        ${track === 'tactics' ? '' : `<p>${HERO[track][1]}
        Get <b>${PASS_SCORE}/${SET_SIZE}</b> on the first try to clear a set and unlock the next one.</p>`}
      </div>` : ''}
      ${locked ? '' : startCard(track)}
      ${calibrationCard(track)}
      ${rankRoad()}
      ${locked || trackRating(track).calibrated ? '' : continueBar()}
      <div class="ring-hero"></div>
      ${locked ? `<div class="lock-cta">${ICON.lock}<b>Unlocks after your placement</b><span>Your result sets where your ladder starts, so you skip puzzles that are too easy.</span></div>` : ''}
      <div class="dash">
        <div class="dash-tile"><small>${T().label} XP</small><b>${Math.round(tabXp(track)).toLocaleString()}</b><span>${userRank(track)[2]} rank</span></div>
        <div class="dash-tile"><small>Sets cleared</small><b>${allCleared.toLocaleString()}</b><span>of ${allSets.toLocaleString()}</span></div>
        <div class="dash-tile"><small>Stars</small><b>★ ${allStars.toLocaleString()}</b><span>of ${(allSets * 3).toLocaleString()}</span></div>
        <div class="dash-tile"><small>${track === 'tactics' ? 'Themes' : T().label} started</small><b>${started.length}</b><span>of ${index.themes.length}</span></div>
        <div class="dash-tile"><small>${T().label} solved</small><b>${solvedCount(track).toLocaleString()}</b><span>${solvedCount().toLocaleString()} across all tabs</span></div>
        <a class="dash-tile standing-tile" href="#/leaderboard"><small>Leaderboard</small><b>–</b><span>see leaderboard →</span></a>
      </div>
    </section>
  </div>`);

  COHORT_SOURCES[COHORT_SOURCE].load().then((cohort) => {
    const st = standingFor(cohort, cohort.find((p) => p.me), METRICS[0]);
    const tile = page.querySelector('.standing-tile');
    if (!tile) return;
    tile.querySelector('b').textContent = `#${st.rank}`;
    tile.querySelector('span').textContent = st.others
      ? `top ${Math.max(0.1, (1 - st.pctAhead) * 100).toFixed(1)}% of ${st.n.toLocaleString()} · see leaderboard →`
      : 'of 1 Dojoer · see leaderboard →';
  });
  // One ring at a time, with a switcher. Defaults to the ring you're working on.
  const hero = page.querySelector('.ring-hero');
  ringView[track] ??= activeStage();
  const renderRing = () => {
    const si = ringView[track];
    const sp = stageProgress(si);
    const color = STAGE_COLORS[si];
    const nextKey = sp.keys.find((k) => clearedCount(k) < needSets(themeMeta(k)));
    const nextT = nextKey && themeMeta(nextKey);
    const nextF = nextKey ? goFlat(nextT) : 0;
    const nextB = nextT && bandOfFlat(nextT, nextF);
    const left = sp.sets - sp.cleared;
    const strong = ringMode[track] === 'strengths';
    const sg = strengths();
    const scored = sp.keys.filter((k) => sg[k]?.score != null).sort((a, b) => sg[a].score - sg[b].score);
    const weakest = scored[0];
    const strongest = scored.at(-1);
    const centerDefault = strong
      ? scored.length
        ? `<small>Weakest</small>
          <b style="color:${strengthColor(sg[weakest].score)};font-size:26px">${esc(shortName(themeMeta(weakest)))}</b>
          <em>Strongest: ${esc(shortName(themeMeta(strongest)))}</em>`
        : `<small>Strengths</small><b style="font-size:30px">${STRENGTH.min}</b><span>puzzles per theme</span><em>to see your strengths</em>`
      : `<small>${esc(STAGES[si].name)}</small>
      <b style="color:${color}">${ringPct(sp.frac)}%</b>
      <span>${sp.cleared.toLocaleString()} / ${sp.sets.toLocaleString()} sets</span>
      <em>${(left * SET_SIZE).toLocaleString()} puzzles to go</em>`;
    const rows = sp.keys.map((k) => {
      const t = themeMeta(k);
      const cl = clearedCount(k);
      const f = cl / needSets(t);
      const done = themeCleared(k);
      // Tapping a category starts its next set; the ☰ button opens its full ladder.
      const flat = goFlat(t);
      const b = bandOfFlat(t, flat);
      return `<div class="slice-row ${done ? 'done' : cl ? 'started' : ''}" data-key="${k}">
        <a class="slice-go" href="${done ? hrefTheme(k) : hrefPlay(k, flat)}" title="${done ? `${esc(shortName(t))} cleared` : `Play ${esc(shortName(t))} ${shownRange(track, b)}`}">
          <span class="slice-name">${esc(shortName(t))}</span>
          ${strong
            ? `<span class="slice-bar" style="--c:${sg[k]?.score != null ? strengthColor(sg[k].score) : '#3a3a3c'}"><i style="width:${sg[k]?.score ?? 0}%"></i></span>
          <span class="slice-left"><i class="sl-pill ${sg[k]?.label ? `sl-${sg[k].label.toLowerCase()}` : 'sl-none'}" title="${sg[k]?.score != null ? `${Math.round(sg[k].acc * 100)}% first try · ${fmtSec(sg[k].med)} median` : `${sg[k]?.n ?? 0} of ${STRENGTH.min} puzzles played`}">${sg[k]?.score != null ? sg[k].label : `${sg[k]?.n ?? 0}/${STRENGTH.min}`}</i></span>`
            : `<span class="slice-bar" style="--c:${color}"><i style="width:${f > 0 ? Math.max(f * 100, 1.5) : 0}%"></i></span>
          <span class="slice-left">${done ? 'Cleared' : shownRange(track, b)}</span>`}
          <span class="slice-play" aria-hidden="true">${done ? ICON.check : ICON.chevron}</span>
        </a>
        <a class="slice-ladder" href="${hrefTheme(k)}" title="${esc(shortName(t))} ladder: ${t.bands} stages, ${t.sets} sets" aria-label="${esc(shortName(t))} ladder">${ICON.list}</a>
      </div>`;
    }).join('');
    hero.innerHTML = `
      <div class="ring-top">
      <div class="ring-mode seg-tabs small" role="tablist" aria-label="Ring shows">
        <button type="button" data-mode="progress" class="${strong ? '' : 'on'}">Progress</button>
        <button type="button" data-mode="strengths" class="${strong ? 'on' : ''}">Strengths</button>
      </div>${tabLocked(track) ? '' : startLink(track)}</div>
      <div class="ring-tabs" role="tablist">
        ${STAGES.map((st, i) => {
          const p2 = stageProgress(i);
          return `<button class="ring-tab ${i === si ? 'active' : ''}" data-si="${i}" role="tab" style="--c:${STAGE_COLORS[i]}">
            <span class="ring-tab-dot"></span><span class="rt-name">${esc(st.name).replace(/ (Tactics|Openings|Endgames)$/, '<span class="rt-tail"> $1</span>')}</span><small>${p2.frac >= 1 ? '✓' : `${ringPct(p2.frac)}%`}</small></button>`;
        }).join('')}
      </div>
      <div class="ring-body">
        <div class="ring-wrap big">
          ${ringsSvg({ stages: [si], size: 380, stroke: 36, gap: 0, labels: false, pad: 4, mode: strong ? 'strengths' : 'progress' })}
          <div class="ring-center">${centerDefault}</div>
        </div>
        <div class="ring-legend">
          <h2>${esc(STAGES[si].name)}</h2>
          <div class="slice-list">${rows}</div>
          ${strong && weakest && sg[weakest].score < 60
            ? `<a class="btn primary next-up" href="${hrefPlay(weakest, goFlat(themeMeta(weakest)))}">Train your weakest: ${esc(themeMeta(weakest).name)}</a>`
            : ''}
        </div>
      </div>`;
    hero.querySelectorAll('.ring-tab').forEach((b) => {
      b.onclick = () => {
        ringView[track] = Number(b.dataset.si);
        renderRing();
      };
    });
    hero.querySelectorAll('[data-mode]').forEach((b) => {
      b.onclick = () => {
        ringMode[track] = b.dataset.mode;
        renderRing();
      };
    });
    // Hovering a slice (in the ring or the list) shows its details in the center.
    const center = hero.querySelector('.ring-center');
    const show = (k) => {
      const t = themeMeta(k);
      const cl = clearedCount(k), need = needSets(t);
      hero.querySelectorAll('[data-key]').forEach((n) => n.classList.toggle('hover', n.dataset.key === k));
      const st = sg[k];
      center.innerHTML = strong
        ? st?.score != null
          ? `<small>${esc(t.name)}</small>
            <b style="color:${strengthColor(st.score)}">${st.label}</b>
            <span>${Math.round(st.acc * 100)}% first try · ${fmtSec(st.med)} median</span>
            <em>score ${st.score}/100 · last ${st.n} puzzles</em>`
          : `<small>${esc(t.name)}</small><span>${st?.n ?? 0}/${STRENGTH.min} puzzles played</span><em>Play more to see your strength here</em>`
        : `<small>${esc(t.name)}</small>
        <b style="color:${color}">${ringPct(cl / need)}%</b>
        <span>${cl} / ${need} sets cleared</span>
        <em>${((need - cl) * SET_SIZE).toLocaleString()} puzzles to go</em>`;
    };
    const reset = () => {
      hero.querySelectorAll('.hover').forEach((n) => n.classList.remove('hover'));
      center.innerHTML = centerDefault;
    };
    hero.querySelectorAll('[data-key]').forEach((n) => {
      n.addEventListener('mouseenter', () => show(n.dataset.key));
      n.addEventListener('mouseleave', reset);
      n.addEventListener('focus', () => show(n.dataset.key));
      n.addEventListener('blur', reset);
    });
    animateRings(hero);
  };
  renderRing();

  const byKey = Object.fromEntries(index.themes.map((t) => [t.key, t]));
  const placed = new Set(STAGES.flatMap((st) => stageGroups(st).flatMap(([, ks]) => ks)));
  const extra = index.themes.filter((t) => !placed.has(t.key)).map((t) => t.key);
  const solvedBy = {};
  for (const r of Object.values(progress.puzzles)) if (r.ok) solvedBy[r.k] = (solvedBy[r.k] || 0) + 1;
  const card = (t) => {
    const tp = store()[t.key];
    const frontier = tp?.frontier ?? 0;
    const done = frontier >= t.sets;
    const tot = totals[index.themes.indexOf(t)];
    const b = bandOfFlat(t, goFlat(t));
    const rungNo = t.bandSets.findIndex(([m]) => m === b.min) + 1;
    const segs = Array.from({ length: b.count }, (_, i) =>
      `<span class="seg ${done || i < b.n ? 'on' : i === b.n ? 'cur' : ''}"></span>`).join('');
    return el(`<a class="card ${tp ? 'started' : ''} ${done ? 'complete' : ''}" href="${hrefTheme(t.key)}">
      <div class="card-top">
        <span class="card-name">${esc(shortName(t))}</span>
        <span class="card-stars">★ ${tot.stars}<small>/${tot.sets * 3}</small></span>
      </div>
      <div class="card-rung">${done ? 'Complete' : themeCleared(t.key) ? 'Cleared' : shownRange(track, b)}</div>
      <div class="card-sub">${done ? 'Every stage cleared' : `Stage ${rungNo} of ${t.bands} · set ${b.n + 1} of ${b.count}`}</div>
      <div class="segs" title="Sets in this stage">${segs}</div>
      <div class="card-foot">
        <div class="bar"><div style="width:${pct(tot.cleared, tot.sets)}%"></div></div>
        <span>${pct(tot.cleared, tot.sets)}%</span>
      </div>
      <div class="card-meta">${tot.cleared}/${tot.sets} sets · ${(solvedBy[sessionKey(t.key)] || 0).toLocaleString()}/${t.puzzles.toLocaleString()} puzzles solved</div>
    </a>`);
  };
  const curStage = activeStage();
  STAGES.forEach((st, si) => {
    const groups = stageGroups(st).map(([label, ks], gi, arr) => [
      label,
      [...ks, ...(si === STAGES.length - 1 && gi === arr.length - 1 ? extra : [])].map((k) => byKey[k]).filter(Boolean),
    ]);
    const all = groups.flatMap(([, list]) => list);
    if (!all.length) return;
    const sets = sum(all.map((t) => needSets(t)));
    const cl = sum(all.map((t) => totals[index.themes.indexOf(t)].cleared));
    const stars = sum(all.map((t) => totals[index.themes.indexOf(t)].stars));
    const startedN = all.filter((t) => store()[t.key]).length;
    const openKey = `${track}:${si}`;
    const isOpen = openStages()[openKey] ?? si === curStage; // the tier you're on starts open
    const sec = el(`<section class="stage stage-${si + 1} ${isOpen ? '' : 'collapsed'}">
      <div class="stage-head" role="button" tabindex="0" aria-expanded="${isOpen}" title="Show or hide this tier's ${T().nounPl}">
        <div class="stage-badge">${miniRing(sets ? cl / sets : 0)}</div>
        <div class="stage-title">
          <div class="stage-kicker">${track === 'openings' ? 'Specialty' : `Tier ${si + 1}`}</div>
          <h2>${esc(st.name)}</h2>
          <p>${esc(st.blurb)}</p>
        </div>
        <div class="stage-stats">
          <div><b>${all.length}</b><small>${T().nounPl}</small></div>
          <div><b>${startedN}</b><small>started</small></div>
          <div><b>${cl}/${sets.toLocaleString()}</b><small>sets</small></div>
          <div><b>★ ${stars}</b><small>stars</small></div>
        </div>
        <span class="stage-chev" aria-hidden="true">▾</span>
        <div class="stage-bar"><div class="bar big"><div style="width:${pct(cl, sets)}%"></div></div><span>${ringPct(sets ? cl / sets : 0)}% complete</span></div>
      </div>
      <div class="stage-body"></div>
    </section>`);
    const body = sec.querySelector('.stage-body');
    for (const [label, list] of groups) {
      if (!list.length) continue;
      const sub = el(`<div class="stage-group"><h3>${label} <span class="h2-meta">${list.length}</span></h3><div class="grid"></div></div>`);
      list.forEach((t) => sub.querySelector('.grid').append(card(t)));
      body.append(sub);
    }
    const head = sec.querySelector('.stage-head');
    const toggle = () => {
      const open = sec.classList.toggle('collapsed') === false;
      head.setAttribute('aria-expanded', open);
      setOpenStage(openKey, open);
    };
    head.onclick = toggle;
    head.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    };
    page.append(sec);
  });
  $app.replaceChildren(page);
}

// Tier sections on the home page: the one you're on starts open, the others closed. Opening or
// closing one is remembered in this browser ({ 'tactics:1': true, ... }).
const OPEN_STAGES_KEY = 'tacticsLadder.stageOpen';
function openStages() {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_STAGES_KEY));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function setOpenStage(key, open) {
  try {
    localStorage.setItem(OPEN_STAGES_KEY, JSON.stringify({ ...openStages(), [key]: open }));
    localStorage.removeItem('tacticsLadder.openStages'); // the earlier list form
  } catch {}
}

// Shown on the Openings tab while the account is still loading (see route).
function showAccountLoading() {
  $app.replaceChildren(el('<div class="empty-card account-loading">Loading your account…</div>'));
}
// ---- Choose your specialty (Openings) -------------------------------------------------
// Records repertoire picks with when each slot was picked, so the latest pick wins when two devices'
// progress is merged (not whichever device happened to save last).
function pickSpecialty(picks) {
  const now = Date.now();
  progress.specialty = { ...(progress.specialty || {}), ...picks };
  progress.specialtyAt = { ...(progress.specialtyAt || {}), ...Object.fromEntries(Object.keys(picks).map((k) => [k, now])) };
}
// Set one slot of your specialty (or all of them) and refresh everything that depends on it.
function setSpecialty(slot, key) {
  pickSpecialty({ [slot]: key });
  saveProgress();
  refreshSpecialty();
  ringView.openings = undefined;
  renderStats();
}
const openingSets = (key) => Object.values(store('openings')[key]?.stars || {}).filter((x) => x > 0).length;
// ---- Openings home: your repertoire -------------------------------------------------
// Built around your specialty: one big card per pick (board, style, ladder progress, continue),
// your Openings rank, and every other opening to try.
const openingSolved = (key) => Object.values(progress.puzzles).filter((r) => r.ok > 0 && r.k === `op:${key}`).length;
function repCard(t, slot) {
  const tp = store('openings')[t.key];
  const cleared = openingSets(t.key);
  const stars = sum(Object.values(tp?.stars || {}));
  const frontier = goFlat(t);
  const done = (tp?.frontier ?? 0) >= t.sets;
  const b = bandOfFlat(t, frontier);
  const rungNo = t.bandSets.findIndex(([m]) => m === b.min) + 1;
  const solved = openingSolved(t.key);
  const need = needSets(t, 'openings');
  const p = pct(cleared, need);
  const cat = catalogs.openings;
  const swap = `<label class="rep-swap" title="Swap this pick">⇄<select data-slot="${slot.key}">${cat.themes.filter((o) => o.slot === slot.key).map((o) =>
    `<option value="${o.key}" ${o.key === t.key ? 'selected' : ''}>${styleOf(o.key)?.icon ?? ''} ${esc(o.opening)}${openingSets(o.key) ? ` · ${openingSets(o.key)} sets` : ''}</option>`).join('')}</select></label>`;
  const sub = STARTERS[t.key] ? STARTERS[t.key].nick : `<code>${esc(t.moves)}</code>`;
  const st = styleOf(t.key);
  return `<div class="rep-card" style="--c:${optColor(t)}">
    <div class="rep-top"><span class="rep-slot">${esc(slot.name)}</span>${swap}</div>
    <a class="rep-board" href="${hrefTheme(t.key, 'openings')}" title="Open the ${esc(t.name)} ladder">${openingDiagram(t)}</a>
    <div class="rep-title"><span class="starter-emblem"><i>${STARTERS[t.key]?.emblem ?? OPT_EMBLEM[t.key] ?? '♟'}</i></span>
      <div><b class="rep-name">${esc(t.opening)}</b><small>${sub}${st ? ` · <span style="color:${STARTER_COLORS[st.color]}">${st.icon} ${st.label}</span>` : ''}</small></div></div>
    <a class="rep-stage" href="${hrefTheme(t.key, 'openings')}">${done ? '<span>Ladder complete</span>' : `<span>${themeCleared(t.key) ? 'Cleared · ' : ''}Stage ${rungNo}/${t.bands} · Set ${b.n + 1}/${b.count}</span><b>${shownRange('openings', b)}</b>`}</a>
    <div class="rep-bar"><i style="width:${p > 0 ? Math.max(p, 1.5) : 0}%"></i></div>
    <div class="rep-nums"><span><b>${cleared}</b>/${need} sets</span><span>★ <b>${stars}</b></span><span><b>${solved.toLocaleString()}</b>/${t.puzzles.toLocaleString()} solved</span></div>
    ${done ? `<a class="btn rep-go" href="${hrefTheme(t.key, 'openings')}">View ladder</a>` : `<a class="btn primary rep-go" href="${hrefPlay(t.key, frontier, 'openings')}">${cleared || tp ? 'Continue solving' : 'Start solving'}</a>`}
  </div>`;
}
function emptyRepCard(slot) {
  // Not chosen yet: neutral grey, so it doesn't look like a red or blue (style) pick.
  return `<a class="rep-card empty" href="#/o/choose/${slot.key}" style="--c:var(--muted)">
    <div class="rep-slot">${SLOT_ICONS[slot.key] || '♟'} ${esc(slot.name)}</div>
    <div class="rep-empty-icon">?</div>
    <b class="starter-name">Choose your answer to ${slot.key === 'e4' ? '1.e4' : '1.d4'}</b>
    <span class="starter-tag">Pick the opening you play as Black to unlock its puzzles.</span>
    <span class="btn primary">Choose →</span>
  </a>`;
}
function showOpeningsHome() {
  const cat = catalogs.openings;
  const sp = progress.specialty || {};
  const mine = cat.slots.map((sl) => sp[sl.key] && cat.themes.find((t) => t.key === sp[sl.key])).filter(Boolean);
  const page = el(`<div class="home openings-home">
    <header class="page-head"><h1>Openings</h1><p>Clear a set with ${PASS_SCORE}/${SET_SIZE} first-try solves to unlock the next one.</p></header>
    ${startCard('openings')}
    ${calibrationCard('openings')}
    ${rankRoad()}
    <section class="rep-hero">
      ${startLink('openings')}
      <div class="rep-head">
        <div><h1>Your repertoire ${teamStyle(mine)}</h1>
          <p>Tactics from real games in the openings you play, from your side of the board. Get <b>${PASS_SCORE}/${SET_SIZE}</b> first try to clear a set.</p></div>
        <div class="rep-actions">
          <button type="button" class="btn" id="tryOthers">Explore other openings</button>
          <a class="btn" href="#/o/choose">Change repertoire</a>
        </div>
      </div>
      <div class="rep-grid">${cat.slots.map((slot) => {
        const t = sp[slot.key] && cat.themes.find((x) => x.key === sp[slot.key]);
        return t ? repCard(t, slot) : emptyRepCard(slot);
      }).join('')}</div>
    </section>
    <section class="try-others">
      <div class="try-head"><h2>Try other openings</h2>
        <p>Play any ladder without changing your repertoire. Progress is kept and counts toward your Openings rating.</p></div>
      ${cat.slots.map((slot) => {
        const opts = cat.themes.filter((t) => t.slot === slot.key && t.key !== sp[slot.key]);
        return `<div class="try-group"><h3>${SLOT_ICONS[slot.key] || ''} ${esc(slot.name)}</h3><div class="try-grid">${opts.map((t) => {
          const cl = openingSets(t.key);
          return `<a class="try-card" href="${hrefTheme(t.key, 'openings')}" style="--c:${optColor(t)}">
            ${openingDiagram(t)}
            <span class="try-name">${esc(t.opening)}</span>${styleBadge(t.key)}
            <span class="try-meta">${cl ? `${cl}/${needSets(t)} sets cleared` : `${t.puzzles.toLocaleString()} puzzles`}</span>
            <button type="button" class="btn ghost small" data-make-spec="${t.key}">${sp[slot.key] ? 'Swap in' : 'Make it my pick'}</button>
          </a>`;
        }).join('')}</div></div>`;
      }).join('')}
    </section>
  </div>`);
  page.querySelector('#tryOthers').onclick = () => page.querySelector('.try-others').scrollIntoView({ behavior: 'smooth', block: 'start' });
  page.querySelectorAll('.rep-swap select').forEach((sel) => {
    sel.onchange = () => {
      setSpecialty(sel.dataset.slot, sel.value);
      toast(`Repertoire updated: ${cat.themes.find((t) => t.key === sel.value).name}`);
      showOpeningsHome();
    };
  });
  page.querySelectorAll('[data-make-spec]').forEach((b) => {
    b.onclick = (e) => {
      e.preventDefault();
      const t = cat.themes.find((x) => x.key === b.dataset.makeSpec);
      setSpecialty(t.slot, t.key);
      toast(`${t.name} is now in your repertoire`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showOpeningsHome();
    };
  });
  $app.replaceChildren(page);
}
// One opening as White, one defence against 1.e4 and one against 1.d4. The Openings tab, its
// rating pool and its rank requirements all follow these. Progress in each opening is kept, so
// you can switch and come back.
// Pick your specialty like choosing a starter: red 1.e4, blue 1.d4, green 1.c4 / 1.Nf3, then your
// answers to 1.e4 (red) and 1.d4 (blue). Each pick asks "Go with it?" before it sticks.
const STARTER_COLORS = { red: '#e5484d', blue: '#3e8ef7', green: '#3fbf6b' };
const STARTERS = {
  w_e4: { color: 'red', emblem: '🔥', nick: 'The Attacker', tag: 'Open lines, fast development and sharp attacks on the king.' },
  w_d4: { color: 'blue', emblem: '🌊', nick: 'The Strategist', tag: 'Central control and steady pressure that builds until it breaks.' },
  w_flank: { color: 'green', emblem: '🌍', nick: 'The Universalist', tag: 'Flexible setups that fit any opponent and transpose into whatever suits you.' },
};
const SLOT_COLOR = { e4: 'red', d4: 'blue' };
// Every opening has a style, shown everywhere with the same color: aggressive (red), strategic
// (blue) or universal (green), so people can pick openings that fit how they like to play.
const STYLES = {
  aggressive: { label: 'Aggressive', icon: '🔥', color: 'red', blurb: 'sharp, attacking, tactical' },
  strategic: { label: 'Strategic', icon: '🌊', color: 'blue', blurb: 'solid structures and long-term plans' },
  universal: { label: 'Universal', icon: '🌍', color: 'green', blurb: 'flexible, fits any opponent' },
};
const OPENING_STYLE = {
  w_e4: 'aggressive', w_d4: 'strategic', w_flank: 'universal',
  b_e5: 'universal', b_sicilian: 'aggressive', b_french: 'strategic', b_caro: 'strategic',
  b_pirc: 'aggressive', b_alekhine: 'aggressive', b_scandi: 'universal',
  b_qgd: 'strategic', b_slav: 'strategic', b_qga: 'universal', b_kid: 'aggressive',
  b_nimzo: 'universal', b_grunfeld: 'aggressive', b_dutch: 'aggressive', b_benoni: 'aggressive',
};
const styleOf = (key) => STYLES[OPENING_STYLE[key]] ?? null;
const styleBadge = (key) => {
  const st = styleOf(key);
  return st ? `<span class="style-badge" style="--s:${STARTER_COLORS[st.color]}">${st.icon} ${st.label}</span>` : '';
};
const OPT_EMBLEM = {
  b_e5: '⚔️', b_sicilian: '🐉', b_french: '🛡️', b_caro: '🪨', b_pirc: '🦎', b_alekhine: '🐎', b_scandi: '⚡',
  b_qgd: '🏛️', b_slav: '🧱', b_qga: '🎁', b_kid: '👑', b_nimzo: '🧭', b_grunfeld: '💥', b_dutch: '🌷', b_benoni: '🌀',
};
const SLOT_ICONS = { white: '♔', e4: '♚', d4: '♛' };
const STEP_TEXT = [
  ['Choose your starter', 'Every Dojoer starts with one opening as White. Pick the one you play.'],
  ['Your answer to 1.e4', 'As Black, how do you meet 1.e4? Pick by style: aggressive, strategic or universal.'],
  ['Your answer to 1.d4', 'As Black, how do you meet 1.d4? Pick by style: aggressive, strategic or universal.'],
  ['Your repertoire', ''],
];
const optColor = (t) => STARTER_COLORS[styleOf(t.key)?.color ?? SLOT_COLOR[t.slot] ?? 'green'];
// A small static board of an opening's defining moves (e.g. 1.e4 c5), from the side you play,
// on your board and pieces, with the last move highlighted. Options with several lines
// ("1.c4 · 1.Nf3", "1.e4 d6 · 1.e4 g6") show the shared position with an arrow for each move.
const diagramCache = new Map();
const sanList = (line) => line.replace(/\d+\.(\.\.)?/g, ' ').trim().split(/\s+/);
function openingDiagram(t) {
  const [, dir, ext] = PIECES[progress.settings.pieces] ?? PIECES.standard;
  const [, bg] = BOARDS[progress.settings.board] ?? BOARDS.standard;
  const ck = `${t.key}:${dir}:${bg}`;
  if (diagramCache.has(ck)) return diagramCache.get(ck);
  const lines = t.moves.split(' · ').map(sanList);
  const play = (sans) => {
    const c = new Chess();
    const done = [];
    for (const san of sans) { try { done.push(c.move(san)); } catch { break; } }
    return { c, done };
  };
  let chess;
  let last = null;
  let arrows = [];
  if (lines.length > 1) {
    // Shared start, then one arrow per line's final move.
    const prefix = lines[0].slice(0, -1);
    chess = play(prefix).c;
    arrows = lines.map((l) => {
      const c = new Chess(chess.fen());
      try { return c.move(l.at(-1)); } catch { return null; }
    }).filter(Boolean);
  } else {
    const r = play(lines[0]);
    chess = r.c;
    last = r.done.at(-1) ?? null;
  }
  const flip = t.side === 'black';
  const files = 'abcdefgh';
  const xy = (sq) => {
    const f = files.indexOf(sq[0]);
    const r = Number(sq[1]);
    return [(flip ? 7 - f : f) + 0.5, (flip ? r - 1 : 8 - r) + 0.5];
  };
  let cells = '';
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = `${files[flip ? 7 - f : f]}${flip ? r + 1 : 8 - r}`;
      const p = chess.get(sq);
      const hl = last && (last.from === sq || last.to === sq);
      cells += `<span class="${hl ? 'hl' : ''}">${p ? `<img src="${ASSETS}/pieces/${dir}/${p.color}${p.type.toUpperCase()}${ext}" alt="">` : ''}</span>`;
    }
  }
  const svg = arrows.length ? `<svg class="mini-arrows" viewBox="0 0 8 8"><defs><marker id="ah-${t.key}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="2.6" markerHeight="2.6" orient="auto"><path d="M0,0 L10,5 L0,10 z"/></marker></defs>
    ${arrows.map((m) => {
      const [x1, y1] = xy(m.from);
      const [x2, y2] = xy(m.to);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ex = x2 - ((x2 - x1) / len) * 0.32;
      const ey = y2 - ((y2 - y1) / len) * 0.32;
      return `<line x1="${x1}" y1="${y1}" x2="${ex.toFixed(2)}" y2="${ey.toFixed(2)}" marker-end="url(#ah-${t.key})"/>`;
    }).join('')}</svg>` : '';
  const label = lines.map((l) => l.join(' ')).join(' or ');
  const html = `<span class="mini-board" style="background-image:url('${ASSETS}/backgrounds/${bg}')" aria-label="${esc(label)}">${cells}${svg}</span>`;
  diagramCache.set(ck, html);
  return html;
}
// "All aggressive", "Mostly strategic" or "A bit of everything" for a set of openings.
function teamStyle(team) {
  if (team.length < 2) return '';
  const counts = {};
  for (const t of team) { const k = OPENING_STYLE[t.key]; if (k) counts[k] = (counts[k] || 0) + 1; }
  const [top, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? [];
  if (!top) return '';
  const st = STYLES[top];
  const label = n === team.length ? `All ${st.label.toLowerCase()}` : n > 1 ? `Mostly ${st.label.toLowerCase()}` : 'A bit of everything';
  return `<span class="style-badge" style="--s:${STARTER_COLORS[n > 1 ? st.color : 'green']}">${n > 1 ? st.icon : '🎨'} ${label}</span>`;
}
// opts.slot: open on one pick only (e.g. 'e4' before your first Black puzzles); opts.want: the
// opening you clicked, offered straight away; opts.then: where to go once it's picked.
function showSpecialtyPicker(opts = {}) {
  const cat = catalogs.openings;
  const slots = cat.slots.map((sl) => sl.key);
  const pick = { ...(progress.specialty || {}) };
  const firstOpen = () => { const i = slots.findIndex((k) => !pick[k]); return i < 0 ? slots.length : i; };
  const focus = slots.includes(opts.slot) ? opts.slot : null;
  // Open on the first pick still missing (Black, once White is picked); all picked: from the start, to change them.
  let step = focus ? slots.indexOf(focus) : firstOpen() % slots.length;
  let pending = focus && opts.want ? opts.want : null; // option waiting for "Go with it?"
  let starterReady = null; // a fresh White pick: offer "Start training" / "Explore the openings"
  let styleFilter = null; // highlight one style on the Black steps
  const page = el('<div class="starter-page"></div>');
  const optsFor = (slot) => cat.themes.filter((t) => t.slot === slot);
  const meta = (k) => cat.themes.find((t) => t.key === k);

  const card = (t, big) => {
    const st = STARTERS[t.key];
    const sets = openingSets(t.key);
    const whiteStyle = pick.white && OPENING_STYLE[pick.white];
    const match = !st && whiteStyle && OPENING_STYLE[t.key] === whiteStyle;
    const dim = styleFilter && !st && OPENING_STYLE[t.key] !== styleFilter;
    return `<button type="button" class="starter ${big ? 'big' : ''} ${pick[t.slot] === t.key ? 'mine' : ''} ${dim ? 'dim' : ''}" data-key="${t.key}" style="--c:${optColor(t)}">
      ${match ? `<span class="style-match" title="Same style as your White opening">★ Matches your style</span>` : ''}
      <span class="starter-diagram">${openingDiagram(t)}</span>
      <span class="starter-title-row"><span class="starter-emblem"><i>${st?.emblem ?? OPT_EMBLEM[t.key] ?? '♟'}</i></span><b class="starter-name">${esc(t.opening)}</b></span>
      ${st ? `<em class="starter-nick">${st.nick}</em>` : `<code>${esc(t.moves)}</code>`}
      ${styleBadge(t.key)}
      <span class="starter-tag">${esc(st?.tag ?? t.blurb)}</span>
      <span class="starter-foot">${t.puzzles.toLocaleString()} puzzles${sets ? ` · ${sets} sets cleared` : ''}${pick[t.slot] === t.key ? ' · current pick' : ''}</span>
    </button>`;
  };

  const render = () => {
    let [title, sub] = STEP_TEXT[step];
    if (focus && step === slots.indexOf(focus)) {
      title = `Before your Black puzzles: ${cat.slots[step].name.replace(/^Against/, 'your answer to')}`;
      sub = `Pick the opening you play as Black against ${focus === 'e4' ? '1.e4' : '1.d4'} to unlock its puzzles. You can swap it any time.`;
    }
    if (starterReady) {
      const t = meta(starterReady);
      page.innerHTML = `<div class="starter-top"><h1 class="starter-title">${esc(t.opening)} is your starter!</h1>
          <p class="starter-sub">Jump straight into its puzzles (your first ones set your Openings rating), or look around first. You'll pick your Black openings when you get to Black puzzles.</p></div>
        <div class="starter-ready" style="--c:${optColor(t)}">${card(t, true)}
          <div class="ready-actions">
            <button type="button" class="btn primary big-go" id="startTraining">▶ Start training</button>
            <button type="button" class="btn ghost big-go" id="explore">Explore the openings</button>
          </div>
          <button type="button" class="link-btn" id="pickBlack">or choose my Black openings now</button></div>`;
      const saveWhite = () => {
        pickSpecialty({ white: t.key });
        saveProgress();
        refreshSpecialty();
        ringView.openings = undefined;
        renderStats();
      };
      page.querySelector('#startTraining').onclick = () => {
        saveWhite();
        // Before the Openings rating is placed, its puzzles are the placement ones (ladder puzzles don't count toward it).
        // Once the White placement puzzles are done, placement waits for the Black picks: train the ladder meanwhile.
        if (calibrationStatus('openings').open) return (location.hash = '#/placement/openings');
        const f = nextFlat(store('openings')[t.key], t.sets);
        location.hash = hrefPlay(t.key, f, 'openings');
      };
      page.querySelector('#explore').onclick = () => {
        saveWhite();
        if (location.hash === '#/o') route();
        else location.hash = '#/o';
      };
      page.querySelector('#pickBlack').onclick = () => { starterReady = null; step = firstOpen(); render(); };
      return;
    }
    const stepper = slots.map((k, i) => {
      const m = pick[k] && meta(pick[k]);
      return `<button type="button" class="st-dot ${i === step ? 'cur' : ''} ${m ? 'done' : ''}" data-step="${i}" style="--c:${m ? optColor(m) : 'var(--line)'}">
        <span>${m ? (STARTERS[m.key]?.emblem ?? OPT_EMBLEM[m.key] ?? '♟') : SLOT_ICONS[k]}</span><small>${m ? esc(m.opening) : esc(cat.slots[i].name)}</small></button>`;
    }).join('<i class="st-line"></i>');
    let body;
    if (step < slots.length) {
      const opts = optsFor(slots[step]);
      const ws = pick.white && styleOf(pick.white);
      const chips = step === 0 ? '' : `<div class="style-filter">
        ${ws ? `<span class="sf-hint">You open with <b>${esc(meta(pick.white).opening)}</b> ${styleBadge(pick.white)}</span>` : ''}
        <span class="sf-chips"><button type="button" data-style="" class="${!styleFilter ? 'on' : ''}">All</button>${Object.entries(STYLES).map(([k, v]) =>
          `<button type="button" data-style="${k}" class="${styleFilter === k ? 'on' : ''}" style="--s:${STARTER_COLORS[v.color]}">${v.icon} ${v.label}</button>`).join('')}</span></div>`;
      body = `${chips}<div class="starter-grid ${step === 0 ? 'trio' : ''}">${opts.map((t) => card(t, step === 0)).join('')}</div>`;
    } else {
      const team = slots.map((k) => meta(pick[k]));
      body = `<div class="starter-grid trio team">${team.map((t, i) => `<div class="team-slot"><small>${esc(cat.slots[i].name)}</small>${card(t, true)}
        <button type="button" class="btn ghost small" data-step="${i}">Change</button></div>`).join('')}</div>
        <div class="team-total">${teamStyle(team)} · ${sum(team.map((t) => t.puzzles)).toLocaleString()} puzzles in your specialty</div>
        <div class="team-actions"><button type="button" class="btn primary big-go" id="lockIn">Lock in my specialty →</button></div>`;
    }
    page.innerHTML = `
      <div class="starter-top">
        <div class="stepper">${stepper}<i class="st-line"></i><button type="button" class="st-dot ${step === slots.length ? 'cur' : ''} ${firstOpen() === slots.length ? 'done' : ''}" data-step="${slots.length}" style="--c:var(--accent)"><span>🎯</span><small>Your repertoire</small></button></div>
        <h1 class="starter-title">${title}</h1>
        ${sub ? `<p class="starter-sub">${sub}</p>` : ''}
        ${step < slots.length ? '<button type="button" class="btn ghost small" id="dojoPick">Let the Dojo decide</button>' : ''}
      </div>
      <div class="starter-body" style="--c:${step === 0 ? 'var(--accent)' : step < slots.length ? STARTER_COLORS[SLOT_COLOR[slots[step]]] : 'var(--accent)'}">${body}</div>
      ${pending ? (() => {
        const t = meta(pending);
        return `<div class="starter-confirm" style="--c:${optColor(t)}"><div class="sc-card">
          ${card(t, true)}
          <h2>Go with ${esc(t.opening)}?</h2>
          <div class="sc-actions"><button type="button" class="btn primary" id="yes">Yes, that's mine!</button>
            <button type="button" class="btn ghost" id="no">Let me look again</button></div></div></div>`;
      })() : ''}`;
    wire();
  };

  const wire = () => {
    page.querySelectorAll('[data-step]').forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.step);
        if (i === slots.length && firstOpen() < slots.length) return; // finish the picks first
        step = i; pending = null; styleFilter = null; render();
      };
    });
    page.querySelectorAll('.sf-chips button').forEach((b) => {
      b.onclick = () => { styleFilter = b.dataset.style || null; render(); };
    });
    page.querySelectorAll('.starter-body .starter').forEach((b) => {
      if (step >= slots.length) return;
      b.onclick = () => { pending = b.dataset.key; playSound('move'); render(); };
    });
    const yes = page.querySelector('#yes');
    if (yes) {
      yes.onclick = () => {
        const t = meta(pending);
        pick[t.slot] = t.key;
        pending = null;
        burst(optColor(t));
        if (focus === t.slot) {
          // Picked the one we asked for: save it and carry on to where you were going.
          pickSpecialty({ [t.slot]: t.key });
          saveProgress();
          refreshSpecialty();
          ringView.openings = undefined;
          renderStats();
          toast(`${t.name} unlocked!`);
          const dest = opts.want === t.key && opts.then ? opts.then : '#/o';
          if (location.hash === dest) route();
          else location.hash = dest;
          return;
        }
        // A missing pick saves right away, so leaving before "Lock in" doesn't lose it.
        if (progress.specialty?.white && !progress.specialty[t.slot]) setSpecialty(t.slot, t.key);
        if (t.slot === 'white' && !progress.specialty?.white && !pick.e4 && !pick.d4) {
          starterReady = t.key; // brand new: start training now, Black picks come later
          render();
          return;
        }
        step = firstOpen(); // next empty pick, or your repertoire once all three are chosen
        styleFilter = null;
        render();
      };
      page.querySelector('#no').onclick = () => { pending = null; render(); };
      page.querySelector('.starter-confirm').onclick = (e) => { if (e.target.classList.contains('starter-confirm')) { pending = null; render(); } };
    }
    const dojo = page.querySelector('#dojoPick');
    if (dojo) dojo.onclick = () => {
      let ticks = 0;
      const timer = setInterval(() => {
        for (const k of slots) { const o = optsFor(k); pick[k] = o[Math.floor(Math.random() * o.length)].key; }
        step = slots.length; pending = null; render();
        if (++ticks >= 12) { clearInterval(timer); playSound('move'); confetti(); }
      }, 90);
    };
    const lock = page.querySelector('#lockIn');
    if (lock) {
      lock.onclick = () => {
        pickSpecialty(Object.fromEntries(slots.map((k) => [k, pick[k]])));
        saveProgress();
        refreshSpecialty();
        ringView.openings = undefined;
        confetti();
        toast('Specialty locked in!');
        if (location.hash === '#/o') route();
        else location.hash = '#/o';
      };
    }
  };
  // A small burst of the pick's color.
  const burst = (color) => {
    const box = el('<div class="pick-burst"></div>');
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      box.append(el(`<i style="--dx:${Math.cos(a) * (120 + Math.random() * 80)}px;--dy:${Math.sin(a) * (120 + Math.random() * 80)}px;background:${color}"></i>`));
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 900);
  };
  render();
  $app.replaceChildren(page);
}

// ---- Keep training (route #/next): one tap to keep going -------------------------------------------
// Ten puzzles picked for you, a healthy mix of Openings, Middlegames and Endgames, plus up to two
// puzzles due for review. Each ladder puzzle is from the set around your rating in its theme (or
// further up, where you've already climbed), and weaker tabs and weaker themes come up more.
// Solving enough of a set here clears it on its ladder (clearFromRun).
const NEXT_TRACKS = ['openings', 'tactics', 'endgames'];
const wPick = (xs, w) => {
  const ws = xs.map(w);
  let r = Math.random() * sum(ws);
  for (let i = 0; i < xs.length; i++) if ((r -= ws[i]) < 0) return xs[i];
  return xs.at(-1);
};
// The tabs Keep training mixes: the ones you've been placed in (placement puzzles don't come from ladders).
const nextTracks = () => NEXT_TRACKS.filter((tr) => indexes[tr] && calibrationStatus(tr).done && !tabLocked(tr));
// The themes Keep training draws from in one tab: your repertoire for Openings; every theme within
// reach for Middlegames (all three tiers, evenly: see nextPuzzles) and Endgames.
function nextThemes(tr) {
  const was = track;
  setTrack(tr);
  try {
    catchUpPlacement(tr); // ladders start where your rating put you
    const r = liveLevel(tr);
    const all = tr === 'openings'
      ? [...new Set(Object.values(progress.specialty ?? {}))].filter((k) => k && themeMeta(k))
      : STAGES.flatMap((_, si) => stageKeys(si)).filter((k) => inReach(themeMeta(k), r));
    const fit = notEasy(all);
    const open = fit.filter((k) => !themeCleared(k));
    return open.length ? open : fit;
  } finally {
    setTrack(was);
  }
}
// More puzzles from a tab the further its rating is below your average: 1x at or above it, up to 3x.
function nextTrackWeights(trs) {
  // On the Dojo scale: the tabs' puzzle ratings run at different heights and can't be compared directly.
  const r = Object.fromEntries(trs.map((tr) => { const t = trackRating(tr); return [tr, { calibrated: t.calibrated, exact: dojoRating(tr, t.exact) }]; }));
  const rated = trs.filter((tr) => r[tr].calibrated);
  const mean = rated.length ? sum(rated.map((tr) => r[tr].exact)) / rated.length : 0;
  return Object.fromEntries(trs.map((tr) => [tr, r[tr].calibrated ? 1 + Math.min(2, Math.max(0, (mean - r[tr].exact) / 100)) : 1]));
}
// A theme's weight from its strength score (0 weak to 100 strong): 2.4x for the weakest, 0.4x for
// the strongest, a bit over 1x for themes without enough puzzles yet to tell.
const nextThemeWeight = (st) => (st?.score == null ? 1.2 : 0.4 + (100 - st.score) / 50);
// One unsolved puzzle from this theme, not already in this run: from the set around your rating in
// it (puzzles up to 50 below it; your tab rating until you've played the theme), or your ladder's
// next set when that's higher. Then the sets above, then the ones below.
async function nextPuzzleIn(tr, key, taken) {
  const theme = await loadTheme(key, tr);
  const total = theme.sets.length;
  const tp = store(tr)[key];
  const target = liveLevel(tr, key);
  let near = theme.sets.findIndex((st) => st.max > target - 50);
  if (near < 0) near = total - 1; // above the whole theme: its top set
  const from = Math.max(near, tp ? nextFlat(tp, total) : 0);
  const order = [...Array(total - from).keys()].map((i) => from + i).concat([...Array(from).keys()].reverse());
  for (const f of order) {
    const p = livePuzzles(theme.sets[f].puzzles).find((q) => !isSolved(q.id) && !taken.has(q.id));
    if (p) return { ...p, key, track: tr, flat: f };
  }
  return null;
}
// After a Keep training run: a set counts as cleared once PASS_SCORE of its puzzles are solved first
// try (here or anywhere), the same bar as playing it on its ladder, so the ladder moves up. Returns
// the sets cleared, for the result screen.
async function clearFromRun(puzzles) {
  const done = [];
  const seen = new Set();
  for (const p of puzzles) {
    if (p.flat == null || seen.has(`${p.track}:${p.key}:${p.flat}`)) continue;
    seen.add(`${p.track}:${p.key}:${p.flat}`);
    const theme = await loadTheme(p.key, p.track);
    const set = theme.sets[p.flat];
    const live = livePuzzles(set.puzzles);
    const score = live.filter((q) => isSolved(q.id)).length + (set.puzzles.length - live.length);
    const stars = starsFor(score);
    const tp = (store(p.track)[p.key] ??= { frontier: 0, stars: {}, start: 0 });
    const prev = tp.stars[p.flat] || 0;
    if (stars <= prev) continue;
    tp.stars[p.flat] = stars;
    if (tp.failed) delete tp.failed[p.flat];
    tp.frontier = lowestUncleared(tp, theme.sets.length);
    let bonus = 0;
    if (prev === 0) {
      bonus += SET_CLEAR_XP;
      done.push(`${theme.name} ${p.flat + 1}`);
      progress.recentClears = [...(progress.recentClears ?? []), { name: theme.name, track: p.track, set: p.flat + 1, stars, at: Date.now() }].slice(-5);
    }
    if (stars === 3) bonus += PERFECT_XP;
    recordSet(sessionKey(p.key, p.track), p.flat, set.min, score, stars, bonus);
  }
  return done;
}
// Clears any ladder set these puzzles belong to that now has PASS_SCORE first-try solves.
async function settleClears(puzzles) {
  const list = [];
  for (const p of puzzles) {
    const rec = p && puzzleRec(p.id);
    if (!rec) continue;
    const [tr, key] = splitKey(rec.k);
    if (!catalog(tr)?.themes.some((t) => t.key === key)) continue;
    const theme = await loadTheme(key, tr);
    const flat = p.key === key && p.flat != null ? p.flat : theme.sets.findIndex((st) => st.puzzles.some((x) => x.id === p.id));
    if (flat >= 0) list.push({ track: tr, key, flat });
  }
  return list.length ? clearFromRun(list) : [];
}
// Up to two puzzles due for review (longest overdue first) go into each run, so the review queue
// keeps moving without a separate warm-up.
const NEXT_REVIEWS = 2;
async function nextPuzzles() {
  const themes = Object.fromEntries(nextTracks().map((tr) => [tr, nextThemes(tr)]));
  let live = Object.keys(themes).filter((tr) => themes[tr].length);
  if (!live.length) return [];
  const due = livePuzzles((await Promise.all(dueIds().slice(0, NEXT_REVIEWS * 3).map(findPuzzle))).filter(Boolean)).slice(0, NEXT_REVIEWS);
  const tw = nextTrackWeights(live);
  // At least two from each tab, the rest by weight.
  const slots = Object.fromEntries(live.map((tr) => [tr, live.length > 1 ? 2 : 0]));
  for (let left = SET_SIZE - due.length - sum(Object.values(slots)); left > 0; left--) slots[wPick(live, (tr) => tw[tr])]++;
  const taken = new Set(due.map((p) => p.id));
  const byTrack = {};
  for (const tr of live) {
    const st = strengths(tr);
    const uses = {};
    const cap = Math.max(2, Math.ceil(slots[tr] / themes[tr].length)); // spread over the themes
    const out = (byTrack[tr] = []);
    while (out.length < slots[tr]) {
      const cands = themes[tr].filter((k) => (uses[k] ?? 0) < cap);
      if (!cands.length) break;
      // Middlegames: the three tiers come up equally often, however many themes each has.
      const inTier = (k) => (tr === 'tactics' ? cands.filter((x) => tacticTier(x) === tacticTier(k)).length : 1);
      const key = wPick(cands, (k) => nextThemeWeight(st[k]) / inTier(k));
      const p = await nextPuzzleIn(tr, key, taken);
      if (!p) { themes[tr] = themes[tr].filter((k) => k !== key); continue; }
      taken.add(p.id);
      uses[key] = (uses[key] ?? 0) + 1;
      out.push(p);
    }
  }
  // Rotate the tabs: never the same tab twice in a row while another still has puzzles.
  const run = [];
  let last = null;
  live = live.filter((tr) => byTrack[tr].length);
  while (live.length) {
    const others = live.filter((tr) => tr !== last);
    const tr = wPick(others.length ? others : live, (t) => byTrack[t].length);
    run.push(byTrack[tr].shift());
    last = tr;
    live = live.filter((t) => byTrack[t].length);
  }
  due.forEach((p, i) => run.splice(Math.min(run.length, 1 + i * 4), 0, p)); // 2nd and 6th
  return run;
}
async function startNextRun() {
  const trs = nextTracks();
  // Not placed anywhere yet: keep going means the next placement.
  if (!trs.length) {
    const tr = NEXT_TRACKS.find((t) => indexes[t] && !calibrationStatus(t).done) ?? 'openings';
    return void location.replace(`#/placement/${tr}`);
  }
  $app.replaceChildren(el('<div class="loading">Picking your next puzzles…</div>'));
  const pick = await nextPuzzles().catch(() => []);
  if (location.hash !== '#/next') return; // went somewhere else while loading
  if (!pick.length) {
    toast('Nothing left to pick right now. Choose a ladder to keep going.');
    return void location.replace('#');
  }
  cleanupBoard();
  playRun({
    mode: 'practice',
    puzzles: pick,
    backHref: '#',
    backLabel: 'Dashboard',
    head: '<h2>Keep training</h2>',
    finish: async (sum) => {
      const cleared = await clearFromRun(pick).catch(() => []);
      renderStats();
      runResult(sum, pick, {
        title: 'Set done',
        session: true,
        again: ['Keep training', () => startNextRun()],
        back: ['Dashboard', () => (location.hash = '#')],
        extra: cleared.length ? `<div class="solved-note">Cleared on your ladder: ${cleared.map(esc).join(', ')}</div>` : '',
      });
    },
  });
}

// ---- Custom (route #/custom): random puzzles from a range you choose ----------------
// Scopes: each tactics tier, all tactics, each openings group, all openings.
function practiceScopes() {
  const out = [];
  const tac = indexes.tactics;
  const tacKeys = (si) => {
    const st = TACTIC_STAGES[si];
    const keys = stageGroups(st).flatMap(([, ks]) => ks);
    if (si === TACTIC_STAGES.length - 1) {
      const placed = new Set(TACTIC_STAGES.flatMap((x) => stageGroups(x).flatMap(([, ks]) => ks)));
      keys.push(...tac.themes.filter((t) => !placed.has(t.key)).map((t) => t.key));
    }
    return keys.filter((k) => tac.themes.some((t) => t.key === k));
  };
  const range = (tr, keys) => {
    const ms = keys.map((k) => catalog(tr).themes.find((t) => t.key === k));
    return [Math.floor(dojoRating(tr, Math.min(...ms.map((t) => t.min))) / 10) * 10, Math.ceil(dojoRating(tr, Math.max(...ms.map((t) => t.max))) / 10) * 10];
  };
  // Everything: every puzzle in every tab. Picks are a whole tab ('openings') or one theme in a
  // tab ('openings|b_sicilian'), so you can mix e.g. Sicilian + Benoni + Fork + Knight endgames.
  const parts = [['openings', catalogs.openings?.themes], ['tactics', tac.themes], ['endgames', indexes.endgames?.themes]]
    .filter(([, ts]) => ts?.length).map(([tr, ts]) => ({ track: tr, keys: ts.map((t) => t.key) }));
  // Tactics themes come in their three tiers; a whole tier is picked as 'tactics~0' (Basic) etc.
  const tacPart = parts.find((pt) => pt.track === 'tactics');
  if (tacPart) tacPart.tiers = TACTIC_STAGES.map((st, si) => ({ id: `tactics~${si}`, name: st.name, keys: tacKeys(si) }));
  const allRanges = parts.map((pt) => range(pt.track, pt.keys));
  out.push({
    id: 'all', label: 'All puzzles (openings, middlegames, endgames)', mixed: true, track: null, parts,
    keys: parts.flatMap((pt) => [pt.track, ...(pt.tiers ?? []).map((t) => t.id), ...pt.keys.map((k) => `${pt.track}|${k}`)]), range: [Math.min(...allRanges.map((r) => r[0])), Math.max(...allRanges.map((r) => r[1]))],
  });
  TACTIC_STAGES.forEach((st, si) => {
    const keys = tacKeys(si);
    out.push({ id: `t${si}`, label: st.name, track: 'tactics', keys, range: range('tactics', keys) });
  });
  const allT = tac.themes.map((t) => t.key);
  out.push({ id: 'tall', label: 'All tactics', track: 'tactics', keys: allT, range: range('tactics', allT) });
  if (indexes.openings?.themes.length) {
    const keys = indexes.openings.themes.map((t) => t.key);
    out.push({ id: 'o-spec', label: 'Your repertoire', track: 'openings', keys, range: range('openings', keys) });
  }
  if (catalogs.openings?.themes.length) {
    const all = catalogs.openings.themes.map((t) => t.key);
    out.push({ id: 'o-all', label: 'All openings', track: 'openings', keys: all, range: range('openings', all) });
  }
  for (const tr of ['endgames']) {
    if (!indexes[tr]) continue;
    const all = indexes[tr].themes.map((t) => t.key);
    if (tr === 'endgames') out.push({ id: 'eall', label: 'All endgames', track: tr, keys: all, range: range(tr, all) });
    for (const g of indexes[tr].groups) {
      const keys = indexes[tr].themes.filter((t) => t.group === g.key).map((t) => t.key);
      const label = tr === 'openings' ? `${g.name} (openings)` : g.name;
      out.push({ id: `${tr[0]}-${g.key}`, label, track: tr, keys, range: range(tr, keys) });
    }
  }
  return out;
}
// The Range dropdown: All puzzles first, then a group per tab with its "All ..." option on top.
function scopeOptions(scopes) {
  const opt = (sc) => `<option value="${sc.id}">${esc(sc.label)} · ${sc.range[0]}–${sc.range[1]}</option>`;
  const groups = Object.keys(TRACKS).map((tr) => {
    const list = scopes.filter((sc) => sc.track === tr);
    const all = list.filter((sc) => /^All /.test(sc.label));
    const rest = list.filter((sc) => !all.includes(sc));
    return list.length ? `<optgroup label="${TRACKS[tr].label}">${[...all, ...rest].map(opt).join('')}</optgroup>` : '';
  });
  return scopes.filter((sc) => sc.mixed).map(opt).join('') + groups.join('');
}
async function loadPool(scope, picked = []) {
  if (scope.mixed) {
    // Everything: picked = whole tabs and/or single themes (none = all of them).
    const lists = await Promise.all(scope.parts.map((pt) => {
      const inTier = new Set((pt.tiers ?? []).filter((t) => picked.includes(t.id)).flatMap((t) => t.keys));
      const keys = !picked.length || picked.includes(pt.track) ? pt.keys : pt.keys.filter((k) => inTier.has(k) || picked.includes(`${pt.track}|${k}`));
      return keys.length ? loadPool({ track: pt.track, keys }) : [];
    }));
    // Some puzzles are in more than one tab (e.g. a fork from a Sicilian game); keep each once.
    const seen = new Set();
    return lists.flat().filter((p) => !seen.has(p.id) && seen.add(p.id));
  }
  const keys = picked.length ? picked : scope.keys;
  const themes = await Promise.all(keys.map((k) => loadTheme(k, scope.track)));
  return themes.flatMap((t) => t.sets.flatMap((st) => livePuzzles(st.puzzles).map((p) => ({ ...p, key: t.key, track: scope.track }))));
}
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
async function showPractice() {
  const scopes = practiceScopes();
  const ps = (progress.settings.practice ??= { scope: 'all', themes: [], min: 100, max: 2300, unsolved: true, dojo: 1 });
  // Ranges saved before puzzle ratings moved to the Dojo scale.
  if (!ps.dojo) {
    const tr = scopes.find((sc) => sc.id === ps.scope)?.track ?? 'tactics';
    Object.assign(ps, { min: ps.min <= 400 ? 100 : shownEdge(tr, ps.min), max: ps.max >= 2500 ? 2300 : shownEdge(tr, ps.max), dojo: 1 });
  }
  if (!Array.isArray(ps.themes)) ps.themes = ps.theme ? [ps.theme] : []; // older saves had one theme
  const page = el(`<div class="practice-page">
    <div class="sessions-head"><h1>Custom</h1></div>
    <p class="page-intro">Random puzzles from any range, ten at a time. Everything you solve here counts toward your
      unique puzzles solved and is marked as done in its ladder set.</p>
    <section class="panel practice-form">
      <label>Range of puzzles <select id="pScope">${scopeOptions(scopes)}</select></label>
      <div class="theme-pick"><span class="tp-label"><span id="pPickLabel">Themes</span> <small>pick one or more · none picked = all</small></span><div class="chips pick" id="pThemes"></div></div>
      <div class="rating-range">
        <label>Puzzle rating from <input id="pMin" type="number" step="50"></label>
        <label>to <input id="pMax" type="number" step="50"></label>
      </div>
      <label class="check"><input id="pUnsolved" type="checkbox"> Only puzzles I haven't solved yet</label>
      <div class="pool-count" id="pCount">Counting puzzles…</div>
      <div class="controls"><button class="btn primary" id="pStart" disabled>Start solving</button></div>
    </section>
  </div>`);
  $app.replaceChildren(page);
  const $scope = page.querySelector('#pScope');
  const $themes = page.querySelector('#pThemes');
  let chosen = new Set();
  let touched = false;
  // Any change you make (range, themes, ratings, the unsolved box) marks the settings to keep.
  const form = page.querySelector('.practice-form');
  for (const ev of ['input', 'change']) form.addEventListener(ev, () => (touched = true), true);
  form.addEventListener('click', (e) => { if (e.target.closest('#pThemes button')) touched = true; }, true);
  const $min = page.querySelector('#pMin');
  const $max = page.querySelector('#pMax');
  const $uns = page.querySelector('#pUnsolved');
  const $count = page.querySelector('#pCount');
  const $start = page.querySelector('#pStart');
  const scopeOf = () => scopes.find((sc) => sc.id === $scope.value) ?? scopes[0];
  let pool = [];
  let filtered = [];
  let token = 0;
  const fillThemes = () => {
    const sc = scopeOf();
    page.querySelector('#pPickLabel').textContent = 'Themes';
    if (sc.mixed) return fillMixed(sc);
    const chipName = (k) => (sc.mixed ? TRACKS[k].label : shortName(catalog(sc.track).themes.find((t) => t.key === k)));
    $themes.innerHTML = `<button type="button" class="chip-btn ${chosen.size ? '' : 'on'}" data-k="">All ${sc.mixed ? 'tabs' : sc.keys.length}</button>` +
      sc.keys.map((k) => `<button type="button" class="chip-btn ${chosen.has(k) ? 'on' : ''}" data-k="${k}">${esc(chipName(k))}</button>`).join('');
    $themes.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        if (!b.dataset.k) chosen.clear();
        else if (chosen.has(b.dataset.k)) chosen.delete(b.dataset.k);
        else chosen.add(b.dataset.k);
        fillThemes();
        reload();
      };
    });
  };
  // All puzzles: one row per tab, with its own "All ..." chip; mix any themes from any tab.
  // Every tab's theme list (and each Middlegames tier) starts closed behind a "Choose themes"
  // button that shows how many you've picked inside.
  const openTabs = new Set();
  const openTiers = new Set();
  const fillMixed = (sc) => {
    const chip = (k, label, on) => `<button type="button" class="chip-btn ${on ? 'on' : ''}" data-k="${esc(k)}">${esc(label)}</button>`;
    $themes.innerHTML = `<div class="mix-row">${chip('', 'Everything', !chosen.size)}</div>` + sc.parts.map((pt) => {
      const whole = chosen.has(pt.track);
      const names = catalog(pt.track).themes;
      const picked = pt.keys.filter((k) => chosen.has(`${pt.track}|${k}`)).length + (pt.tiers ?? []).filter((t) => chosen.has(t.id)).length;
      const open = openTabs.has(pt.track);
      return `<div class="mix-tab-block ${open ? 'open' : ''}">
        <div class="mix-row"><span class="mix-tab">${TRACKS[pt.track].label}</span>${chip(pt.track, `All ${TRACKS[pt.track].label.toLowerCase()}`, whole)}
          <button type="button" class="mix-more" data-tab="${pt.track}" aria-expanded="${open}">${picked ? `${picked} picked` : 'Choose themes'} <small>(${pt.keys.length})</small> <span class="mix-chev">▾</span></button></div>
        ${!open ? '' : pt.tiers
          ? pt.tiers.map((tier) => {
            const all = !whole && chosen.has(tier.id);
            const tOpen = openTiers.has(tier.id);
            const tPicked = tier.keys.filter((k) => chosen.has(`${pt.track}|${k}`)).length;
            return `<div class="mix-tier ${tOpen ? 'open' : ''}"><span class="mix-tier-name">${esc(tier.name.replace(/ Tactics$/, ''))}</span>${chip(tier.id, `All ${tier.name.toLowerCase()}`, all)}
              <button type="button" class="mix-more" data-tier="${tier.id}" aria-expanded="${tOpen}">${tPicked ? `${tPicked} picked` : 'Choose themes'} <small>(${tier.keys.length})</small> <span class="mix-chev">▾</span></button>${
              tOpen ? `<div class="mix-tier-themes">${tier.keys.map((k) => chip(`${pt.track}|${k}`, shortName(names.find((t) => t.key === k)), !whole && !all && chosen.has(`${pt.track}|${k}`))).join('')}</div>` : ''}</div>`;
          }).join('')
          : `<div class="mix-row mix-themes">${pt.keys.map((k) => chip(`${pt.track}|${k}`, shortName(names.find((t) => t.key === k)), !whole && chosen.has(`${pt.track}|${k}`))).join('')}</div>`}
      </div>`;
    }).join('');
    $themes.querySelectorAll('.mix-more').forEach((b) => {
      b.onclick = () => {
        const set = b.dataset.tier ? openTiers : openTabs;
        const id = b.dataset.tier ?? b.dataset.tab;
        if (set.has(id)) set.delete(id);
        else set.add(id);
        fillMixed(sc);
      };
    });
    $themes.querySelectorAll('button[data-k]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.k;
        const tiers = sc.parts.find((pt) => pt.tiers)?.tiers ?? [];
        if (!k) chosen.clear();
        else if (k.includes('~')) {
          // A whole tier replaces its single themes (and the whole tab), and the other way round.
          const tier = tiers.find((t) => t.id === k);
          const had = chosen.has(k);
          chosen.delete('tactics');
          for (const key of tier.keys) chosen.delete(`tactics|${key}`);
          if (had) chosen.delete(k);
          else chosen.add(k);
        } else if (!k.includes('|')) {
          // A whole tab replaces its tiers and single themes, and the other way round.
          const had = chosen.has(k);
          for (const x of [...chosen]) if (x.startsWith(`${k}|`) || x.startsWith(`${k}~`)) chosen.delete(x);
          if (had) chosen.delete(k);
          else chosen.add(k);
        } else {
          const [tr, key] = k.split('|');
          chosen.delete(tr);
          const tier = tiers.find((t) => t.keys.includes(key));
          if (tier) chosen.delete(tier.id);
          if (chosen.has(k)) chosen.delete(k);
          else chosen.add(k);
        }
        fillThemes();
        reload();
      };
    });
  };
  const refilter = () => {
    const lo = Number($min.value) || 0;
    const hi = Number($max.value) || 9999;
    const inRange = pool.filter((p) => { const v = dojoRating(p.track, p.rating); return v >= lo && v < hi; });
    filtered = $uns.checked ? inRange.filter((p) => !isSolved(p.id)) : inRange;
    const done = inRange.length - inRange.filter((p) => !isSolved(p.id)).length;
    $count.innerHTML = `<b>${inRange.length.toLocaleString()}</b> puzzles in range · <b>${done.toLocaleString()}</b> solved · <b>${(inRange.length - done).toLocaleString()}</b> to go`;
    $start.disabled = filtered.length === 0;
    $start.textContent = filtered.length ? 'Start solving' : 'Nothing left in this range';
    // Saved only once you change something, so opening the page never overwrites your last choice.
    if (!touched) return;
    Object.assign(ps, { scope: $scope.value, themes: [...chosen], min: lo, max: hi, unsolved: $uns.checked, dojo: 1 });
    delete ps.theme;
    saveProgress();
  };
  const reload = async () => {
    const my = ++token;
    $count.textContent = 'Loading puzzles…';
    $start.disabled = true;
    const p2 = await loadPool(scopeOf(), [...chosen]);
    if (my !== token) return;
    pool = p2;
    refilter();
  };
  $scope.value = scopes.some((sc) => sc.id === ps.scope) ? ps.scope : scopes[0].id;
  chosen = new Set(ps.themes.filter((k) => scopeOf().keys.includes(k)));
  fillThemes();
  $min.value = ps.min;
  $max.value = ps.max;
  $uns.checked = ps.unsolved;
  $scope.onchange = () => {
    chosen = new Set();
    fillThemes();
    [$min.value, $max.value] = scopeOf().range;
    reload();
  };
  $min.oninput = $max.oninput = refilter;
  $uns.onchange = refilter;
  $start.onclick = () => startPracticeRun(scopeOf(), filtered);
  reload();
}
// A pick in All puzzles: 'tactics' -> "All tactics", 'endgames|knightEndgame' -> "Knight Endgames".
function mixName(k) {
  if (k.includes('~')) return `All ${TACTIC_STAGES[Number(k.split('~')[1])]?.name.toLowerCase() ?? 'tactics'}`;
  const [tr, key] = k.split('|');
  return key ? themeName(sessionKey(key, tr)) : `All ${TRACKS[tr]?.label.toLowerCase() ?? tr}`;
}
function startPracticeRun(scope, candidates) {
  const ps = progress.settings.practice;
  const pick = shuffle(candidates.slice()).slice(0, SET_SIZE).sort((a, b) => a.rating - b.rating);
  cleanupBoard();
  playRun({
    mode: 'practice',
    puzzles: pick,
    backHref: '#/custom',
    backLabel: 'Custom settings',
    head: `<h2>Custom</h2><div class="set-sub">${esc(scope.label)}${ps.themes.length ? ` · ${ps.themes.slice(0, 3).map((k) => esc(scope.mixed ? mixName(k) : themeName(sessionKey(k, scope.track)))).join(', ')}${ps.themes.length > 3 ? ` +${ps.themes.length - 3} more` : ''}` : ''} · ${ps.min}–${ps.max}${ps.unsolved ? ' · unsolved only' : ''}</div>`,
    rule: 'Random puzzles. Solving one marks it done in its ladder set too.',
    finish: (sum) => runResult(sum, pick, {
      title: 'Custom run done',
      again: ['Another 10', () => startPracticeRun(scope, candidates.filter((p) => !(ps.unsolved && isSolved(p.id))))],
      back: ['Change range', () => (location.hash = '#/custom')],
    }),
  });
}
// Result panel for Practice and Review runs.
function runResult(r, puzzles, { title, again, back, extra = '', session = false, practice = false, perf = true }) {
  cleanupBoard();
  loadFeed();
  const score = r.results.filter(Boolean).length;
  const xpb = xpBar(r.snapAtStart);
  const changes = ratingChanges(r.snapAtStart, xpb.tr);
  if (score === puzzles.length && puzzles.length >= 5) confetti();
  const panel = el(`<div class="result ${score >= puzzles.length * 0.8 ? 'pass' : ''}">
    <div class="result-card">
      <h1>${title}</h1>
      <div class="result-score"><b>${score}</b>/${puzzles.length}</div>
      ${resultListHtml(puzzles, r.results, r.puzzleMs)}
      <div class="controls center"></div>
      <div class="result-time">
        ${practice || !perf ? '' : perfTile(puzzles, r.results)}
        <div><b>${fmtClock(r.runMs)}</b><small>set time</small></div>
        <div><b>${fmtSec(sum(r.puzzleMs) / Math.max(1, r.puzzleMs.length))}</b><small>avg / puzzle</small></div>
        ${practice ? '' : `<div><b>${r.newlySolved}</b><small>new solves</small></div>`}
      </div>
      ${practice ? '' : xpb.html}
      ${practice ? '' : changes}
      ${extra}
      ${session ? sessionResultHtml() : ''}
    </div>
  </div>`);
  const ctr = panel.querySelector('.controls');
  for (const [label, fn, cls] of [[...again, 'primary'], [...back, 'ghost']]) {
    const b = el(`<button class="btn ${cls}">${label}</button>`);
    b.onclick = fn;
    ctr.append(b);
  }
  wireResultList(panel, puzzles, r.results);
  $app.replaceChildren(panel);
  if (!practice) xpb.play(panel);
}
// Under a set's results: the whole session so far (30+ minutes idle starts a new one).
function sessionResultHtml() {
  const s = currentSession(false);
  if (!s?.attempts.length) return '';
  const a = s.attempts;
  const ok = a.filter((x) => x[2]).length;
  const sets = new Set(a.map((x) => x[5]?.run).filter(Boolean)).size;
  return `<div class="result-session">
      <div class="rs-head">This session</div>
      <div class="result-time">
        <div><b>${sets}</b><small>${sets === 1 ? 'set' : 'sets'}</small></div>
        <div><b>${a.length}</b><small>puzzles</small></div>
        <div><b>${Math.round((ok / a.length) * 100)}%</b><small>first try</small></div>
        <div><b>${fmtClock(s.end - s.start)}</b><small>time</small></div>
      </div>
    </div>`;
}

// ---- Placement test (route #/placement) ------------------------------------------------
// Optional: 20 Tactics puzzles that adapt to you (a solve brings a harder one, a miss an easier
// one), mixed across the three tiers. The result is a performance rating; your rating start
// becomes that minus 200 (Rating start), above or below your cohort start. Its puzzles don't
// count as rating games. You can take it once a week; the latest result counts.
const PLACEMENT = {
  n: 20,
  everyMs: 7 * 24 * 3600e3,
  keys: ['fork', 'pin', 'hangingPiece', 'mateIn1', 'deflection', 'attraction', 'capturingDefender', 'mateIn2',
    'clearance', 'intermezzo', 'quietMove', 'mateIn3'],
};
// The weekly limit counts deleted tests too, so deleting one doesn't open a retake.
const lastPlacementAt = () => Math.max(-Infinity, progress.placement?.at ?? -Infinity, ...(progress.placements ?? []).map((t) => t.at), ...(progress.placementsDeleted ?? []));
const placementWait = () => Math.max(0, lastPlacementAt() + PLACEMENT.everyMs - Date.now());
const placementOpen = () => placementWait() === 0;
function placementCard() {
  if (track !== 'tactics') return '';
  const cohort = progress.seed?.cohort ?? cloud.cohort;
  if (progress.placement) {
    // Taken before: your placement rating, with past results and a retake once a week has passed.
    const pl = progress.placement;
    const wait = placementWait();
    const days = Math.ceil(wait / (24 * 3600e3));
    const when = new Date(pl.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `<section class="placement-done">
      <div class="pd-main">
        <div class="pd-label">Placement rating</div>
        <div class="pd-rating">${shownRating('tactics', pl.perf)}</div>
        <div class="pd-sub">${pl.score}/${pl.n} solved · ${esc(when)}</div>
      </div>
      <div class="pd-actions">
        <a class="btn ghost small" href="#/placement-history">Past results</a>
        ${wait ? `<span class="pd-wait">Retake in ${days} day${days === 1 ? '' : 's'}</span>` : '<a class="btn primary small" href="#/placement">Retake</a>'}
      </div>
    </section>`;
  }
  return `<section class="placement-card">
    <div class="pc-text">
    <h2>Placement test <small>Optional</small></h2>
    <p>Your puzzle rating starts at <b>${seedRating()}</b>${cohort ? `, the low end of your cohort (${esc(cohort)})` : ''}. Take ${PLACEMENT.n} puzzles to check it: your start moves up if you do well and down if they're hard for you. You can take it once a week.</p>
    </div>
    <a class="btn primary" href="#/placement">Take the test</a>
  </section>`;
}
// Every placement test taken (older saves only kept the latest one).
const placementDeleted = () => new Set(progress.placementsDeleted ?? []);
const placementHistory = () => {
  const gone = placementDeleted();
  const list = progress.placements?.length ? progress.placements : progress.placement ? [progress.placement] : [];
  return list.filter((t) => !gone.has(t.at));
};
// Delete one test: ratings are recomputed without it, and it stays deleted on your other devices.
function deletePlacement(at) {
  (progress.placementsDeleted ??= []).push(at);
  progress.placements = (progress.placements ?? (progress.placement ? [progress.placement] : [])).filter((t) => t.at !== at);
  const latest = progress.placements.at(-1);
  if (latest) {
    const { puzzles, ...rest } = latest;
    progress.placement = rest;
  } else delete progress.placement;
  engineCache = { n: -1 };
  for (const t of Object.keys(TRACKS)) ensureStart(t, true);
  saveProgress();
  renderStats();
}
function showPlacementHistory() {
  const h = placementHistory();
  const page = el(`<div class="practice-page">
    <div class="sessions-head"><h1>Placement tests</h1></div>
    <p class="page-intro">Every placement test you've taken. The latest one sets the starting rating for tabs you
      haven't played; deleting a test recomputes your ratings without it.</p>
    <section class="panel">${h.length
      ? `<table class="theme-table placement-table wide"><thead><tr><th>Date</th><th>Score</th><th>Performance</th><th>Start it gave</th><th></th></tr></thead><tbody>
        ${[...h].reverse().map((t) => `<tr><td>${new Date(t.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</td>
          <td>${t.score}/${t.n}</td><td>${shownRating('tactics', t.perf)}</td><td>${placementStart(t.perf)}</td>
          <td><button type="button" class="btn ghost small pl-del" data-at="${t.at}">Delete</button></td></tr>`).join('')}
        </tbody></table>`
      : '<div class="empty-card">No placement tests yet.</div>'}
      <div class="controls"><a class="btn" href="#/m">Back to Middlegames</a>${placementOpen() ? ' <a class="btn primary" href="#/placement">Take a placement test</a>' : ''}</div>
    </section>
  </div>`);
  $app.replaceChildren(page);
  page.querySelectorAll('.pl-del').forEach((b) => {
    b.onclick = () => {
      if (!b.classList.contains('sure')) {
        b.classList.add('sure');
        b.textContent = 'Sure? Delete';
        return;
      }
      deletePlacement(Number(b.dataset.at));
      toast('Placement test deleted');
      showPlacementHistory();
    };
  });
}
function placementTable() {
  const h = placementHistory();
  if (!h.length) return '';
  return `<table class="theme-table placement-table"><thead><tr><th>Date</th><th>Score</th><th>Performance</th></tr></thead><tbody>
    ${[...h].reverse().map((t) => `<tr><td>${new Date(t.at).toLocaleDateString()}</td><td>${t.score}/${t.n}</td><td>${shownRating('tactics', t.perf)}</td></tr>`).join('')}
  </tbody></table>`;
}
// The rating that best explains the results: the maximum-likelihood Elo performance.
function performanceRating(games) {
  let best = RATING_FLOOR;
  let bestLl = -Infinity;
  const top = Math.max(...games.map(([r]) => r)) + 400;
  for (let x = 0; x <= top; x += 5) {
    let ll = 0;
    for (const [r, ok] of games) {
      const e = eloExpected(x, r);
      ll += Math.log(ok ? e : 1 - e);
    }
    if (ll > bestLl) { bestLl = ll; best = x; }
  }
  return best;
}
async function showPlacement() {
  if (!placementOpen()) {
    const pl = progress.placement;
    const days = Math.ceil(placementWait() / (24 * 3600e3));
    $app.replaceChildren(el(`<div class="result"><div class="result-card">
      <h1>Placement test done</h1>
      ${pl ? `<p>You scored <b>${pl.score}/${pl.n}</b> (performance ${shownRating('tactics', pl.perf)}). Your puzzle ratings start at <b>${seedRating()}</b>.</p>` : ''}
      <p>You can take it again in ${days} day${days === 1 ? '' : 's'}.</p>
      ${placementTable()}
      <div class="controls center"><a class="btn" href="#/placement-history">All results</a> <a class="btn primary" href="#/m">Back to Middlegames</a></div></div></div>`));
    return;
  }
  $app.replaceChildren(el('<div class="loading">Loading the placement test…</div>'));
  const pool = (await Promise.all(PLACEMENT.keys.map((k) => loadTheme(k, 'tactics').catch(() => null))))
    .filter(Boolean)
    .flatMap((t) => t.sets.flatMap((st) => livePuzzles(st.puzzles).map((p) => ({ ...p, key: t.key, track: 'tactics' }))));
  const used = new Set();
  const nearest = (target) => {
    const free = pool.filter((p) => !used.has(p.id));
    free.sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
    const p = shuffle(free.slice(0, 15))[0];
    used.add(p.id);
    return p;
  };
  const lo = Math.min(...pool.map((p) => p.rating));
  const hi = Math.max(...pool.map((p) => p.rating));
  const clampR = (r) => Math.min(hi, Math.max(lo, r));
  // Start just under your cohort start; each answer moves the target by a shrinking step.
  let target = clampR(seedRating() - 100);
  let step = 250;
  const puzzles = [nearest(target)];
  // Placeholders until picked (their own ids, so the pips don't show them as solved before).
  for (let i = 1; i < PLACEMENT.n; i++) puzzles.push({ ...puzzles[0], id: `placement-${i}` });
  cleanupBoard();
  playRun({
    mode: 'placement',
    puzzles,
    backHref: '#',
    backLabel: 'Middlegames',
    head: '<h2>Placement test</h2><div class="set-sub">20 puzzles that adapt to you</div>',
    rule: "Puzzles get harder after a solve and easier after a miss. They don't count toward your rating.",
    pick: (idx, results, played) => {
      target = clampR(target + (results[idx - 1] ? step : -step));
      step = Math.max(60, Math.round(step * 0.8));
      return nearest(target);
    },
    finish: (r) => {
      const games = puzzles.map((p, i) => [p.rating, !!r.results[i]]);
      const score = r.results.filter(Boolean).length;
      progress.placement = { perf: performanceRating(games), score, n: puzzles.length, at: Date.now() };
      // Every result is kept (the latest one sets the rating start), with the puzzles played.
      (progress.placements ??= []).push({
        ...progress.placement,
        puzzles: puzzles.map((p, i) => [p.id, p.rating, r.results[i] ? 1 : 0]),
      });
      engineCache = { n: -1 };
      // Tabs you haven't played yet move their starting place to the new rating start.
      for (const t of Object.keys(TRACKS)) ensureStart(t, true);
      saveProgress();
      renderStats();
      runResult(r, puzzles, {
        title: 'Placement test done',
        perf: false, // its own performance is below
        extra: `<p class="solved-note">Performance ${shownRating('tactics', progress.placement.perf)} · ${trackRating('tactics').games
          ? `your Middlegames rating is now <b>${trackRating('tactics').shown}</b>`
          : `your puzzle ratings start at <b>${seedRating()}</b>`}.</p>${placementHistory().length > 1 ? placementTable() : ''}`,
        again: ['Back to Middlegames', () => (location.hash = '#/m')],
        back: ['See your stats', () => (location.hash = '#/stats')],
      });
    },
  });
}

// ---- Calibration (route #/calibrate/<tab>) ------------------------------------------------
// The puzzles that set your ratings: 25 tactical themes + 25 checkmates, 20 per opening
// repertoire, 10 per endgame section (CAL.need). Each puzzle is picked for the unit with the fewest
// rating puzzles so far, near your current estimate there, from puzzles you've never played. Puzzles
// you played before the switch already count, so players with a history skip what they've done.
// Runs of CAL.batch, at your own pace: every puzzle is saved as you go and earns XP as usual.
const CAL_TACTIC_KEYS = ['hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'deflection', 'attraction',
  'capturingDefender', 'sacrifice', 'trappedPiece', 'clearance', 'intermezzo', 'quietMove', 'xRayAttack',
  'mateIn1', 'backRankMate', 'mateIn2', 'smotheredMate', 'mateIn3', 'anastasiaMate', 'arabianMate', 'mateIn4'];
// Middlegames and Endgames ladders open once that tab's placement is done.
const tabLocked = (tr) => tr !== 'openings' && !calibrationStatus(tr).done;
function calibrationStatus(tr) {
  const st = ratingEngine().state[tr];
  const units = st.units.filter((x) => x.unit);
  const missingRep = tr === 'openings' && (st.units.length === 0 || st.units.some((x) => !x.unit));
  const total = st.need * (st.units.length || 1);
  // Placement puzzles playable now: Openings placement can start with just a White pick.
  const open = st.calibrated ? 0 : sum(units.map((x) => Math.max(0, st.need - x.n)));
  return { done: st.calibrated, have: sum(units.map((x) => x.n)), total, missingRep, open, units, need: st.need };
}
// A section's name without the tab's own word ("Rook Endgames" -> "Rook").
function unitShort(tr, name) {
  if (tr !== 'endgames') return name;
  const short = name.replace(/ Endgames?$/, '').replace(/^Endgame /, '').replace(/ & Promotion$/, '');
  return short === 'Tricks' ? 'Endgame Tricks' : short;
}
// Placement puzzles done in each category, beside the board. It doesn't mark which category the
// current puzzle is from: that would give away a checkmate.
function placementCounts(tr) {
  const c = calibrationStatus(tr);
  return `<ul class="${c.units.length > 3 ? 'many' : ''}" style="--cat:${CAT_LOOK[tr].color}">${c.units.map((x) => {
    const n = Math.min(x.n, c.need);
    return `<li class="${n >= c.need ? 'ok' : ''}"><span>${esc(unitShort(tr, unitName(x.unit)))}</span><b>${n}/${c.need}</b><i><u style="width:${(n / c.need) * 100}%"></u></i></li>`;
  }).join('')}</ul>`;
}
function calibrationCard(tr) {
  const c = calibrationStatus(tr);
  if (c.done) return '';
  const L = TRACKS[tr].label;
  const left = c.total - c.have;
  const units = c.units.filter((x) => x.unit);
  const pickBtn = (cls) => `<a class="btn ${cls}" href="#/o/choose">${c.units.length ? 'Pick Black openings' : 'Pick openings'}</a>`;
  const cta = c.missingRep && !c.open ? pickBtn('primary')
    : `<a class="btn primary" href="#/placement/${tr}">${c.have ? 'Continue solving' : 'Start solving'}</a>${c.missingRep ? pickBtn('ghost') : ''}`;
  return `<section class="placement-card calibration-card" style="--cat:${CAT_LOOK[tr].color}">
    ${infoIcon('placement', 'Your first puzzles in each tab place your rating. Ladder puzzles don’t count until you’re placed.')}
    <div class="pl-head">
      <div><h2>Rating Placement</h2>
        <p>${c.missingRep && !c.open ? `Pick your ${c.units.length ? 'Black' : 'three'} openings, then solve ` : ''}${left} puzzle${left === 1 ? '' : 's'} to get your ${L} rating.</p></div>
      <div class="pl-count"><b>${c.have}</b><small>/ ${c.total}</small></div>
    </div>
    <div class="pl-bar"><i style="width:${c.have ? Math.max(1.5, (c.have / c.total) * 100) : 0}%"></i></div>
    ${units.length > 1 ? `<ul class="pl-units">${units.map((x) => {
      const done = x.n >= c.need;
      return `<li class="${done ? 'ok' : ''}"><span>${esc(unitShort(tr, unitName(x.unit)))}</span><b>${done ? Math.round(x.est) : `${x.n}/${c.need}`}</b></li>`;
    }).join('')}</ul>` : ''}
    ${cta}
  </section>`;
}
// Each section's rating (or its calibration count) under a tab's rank or calibration card.
function unitChips(tr) {
  const st = ratingEngine().state[tr];
  const units = st.units.filter((x) => x.unit);
  if (units.length < 2) return '';
  return `<div class="unit-chips">${units.map((x) => `<span class="unit-chip ${x.n >= st.need ? 'ok' : ''}" title="${x.n >= st.need ? 'Provisional rating' : `${x.n} of ${st.need} placement puzzles`}">
    ${esc(unitName(x.unit))} <b>${x.n >= st.need ? shownRating(tr, x.est) : `${x.n}/${st.need}`}</b></span>`).join('')}</div>`;
}
// Section ratings under a rated tab's rank card. Up to three: each as a small stat. More
// (Endgames' nine): your strongest and weakest, with the full list one click away.
// Top of a rated tab's rank card: the tab rating, then its sections, one strip. Openings: one column
// per repertoire slot. Middlegames: tactical themes and checkmates. All in the tab's own color.
// Endgames (nine sections): strongest and weakest, with the full list one click away.
// A tab's Accuracy (last 100) and Performance (since the last update), as on its dashboard card.
function tabAccPerf(tr) {
  const su = sinceUpdate(tr), d = su.n ? su.perf - trackRating(tr).shown : 0;
  return `<div class="cc-stats">
    ${(() => {
      const acc = recentAccuracy(tr), prev = previousAccuracy(tr);
      const pts = acc != null && prev != null ? Math.round((acc - prev) * 100) : 0;
      const tip = `Average score over your last ${RECENT_N} ${TRACKS[tr].label} puzzles. It changes after every puzzle; the rating changes weekly.${prev != null ? ` The ${RECENT_N} before: ${(prev * 100).toFixed(1)}%.` : ''}`;
      return `<div title="${tip}"><small>Accuracy</small><b>${pctText(acc)}${pts ? `<span class="${pts > 0 ? 'up' : 'down'}">${pts > 0 ? '▲' : '▼'}${Math.abs(pts)}</span>` : ''}</b><em>last ${RECENT_N}</em></div>`;
    })()}
    <div title="The rating your ${su.n.toLocaleString()} new puzzle${su.n === 1 ? '' : 's'} point to. At the next weekly update they're added to your rating. As more Dojoers play, ratings will also be calibrated against everyone's results, so they may shift a little."><small>Performance</small><b>${su.n ? su.perf : '–'}${d ? `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</span>` : ''}</b><em>${su.n.toLocaleString()} new</em></div>
  </div>`;
}
// "All 9 sections" and "All ranks" stay open (or closed) the way you left it, across tabs and visits.
const ALL_SECTIONS_KEY = 'tacticsLadder.allSections';
const ALL_RANKS_KEY = 'tacticsLadder.allRanks'; // "All ranks": remembered per tab
document.addEventListener('toggle', (e) => {
  if (e.target.classList?.contains('ors-all')) lsSet(ALL_SECTIONS_KEY, e.target.open ? '1' : '0');
  if (e.target.classList?.contains('rr-all')) lsSet(`${ALL_RANKS_KEY}.${e.target.dataset.tr}`, e.target.open ? '1' : '0');
}, true);
function unitSummary(tr) {
  const units = ratingEngine().state[tr].units.filter((x) => x.unit);
  if (!units.length) return '';
  const L = TRACKS[tr].label;
  const main = shownRating(tr, tr === 'openings' ? sum(units.map((u) => u.est)) / units.length : trackRating(tr).exact);
  const link = (x) => (tr === 'tactics' ? '' : hrefTheme(x.unit.split(':')[1], tr));
  const name = (x) => esc(unitShort(tr, unitName(x.unit)));
  const col = (x, label, sub, color) => {
    const inner = `<small>${label}</small><b>${shownRating(tr, x.est)}</b>${sub ? `<span>${sub}</span>` : ''}`;
    return link(x) ? `<a class="ors-col" href="${link(x)}" style="--c:${color}">${inner}</a>` : `<div class="ors-col" style="--c:${color}">${inner}</div>`;
  };
  let cols = '';
  let more = '';
  if (tr === 'openings' && catalogs.openings) {
    const cat = catalogs.openings;
    cols = cat.slots.map((slot) => {
      const x = units.find((u) => cat.themes.find((t) => `openings:${t.key}` === u.unit)?.slot === slot.key);
      const t = x && cat.themes.find((th) => `openings:${th.key}` === x.unit);
      return t ? col(x, esc(slot.name), esc(t.opening), CAT_LOOK[tr].color) : '';
    }).join('');
  } else if (units.length <= 3) {
    cols = units.map((x) => col(x, name(x), '', CAT_LOOK[tr].color)).join('');
  } else {
    const sorted = [...units].sort((a, b) => b.est - a.est);
    cols = col(sorted[0], 'Strongest', name(sorted[0]), CAT_LOOK[tr].color) + col(sorted.at(-1), 'Weakest', name(sorted.at(-1)), CAT_LOOK[tr].color);
    more = `<details class="us-all ors-all" style="--cat:${CAT_LOOK[tr].color}" ${lsGet(ALL_SECTIONS_KEY) === '1' ? 'open' : ''}><summary>All ${units.length} sections</summary>
      <ul class="pl-units">${sorted.map((x) => `<li class="ok">${link(x) ? `<a class="us-row" href="${link(x)}">` : '<div class="us-row">'}<span>${name(x)}</span><b>${shownRating(tr, x.est)}</b>${link(x) ? '</a>' : '</div>'}</li>`).join('')}</ul>
    </details>`;
  }
  return `<div class="op-ratings-wrap"><div class="op-ratings" title="${ratingHelp(tr)}">
    <div class="ors-main" style="--c:${CAT_LOOK[tr].color}"><small>${L} rating</small><b>${main}</b></div>${cols}${tabAccPerf(tr).replace('class="cc-stats"', 'class="cc-stats ors-ap"')}</div>${more}</div>`;
}
// Pieces on the board other than kings and pawns, both sides together.
const endgamePieces = (fen) => (fen.split(' ')[0].match(/[qrbnQRBN]/g) || []).length;
async function showCalibration(tr) {
  if (!TRACKS[tr] || !indexes[tr] && !catalog(tr)) return (location.hash = '#');
  setTrack(tr);
  renderStats();
  const c = calibrationStatus(tr);
  if (c.done || !c.open) return (location.hash = c.missingRep && !c.done ? '#/o/choose' : hrefHome(tr));
  const L = TRACKS[tr].label;
  const open = c.units.filter((x) => x.n < c.need).map((x) => x.unit);
  $app.replaceChildren(el('<div class="loading">Loading placement puzzles…</div>'));
  const keys = tr === 'tactics' ? CAL_TACTIC_KEYS : open.map((u) => u.split(':')[1]);
  const loaded = await Promise.all(keys.map((k) => loadTheme(k, tr).catch(() => null)));
  const pools = {};
  for (const t of loaded.filter(Boolean)) {
    const u = unitOf(tr, t.key);
    let ps = t.sets.flatMap((st) => livePuzzles(st.puzzles).map((p) => ({ ...p, key: t.key, track: tr })));
    if (tr === 'endgames') ps = ps.filter((p) => endgamePieces(p.fen) <= 4); // at most 4 pieces in all: Lichess's endgame tag lets in busy boards
    (pools[u] ??= []).push(...ps);
  }
  const used = new Set();
  const pickNext = () => {
    const eng = ratingEngine();
    const have = (u) => eng.units[u]?.games.length ?? 0;
    const cand = open.filter((u) => pools[u]?.length && have(u) < c.need).sort((a, b) => have(a) - have(b));
    for (const u of cand) {
      const target = eng.estOf(u);
      const free = pools[u].filter((p) => !used.has(p.id) && !puzzleRec(p.id));
      free.sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
      const p = shuffle(free.slice(0, 12))[0];
      if (p) {
        used.add(p.id);
        return p;
      }
    }
    return null;
  };
  const n = Math.min(CAL.batch, c.open);
  const first = pickNext();
  if (!first) {
    $app.replaceChildren(el(`<div class="result"><div class="result-card"><h1>No placement puzzles left</h1>
      <p>Couldn't load new puzzles for your ${L} placement. Check your connection and try again.</p>
      <div class="controls center"><a class="btn primary" href="${hrefHome(tr)}">Back to ${L}</a></div></div></div>`));
    return;
  }
  // Placeholders until picked (their own ids, so the pips don't show them as solved before).
  const puzzles = [first];
  for (let i = 1; i < n; i++) puzzles.push({ ...first, id: `calibration-${i}` });
  cleanupBoard();
  playRun({
    mode: 'calibration',
    puzzles,
    backHref: hrefHome(tr),
    backLabel: L,
    head: `<h2>${L} placement</h2><div class="set-sub">Puzzles ${c.have + 1}–${c.have + n} of ${c.total} · they adapt to you</div>`,
    counts: () => placementCounts(tr),
    pick: () => pickNext() ?? puzzles[0],
    finish: (r) => {
      const after = calibrationStatus(tr);
      if (after.done) return unlockResult(tr, placeFromPlacement(tr));
      runResult(r, puzzles, {
        title: `Placement ${after.have}/${after.total}`,
        extra: unitChips(tr),
        again: after.open || !after.missingRep ? ['Continue solving', () => showCalibration(tr)]
          : ['Pick your Black openings', () => (location.hash = '#/o/choose')],
        back: [`Back to ${L}`, () => (location.hash = hrefHome(tr))],
      });
    },
  });
}

// The screen when a tab's placement is done: your new rating, its sections, where you start.
function unlockResult(tr, moved) {
  cleanupBoard();
  const L = TRACKS[tr].label;
  const st = ratingEngine().state[tr];
  const units = st.units.filter((x) => x.unit);
  confetti();
  const panel = el(`<div class="result pass"><div class="result-card unlock-card" style="--cat:${CAT_LOOK[tr].color}">
    <span class="cc-icon">${CAT_LOOK[tr].icon}</span>
    <small class="uc-kicker">Your ${L} rating</small>
    <div class="uc-rating">${trackRating(tr).shown}</div>
    ${units.length > 1 ? `<div class="uc-units">${units.map((x) => `<div><small>${esc(unitName(x.unit))}</small><b>${shownRating(tr, x.est)}</b>${placedStarts[x.unit] ? `<em>Puzzles from ${shownEdge(tr, placedStarts[x.unit])}</em>` : ''}</div>`).join('')}</div>` : ''}
    ${moved ? `<p class="placed-note">${moved.replace(' Easier stages stay open.', '')}</p>` : ''}
    <div class="controls center"><a class="btn primary" href="${hrefHome(tr)}">Start training</a><a class="btn ghost" href="#">Dashboard</a></div>
  </div></div>`);
  $app.replaceChildren(panel);
}
// ---- Dashboard (route #) ---------------------------------------------------------------------
// Top: your calibration progress (the 200 rating puzzles, one tab at a time in tab order; each
// tab's rating unlocks on its own), or your ratings once all three are done. Then your cohort's
// leaderboard (tabs: your cohort / all Dojoers), ranked by Overall rating (members who haven't
// finished calibrating have no Overall yet and aren't ranked), and the community's progress toward
// accurate ratings for everyone (Rating accuracy below).
// All Dojoers or My cohort: the last one picked (on the Dashboard or the Leaderboard), kept per browser.
const COHORT_ONLY_KEY = 'tacticsLadder.cohortOnly';
function savedCohortOnly() {
  try {
    const v = localStorage.getItem(COHORT_ONLY_KEY);
    return v == null ? null : v === '1';
  } catch {
    return null;
  }
}
function pickCohortOnly(on) {
  boardView.cohortOnly = standingView.cohortOnly = on;
  try {
    localStorage.setItem(COHORT_ONLY_KEY, on ? '1' : '0');
  } catch {}
}
const boardView = { cohortOnly: savedCohortOnly() ?? true, sort: 'overall', asc: false };
// Each rating (updates weekly) is followed by its accuracy (last 100 puzzles, updates as you play).
const accCol = (key, val, title) => ({ key, label: 'Acc.', title: `${title} accuracy, last ${RECENT_N} puzzles (updates as you play)`, val, acc: true });
const HUB_COLS = [
  { key: 'cohort', label: 'Cohort', val: (p) => cohortMid(p.cohort) },
  { key: 'overall', label: 'Overall', val: (p) => p.overallRating },
  accCol('overallAcc', (p) => p.overallAcc, 'Overall'),
  { key: 'openings', label: 'Open.', title: 'Openings', val: (p) => p.openingsRating },
  accCol('openingsAcc', (p) => p.openingsAcc, 'Openings'),
  { key: 'tactics', label: 'Middle.', title: 'Middlegames', val: (p) => p.rating },
  accCol('tacticsAcc', (p) => p.tacticsAcc, 'Middlegames'),
  { key: 'endgames', label: 'End.', title: 'Endgames', val: (p) => p.endgamesRating },
  accCol('endgamesAcc', (p) => p.endgamesAcc, 'Endgames'),
];
// The three category boxes (Openings, Middlegames, Endgames): a ring with calibration progress (or
// the rating once it's done), each section's progress or rating, and what to do next.
// Dashboard card titles.
const CAT_TITLE = { openings: 'Opening Tactics', tactics: 'Middlegame Tactics', endgames: 'Endgame Tactics' };
const CAT_LOOK = {
  openings: { color: '#ff453a', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5.5C5 4 8.5 4 12 6c3.5-2 7-2 9.5-.5v13.5c-2.5-1.5-6-1.5-9.5.5-3.5-2-7-2-9.5-.5z"/><path d="M12 6v13.5"/></svg>' },
  tactics: { color: '#0a84ff', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 2.5L4.5 13.5h6.5l-1 8 9-11h-6.5l1-8z"/></svg>' },
  endgames: { color: '#bf5af2', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 21V3.5"/><path d="M5.5 4h12l-2.5 4.5 2.5 4.5h-12"/></svg>' },
};
function catRing(frac) {
  const r = 52, c = 2 * Math.PI * r;
  return `<svg class="cc-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--cat)" stroke-opacity=".18" stroke-width="10"/>
    ${frac > 0 ? `<circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--cat)" stroke-width="10" stroke-linecap="round"
      stroke-dasharray="${(c * Math.min(1, Math.max(frac, 0.025))).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/>` : ''}</svg>`;
}
const EG_CARD_ORDER = ['pawnEndgame', 'knightEndgame', 'bishopEndgame', 'rookEndgame', 'queenEndgame', 'queenRookEndgame', 'passedPawns', 'endgameTactics', 'endgameMates'];
const egOrder = (unit) => { const i = EG_CARD_ORDER.indexOf(unit?.split(':')[1]); return i < 0 ? 99 : i; };
function catCard(tr, i, next) {
  const c = calibrationStatus(tr);
  const look = CAT_LOOK[tr];
  const st = ratingEngine().state[tr];
  // Openings: one row per repertoire slot, in order (White, vs 1.e4, vs 1.d4), labelled by slot.
  const SLOT_LABEL = { white: 'White', e4: 'vs 1.e4', d4: 'vs 1.d4' };
  const rows = tr === 'openings'
    ? (catalogs.openings?.slots ?? []).map((s) => {
      const k = progress.specialty?.[s.key];
      const u = k ? st.units.find((x) => x.unit === unitOf('openings', k)) : null;
      const pick = k ? unitName(unitOf('openings', k)).replace(/ \((White|Black)\)$/, '') : '';
      return [pick, u?.n ?? 0, k ? null : 'Not picked', u, SLOT_LABEL[s.key] ?? s.name];
    })
    : st.units.map((x) => [unitName(x.unit), x.n, null, x])
      // Endgames: by piece, weakest to strongest, then the rest.
      .sort((p, q) => tr !== 'endgames' ? 0 : egOrder(p[3]?.unit) - egOrder(q[3]?.unit));
  // "Rook Endgames" -> "Rook", "Endgame Tricks" -> "Tricks": the box already says Endgames.
  const EG_SHORT = { 'Queen & Rook': 'Q + R', Checkmates: 'Mates' };
  const short = (name) => {
    if (tr !== 'endgames') return name;
    const n = name.replace(/ Endgames?$/, '').replace(/^Endgame /, '').replace(/ & Promotion$/, '');
    return EG_SHORT[n] ?? n;
  };
  const status = c.done ? '' : tr === next ? '<em class="cc-status next">Up next</em>' : c.have ? '<em class="cc-status">In progress</em>' : '';
  // The rating so far. Once one tab has it, the others count down to theirs, so the cards line up.
  const prov = c.done ? null : provisionalRating(tr);
  const provRow = c.done || !Object.keys(TRACKS).some((t) => provisionalRating(t) != null) ? ''
    : `<div class="cc-prov"${prov != null ? ` title="${PROV_TIP}"` : ''}><small>Rating</small>${prov != null ? `<b>${provText(prov)}</b>` : `<span>${Math.max(1, PROV_MIN - c.have)} to go</span>`}</div>`;
  const href = c.done ? hrefHome(tr) : calHref(tr, c);
  const label = c.done ? 'Continue solving' : c.missingRep && !c.open ? (c.units.length ? 'Pick Black openings' : 'Pick your openings') : c.have ? 'Continue solving' : 'Start solving';
  return `<div class="cat-card ${c.done ? 'done' : tr === next ? 'next' : ''}" style="--cat:${look.color}">
    <div class="cc-head"><span class="cc-icon">${look.icon}</span>
      <div class="cc-title"><h3>${CAT_TITLE[tr].replace(/^(\S+)/, '<span class="cc-kind">$1</span>')}</h3>${c.done ? '' : `<small>Step ${i + 1} · ${c.total} puzzles</small>`}${status ? `<small>${status}</small>` : ''}</div></div>
    ${c.done ? `<b class="cc-rating">${trackRating(tr).shown}</b>` : ''}
    ${c.done ? '' : `<div class="cc-ring">${catRing(c.have / c.total)}
      <div class="cc-center"><b>${c.have}</b><small>of ${c.total}</small></div></div>`}
    ${provRow}
    ${c.done ? tabAccPerf(tr) : ''}
    <ul class="cc-units">${rows.map(([name, n, note, u, slot]) => {
      const rated = n >= c.need;
      // Rated cards: each row opens its ladder (Middlegames units span many ladders: the tab's page).
      const [ut, uk] = u?.unit?.split(':') ?? [];
      const go = !c.done ? '' : !u || ut === 'tactics' ? hrefHome(tr) : hrefTheme(uk, ut);
      return `<li class="${rated ? 'ok' : ''}${go ? ' cu-go' : ''}">${go ? `<a class="cu-link" href="${go}">` : ''}<span class="cu-name${name ? ' has-tip' : ''}" data-tip="${esc(name)}">${slot ? `<em class="cu-slot">${esc(slot)}</em>` : ''}${esc(short(name))}</span>
        <span class="cu-val">${note ? note : rated ? shownRating(tr, u.est) : `${n}/${c.need}`}</span>
        <span class="cu-bar"><i style="width:${Math.min(100, (n / c.need) * 100)}%"></i></span>${go ? '</a>' : ''}</li>`;
    }).join('')}</ul>
    <a class="btn ${c.done ? 'ghost' : tr === next ? 'primary' : ''} cc-btn" href="${href}">${label}</a>
  </div>`;
}
const calHref = (tr, c) => (c.missingRep && !c.open ? '#/o/choose' : `#/placement/${tr}`);
// "Each tab gets its own rating: Middlegames in 47 more puzzles · Openings in 60 · Endgames in 90."
function placementLine(cal) {
  const left = Object.keys(TRACKS).filter((t) => !cal[t].done).map((t) => [t, Math.max(0, cal[t].total - cal[t].have)]).sort((a, b) => a[1] - b[1]);
  if (!left.length) return '';
  const parts = left.map(([t, n], i) => `${TRACKS[t].label} in ${n}${i === 0 ? ` more puzzle${n === 1 ? '' : 's'}` : ''}`);
  return `Each tab gets its own rating: ${parts.join(' · ')}. After ${PROV_MIN} puzzles in a tab you see a provisional one (like ~1450?).`;
}
function welcomePanel(cal) {
  const tabs = Object.keys(TRACKS);
  const have = sum(tabs.map((t) => cal[t].have));
  const total = sum(tabs.map((t) => cal[t].total));
  const next = tabs.find((t) => !cal[t].done);
  return `<section class="hub-welcome">
    ${infoIcon('placement', 'Your first puzzles in each tab place your rating. Ladder puzzles don’t count until you’re placed.')}
    <div class="hw-head"><img class="hw-logo" src="brand/logo-128.png" width="64" height="64" alt="" aria-hidden="true">
      <div><h2>${have ? 'Rating Placement' : 'Welcome to the Tactics Forger'}</h2>
      <p>${placementLine(cal)} Go at your own pace — your progress is saved.</p></div></div>
    <div class="hw-total"><span><b>${have}</b> / ${total} puzzles attempted</span>
      <div class="rr-bar"><div style="width:${have ? Math.max(1.5, (have / total) * 100) : 0}%"></div></div></div>
    <div class="cat-cards">${tabs.map((tr, i) => catCard(tr, i, next)).join('')}</div>
  </section>`;
}
// Your rank in each section, under its card: emblem, rank, and XP toward the next one.
function catRank(tr) {
  const rp = rankProgress(tr);
  return `<a class="cat-rank" href="${hrefHome(tr)}" style="--cat:${CAT_LOOK[tr].color}" title="${esc(rp.rank[2])}: ${esc(rp.rank[3])}${rp.next ? ` · next: ${esc(rp.next[2])}` : ''}">
    <span class="cr-icon">${rankIcon(rp.rank[1], 34)}</span>
    <span class="cr-text"><small>${TRACKS[tr].label} rank</small><b>${esc(rp.rank[2])}</b>
      <span class="cr-bar"><i style="width:${rp.frac * 100}%"></i></span>
      <em>${rp.next ? `${Math.round(rp.xp).toLocaleString()} / ${rp.need.toLocaleString()} XP` : `${Math.round(rp.xp).toLocaleString()} XP · top rank`}</em></span></a>`;
}
// Overall rating as a green badge; hover explains it's the average of the three ratings.
// The overall rating as the dashboard's headline: one big number, with the three it averages under it.
// note: the next-update line, shown at the bottom of the card (the dashboard has no Ratings heading).
function overallHero(note = '') {
  const ov = overallRating();
  const part = (tr) => `<span><span class="ovh-name">${TRACKS[tr].label}</span> <b style="color:${CAT_LOOK[tr].color}"${trackRating(tr).calibrated ? '' : ` title="${PROV_TIP}"`}>${ratingText(tr)}</b></span>`;
  return `<div class="ov-hero" title="Overall rating: the average of your three tab ratings">
    <small>Overall rating</small><b class="ovh-num">${ov ?? overallText()}</b>
    <div class="ovh-parts">${Object.keys(TRACKS).map(part).join('<i>·</i>')}</div>${note}</div>`;
}
// "Ratings update every Friday morning · next in 3 days · 42 puzzles count then".
function weeklyNote() {
  const now = clockNow(), next = nextUpdate(now), h = (next - now) / 36e5;
  const when = h < 1 ? 'under 1 hour' : h < 24 ? `${Math.floor(h)} hour${Math.floor(h) === 1 ? '' : 's'}` : `${Math.ceil(h / 24)} day${Math.ceil(h / 24) === 1 ? '' : 's'}`;
  const first = lastUpdate(now) == null ? `Weekly updates start ${new Date(WEEKLY.start).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })}.` : 'Ratings update every Friday morning.';
  return `<p class="hr-next" title="${first} Your puzzles count at the update: new ones in full, repeats at 25% (once per puzzle per week). Ratings stay the same between updates. As more Dojoers play, ratings will also be calibrated against everyone's results.">Next update: <b>${when}</b> · <a href="#/stats/weekly">Weekly report</a></p>`;
}
// actions: the Warm-up / Keep training row, right under the overall rating so it's on the first screen.
function ratingsPanel() {
  return `<section class="hub-ratings">
    ${overallHero(weeklyNote())}
    <div class="cat-cards">${Object.keys(TRACKS).map((tr, i) => catCard(tr, i, null)).join('')}</div>
    <div class="cat-ranks">${Object.keys(TRACKS).map(catRank).join('')}</div>
  </section>`;
}
// Cohort colors and icons, the same as the Dojo site's (frontend/src/database/user.ts cohortColors,
// scoreboard/CohortIcon.tsx).
const COHORT_COLOR = {
  '0-300': '#f8d0f5', '300-400': '#eb92c8', '400-500': '#c768bc', '500-600': '#f1e156', '600-700': '#c8c71d',
  '700-800': '#a3951b', '800-900': '#eea44f', '900-1000': '#d97333', '1000-1100': '#9b4007', '1100-1200': '#70ec50',
  '1200-1300': '#71c44e', '1300-1400': '#0c5c03', '1400-1500': '#5551ec', '1500-1600': '#004aad', '1600-1700': '#003375',
  '1700-1800': '#ae03ff', '1800-1900': '#ac00c8', '1900-2000': '#6b017d', '2000-2100': '#fd0304', '2100-2200': '#c21818',
  '2200-2300': '#951313', '2300-2400': '#bd4804', '2400+': '#9e3b00',
};
// ?c=1: its own cache entry, so a copy cached without CORS headers (by the main site) isn't reused.
const cohortIconUrl = (c) => `https://chess-dojo-images.s3.amazonaws.com/icons/v3/${c === '2400+' ? '2300-2400' : c}.png?c=1`;
// A leaderboard Cohort cell: the cohort's icon and its range in the cohort's color.
function cohortCell(cohort) {
  if (!COHORT_COLOR[cohort]) return cohort ? esc(cohort) : '–';
  const glow = cohort === '2300-2400' ? ' glow-silver' : cohort === '2400+' ? ' glow-gold' : '';
  return `<span class="lb-cohort" style="--cc:${COHORT_COLOR[cohort]}" title="Cohort ${esc(cohort)}"><img class="${glow.trim()}" src="${cohortIconUrl(cohort)}" alt="" width="20" height="20" loading="lazy" crossorigin="anonymous"><span class="lb-coh-t">${esc(cohort.replace('-', '–'))}</span></span>`;
}
// ▲, ▼ or = before a name: how their overall rating moved at the last weekly update. Blank for
// players who aren't rated yet or haven't opened the Forger since that update.
function moveMark(p) {
  const c = p.ratingChange;
  if (!c || c.at !== lastUpdate()) return '<span class="lb-move"></span>';
  const d = c.overall;
  const tip = d ? `Overall rating ${d > 0 ? '+' : '−'}${Math.abs(d)} in the last update` : 'Overall rating unchanged in the last update';
  return `<span class="lb-move ${d > 0 ? 'up' : d < 0 ? 'down' : ''}" role="img" title="${tip}" aria-label="${tip}">${d > 0 ? '▲' : d < 0 ? '▼' : '='}</span>`;
}
// A leaderboard name: links to their Dojo profile (new tab) on the site.
function lbName(p) {
  const user = p.me ? cloud.username : p.id ?? p.username;
  const name = esc(p.name);
  const you = p.me ? ' <span class="you">you</span>' : '';
  return moveMark(p) + (HOSTED && user ? `<a class="lb-who" href="/profile/${encodeURIComponent(user)}" target="_blank" rel="noopener">${name}</a>${you}` : `<span class="lb-who">${name}</span>${you}`);
}
// Explains the move to the Dojo scale, above your ratings, until you close it (kept with your account).
// oldOverall: the plain average on the puzzle scale, which is what Overall showed before.
function scaleNote() {
  const trs = Object.keys(TRACKS);
  if (progress.settings.dojoScaleNote || !trs.some((tr) => trackRating(tr).calibrated || provisionalRating(tr) != null)) return '';
  const ov = overallRating();
  const oldOverall = Math.round(sum(trs.map((tr) => trackRating(tr).exact)) / trs.length);
  return `<section class="scale-note" aria-label="About the new ratings">
    <button type="button" class="sn-x" data-scale-close aria-label="Close">×</button>
    <h2>Ratings now match Dojo cohorts</h2>
    ${ov != null ? `<p class="sn-move">Overall <s>${oldOverall}</s> <span aria-hidden="true">→</span> <b>${ov}</b></p>` : ''}
    <ul>
      <li>A typical 1200–1300 player is now around 1250.</li>
      <li>Only the scale changed. Your progress, XP and puzzles are the same.</li>
      <li>Puzzle ratings use the same scale. You'll solve about half the puzzles rated the same as you.</li>
    </ul>
    <div class="sn-foot"><button type="button" class="btn primary small" data-scale-close>Got it</button><a href="#/info/ratings">How ratings work</a></div>
  </section>`;
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-scale-close]')) return;
  progress.settings.dojoScaleNote = 1;
  saveProgress();
  document.querySelector('.scale-note')?.remove();
});
// One leaderboard (cohort or Dojo-wide) into `sec`, sortable by any rating column.
function fillBoard(sec, players, view) {
  const col = HUB_COLS.find((c) => c.key === view.sort) || HUB_COLS.find((c) => c.key === 'overall');
  const rated = players.filter((p) => col.val(p) != null);
  rated.sort((a, b) => (col.val(a) - col.val(b)) * (view.asc ? 1 : -1) || (b.overallRating ?? 0) - (a.overallRating ?? 0));
  const me = players.find((p) => p.me);
  const rows = !me || rated.includes(me) ? rated : [...rated, me];
  const cell = (v) => (v == null ? '–' : v);
  const tb = sec.querySelector('tbody');
  tb.replaceChildren(...rows.map((p) => el(`<tr class="${p.me ? 'me' : ''}"><td>${rated.includes(p) ? rated.indexOf(p) + 1 : '–'}</td>
    <td>${lbName(p)}</td>${HUB_COLS.map((c) => {
      if (c.key === 'cohort') return `<td class="lb-coh">${cohortCell(p.cohort)}</td>`;
      const v = c.val(p);
      const txt = c.acc ? pctText(v) : cell(v);
      return `<td class="${c.acc ? 'lb-acc' : ''}">${c.key === 'overall' ? `<b>${txt}</b>` : txt}</td>`;
    }).join('')}</tr>`)));
  sec.querySelectorAll('.lb-sort').forEach((b) => {
    const on = b.dataset.k === col.key;
    b.classList.toggle('on', on);
    b.closest('th').setAttribute('aria-sort', on ? (view.asc ? 'ascending' : 'descending') : 'none');
    b.querySelector('i').textContent = on ? (view.asc ? ' ▲' : ' ▼') : '';
    b.onclick = () => {
      if (view.sort === b.dataset.k) view.asc = !view.asc;
      else { view.sort = b.dataset.k; view.asc = false; }
      fillBoard(sec, players, view);
    };
  });
  const others = rated.filter((p) => !p.me).length;
  sec.querySelector('.hb-note').textContent = others ? `${rated.length.toLocaleString()} rated · ${players.length.toLocaleString()} members`
    : `No one else has ${col.key === 'overall' ? 'all three ratings' : `a ${col.title ?? col.label} rating`} yet. Members show here once they finish placement.`;
  const box = sec.querySelector('.lb-scroll');
  const mine = tb.querySelector('tr.me');
  box.scrollTop = mine && mine.offsetTop + mine.offsetHeight > box.clientHeight ? mine.offsetTop - box.clientHeight / 2 : 0;
}
const boardHtml = () => `<section class="panel hub-board">
  <div class="hb-head"><h2>Leaderboard</h2><div class="seg-tabs hb-tabs"></div></div>
  <div class="lb-scroll"><table class="theme-table lb lb-moves"><thead><tr><th>#</th><th>Dojoer</th>${HUB_COLS.map((c) => `<th class="${c.acc ? 'lb-acc' : ''}" title="${c.title ?? c.label}"><button type="button" class="lb-sort" data-k="${c.key}">${c.label}<i></i></button></th>`).join('')}</tr></thead><tbody></tbody></table></div>
  <p class="hb-note"></p></section>`;
async function showHub() {
  const cal = Object.fromEntries(Object.keys(TRACKS).map((tr) => [tr, calibrationStatus(tr)]));
  const done = Object.values(cal).every((c) => c.done);
  const page = el(`<div class="hub">
    <h1 class="sr-only">Dashboard</h1>
    ${scaleNote()}
    ${done ? ratingsPanel() : welcomePanel(cal)}
    <div class="hub-boards"><div class="loading">Loading the leaderboards…</div></div>
    <div class="hub-community"></div>
  </div>`);
  $app.replaceChildren(page);
  wireWarmup(page);
  const everyone = await COHORT_SOURCES[COHORT_SOURCE].load().catch(() => null);
  if (!everyone || !page.isConnected) return;
  const me = everyone.find((p) => p.me);
  const boards = page.querySelector('.hub-boards');
  boards.innerHTML = boardHtml();
  const sec = boards.querySelector('.hub-board');
  const show = () => {
    const cohortOnly = boardView.cohortOnly && !!me.cohort;
    const tabs = sec.querySelector('.hb-tabs');
    tabs.innerHTML = `${me.cohort ? `<button type="button" data-c="1" class="${cohortOnly ? 'on' : ''}">My cohort</button>` : ''}<button type="button" data-c="0" class="${cohortOnly ? '' : 'on'}">All Dojoers</button>`;
    tabs.querySelectorAll('button').forEach((b) => {
      b.onclick = () => { pickCohortOnly(b.dataset.c === '1'); show(); };
    });
    fillBoard(sec, cohortOnly ? everyone.filter((p) => p.me || p.cohort === me.cohort) : everyone, boardView);
  };
  show();
  page.querySelector('.hub-community').innerHTML = ratingAccuracySection(everyone, me.cohort);
}

// ---- Weekly reports (Stats › Weekly reports, #/stats/weekly[/update time]) ------------------------------------------------------------
// The week that ended at the latest Friday update: your ratings and how they moved over the last
// four weeks (overall, each tab, each component), what moved most, inactivity decay, and how you
// trained. Effort (puzzles, time) is kept apart from demonstrated skill (results against the
// puzzles' difficulty), and both are compared with your cohort.
const REPORT_WEEKS = 4;
const UNIT_COLORS = ['#ff9f0a', '#64d2ff', '#ff375f', '#ffd60a', '#5e5ce6', '#30d158', '#ac8e68', '#bf5af2', '#0a84ff'];
const reportView = { hidden: {} };
// A small SVG line chart. series: [{ name, color, values: [number|null] }], labels: x labels.
function weekChart(series, labels, { height = 190 } = {}) {
  const W = 640, H = height, L = 44, R = 12, T = 12, B = 26;
  const vals = series.flatMap((s) => s.values).filter((v) => v != null);
  if (!vals.length) return '<p class="muted wr-empty">No ratings to chart yet.</p>';
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max(15, (hi - lo) * 0.15);
  lo = Math.floor((lo - pad) / 10) * 10; hi = Math.ceil((hi + pad) / 10) * 10;
  const x = (i) => L + (labels.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (labels.length - 1));
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const ticks = [0, 1, 2, 3].map((k) => Math.round(lo + ((hi - lo) * k) / 3));
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="wr-grid"/><text x="${L - 6}" y="${y(v) + 4}" class="wr-ax" text-anchor="end">${v}</text>`).join('');
  const xs = labels.map((l, i) => `<text x="${x(i)}" y="${H - 6}" class="wr-ax" text-anchor="${labels.length > 1 && i === labels.length - 1 ? 'end' : 'middle'}">${esc(l)}</text>`).join('');
  const lines = series.map((s) => {
    const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v)]));
    const d = pts.reduce((acc, p, i) => (p ? `${acc}${acc && pts[i - 1] ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}` : acc), '');
    return `<g style="color:${s.color}"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${s.bold ? 3 : 2}" stroke-linejoin="round" stroke-linecap="round"/>
      ${pts.map((p, i) => (p ? `<circle cx="${p[0]}" cy="${p[1]}" r="${s.bold ? 4 : 3}" fill="currentColor"><title>${esc(s.name)} · ${esc(labels[i])}: ${Math.round(s.values[i])}</title></circle>` : '')).join('')}</g>`;
  }).join('');
  return `<svg class="wr-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.name).join(', '))} over the last ${labels.length} weeks">${grid}${xs}${lines}</svg>`;
}
// Your training in [from, to): effort and results. exp: expected first-try solves at those puzzles'
// ratings for the component ratings you had going in (eng).
function weekTraining(from, to, eng) {
  const atts = progress.sessions.flatMap((s) => s.attempts.map((a) => ({ a, at: a[5]?.at ?? s.start }))).filter((x) => x.at >= from && x.at < to);
  const n = atts.length;
  const ok = atts.filter((x) => x.a[2]).length;
  const ms = sum(atts.map((x) => x.a[5]?.total ?? x.a[3]));
  const solveMs = atts.filter((x) => x.a[2]).map((x) => x.a[3]).sort((p, q) => p - q);
  const med = solveMs.length ? solveMs[Math.floor(solveMs.length / 2)] : null;
  let exp = 0;
  for (const { a } of atts) {
    const [tr, key] = splitKey(a[0]);
    exp += eloExpected(eng.estOf(unitOf(tr, key)), a[1]);
  }
  const avgRating = n ? shownAvg(atts.map((x) => x.a)) : null;
  return { n, ok, ms, med, acc: n ? ok / n : null, expAcc: n ? exp / n : null, avgRating, fresh: atts.filter((x) => !x.a[5]?.seen).length };
}
// The Stats page's two tabs.
const statsTabs = (on) => `<div class="seg-tabs stats-tabs head-tabs"><a href="#/stats" class="${on === 'overview' ? 'on' : ''}">Overview</a><a href="#/stats/weekly" class="${on === 'weekly' ? 'on' : ''}">Weekly report</a><a href="#/stats/sessions" class="${on === 'sessions' ? 'on' : ''}">Sessions</a></div>`;
// Every weekly update so far, newest first.
const pastUpdates = () => { const out = []; for (let u = lastUpdate(); u != null && u >= WEEKLY.start; u -= WEEKLY.every) out.push(u); return out; };
async function showWeekly(pick = null) {
  const all = pastUpdates();
  const upd = all.includes(pick) ? pick : all[0] ?? null;
  const W = WEEKLY.every;
  const trs = Object.keys(TRACKS);
  const fmtDay = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const i = all.indexOf(upd);
  const older = all[i + 1], newer = i > 0 ? all[i - 1] : null;
  const picker = all.length ? `<div class="wr-pick">
      <a class="wr-arrow ${older ? '' : 'off'}" ${older ? `href="#/stats/weekly/${older}"` : 'aria-disabled="true"'} aria-label="Older report">‹</a>
      <select aria-label="Pick a week">${all.map((u, k) => `<option value="${u}" ${u === upd ? 'selected' : ''}>Week ending ${fmtDay(u)}${k === 0 ? ' (latest)' : ''}</option>`).join('')}</select>
      <a class="wr-arrow ${newer ? '' : 'off'}" ${newer ? `href="#/stats/weekly/${newer}"` : 'aria-disabled="true"'} aria-label="Newer report">›</a></div>` : '';
  const page = el(`<div class="sessions-page stats-page weekly-page"><div class="sessions-head"><h1>Stats</h1>${statsTabs('weekly')}</div>${picker}</div>`);
  page.querySelector('.wr-pick select')?.addEventListener('change', (e) => (location.hash = `#/stats/weekly/${e.target.value}`));
  $app.replaceChildren(page);
  if (upd == null) {
    page.append(el(`<section class="panel"><p>Your first weekly report comes with the first rating update, <b>${new Date(WEEKLY.start).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</b> morning. Until then, here's how this week is going.</p></section>`));
  }
  // Rating history: the ratings as of each of the last REPORT_WEEKS updates, plus the one before.
  const points = Array.from({ length: REPORT_WEEKS + 1 }, (_, i) => (upd ?? WEEKLY.start - W) - (REPORT_WEEKS - i) * W);
  const engs = points.map((u) => ratingEngine(u >= WEEKLY.start ? u : null));
  const labels = points.map((u) => (u >= WEEKLY.start ? fmtDay(u) : u === points.at(-1) ? 'Now' : fmtDay(u)));
  const tabVal = (e, tr) => (trackRating(tr, e).calibrated ? dojoRating(tr, trackRating(tr, e).exact) : null);
  const ovVal = (e) => (trs.every((tr) => tabVal(e, tr) != null) ? sum(trs.map((tr) => tabVal(e, tr))) / trs.length : null);
  const cur = engs.at(-1), prev = engs.at(-2);
  const delta = (d) => (d == null ? '' : Math.round(d) ? `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${Math.round(d)}</span>` : '<small>no change</small>');
  const ov = ovVal(cur), ovP = ovVal(prev);
  const dd = (a, b) => delta(Math.round(a) - Math.round(b));
  // Component moves (evidence and decay together), biggest first.
  const unitRows = (e) => Object.fromEntries(trs.flatMap((tr) => e.state[tr].units.filter((x) => x.unit && x.n >= e.state[tr].need).map((x) => [x.unit, { ...x, tr, est: dojoRating(tr, x.est), decay: x.decay ? dojoRating(tr, x.est) - dojoRating(tr, x.raw) : x.decay }])));
  const uNow = unitRows(cur), uPrev = unitRows(prev);
  const moves = Object.entries(uNow).filter(([u]) => uPrev[u]).map(([u, x]) => ({ u, tr: x.tr, d: Math.round(x.est) - Math.round(uPrev[u].est) })).filter((m) => m.d);
  const ups = moves.filter((m) => m.d > 0).sort((a, b) => b.d - a.d).slice(0, 3);
  const downs = moves.filter((m) => m.d < 0).sort((a, b) => a.d - b.d).slice(0, 3);
  const decays = Object.entries(uNow).filter(([, x]) => Math.round(x.decay ?? 0)).map(([u, x]) => ({ u, d: x.decay, weeks: x.idleWeeks, step: x.decay - (uPrev[u]?.decay ?? 0) }));
  const moveList = (list) => (list.length ? `<ul class="wr-moves">${list.map((m) => `<li><span>${esc(unitName(m.u))}</span>${delta(m.d)}</li>`).join('')}</ul>` : '<p class="muted">None this week.</p>');
  page.append(el(`<section class="panel wr-overview">
    <div class="wr-top"><div><small>Overall rating</small><b class="wr-big">${ov == null ? '–' : Math.round(ov)}</b> ${ov != null && ovP != null ? dd(ov, ovP) : ''}</div>
      <div class="wr-tabs">${trs.map((tr) => `<div><small>${TRACKS[tr].label}</small><b>${tabVal(cur, tr) == null ? '–' : Math.round(tabVal(cur, tr))}</b> ${tabVal(cur, tr) != null && tabVal(prev, tr) != null ? dd(tabVal(cur, tr), tabVal(prev, tr)) : ''}</div>`).join('')}</div></div>
    <p class="muted wr-sub">${upd == null ? 'Ratings so far · ' : ''}Last ${REPORT_WEEKS} weeks</p>
    ${weekChart([{ name: 'Overall', color: 'var(--good)', bold: true, values: engs.map(ovVal) }, ...trs.map((tr) => ({ name: TRACKS[tr].label, color: CAT_LOOK[tr].color, values: engs.map((e) => tabVal(e, tr)) }))], labels)}
    <div class="wr-legend"><span style="color:var(--good)">● Overall</span>${trs.map((tr) => `<span style="color:${CAT_LOOK[tr].color}">● ${TRACKS[tr].label}</span>`).join('')}</div>
    <div class="wr-cols"><div><h3>Biggest increases</h3>${moveList(ups)}</div><div><h3>Biggest decreases</h3>${moveList(downs)}</div></div>
    ${decays.length ? `<div class="wr-decay"><h3>Inactivity adjustments</h3><p class="muted">Components you haven't played for 2+ weeks drift toward their tab's rating until you play them again.</p>
      <ul class="wr-moves">${decays.map((x) => `<li><span>${esc(unitName(x.u))} <small>(${x.weeks} weeks)</small></span>${Math.round(x.step) ? `${delta(x.step)} <small>this week · ${Math.round(x.d)} in all</small>` : `<small>${Math.round(x.d)} in all</small>`}</li>`).join('')}</ul></div>` : ''}
  </section>`));
  // Category breakdowns: previous, current, change and a four-week chart per component.
  const cats = el(`<div class="wr-cats">${trs.map((tr) => {
    const units = cur.state[tr].units.filter((x) => x.unit);
    const series = units.map((x, i) => ({ unit: x.unit, name: unitName(x.unit), color: UNIT_COLORS[i % UNIT_COLORS.length],
      values: engs.map((e) => { const y = e.state[tr].units.find((z) => z.unit === x.unit); return y && y.n >= e.state[tr].need ? dojoRating(tr, y.est) : null; }) }));
    const hid = (reportView.hidden[tr] ??= new Set());
    return `<details class="panel wr-cat" data-tr="${tr}"><summary><span class="wr-cat-name" style="color:${CAT_LOOK[tr].color}">${CAT_TITLE[tr]}</span>
        <span>${tabVal(prev, tr) == null ? '–' : Math.round(tabVal(prev, tr))} → <b>${tabVal(cur, tr) == null ? '–' : Math.round(tabVal(cur, tr))}</b> ${tabVal(cur, tr) != null && tabVal(prev, tr) != null ? dd(tabVal(cur, tr), tabVal(prev, tr)) : ''}</span></summary>
      <div class="wr-chips">${series.map((s) => `<button type="button" class="wr-chip ${hid.has(s.unit) ? 'off' : ''}" data-u="${s.unit}" style="--c:${s.color}">${esc(s.name)}</button>`).join('')}</div>
      <div class="wr-cat-chart">${weekChart(series.filter((s) => !hid.has(s.unit)), labels, { height: 170 })}</div>
      <table class="theme-table wr-table"><thead><tr><th>Component</th><th>Last week</th><th>Now</th><th>Change</th></tr></thead><tbody>
      ${series.map((s) => { const a = s.values.at(-1), b = s.values.at(-2); return `<tr><td><i class="wr-dot" style="background:${s.color}"></i>${esc(s.name)}</td><td>${b == null ? '–' : Math.round(b)}</td><td><b>${a == null ? '–' : Math.round(a)}</b></td><td>${a != null && b != null ? dd(a, b) : ''}</td></tr>`; }).join('')}
      </tbody></table></details>`;
  }).join('')}</div>`);
  cats.addEventListener('click', (e) => {
    const chip = e.target.closest('.wr-chip');
    if (!chip) return;
    const det = chip.closest('.wr-cat');
    const hid = reportView.hidden[det.dataset.tr];
    hid.has(chip.dataset.u) ? hid.delete(chip.dataset.u) : hid.add(chip.dataset.u);
    const open = [...cats.querySelectorAll('.wr-cat')].map((d) => d.open);
    showWeekly(upd).then(() => document.querySelectorAll('.wr-cat').forEach((d, i) => (d.open = open[i])));
  });
  page.append(cats);
  // Training: this week and the three before, effort apart from skill.
  const end = upd ?? clockNow() + 1;
  const weeks = Array.from({ length: REPORT_WEEKS }, (_, i) => {
    const to = end - (REPORT_WEEKS - 1 - i) * W, from = to - W;
    return { from, to, ...weekTraining(from, to, ratingEngine(from >= WEEKLY.start ? lastUpdate(from) : null)) };
  });
  const wk = weeks.at(-1);
  const pct = (v) => (v == null ? '–' : `${Math.round(v * 100)}%`);
  const trend = (key, fmt) => `<span class="wr-trend">${weeks.map((w, i) => `<i title="${fmtDay(w.from)}–${fmtDay(w.to - 1)}: ${w[key] == null ? '–' : fmt(w[key])}" style="height:${(() => { const mx = Math.max(...weeks.map((x) => x[key] ?? 0)) || 1; return Math.max(6, ((w[key] ?? 0) / mx) * 100); })()}%" class="${i === weeks.length - 1 ? 'now' : ''}"></i>`).join('')}</span>`;
  const perf = wk.acc != null && wk.expAcc != null ? wk.acc - wk.expAcc : null;
  page.append(el(`<section class="panel wr-training">
    <h2>Training this week</h2>
    <div class="wr-split">
      <div><h3>Effort</h3>
        <div class="wr-stat"><small>Puzzles attempted</small><b>${wk.n.toLocaleString()}</b>${trend('n', (v) => v.toLocaleString())}</div>
        <div class="wr-stat"><small>Time training</small><b>${fmtDur(wk.ms)}</b>${trend('ms', fmtDur)}</div>
        <div class="wr-stat"><small>New puzzles</small><b>${wk.fresh.toLocaleString()}</b><span class="muted">${wk.n > wk.fresh ? `${(wk.n - wk.fresh).toLocaleString()} repeat${wk.n - wk.fresh === 1 ? '' : 's'}` : 'no repeats'}</span></div></div>
      <div><h3>Skill shown</h3>
        <div class="wr-stat"><small>First-try accuracy</small><b>${pct(wk.acc)}</b>${trend('acc', pct)}</div>
        <div class="wr-stat"><small>Vs. puzzle difficulty</small><b>${perf == null ? '–' : `${perf >= 0 ? '+' : ''}${Math.round(perf * 100)}%`}</b><span class="muted">${wk.expAcc == null ? '' : `expected ${pct(wk.expAcc)} at avg puzzle rating ${wk.avgRating}`}</span></div>
        <div class="wr-stat"><small>Typical solve time</small><b>${wk.med == null ? '–' : fmtSec(wk.med)}</b>${trend('med', fmtSec)}</div></div>
    </div>
    <div class="wr-cohort"><div class="loading">Comparing with your cohort…</div></div>
  </section>`));
  // Cohort comparison: everyone's saved (all-time) numbers, so it's a rough guide.
  const everyone = await COHORT_SOURCES[COHORT_SOURCE].load().catch(() => null);
  const box = page.querySelector('.wr-cohort');
  if (!box) return;
  const me = everyone?.find((p) => p.me);
  const mates = everyone?.filter((p) => !p.me && me?.cohort && p.cohort === me.cohort && p.attempts) ?? [];
  if (!mates.length || wk.acc == null) { box.innerHTML = '<p class="muted">Your cohort comparison shows once you and others in your cohort have played.</p>'; return; }
  const accs = mates.map((p) => p.accuracy).filter((v) => v != null);
  const times = mates.map((p) => p.avgMs).filter((v) => v != null);
  const avg = (xs) => (xs.length ? sum(xs) / xs.length : null);
  const below = (xs, v) => Math.round((xs.filter((x) => x < v).length / Math.max(1, xs.length)) * 100);
  box.innerHTML = `<h3>Vs. your cohort (${esc(me.cohort)})</h3>
    <div class="wr-split">
      <div class="wr-stat"><small>First-try accuracy</small><b>${pct(wk.acc)}</b><span class="muted">cohort ${pct(avg(accs))} · better than ${below(accs, wk.acc)}%</span></div>
      <div class="wr-stat"><small>Typical solve time</small><b>${wk.med == null ? '–' : fmtSec(wk.med)}</b><span class="muted">${times.length && wk.med != null ? `cohort ${fmtSec(avg(times))} · faster than ${100 - below(times, wk.med)}%` : ''}</span></div>
    </div>`;
}

// ---- Rating accuracy (the community's buckets) -------------------------------------------------
// How sure everyone's ratings can be depends on how many members have finished calibrating:
// - per cohort, calibrated members anchor the scale to Dojo cohorts. The spread of ratings inside a
//   cohort is about 250 points, so its average is known to about 250 / sqrt(members):
//   10 members +-80, 30 +-45, 50 +-35. Those are the tiers (ACCURACY_TIERS).
// - Dojo-wide: rated players in the whole Dojo (dojo). The two milestones are separate.
// These count participation behind the ratings, not a promise of statistical confidence.
// A member counts once all three tab ratings are calibrated (they have an Overall rating).
const ACCURACY_TIERS = [
  { name: 'Rough', per: 10, dojo: 100 },
  { name: 'Solid', per: 25, dojo: 250 },
  { name: 'Fine', per: 50, dojo: 500 },
  { name: 'Precise', per: 100, dojo: 1000 },
];
const isCalibrated = (p) => p.overallRating != null;
// Thin top cohorts count as one group ("2100+") for a level until each of them has enough rated
// players on its own; then they split back into separate cohorts for that level.
const MERGE_FROM = '2100-2200';
function calGroups(players, per) {
  const rated = (c) => players.filter((p) => p.cohort === c && isCalibrated(p)).length;
  const i = DOJO_COHORTS.indexOf(MERGE_FROM);
  const top = DOJO_COHORTS.slice(i);
  const one = (c) => ({ name: c, cohorts: [c] });
  const groups = [...DOJO_COHORTS.slice(0, i).map(one), ...(top.every((c) => rated(c) >= per) ? top.map(one) : [{ name: `${MERGE_FROM.split('-')[0]}+ combined`, cohorts: top }])];
  return groups.map((g) => ({ ...g, rated: sum(g.cohorts.map(rated)) }));
}
// Your cohort's level (null = Unrated), the next one, and its rated players (its group's, if merged).
function cohortLevel(players, cohort) {
  const at = (t) => calGroups(players, t.per).find((g) => g.cohorts.includes(cohort)) ?? { name: cohort, rated: 0 };
  const level = [...ACCURACY_TIERS].reverse().find((t) => at(t).rated >= t.per) ?? null;
  const next = ACCURACY_TIERS.find((t) => at(t).rated < t.per) ?? null;
  const g = at(next ?? ACCURACY_TIERS.at(-1));
  return { level, next, rated: g.rated, group: g.name };
}
// Dojo-wide: per level, rated players in the whole Dojo against its goal; tier = the one being
// worked on. In puzzles: the closest unrated players finish placement (placement puzzles minus
// what they've played), and any slots still empty need new players doing the full placement.
function dojoLevel(players, place = 200) {
  const rated = players.filter(isCalibrated).length;
  const waiting = players.filter((p) => !isCalibrated(p)).map((p) => Math.max(0, place - (p.attempts || 0))).sort((a, b) => a - b);
  const rows = ACCURACY_TIERS.map((t) => {
    const short = Math.max(0, t.dojo - rated);
    const near = waiting.slice(0, short);
    const puzzlesLeft = sum(near) + (short - near.length) * place;
    return { tier: t, players: rated, playersGoal: t.dojo, done: rated >= t.dojo, puzzlesLeft, puzzlesGoal: t.dojo * place };
  });
  return { rows, ...(rows.find((r) => !r.done) ?? rows.at(-1)) };
}
// The Dojo-wide accuracy box: the level reached so far and one bar to the next.
function dojoAccuracyBox(players) {
  const { rows } = dojoLevel(players);
  const have = rows[0].players;
  const level = rows.filter((r) => r.done).at(-1)?.tier, next = rows.find((r) => !r.done)?.tier;
  return `<div class="cm-goal all">
      <div class="cm-goal-top"><span>Dojo accuracy: <b>${level?.name ?? 'Unrated'}</b></span><span>${have.toLocaleString()}${next ? ` / ${next.dojo.toLocaleString()} to <b>${next.name}</b>` : ' rated players'}</span></div>
      <div class="cm-bar"><div style="width:${next ? (have / next.dojo) * 100 : 100}%"></div></div>
    </div>`;
}
function ratingAccuracySection(players, myCohort) {
  const bar = (v, goal) => `<div class="cm-bar"><div style="width:${goal ? Math.min(100, (v / goal) * 100) : 0}%"></div></div>`;
  const cl = myCohort ? cohortLevel(players, myCohort) : null;
  const mine = cl?.rated ?? 0, myTier = cl?.level, nextTier = cl?.next;
  return `<section class="panel community">
    <h2>Rating Accuracy</h2>
    <p class="cm-intro">Ratings get more accurate as more Dojoers finish placement, in your cohort and across the Dojo.</p>
    ${myCohort ? `<div class="cm-goal ${myTier ? 'done' : ''}">
      <div class="cm-goal-top"><b>Your cohort (${esc(cl.group)})</b><span>${mine.toLocaleString()} rated</span></div>
      ${bar(mine, nextTier?.per ?? mine)}
      <p>Accuracy: <b>${myTier ? myTier.name : 'Unrated'}</b>.${nextTier ? ` When ${(nextTier.per - mine).toLocaleString()} more Dojoer${nextTier.per - mine === 1 ? '' : 's'} in your cohort finish placement, it becomes <b>${nextTier.name}</b>.` : ''}</p>
    </div>` : ''}
    ${dojoAccuracyBox(players)}
  </section>`;
}

// ---- Review: puzzles you missed on the first try ---------------------------------------
async function findPuzzle(id) {
  const rec = puzzleRec(id);
  if (!rec) return null;
  const [tr, key] = splitKey(rec.k);
  if (!catalog(tr)?.themes.some((t) => t.key === key)) return null; // e.g. an opening ladder that no longer exists
  const theme = await loadTheme(key, tr);
  for (const st of theme.sets) {
    const p = st.puzzles.find((x) => x.id === id);
    if (p) return { ...p, key, track: tr };
  }
  return null;
}
// Takes puzzles that are no longer in the puzzle data (swapped for more popular ones, or removed
// by an admin) out of the review queue, so the queue only counts puzzles that can come up. A
// puzzle stays when its tab or ladder file couldn't be loaded (e.g. offline). Returns how many left.
async function pruneReview() {
  const byKey = new Map();
  for (const id of reviewIds()) {
    const k = puzzleRec(id).k;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(id);
  }
  let dropped = 0;
  for (const [k, ids] of byKey) {
    const [tr, key] = splitKey(k);
    const cat = tr === 'openings' ? catalogs.openings : catalog(tr); // every opening, not just your picks
    if (!cat) continue;
    let have = new Set();
    if (cat.themes.some((t) => t.key === key)) {
      try {
        have = new Set((await loadTheme(key, tr)).sets.flatMap((st) => st.puzzles.map((p) => p.id)));
      } catch { continue; }
    }
    for (const id of ids) {
      if (have.has(id) && !isRemoved(id)) continue;
      puzzleRec(id).rev = 0;
      dropped++;
    }
  }
  if (dropped) {
    puzzlesVersion++;
    saveProgress();
    renderStats();
  }
  return dropped;
}

// When a review puzzle is next due, in words: "today", "tomorrow", "in 5 days".
function dueText(r, now = Date.now()) {
  const days = Math.round((dueAt(r) - dayStart(now)) / DAY_MS);
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}
// Review: puzzles you missed on the first try come back on a schedule (REVIEW_DAYS). The main
// button plays what's due now; "Practice ahead" plays others early (that doesn't move them on).
// Sets can be kept to one theme. The order choice for practice is kept in your settings.
function showReview() {
  const ids = reviewIds();
  const due = dueIds();
  const rs = (progress.settings.review ??= { order: 'random' });
  const byTheme = new Map();
  for (const id of due) {
    const k = puzzleRec(id).k;
    byTheme.set(k, (byTheme.get(k) ?? 0) + 1);
  }
  const themes = [...byTheme.entries()].sort((a, b) => b[1] - a[1] || themeName(a[0]).localeCompare(themeName(b[0])));
  const tabOf = (k) => TRACKS[splitKey(k)[0]]?.label ?? '';
  const rows = ids.map((id) => [id, puzzleRec(id)]).sort((a, b) => dueAt(a[1]) - dueAt(b[1]));
  const nextDue = rows.find(([, r]) => dueAt(r) > Date.now());
  const steps = (r) => `<span class="rv-steps" title="${r.step ?? 0} of ${REVIEW_DAYS.length} reviews done">${REVIEW_DAYS.map((_, i) => `<i class="${i < (r.step ?? 0) ? 'on' : ''}"></i>`).join('')}</span>`;
  const page = el(`<div class="practice-page">
    <div class="sessions-head"><h1>Review</h1></div>
    <p class="page-intro">Puzzles you miss come back after 1 day, 3 days, 1 week and 1 month. Solve one first try each time
      it's due and it leaves the queue; miss it and it starts over.</p>
    <section class="panel">
      ${ids.length
        ? `<div class="review-top">
             <div><b class="big-num">${due.length.toLocaleString()}</b> due now
               <div class="muted small">${ids.length.toLocaleString()} in your queue${!due.length && nextDue ? ` · next one due ${dueText(nextDue[1])}` : ''}</div></div>
             <div class="review-go">
               ${due.length ? `<button class="btn primary" id="rStart">Review ${Math.min(SET_SIZE, due.length)} due</button>` : ''}
               <button class="btn ${due.length ? 'ghost' : 'primary'}" id="rAhead" title="Play puzzles that aren't due yet. They stay on their schedule.">Practice ahead</button>
             </div></div>
           ${themes.length ? `<div class="review-themes"><span class="tp-label">Due by theme <small>a set from one theme</small></span>
             <div class="chips">${themes.map(([k, n]) => `<button type="button" class="chip-btn" data-k="${esc(k)}">${esc(themeName(k))} <small>${tabOf(k)}</small> <b>${n}</b></button>`).join('')}</div></div>` : ''}
           <div class="vt-scroll"><table class="theme-table review-table"><thead><tr><th>Puzzle</th><th>Theme</th><th>Tab</th><th>Rating</th><th>Reviews</th><th>Due</th></tr></thead><tbody>
           ${rows.slice(0, 200).map(([id, r]) => `<tr class="${dueAt(r) <= Date.now() ? 'is-due' : ''}"><td><button type="button" class="link-btn rv-open" data-id="${esc(id)}" title="Review this puzzle">${esc(id)}</button></td>
               <td>${esc(themeName(r.k))}</td><td>${tabOf(r.k)}</td><td>${r.r}</td><td>${steps(r)}</td><td>${dueText(r)}</td></tr>`).join('')}</tbody></table></div>
           ${rows.length > 200 ? `<p class="muted">Showing the first 200 of ${rows.length.toLocaleString()}.</p>` : ''}`
        : '<div class="empty-card">Nothing to review. Puzzles you miss land here and come back on a schedule.</div>'}
    </section>
  </div>`);
  $app.replaceChildren(page);
  page.querySelectorAll('.rv-open').forEach((b) => (b.onclick = () => reviewById(b.dataset.id)));
  page.querySelector('#rStart')?.addEventListener('click', () => startReviewRun({ due: true }));
  page.querySelector('#rAhead')?.addEventListener('click', () => startReviewRun({ order: rs.order }));
  if (ids.length) pruneReview().then((n) => n && location.hash === '#/review' && showReview());
  page.querySelectorAll('.review-themes .chip-btn').forEach((b) => {
    b.onclick = () => startReviewRun({ due: true, key: b.dataset.k });
  });
}
// A review set. due: the puzzles due now, longest overdue first (else any in the queue, in random
// order: practice ahead). key keeps it to one theme; size caps it (the warm-up plays 5).
async function startReviewRun({ due = false, order = 'random', key = null, size = SET_SIZE, warmup = false } = {}) {
  const queue = () => (due ? dueIds() : reviewIds()).filter((id) => !key || puzzleRec(id).k === key);
  const pool = queue();
  const ids = (due || order !== 'random' ? pool : shuffle(pool.slice())).slice(0, size * 3);
  const found = livePuzzles((await Promise.all(ids.map(findPuzzle))).filter(Boolean)).slice(0, size);
  if (!found.length) return toast('Those puzzles are no longer in the puzzle data.');
  if (warmup) progress.warmupDay = today();
  const left = () => queue().length;
  const what = warmup ? 'Puzzles due for review'
    : `${key ? esc(themeName(key)) : due ? 'Due for review' : 'Practice ahead'}${due ? '' : ` · ${order === 'random' ? 'random order' : 'oldest first'}`}`;
  cleanupBoard();
  playRun({
    mode: 'review',
    puzzles: found,
    backHref: warmup ? '#/' : '#/review',
    backLabel: warmup ? 'Dashboard' : 'Review queue',
    head: `<h2>${warmup ? 'Warm-up' : 'Review'}</h2><div class="set-sub">${what}</div>`,
    rule: due ? '' : 'Practice ahead: these puzzles stay on their review schedule.',
    finish: (r) => runResult(r, found, {
      title: warmup ? 'Warm-up done' : 'Review done',
      again: warmup ? ['Start training', () => (location.hash = hrefHome(track))]
        : left() ? [`Review ${Math.min(SET_SIZE, left())} more`, () => startReviewRun({ due, order, key })] : ['Back to review', () => showReview()],
      back: warmup ? ['Dashboard', () => (location.hash = '#/')] : ['Review queue', () => showReview()],
      extra: `<div class="solved-note">${due ? `${r.results.filter(Boolean).length} of ${found.length} solved first try · ${dueIds().length.toLocaleString()} still due` : `${left().toLocaleString()} in your queue`}</div>`,
    }),
  });
}

// Dashboard card: a short warm-up of puzzles due for review, once a day until you play or skip it.
function warmupCard() {
  const n = dueIds().length;
  if (!n || progress.warmupDay === today()) return '';
  return `<section class="warmup-card">
    <div><h3>Warm-up</h3><p>${n.toLocaleString()} due for review</p></div>
    <div class="warmup-go"><button type="button" class="btn ghost" id="wuSkip">Skip</button><button type="button" class="btn primary" id="wuStart">Start</button></div>
  </section>`;
}
function wireWarmup(page) {
  page.querySelector('#wuStart')?.addEventListener('click', () => startReviewRun({ due: true, size: WARMUP_SIZE, warmup: true }));
  page.querySelector('#wuSkip')?.addEventListener('click', () => {
    progress.warmupDay = today();
    saveProgress();
    page.querySelector('.warmup-card')?.remove();
  });
}

// ---- Puzzle votes: thumbs up / down, and the Top Puzzles tab ------------------------------
// Anyone can give a puzzle a thumbs up (+1) or down (-1); clicking your vote again takes it back.
// On chessdojo.club votes are saved to your account and everyone's are added up (askHost 'vote' /
// 'votes'); off the site they stay in this browser. A puzzle's score is ups minus downs. The Top
// Puzzles tab lists the best (score above 0) and worst (below 0) puzzles, sortable by votes.
const VOTES_KEY = 'tacticsLadder.votes';
// Puzzles an admin removed (id -> {puzzleId, key, rating, removedAt}) are skipped everywhere.
// Saved progress on them is kept. The list is kept here too so it works offline.
const REMOVED_KEY = 'tacticsLadder.removed';
const votes = { mine: {}, all: new Map(), removed: new Map(), loaded: false, loading: null };
try { votes.mine = JSON.parse(localStorage.getItem(VOTES_KEY) || '{}') || {}; } catch {}
try { votes.removed = new Map((JSON.parse(localStorage.getItem(REMOVED_KEY) || '[]') || []).map((r) => [r.puzzleId, r])); } catch {}
const keepMyVotes = () => { try { localStorage.setItem(VOTES_KEY, JSON.stringify(votes.mine)); } catch {} };
const keepRemoved = () => { try { localStorage.setItem(REMOVED_KEY, JSON.stringify([...votes.removed.values()])); } catch {} };
const isRemoved = (id) => votes.removed.has(id);
const livePuzzles = (ps) => (votes.removed.size ? ps.filter((p) => !votes.removed.has(p.id)) : ps);
// Off the site the only votes are yours (kept with the puzzle's key and rating).
function localVoteTotals() {
  const all = new Map();
  for (const [id, v] of Object.entries(votes.mine)) {
    if (!v?.vote) continue;
    all.set(id, { puzzleId: id, key: v.key, rating: v.rating, up: v.vote === 1 ? 1 : 0, down: v.vote === -1 ? 1 : 0 });
  }
  return all;
}
const myVote = (id) => votes.mine[id]?.vote ?? 0;
function loadVotes(force = false) {
  if (votes.loading && !force) return votes.loading;
  if (!HOSTED) {
    votes.all = localVoteTotals();
    votes.loaded = true;
    return (votes.loading = Promise.resolve());
  }
  votes.loading = askHost('votes').then((res) => {
    if (!res.ok) throw new Error(`votes ${res.status}`);
    votes.all = new Map(res.data.puzzles.map((p) => [p.puzzleId, p]));
    votes.removed = new Map((res.data.removed ?? []).map((r) => [r.puzzleId, r]));
    keepRemoved();
    // The server has your votes on every device; keep them here with each puzzle's key and rating.
    const mine = {};
    for (const [id, v] of Object.entries(res.data.mine)) {
      const p = votes.all.get(id);
      mine[id] = { vote: v, key: p?.key ?? votes.mine[id]?.key, rating: p?.rating ?? votes.mine[id]?.rating };
    }
    votes.mine = mine;
    keepMyVotes();
    votes.loaded = true;
  }).catch(() => { votes.loading = null; });
  return votes.loading;
}
// Gives a puzzle your thumbs up (1) or down (-1); the same vote again takes it back.
function castVote(p, v) {
  const id = p.id;
  const k = sessionKey(p.key, p.track);
  const old = myVote(id);
  const now = old === v ? 0 : v;
  const tot = votes.all.get(id) ?? { puzzleId: id, key: k, rating: p.rating, up: 0, down: 0 };
  if (old === 1) tot.up--;
  if (old === -1) tot.down--;
  if (now === 1) tot.up++;
  if (now === -1) tot.down++;
  if (tot.up + tot.down > 0) votes.all.set(id, tot);
  else votes.all.delete(id);
  if (now) votes.mine[id] = { vote: now, key: k, rating: p.rating };
  else delete votes.mine[id];
  keepMyVotes();
  refreshVoteButtons(id);
  if (HOSTED) {
    askHost('vote', { puzzleId: id, vote: now, key: k, rating: p.rating })
      .then((res) => { if (!res.ok) throw new Error(); })
      .catch(() => toast('Couldn’t save your vote. Try again in a moment.'));
  }
}
// Admins: takes a puzzle out of the app for everyone (removed = true) or puts it back.
function setRemoved(t, removed) {
  if (!HOSTED || !cloud.admin) return;
  const row = { puzzleId: t.puzzleId, key: t.key, rating: t.rating };
  if (removed) votes.removed.set(t.puzzleId, { ...row, removedAt: new Date().toISOString() });
  else votes.removed.delete(t.puzzleId);
  keepRemoved();
  return askHost('removePuzzle', { ...row, removed })
    .then((res) => { if (!res.ok) throw new Error(); })
    .catch(() => {
      toast('Couldn’t save that. Try again in a moment.');
      return loadVotes(true);
    });
}
const THUMB_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M7 10.5V20H4.5a1 1 0 01-1-1v-7.5a1 1 0 011-1H7z"/><path d="M7 10.5l3.6-6.6a1.6 1.6 0 013 .8V9h5.1a2 2 0 012 2.3l-1.2 7a2 2 0 01-2 1.7H7"/></svg>';
const THUMB_DOWN = `<span class="flip">${THUMB_UP}</span>`;
// Puzzles shown with vote buttons, by id, so a click can find the puzzle.
const votePuzzles = new Map();
function voteButtons(p) {
  if (!p?.id || !p.key) return '';
  votePuzzles.set(p.id, p);
  if (!votes.loaded) loadVotes().then(() => refreshVoteButtons(p.id));
  return `<div class="vote-row" data-vote-id="${esc(p.id)}">${voteInner(p.id)}</div>`;
}
function voteInner(id) {
  const mine = myVote(id);
  const t = votes.all.get(id);
  return `<button type="button" class="vote-btn up ${mine === 1 ? 'on' : ''}" data-vote="1" aria-pressed="${mine === 1}" title="Good puzzle">${THUMB_UP}<b>${t?.up || ''}</b></button>
    <button type="button" class="vote-btn down ${mine === -1 ? 'on' : ''}" data-vote="-1" aria-pressed="${mine === -1}" title="Bad puzzle">${THUMB_DOWN}<b>${t?.down || ''}</b></button>`;
}
function refreshVoteButtons(id) {
  document.querySelectorAll(`.vote-row[data-vote-id="${CSS.escape(id)}"]`).forEach((row) => {
    row.innerHTML = voteInner(id);
  });
  document.querySelectorAll(`.vt-row[data-id="${CSS.escape(id)}"] .vt-score`).forEach((c) => {
    const t = votes.all.get(id);
    c.textContent = t ? fmtScore(t.up - t.down) : '0';
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.vote-btn');
  if (!b) return;
  const id = b.closest('.vote-row')?.dataset.voteId;
  const p = id && votePuzzles.get(id);
  if (p) castVote(p, Number(b.dataset.vote));
});
const fmtScore = (n) => (n > 0 ? `+${n}` : `${n}`);

// A voted puzzle from its id and app key ("op:w_e4"), even one you've never played.
async function findVotedPuzzle(id, k) {
  const [tr, key] = splitKey(k);
  if (!catalog(tr)?.themes.some((t) => t.key === key)) return null;
  const theme = await loadTheme(key, tr);
  for (const st of theme.sets) {
    const p = st.puzzles.find((x) => x.id === id);
    if (p) return { ...p, key, track: tr };
  }
  return null;
}
// Top Puzzles page: the best voted puzzles (score above 0), then the worst (below 0), each in its
// own table. Both sort by the same column (score by default).
// Leaderboard tabs: players, and the Top Puzzles page.
const leaderboardTabs = (on) => `<div class="seg-tabs stats-tabs head-tabs"><a href="#/leaderboard" class="${on === 'players' ? 'on' : ''}">Players</a><a href="#/leaderboard/puzzles" class="${on === 'puzzles' ? 'on' : ''}">Top Puzzles</a><a href="#/leaderboard/dojo" class="${on === 'dojo' ? 'on' : ''}">Dojo</a></div>`;
async function showTopPuzzles() {
  const ts = (progress.settings.topPuzzles ??= { sort: 'score' });
  const page = el(`<div class="practice-page top-puzzles">
    <div class="sessions-head"><h1>Leaderboard</h1>${leaderboardTabs('puzzles')}</div>
    <h2 class="vt-h2 vt-first">Top Puzzles</h2>
    <section class="panel" id="vtTop"><div class="empty-card">Loading votes…</div></section>
    <h2 class="vt-h2">Worst Puzzles</h2>
    <section class="panel" id="vtWorst"></section>
    ${HOSTED && cloud.admin ? '<h2 class="vt-h2">Removed Puzzles</h2><section class="panel" id="vtRemoved"></section>' : ''}
  </div>`);
  $app.replaceChildren(page);
  await loadVotes(true);
  if (!page.isConnected) return;
  const score = (t) => t.up - t.down;
  const sortKey = ['score', 'up', 'down', 'total', 'rating'].includes(ts.sort) ? ts.sort : 'score';
  const tabOf = (k) => TRACKS[splitKey(k)[0]]?.label ?? '';
  const admin = HOSTED && cloud.admin;
  const fill = (box, worst) => {
    const by = {
      score: (a, b) => (worst ? score(a) - score(b) : score(b) - score(a)),
      up: (a, b) => b.up - a.up,
      down: (a, b) => b.down - a.down,
      total: (a, b) => b.up + b.down - (a.up + a.down),
      rating: (a, b) => b.rating - a.rating,
    };
    const list = [...votes.all.values()].filter((t) => !isRemoved(t.puzzleId) && (worst ? score(t) < 0 : score(t) > 0));
    list.sort((a, b) => by[sortKey](a, b) || by.score(a, b) || b.up + b.down - (a.up + a.down));
    const shown = list.slice(0, 100);
    const th = (k, label) => `<th><button type="button" class="vt-sort ${sortKey === k ? 'on' : ''}" data-sort="${k}">${label}${sortKey === k ? ' ▾' : ''}</button></th>`;
    box.innerHTML = list.length
      ? `<div class="vt-top"><button class="btn primary vt-play">Solve the ${worst ? 'worst' : 'top'} ${Math.min(SET_SIZE, list.length)}</button></div>
         <div class="vt-scroll"><table class="theme-table vt-table"><thead><tr><th>#</th><th>Puzzle</th><th>Theme</th><th>Tab</th>${th('rating', 'Rating')}${th('score', 'Score')}${th('up', '👍')}${th('down', '👎')}${th('total', 'Votes')}<th></th></tr></thead><tbody>
         ${shown.map((t, i) => `<tr class="vt-row" data-id="${esc(t.puzzleId)}" data-k="${esc(t.key)}">
           <td>${i + 1}</td><td><a href="https://lichess.org/training/${esc(t.puzzleId)}" target="_blank" rel="noopener">${esc(t.puzzleId)}</a></td>
           <td>${esc(themeName(t.key))}</td><td>${tabOf(t.key)}</td><td>${shownRating(splitKey(t.key)[0], t.rating) ?? '–'}</td>
           <td class="vt-score ${score(t) > 0 ? 'pos' : 'neg'}">${fmtScore(score(t))}</td><td>${t.up}</td><td>${t.down}</td><td>${t.up + t.down}</td>
           <td><button type="button" class="btn ghost small vt-go">Solve</button>${admin ? '<button type="button" class="btn ghost small vt-rm" title="Take this puzzle out of the app for everyone. Saved progress is kept.">Remove</button>' : ''}</td></tr>`).join('')}</tbody></table></div>
         ${list.length > shown.length ? `<p class="muted">Showing the first 100 of ${list.length.toLocaleString()}.</p>` : ''}`
      : `<div class="empty-card">${worst ? 'No puzzles have more thumbs down than up yet.' : 'No puzzles have been voted up yet.'}</div>`;
    box.querySelectorAll('.vt-sort').forEach((b) => {
      b.onclick = () => { ts.sort = b.dataset.sort; saveProgress(); showTopPuzzles(); };
    });
    const play = async (rows) => {
      const found = (await Promise.all(rows.map((t) => findVotedPuzzle(t.puzzleId, t.key)))).filter(Boolean);
      if (!found.length) return toast('Those puzzles are no longer in the puzzle data.');
      startVotedRun(found, worst ? 'worst' : 'top');
    };
    box.querySelector('.vt-play')?.addEventListener('click', () => play(list.slice(0, SET_SIZE)));
    box.querySelectorAll('.vt-go').forEach((b) => {
      b.onclick = () => {
        const tr = b.closest('.vt-row');
        play([{ puzzleId: tr.dataset.id, key: tr.dataset.k }]);
      };
    });
    box.querySelectorAll('.vt-rm').forEach((b) => {
      b.onclick = () => {
        const t = votes.all.get(b.closest('.vt-row').dataset.id);
        if (!t || !confirm(`Remove puzzle ${t.puzzleId} for everyone? Saved progress is kept, and you can put it back.`)) return;
        b.disabled = true;
        Promise.resolve(setRemoved(t, true)).then(() => showTopPuzzles());
      };
    });
  };
  // Admins: puzzles taken out of the app, newest first, with a button to put each back.
  const fillRemoved = (box) => {
    const list = [...votes.removed.values()].sort((a, b) => (b.removedAt || '').localeCompare(a.removedAt || ''));
    box.innerHTML = list.length
      ? `<div class="vt-scroll"><table class="theme-table vt-table"><thead><tr><th>Puzzle</th><th>Theme</th><th>Tab</th><th>Rating</th><th>Removed</th><th></th></tr></thead><tbody>
         ${list.map((t) => `<tr class="vt-row" data-id="${esc(t.puzzleId)}">
           <td><a href="https://lichess.org/training/${esc(t.puzzleId)}" target="_blank" rel="noopener">${esc(t.puzzleId)}</a></td>
           <td>${esc(themeName(t.key))}</td><td>${tabOf(t.key)}</td><td>${shownRating(splitKey(t.key)[0], t.rating) ?? '–'}</td>
           <td>${t.removedAt ? new Date(t.removedAt).toLocaleDateString() : ''}</td>
           <td><button type="button" class="btn ghost small vt-restore">Put back</button></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty-card">No puzzles have been removed.</div>';
    box.querySelectorAll('.vt-restore').forEach((b) => {
      b.onclick = () => {
        b.disabled = true;
        Promise.resolve(setRemoved(votes.removed.get(b.closest('.vt-row').dataset.id), false)).then(() => showTopPuzzles());
      };
    });
  };
  fill(page.querySelector('#vtTop'), false);
  fill(page.querySelector('#vtWorst'), true);
  if (admin) fillRemoved(page.querySelector('#vtRemoved'));
}
function startVotedRun(puzzles, which) {
  const worst = which === 'worst';
  cleanupBoard();
  playRun({
    mode: 'practice',
    puzzles,
    backHref: '#/leaderboard/puzzles',
    backLabel: 'Top Puzzles',
    head: `<h2>${worst ? 'Worst Puzzles' : 'Top Puzzles'}</h2><div class="set-sub">${puzzles.length === 1 ? 'One puzzle' : `${puzzles.length} puzzles`} Dojoers voted ${worst ? 'down' : 'up'}</div>`,
    finish: (r) => runResult(r, puzzles, {
      title: worst ? 'Worst puzzles done' : 'Top puzzles done',
      again: ['Back to the list', () => showTopPuzzles()],
      back: ['Top Puzzles', () => showTopPuzzles()],
    }),
  });
}

// ---- Leaderboard (compare against other Dojoers) ------------------------------------
// Where comparison data comes from. Today it's only this device, so you're the whole cohort.
// Later: a 'dojo' source that loads ChessDojo members' stats (same profile shape) from the Dojo API.
const COHORT_SOURCES = {
  local: {
    label: 'This device',
    async load() {
      return [{ id: 'me', me: true, name: progress.settings.name || 'You', cohort: progress.seed?.cohort ?? cloud.cohort ?? null, ...myProfile() }];
    },
  },
  // Everyone who has saved Tactics Forger progress on chessdojo.club. Your own row uses this
  // device's numbers (fresher than the last save) with your Dojo name and cohort.
  dojo: {
    label: 'ChessDojo members',
    async load({ live = false } = {}) {
      const [me] = await COHORT_SOURCES.local.load();
      const res = await liveLeaderboard({ force: live });
      // Who you are: from the reply, or from the progress load if that finished since.
      const me_ = (res?.username || cloud.username)?.toLowerCase();
      // Without the list, or without knowing which row is yours, there's only your own row to show.
      if (!res || !me_) return Object.assign([me], { partial: true });
      // One row per player, and never yours: that's the "you" row, with this device's numbers.
      const seen = new Set();
      const rows = res.players.filter((p) => !seen.has(p.username) && seen.add(p.username));
      const mine = rows.find((p) => p.username?.toLowerCase() === me_);
      const others = rows.filter((p) => p.username?.toLowerCase() !== me_).map((p) => ({
        id: p.username, name: p.displayName, cohort: p.cohort,
        solved: p.solved, setsCleared: p.setsCleared, stars: p.stars, accuracy: p.accuracy, avgMs: p.avgMs,
        // Saved on the puzzle scale, shown on the Dojo scale.
        rating: shownRating('tactics', p.tracks?.tactics?.rating), openingsRating: shownRating('openings', p.tracks?.openings?.rating),
        endgamesRating: shownRating('endgames', p.tracks?.endgames?.rating), attempts: p.attempts, xp: p.xp,
        openingsAcc: p.tracks?.openings?.accuracy ?? null, tacticsAcc: p.tracks?.tactics?.accuracy ?? null, endgamesAcc: p.tracks?.endgames?.accuracy ?? null,
        ratingChange: p.ratingChange,
      })).map((p) => {
        // Overall once all three tab ratings are calibrated, like your own.
        const rs = [p.rating, p.openingsRating, p.endgamesRating];
        const as = [p.openingsAcc, p.tacticsAcc, p.endgamesAcc].filter((v) => v != null);
        return { ...p, overallRating: rs.every((v) => v != null) ? Math.round(sum(rs) / 3) : null, overallAcc: as.length ? sum(as) / as.length : null };
      });
      return [{ ...me, name: mine?.displayName || me.name, cohort: mine?.cohort ?? me.cohort }, ...others];
    },
  },
  // Preview only: 1,000 made-up Dojoers so the page can be seen with a real-sized cohort.
  demo: {
    label: 'Demo cohort (fake data)',
    async load() {
      const me = await COHORT_SOURCES.local.load();
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const fake = Array.from({ length: 1000 }, (_, i) => {
        const solved = Math.round(Math.exp(rnd() * 7)) - 1; // most have done little, a few a lot
        const acc = Math.min(0.98, 0.55 + rnd() * 0.35);
        return {
          id: `demo${i}`, name: `Demo Dojoer ${i + 1}`, solved, setsCleared: Math.round(solved / 11),
          stars: Math.round(solved / 6), accuracy: solved ? acc : null, avgMs: solved ? 4000 + rnd() * 30000 : null,
          rating: solved ? Math.round(400 + rnd() * 1500) : null,
          openingsRating: solved && rnd() < 0.6 ? Math.round(400 + rnd() * 1500) : null,
          endgamesRating: solved && rnd() < 0.5 ? Math.round(400 + rnd() * 600) : null, attempts: solved, xp: solved * 15,
          cohort: DEMO_COHORTS[Math.floor(rnd() * DEMO_COHORTS.length)],
        };
      }).map((p, i) => ({ ...p, ratingChange: p.rating && p.openingsRating && p.endgamesRating && i % 7 ? { at: lastUpdate(), overall: (i % 5) * 6 - 12 } : null, overallRating: p.rating && p.openingsRating && p.endgamesRating ? Math.round((p.rating + p.openingsRating + p.endgamesRating) / 3) : null }));
      return [...me, ...fake];
    },
  },
};
const COHORT_SOURCE = new URLSearchParams(location.search).has('demo-cohort') ? 'demo' : HOSTED ? 'dojo' : 'local';
const DEMO_COHORTS = ['0-400', '400-600', '600-700', '800-900', '1000-1100', '1200-1300', '1400-1500', '1600-1700', '1800-1900', '2000-2100'];

// ---- Community stats -----------------------------------------------------------------------------
// Everyone's latest saved numbers. One fetch is shared by the calibration card, the leaderboard and
// Community, and reused for up to 2 minutes (force: fetch now, e.g. right after you finish a set).
async function liveLeaderboard({ force = false } = {}) {
  const c = liveLeaderboard.cache;
  if (c?.pending) return c.pending;
  if (!force && c?.res && Date.now() - c.at < CAL_POLL_MS) return c.res;
  const pending = askHost('leaderboard').catch(() => null)
    // Who you are: from this reply, or from the progress load if the site hadn't loaded your account yet.
    .then((res) => (res?.ok ? { username: res.username || cloud.username, players: res.data.players } : null));
  liveLeaderboard.cache = { ...c, pending };
  const res = await pending;
  // Without your username your own row can't be told apart, so don't keep that reply.
  liveLeaderboard.cache = res?.username ? { res, at: Date.now() } : { ...c, pending: null };
  return res ?? c?.res ?? null;
}
// The Dojo cohorts. How sure cohort ratings can be is in ACCURACY_TIERS (rated players per cohort).
const DOJO_COHORTS = ['0-300', '300-400', '400-500', '500-600', '600-700', '700-800', '800-900', '900-1000',
  '1000-1100', '1100-1200', '1200-1300', '1300-1400', '1400-1500', '1500-1600', '1600-1700', '1700-1800',
  '1800-1900', '1900-2000', '2000-2100', '2100-2200', '2200-2300', '2300-2400', '2400+'];
const cohortOrder = (c) => Number(String(c).match(/\d+/)?.[0] ?? 9999);
function communityStats(players) {
  const tot = (list) => {
    const attempts = sum(list.map((p) => p.attempts || 0));
    return {
      players: list.length,
      solved: sum(list.map((p) => p.solved || 0)),
      sets: sum(list.map((p) => p.setsCleared || 0)),
      attempts,
      ms: sum(list.map((p) => (p.attempts || 0) * (p.avgMs || 0))),
      accuracy: attempts ? sum(list.map((p) => (p.accuracy || 0) * (p.attempts || 0))) / attempts : null,
      rating: (() => {
        const rs = list.map((p) => p.rating).filter((v) => v != null);
        return rs.length ? Math.round(sum(rs) / rs.length) : null;
      })(),
    };
  };
  const byCohort = new Map();
  for (const p of players) if (p.cohort) byCohort.set(p.cohort, [...(byCohort.get(p.cohort) ?? []), p]);
  return {
    all: tot(players),
    cohorts: [...byCohort.entries()].sort((a, b) => cohortOrder(a[0]) - cohortOrder(b[0])).map(([c, list]) => ({ cohort: c, ...tot(list) })),
  };
}
const fmtHours = (ms) => {
  const h = ms / 3600e3;
  return h >= 100 ? `${Math.round(h).toLocaleString()}h` : h >= 1 ? `${h.toFixed(1)}h` : `${Math.round(ms / 60e3)}m`;
};
function communitySection(players, myCohort) {
  const st = communityStats(players);
  const mine = st.cohorts.find((c) => c.cohort === myCohort);
  const bar = (v, goal) => `<div class="cm-bar"><div style="width:${goal ? Math.min(100, (v / goal) * 100) : 0}%"></div></div>`;
  const inCohort = (c) => players.filter((p) => p.cohort === c);
  const when = liveLeaderboard.cache?.at ? new Date(liveLeaderboard.cache.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : null;
  const cl = mine ? cohortLevel(players, myCohort) : null;
  const ratedIn = (c) => inCohort(c).filter(isCalibrated).length;
  const TOP = ACCURACY_TIERS.at(-1).per;
  return `<section class="panel community">
    <h2>Community <span class="h2-meta">${when ? `updated ${when} · refreshes every 2 min` : 'everyone in the Tactics Forger'}</span></h2>
    <div class="cm-totals">
      <div><b>${st.all.players.toLocaleString()}</b><small>Dojoer${st.all.players === 1 ? '' : 's'}</small></div>
      <div><b>${st.all.solved.toLocaleString()}</b><small>puzzles solved</small></div>
      <div><b>${fmtHours(st.all.ms)}</b><small>time spent</small></div>
      <div><b>${st.all.accuracy == null ? '–' : `${Math.round(st.all.accuracy * 100)}%`}</b><small>first-try accuracy</small></div>
    </div>
    ${dojoAccuracyBox(players)}
    <a class="cm-goal dj-goal" href="#/leaderboard/dojo">
      <span class="cm-goal-top"><b>Dojo Milestones</b>${ICON.chevron}</span>
      ${dojoGoalHtml(st.all, { size: 20 })}
    </a>
    ${cl ? `<div class="cm-goal ${cl.next ? '' : 'done'}">
      <div class="cm-goal-top"><b>${esc(cl.group)}</b><span>${cl.next ? `${cl.rated} / ${cl.next.per} rated players for ${cl.next.name}` : `${cl.rated} rated players`}</span></div>
      ${bar(cl.rated, (cl.next ?? cl.level).per)}
      <p>Accuracy: <b>${cl.level?.name ?? 'Unrated'}</b>.</p>
    </div>` : ''}
    ${st.cohorts.length ? `<div class="cm-cohorts ${mine ? '' : 'all'}"><table class="theme-table cm-table"><thead><tr><th>Cohort</th><th>Dojoers</th><th>Rated</th><th>Avg solved</th><th>Avg tactics</th><th>Accuracy</th><th>Time</th></tr></thead><tbody>
      ${st.cohorts.map((c) => {
        const ready = ratedIn(c.cohort);
        return `<tr class="${c.cohort === myCohort ? 'me' : ''}"><td>${esc(c.cohort)}</td><td>${c.players.toLocaleString()}</td>
        <td class="cm-cell">${bar(ready, TOP)}<small>${ready}/${TOP}</small></td>
        <td>${Math.round(c.solved / Math.max(1, c.players)).toLocaleString()}</td><td>${c.rating ?? '–'}</td>
        <td>${c.accuracy == null ? '–' : `${Math.round(c.accuracy * 100)}%`}</td><td>${fmtHours(c.ms)}</td></tr>`;
      }).join('')}
    </tbody></table>
    ${mine && st.cohorts.length > 1 ? `<button type="button" class="cm-more"><span>Show all ${st.cohorts.length} cohorts</span><span>Show only my cohort</span></button>` : ''}</div>` : ''}
  </section>`;
}

// Your stats in the shape every cohort member will have.
// Accuracy that moves with every puzzle (ratings only move weekly): your last RECENT_N puzzles in a
// tab, each scored by how many of its moves you got right first try (rating notes §7A; older
// attempts without that count as solved or not). Overall is the average of the three tabs.
let accMemo = { n: -1 };
function recentAccuracy(tr) {
  const n = sum(progress.sessions.map((s) => s.attempts.length));
  if (accMemo.n !== n) {
    const by = {};
    for (let i = progress.sessions.length - 1; i >= 0; i--) {
      const at = progress.sessions[i].attempts;
      for (let j = at.length - 1; j >= 0; j--) {
        const a = at[j], t = splitKey(a[0])[0];
        const list = (by[t] ??= []);
        if (list.length < 2 * RECENT_N) list.push(a[5]?.acc ?? (a[2] ? 1 : 0)); // last 100, then the 100 before
      }
    }
    const avg = (l) => (l?.length ? sum(l) / l.length : null);
    const tabs = Object.fromEntries(Object.keys(TRACKS).map((t) => [t, avg(by[t]?.slice(0, RECENT_N))]));
    // The 100 before, for the trend arrow; needs at least half a window to compare.
    const prev = Object.fromEntries(Object.keys(TRACKS).map((t) => {
      const l = by[t]?.slice(RECENT_N) ?? [];
      return [t, l.length >= RECENT_N / 2 ? avg(l) : null];
    }));
    const have = Object.values(tabs).filter((v) => v != null);
    accMemo = { n, tabs, prev, all: have.length ? sum(have) / have.length : null };
  }
  return tr ? accMemo.tabs[tr] : accMemo.all;
}
// Accuracy over the previous 100 puzzles of a tab (before the last 100), or null if too few.
const previousAccuracy = (tr) => (recentAccuracy(tr), accMemo.prev?.[tr] ?? null);
const pctText = (v) => (v == null ? '–' : `${Math.round(v * 100)}%`);
function myProfile() {
  const stores = Object.values(TRACKS).map((t) => progress[t.store] || {});
  const starVals = stores.flatMap((st) => Object.values(st).flatMap((tp) => Object.values(tp.stars)));
  const attempts = progress.sessions.flatMap((s) => s.attempts);
  const ok = attempts.filter((a) => a[2]).length;
  const n = attempts.length;
  const rt = (tr) => (trackRating(tr).calibrated ? trackRating(tr).shown : null);
  return {
    solved: solvedCount(),
    setsCleared: starVals.filter((x) => x > 0).length,
    stars: sum(starVals),
    accuracy: n ? ok / n : null,
    avgMs: n ? sum(attempts.map((a) => a[3])) / n : null,
    overallRating: n ? overallRating() : null,
    overallAcc: recentAccuracy(),
    openingsAcc: recentAccuracy('openings'), tacticsAcc: recentAccuracy('tactics'), endgamesAcc: recentAccuracy('endgames'),
    rating: rt('tactics'),
    openingsRating: rt('openings'),
    endgamesRating: rt('endgames'),
    attempts: n,
    xp: totalXp(),
    ratingChange: lastRatingChange(),
  };
}
const METRICS = [
  { key: 'solved', label: 'Puzzles solved', fmt: (v) => v.toLocaleString(), better: 'high' },
  { key: 'setsCleared', label: 'Sets cleared', fmt: (v) => v.toLocaleString(), better: 'high' },
  { key: 'accuracy', label: 'First-try accuracy', fmt: (v) => `${Math.round(v * 100)}%`, better: 'high' },
  { key: 'avgMs', label: 'Avg time per puzzle', fmt: (v) => fmtSec(v), better: 'low' },
  { key: 'overallRating', label: 'Overall rating', fmt: (v) => v, better: 'high' },
  { key: 'openingsRating', label: 'Openings rating', fmt: (v) => v, better: 'high' },
  { key: 'rating', label: 'Middlegames rating', fmt: (v) => v, better: 'high' },
  { key: 'endgamesRating', label: 'Endgames rating', fmt: (v) => v, better: 'high' },
];
// Rank and percentile for one metric. Ties share the better rank.
function standingFor(cohort, me, m) {
  const val = me[m.key];
  const vals = cohort.map((p) => p[m.key]).filter((v) => v != null);
  if (val == null) return { val: null, n: vals.length };
  const better = (a, b) => (m.better === 'high' ? a > b : a < b);
  const rank = 1 + vals.filter((v) => better(v, val)).length;
  const others = vals.length - 1;
  const behind = vals.filter((v) => better(val, v)).length; // Dojoers you're ahead of
  return { val, rank, n: vals.length, others, behind, pctAhead: others > 0 ? behind / others : null };
}
function topLabel(st) {
  if (st.val == null) return 'Not enough data yet';
  if (!st.others) return `#1 of 1 · only you so far`;
  const top = Math.max(0.1, (1 - st.pctAhead) * 100);
  return `#${st.rank} of ${st.n.toLocaleString()} · top ${top < 1 ? top.toFixed(1) : Math.round(top)}%`;
}
const standingView = { cohortOnly: savedCohortOnly(), sort: 'solved', asc: false }; // cohortOnly null: your cohort when you have one
// Leaderboard columns you can sort by. `low` means lower is better, so it sorts that way first.
const LB_COLS = [
  { key: 'name', label: 'Dojoer', val: (p) => p.name?.toLowerCase() ?? '', low: true },
  { key: 'cohort', label: 'Cohort', val: (p) => cohortMid(p.cohort) },
  { key: 'solved', label: 'Solved', val: (p) => p.solved },
  { key: 'sets', label: 'Sets', val: (p) => p.setsCleared },
  { key: 'accuracy', label: 'Accuracy', val: (p) => p.accuracy },
  { key: 'avg', label: 'Avg time', val: (p) => p.avgMs, low: true },
  { key: 'overall', label: 'Overall', val: (p) => p.overallRating },
  { key: 'openings', label: 'Openings', val: (p) => p.openingsRating },
  { key: 'tactics', label: 'Middlegames', val: (p) => p.rating },
  { key: 'endgames', label: 'Endgames', val: (p) => p.endgamesRating },
];
// ---- How it works (route #/info) ------------------------------------------------------------
// A small (i) in a card's top-right corner: a short explanation on hover, the matching part of
// How it works on click.
const INFO_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const infoIcon = (sec, tip) => `<a class="info-i" href="#/info/${sec}" data-tip="${esc(tip)}" aria-label="${esc(tip)} More in How it works.">${INFO_ICON}</a>`;
const INFO_SLUG = (t) => t.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
// Plain-language rules. Numbers come from the constants they describe, so the page stays true.
// The ratings explainer video lives with the site's other media (/static/tactics), outside the
// app's folder, so exports don't copy it and "Download for offline" doesn't fetch it.
const MEDIA_DIR = document.querySelector('meta[name="asset-base"]')?.content.replace(/board\/?$/, 'tactics');

function showAbout(focus) {
  const sec = (title, body) => `<section class="info-sec" id="info-${INFO_SLUG(title)}"><h2>${title}</h2>${body}</section>`;
  const ranks = RANKS.map((r, i) => `<li>${rankIcon(r[1], 22)}<b>${r[2]}</b><span>${rankXp(i, 'tactics').toLocaleString()} XP</span></li>`).join('');
  const page = el(`<div class="info-page">
    <h1>How it works</h1>
    <p class="info-lead">Three tabs, each with its own rating: <b style="color:${CAT_LOOK.openings.color}">Openings</b>,
      <b style="color:${CAT_LOOK.tactics.color}">Middlegames</b> and <b style="color:${CAT_LOOK.endgames.color}">Endgames</b>.
      Your <b>Overall</b> rating is the average of the three.</p>

    ${sec('Ladders and sets', `<ul>
      <li>Every theme is a <b>ladder</b> of puzzles from easy to hard, grouped in <b>sets of ${SET_SIZE}</b>.</li>
      <li>Solve <b>${PASS_SCORE} of ${SET_SIZE}</b> on the first try to clear a set and move up. 9 earns 2 stars, ${SET_SIZE} earns 3.</li>
      <li><b>First try</b> means your first move and every move after it were right, without viewing the solution.
        Finishing the line after a wrong move still counts as a miss.</li>
    </ul>`)}

    ${sec('Placement', `<ul>
      <li>Each tab starts with a placement test: <b>${CAL.need.openings * 3}</b> Openings puzzles (${CAL.need.openings} for each of your three repertoires), <b>${CAL.need.tactics * 2}</b> Middlegames puzzles (${CAL.need.tactics} tactical themes, ${CAL.need.tactics} checkmates) and <b>${CAL.need.endgames * ENDGAME_SECTIONS.length}</b> Endgames puzzles (${CAL.need.endgames} for each of the ${ENDGAME_SECTIONS.length} endgame types).</li>
      <li>It sets your first rating, and your ladders start a bit below your level so you warm up on puzzles you can solve.</li>
    </ul>`)}

    ${sec('Ratings', `${MEDIA_DIR && navigator.onLine ? `<video class="info-video" controls playsinline preload="none" width="720" height="1280"
      poster="${MEDIA_DIR}/forger-ratings-poster.webp" src="${MEDIA_DIR}/forger-ratings.mp4" aria-label="How ratings work, a 29-second video"></video>` : ''}<ul>
      <li>Your ratings are on the <b>Dojo scale</b>, so they line up with cohorts: a typical 1200–1300 player is around 1250.</li>
      <li>Puzzle ratings use the same scale. They start from each puzzle's Lichess rating, converted with how Dojo players in each cohort do. Expect to solve about half the puzzles rated the same as you.</li>
      <li>Solving a harder puzzle on the first try counts for more; missing an easy one counts against you more.</li>
      <li>Ratings <b>update once a week</b>, on Friday. Between updates they stay the same, so one bad session can't tank them.</li>
      <li>At the update, every new puzzle counts in full. A repeat counts at ${Math.round(REPEAT_WEIGHT * 100)}%, once per puzzle per week.</li>
      <li>Each tab's rating is the average of its parts: Middlegames has tactical themes and checkmates, Openings your three repertoires, Endgames each type of ending.</li>
      <li>Ratings are <b>provisional</b> for now. As more Dojoers play, they'll be calibrated against everyone's results, so they may shift a little.</li>
    </ul>`)}

    ${sec('Accuracy and performance', `<ul>
      <li><b>Accuracy</b> is your average score over your last ${RECENT_N} puzzles in a tab. It changes after every puzzle.</li>
      <li>A puzzle's score counts each of your moves that was right on the first try: the first move is worth ${Math.round(SCORING.firstMove * 100)}%,
        the other moves share the rest. So getting the key move right and slipping later still earns most of the credit.</li>
      <li>The arrow next to accuracy compares it with the ${RECENT_N} puzzles before that, in percentage points.</li>
      <li><b>Performance</b> is the rating your puzzles since the last update point to. It's a preview of where the next update is heading.</li>
    </ul>`)}

    ${sec('Speed and Thinking Bonus', `<ul>
      <li>After placement puzzles you also see <b>Speed</b>: your time against the typical time for a puzzle of that rating and length (50% at typical, more when faster).</li>
      <li>The <b>Thinking Bonus</b> (up to +${Math.round(SCORING.maxBonus * 100)}%) rewards working out the line before your first move, then playing it quickly and correctly.</li>
      <li>Time with the tab hidden doesn't count. Speed doesn't affect your rating.</li>
    </ul>`)}

    ${sec('XP and ranks', `<ul>
      <li>Each puzzle solved on the first try earns XP: more for puzzles above your level, less for easy ones, a quarter for repeats.</li>
      <li>XP unlocks ranks in each tab. Openings and Endgames need ${Math.round(RANK_SCALE.openings * 100)}% of the Middlegames XP shown here.</li>
    </ul><ul class="info-ranks">${ranks}</ul>`)}

    ${sec('Calibration and the leaderboard', `<ul>
      <li>The calibration bars track how many players are rated, in your cohort and across the Dojo. The more people rated, the more accurate everyone's ratings get.</li>
      <li>The leaderboard shows ratings and accuracy for players who have finished placement in all three tabs.</li>
    </ul>`)}

    ${sec('Offline and your data', `<ul>
      <li>Download for offline to keep every puzzle on your device. Progress is always saved on the device first and synced to your Dojo account when you're online.</li>
      <li>Training time goes to the Tactics Forger task on your training plan.</li>
    </ul>`)}
  </div>`);
  $app.replaceChildren(page);
  // From an (i) icon: jump to its section and flash it.
  const target = focus && page.querySelector(`#info-${focus}`);
  if (target) requestAnimationFrame(() => { target.scrollIntoView({ block: 'start' }); target.classList.add('info-flash'); });
}

async function showStanding() {
  const src = COHORT_SOURCES[COHORT_SOURCE];
  const everyone = await src.load();
  const meAll = everyone.find((p) => p.me);
  const cohortOnly = (standingView.cohortOnly ?? true) && !!meAll.cohort;
  const cohort = cohortOnly ? everyone.filter((p) => p.me || p.cohort === meAll.cohort) : everyone;
  const me = cohort.find((p) => p.me);
  const others = cohort.length - 1;
  const main = standingFor(cohort, me, METRICS[0]);
  const page = el(`<div class="standing-page">
    <div class="sessions-head"><h1>Leaderboard</h1>${leaderboardTabs('players')}
      ${meAll.cohort ? `<div class="seg-tabs" id="cohortTabs"><button type="button" data-c="0" class="${cohortOnly ? '' : 'on'}">All Dojoers</button><button type="button" data-c="1" class="${cohortOnly ? 'on' : ''}">My cohort (${esc(meAll.cohort)})</button></div>` : ''}</div>
    <section class="standing-hero">
      <div class="sh-rank"><small>Puzzles solved</small><b>#${main.rank}</b><span>of ${main.n.toLocaleString()} Dojoer${main.n === 1 ? '' : 's'}</span></div>
      <div class="sh-text">
        ${others
          ? `<h2>You've solved more puzzles than <b>${Math.round(main.pctAhead * 100)}%</b> of ${cohortOnly ? `your cohort${!isCalibrated(me) || cohort.filter(isCalibrated).length < ACCURACY_TIERS[0].per ? ` <small class="prov-tag" title="Until you're rated and ${ACCURACY_TIERS[0].per} players in your cohort are rated">provisional</small>` : ''}` : 'Dojoers'}</h2>
             <p>${topLabel(main)} — ahead of ${main.behind.toLocaleString()} of ${others.toLocaleString()} others.</p>`
          : HOSTED
            ? `<h2>You're out in front — no other Dojoer${cohortOnly ? ' in your cohort' : ''} has saved Tactics Forger progress yet.</h2>
               <p>As more Dojoers train here, this page shows your rank and percentile (like “top 0.1%”) using the same stats below.</p>`
            : `<h2>You're out in front — so far you're the only Dojoer here.</h2>
             <p>Right now this compares you against the data on this device, which is just you. Open the Tactics Forger on
             chessdojo.club to save your progress to your account and compare against other Dojoers.</p>`}
        <div class="sh-bar"><div style="width:${others ? Math.max(2, main.pctAhead * 100) : 100}%"></div></div>
        <div class="sh-axis"><span>Fewest puzzles</span><span>Most puzzles</span></div>
      </div>
    </section>
    ${communitySection(everyone, meAll.cohort)}
    <section class="metric-grid"></section>
    <section class="panel"><h2>${cohortOnly ? 'Your cohort' : 'All Dojoers'} <span class="h2-meta">click a column to sort</span></h2>
      <div class="lb-scroll"><table class="theme-table lb lb-moves"><thead><tr><th>#</th>${LB_COLS.map((c) => `<th><button type="button" class="lb-sort" data-k="${c.key}">${c.label}<i></i></button></th>`).join('')}</tr></thead><tbody></tbody></table></div>
      ${HOSTED ? '' : `<label class="name-edit">Your display name <input id="dname" maxlength="24" placeholder="You" value="${esc(progress.settings.name || '')}"></label>`}
    </section>
  </div>`);
  const more = page.querySelector('.cm-more');
  if (more) more.onclick = () => more.parentElement.classList.toggle('all');
  const grid = page.querySelector('.metric-grid');
  for (const m of METRICS) {
    const st = standingFor(cohort, me, m);
    grid.append(el(`<div class="metric-card">
      <small>${m.label}</small>
      <b>${st.val == null ? '–' : m.fmt(st.val)}</b>
      <div class="mc-bar"><div style="width:${st.val == null ? 0 : st.others ? Math.max(2, st.pctAhead * 100) : 100}%"></div></div>
      <span>${topLabel(st)}</span>
      ${m.note ? `<em>${m.note}</em>` : ''}
    </div>`));
  }
  const tb = page.querySelector('.lb tbody');
  const box = page.querySelector('.lb-scroll');
  // Everyone, in a scrolling box that opens on your row. # is the place in the current sort;
  // missing values always go last, ties fall back to puzzles solved.
  const fillTable = () => {
    const col = LB_COLS.find((c) => c.key === standingView.sort) || LB_COLS[1];
    const dir = standingView.asc ? 1 : -1;
    const ranked = cohort.slice().sort((a, b) => {
      const x = col.val(a), y = col.val(b);
      if (x == null || y == null) return x == null && y == null ? b.solved - a.solved : x == null ? 1 : -1;
      if (x !== y) return (typeof x === 'string' ? x.localeCompare(y, undefined, { numeric: true }) : x - y) * dir;
      return b.solved - a.solved;
    });
    tb.replaceChildren(...ranked.map((p, i) => el(`<tr class="${p.me ? 'me' : ''}"><td>${i + 1}</td><td>${lbName(p)}</td><td class="lb-coh">${cohortCell(p.cohort)}</td>
      <td>${p.solved.toLocaleString()}</td><td>${p.setsCleared.toLocaleString()}</td>
      <td>${p.accuracy == null ? '–' : `${Math.round(p.accuracy * 100)}%`}</td>
      <td>${p.avgMs == null ? '–' : fmtSec(p.avgMs)}</td><td><b>${p.overallRating ?? '–'}</b></td><td>${p.openingsRating ?? '–'}</td><td>${p.rating ?? '–'}</td><td>${p.endgamesRating ?? '–'}</td></tr>`)));
    page.querySelectorAll('.lb-sort').forEach((b) => {
      const on = b.dataset.k === col.key;
      b.classList.toggle('on', on);
      b.closest('th').setAttribute('aria-sort', on ? (standingView.asc ? 'ascending' : 'descending') : 'none');
      b.querySelector('i').textContent = on ? (standingView.asc ? ' ▲' : ' ▼') : '';
    });
    const mine = tb.children[ranked.findIndex((p) => p.me)];
    box.scrollTop = mine && mine.offsetTop + mine.offsetHeight > box.clientHeight ? mine.offsetTop - box.clientHeight / 2 : 0;
  };
  page.querySelectorAll('.lb-sort').forEach((b) => {
    b.onclick = () => {
      const col = LB_COLS.find((c) => c.key === b.dataset.k);
      if (standingView.sort === col.key) standingView.asc = !standingView.asc;
      else { standingView.sort = col.key; standingView.asc = !!col.low; }
      fillTable();
    };
  });
  const dn = page.querySelector('#dname');
  if (dn) {
    dn.onchange = () => {
      progress.settings.name = dn.value.trim();
      saveProgress();
      showStanding();
    };
  }
  page.querySelectorAll('#cohortTabs button').forEach((b) => {
    b.onclick = () => { pickCohortOnly(b.dataset.c === '1'); showStanding(); };
  });
  $app.replaceChildren(page);
  fillTable();
}

// ---- Stats page -----------------------------------------------------------------
// Everything here is derived from your saved sessions, so the daily / weekly / monthly / yearly
// totals are always complete. Ratings are replayed puzzle by puzzle (per tab) to know what your
// rating was when you played each set.
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Dates show their year only when it isn't this one.
const otherYear = (k) => (k.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' });
const PERIODS = {
  day: { label: 'Daily', key: (t) => ymd(new Date(t)), fmt: (k) => new Date(`${k}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...otherYear(k) }) },
  week: {
    label: 'Weekly',
    key: (t) => { const d = new Date(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); }, // Monday
    fmt: (k) => `Week of ${new Date(`${k}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...otherYear(k) })}`,
  },
  month: { label: 'Monthly', key: (t) => ymd(new Date(t)).slice(0, 7), fmt: (k) => new Date(`${k}-01T12:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) },
  year: { label: 'Yearly', key: (t) => String(new Date(t).getFullYear()), fmt: (k) => k },
};
let statsMemo = { n: -1 };
function statsModel() {
  const n = `${sum(progress.sessions.map((s) => s.attempts.length + s.sets.length))}:${JSON.stringify(progress.specialty || {})}`;
  if (statsMemo.n === n) return statsMemo.value;
  const per = ratingEngine().per;
  let ai = 0;
  const attempts = [];
  const runInfo = {}; // run id -> { solver: rating at its first puzzle, ms: summed puzzle time }
  const solvedIds = new Set();
  for (const s of progress.sessions) {
    for (const a of s.attempts) {
      const [k, rating, ok, ms, id, d] = a;
      const [tr, key] = splitKey(k);
      const [, before, after] = per[ai++];
      const solver = Math.round(before);
      const firstSolve = !!ok && !solvedIds.has(id);
      if (ok) solvedIds.add(id);
      const rec = { t: d?.at ?? s.start, tr, key, sk: k, rating, ok: !!ok, ms: d?.total ?? ms, id, solver, after: Math.round(after), firstSolve };
      attempts.push(rec);
      if (d?.run) {
        const ri = (runInfo[d.run] ??= { solver, ms: 0 });
        ri.ms += rec.ms;
      }
    }
  }
  const sets = progress.sessions.flatMap((s) => s.sets.map(([k, flat, min, score, stars, tm]) => {
    const [tr, key] = splitKey(k);
    const ri = tm?.run ? runInfo[tm.run] : null;
    return { t: tm?.start ?? s.start, tr, key, sk: k, flat, min, score, stars, ms: tm?.ms ?? ri?.ms ?? 0, solver: shownRating(tr, ri?.solver) };
  }));
  const value = { attempts, sets };
  statsMemo = { n, value };
  return value;
}
// Totals per period, newest first. `tr` = 'all' or one track.
function periodTotals(period, tr) {
  const { attempts, sets } = statsModel();
  const P = PERIODS[period];
  const rows = new Map();
  const row = (k) => {
    if (!rows.has(k)) rows.set(k, { k, n: 0, ok: 0, ms: 0, ratingSum: 0, newSolves: 0, setsPlayed: 0, setsCleared: 0, perfect: 0, start: {}, end: {} });
    return rows.get(k);
  };
  for (const a of attempts) {
    const r = row(P.key(a.t));
    if (tr !== 'all' && a.tr !== tr) continue;
    r.n++; r.ok += a.ok; r.ms += a.ms; r.ratingSum += dojoRating(a.tr, a.rating); r.newSolves += a.firstSolve;
  }
  for (const st of sets) {
    if (tr !== 'all' && st.tr !== tr) continue;
    const r = row(P.key(st.t));
    r.setsPlayed++; r.setsCleared += st.stars > 0; r.perfect += st.stars === 3;
  }
  // Each tab's rating at the end of the period, and its change from the end of the one before
  // (no change shown in the period the rating first appears). Only once that tab is rated.
  const { snaps } = sessionHistory();
  for (const [t, list] of Object.entries(snaps)) {
    let prev = null;
    for (const sn of list) {
      const r = rows.get(P.key(sn.t));
      if (r) {
        if (!(t in r.end)) r.start[t] = prev;
        r.end[t] = sn.r;
      }
      prev = sn.r;
    }
  }
  return [...rows.values()].filter((r) => r.n || r.setsPlayed).sort((a, b) => (a.k < b.k ? 1 : -1));
}
// Per set and per ladder: attempts, scores, time, accuracy and your rating when you played.
function setStats(tr) {
  const { sets } = statsModel();
  const bySet = new Map();
  for (const st of sets) {
    if (tr !== 'all' && st.tr !== tr) continue;
    const id = `${st.sk}#${st.flat}`;
    const x = bySet.get(id) ?? { ...st, attempts: 0, best: 0, bestStars: 0, ms: 0, scoreSum: 0, solvers: [], last: 0 };
    x.attempts++; x.best = Math.max(x.best, st.score); x.bestStars = Math.max(x.bestStars, st.stars);
    x.ms += st.ms; x.scoreSum += st.score; x.last = Math.max(x.last, st.t);
    if (st.solver != null) x.solvers.push(st.solver);
    bySet.set(id, x);
  }
  return bySet;
}
// ---- Stats graphs: accuracy and performance over sessions ---------------------------------
// One point per session (the sessions list, oldest first). Accuracy is first-try accuracy over
// the last avgWindow() sessions that had puzzles in that tab (weighted by puzzles). Performance is
// what each session's rating puzzles point to, averaged the same way (the dots are single sessions); ratings at the end of each session
// (snaps) feed the Today box and the period tables. Both start once that tab's placement is done.
const AVG_CHOICES = [5, 10, 20]; // sessions each point on the charts averages over
const avgWindow = () => (AVG_CHOICES.includes(progress.settings.statsAvg) ? progress.settings.statsAvg : 5);
const PERF_MIN = 5; // rating puzzles in a tab before a session gets a performance point
let historyMemo = { n: -1 };
function sessionHistory() {
  const eng = ratingEngine();
  const n = `${eng.rows.length}:${engineCache.spec}:${avgWindow()}`;
  if (historyMemo.n === n) return historyMemo.value;
  const tabs = Object.keys(TRACKS);
  const S = progress.sessions.length;
  // Per session, per tab: puzzles and first-try solves.
  const perSession = progress.sessions.map((s) => {
    const c = { all: [0, 0] };
    for (const t of tabs) c[t] = [0, 0];
    for (const a of s.attempts) {
      const [tr] = splitKey(a[0]);
      if (!c[tr]) continue;
      c[tr][0]++; c.all[0]++;
      if (a[2]) { c[tr][1]++; c.all[1]++; }
    }
    return c;
  });
  const acc = {};
  for (const k of ['all', ...tabs]) {
    const pts = [];
    const win = [];
    perSession.forEach((c, i) => {
      if (!c[k][0]) return;
      win.push(c[k]);
      if (win.length > avgWindow()) win.shift();
      const tot = sum(win.map((w) => w[0]));
      pts.push([i, (sum(win.map((w) => w[1])) / tot) * 100]);
    });
    acc[k] = pts;
  }
  // Ratings: replay the rating puzzles and read each tab's rating at the end of every session.
  const units = {};
  const est = (u) => {
    const us = units[u];
    if (!us) return eng.prior;
    if (us.dirty) { us.est = estimateRating(us.games, eng.prior); us.dirty = false; }
    return us.est;
  };
  const lists = Object.fromEntries(tabs.map((t) => [t, tabUnits(t)]));
  const rated = (t) => lists[t].length > 0 && lists[t].every((u) => u && (units[u]?.games.length ?? 0) >= CAL.need[t]);
  const rating = Object.fromEntries([...tabs, 'all'].map((t) => [t, []]));
  const snaps = Object.fromEntries(tabs.map((t) => [t, []])); // { t: session time, r: rating } once rated
  // Performance: what that session's rating puzzles alone point to, per tab (shrunk toward your
  // rating then, so a short session can't swing wildly), once you have PERF_MIN of them.
  const perf = Object.fromEntries([...tabs, 'all'].map((t) => [t, []]));
  let ri = 0;
  const rows = eng.rows;
  for (let i = 0; i < S; i++) {
    let touched = false;
    const played = Object.fromEntries(tabs.map((t) => [t, []]));
    for (; ri < rows.length && rows[ri].si === i; ri++) {
      const r = rows[ri];
      if (!r.counts) continue;
      played[r.tr]?.push(r.wt === 1 ? [r.a[1], r.a[2] ? 1 : 0] : [r.a[1], r.a[2] ? 1 : 0, r.wt]);
      const us = (units[r.unit] ??= { games: [], est: eng.prior, dirty: false });
      us.games.push(r.wt === 1 ? [r.a[1], r.a[2] ? 1 : 0] : [r.a[1], r.a[2] ? 1 : 0, r.wt]);
      us.dirty = true;
      touched = true;
    }
    if (!touched && !perSession[i].all[0]) continue;
    const now = {};
    for (const t of tabs) if (rated(t)) now[t] = sum(lists[t].map(est)) / lists[t].length;
    const when = progress.sessions[i].end ?? progress.sessions[i].start;
    for (const t of tabs) if (now[t] != null) { rating[t].push([i, dojoRating(t, now[t])]); snaps[t].push({ t: when, r: shownRating(t, now[t]) }); }
    if (tabs.every((t) => now[t] != null)) rating.all.push([i, sum(tabs.map((t) => dojoRating(t, now[t]))) / tabs.length]);
    let pn = 0, psum = 0;
    for (const t of tabs) {
      const g = played[t];
      if (now[t] == null || g.length < PERF_MIN) continue;
      const v = dojoRating(t, estimateRating(g, now[t]));
      perf[t].push([i, v, g.length]);
      pn += g.length; psum += v * g.length;
    }
    if (pn) perf.all.push([i, psum / pn, pn]);
  }
  const perfAvg = Object.fromEntries(Object.entries(perf).map(([k, pts]) => [k, pts.map(([x], i) => {
    const w = pts.slice(Math.max(0, i + 1 - avgWindow()), i + 1);
    return [x, sum(w.map((p) => p[1] * p[2])) / sum(w.map((p) => p[2]))];
  })]));
  const value = { S, acc, rating, snaps, perf, perfAvg };
  historyMemo = { n, value };
  return value;
}
// A small responsive line chart. series: [{ name, color, pts: [[x, y]], dots?: [[x, y]], bold?, faded? }],
// x is a session index. dots: faint marks behind the lines (single sessions).
function lineChart({ series, xMax, yMin, yMax, yTicks, yFmt, tipFmt, empty }) {
  const W = 640, H = 220, L = 40, R = 12, T = 12, B = 26;
  const live = series.filter((s) => s.pts.length);
  if (!live.length) return el(`<div class="chart-empty muted">${empty}</div>`);
  const X = (x) => L + (xMax > 0 ? (x / xMax) * (W - L - R) : (W - L - R) / 2);
  const Y = (y) => T + (1 - (y - yMin) / (yMax - yMin)) * (H - T - B);
  const path = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  const sess = progress.sessions;
  const dateOf = (i) => new Date(sess[i]?.start ?? Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const box = el(`<div class="chart">
    <div class="chart-legend">${live.map((s) => `<span style="--c:${s.color}"><i></i>${esc(s.name)} <b>${yFmt(s.pts.at(-1)[1])}</b></span>`).join('')}</div>
    <div class="chart-plot">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        ${yTicks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/>`).join('')}
        ${[...live].sort((a, b) => !!a.bold - !!b.bold).map((s) => `<path d="${path(s.pts)}" fill="none" stroke="${s.color}" stroke-width="${s.bold ? 3 : 2}" ${s.faded ? 'opacity=".45" ' : ''}stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}
        <line class="hover-line" x1="0" x2="0" y1="${T}" y2="${H - B}" vector-effect="non-scaling-stroke"/>
      </svg>
      ${live.flatMap((s) => (s.dots ?? []).map(([x, y]) => `<span class="pt" style="--c:${s.color};left:${(X(x) / W) * 100}%;top:${(Y(y) / H) * 100}%"></span>`)).join('')}
      ${yTicks.map((v) => `<span class="y-tick" style="top:${(Y(v) / H) * 100}%">${yFmt(v)}</span>`).join('')}
      ${live.map((s) => `<span class="dot ${s.faded ? 'faded' : ''}" style="--c:${s.color};left:${(X(s.pts.at(-1)[0]) / W) * 100}%;top:${(Y(s.pts.at(-1)[1]) / H) * 100}%"></span>`).join('')}
      <div class="chart-tip" hidden></div>
    </div>
    <div class="chart-x"><span>${dateOf(0)}</span><span>${(xMax + 1).toLocaleString()} session${xMax ? 's' : ''}</span><span>${dateOf(xMax)}</span></div>
  </div>`);
  const plot = box.querySelector('.chart-plot');
  const tip = box.querySelector('.chart-tip');
  const hl = box.querySelector('.hover-line');
  const move = (e) => {
    const r = plot.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    const xi = Math.round(((fx - L) / (W - L - R)) * xMax);
    const rows = live.map((s) => {
      let best = null;
      for (const p of s.pts) if (p[0] <= xi) best = p; else break;
      return best && [s, best];
    }).filter(Boolean);
    if (!rows.length) { tip.hidden = true; hl.style.opacity = 0; return; }
    const at = Math.max(...rows.map(([, p]) => p[0]));
    hl.setAttribute('x1', X(at)); hl.setAttribute('x2', X(at)); hl.style.opacity = 1;
    tip.innerHTML = `<small>Session ${at + 1} · ${dateOf(at)}</small>${rows.map(([s, p]) => `<div style="--c:${s.color}"><i></i>${esc(s.name)} <b>${tipFmt(p[1])}</b></div>`).join('')}`;
    tip.hidden = false;
    const left = (X(at) / W) * r.width;
    tip.style.left = `${Math.min(Math.max(left, 70), r.width - 70)}px`;
  };
  plot.addEventListener('pointermove', move);
  plot.addEventListener('pointerdown', move);
  plot.addEventListener('pointerleave', () => { tip.hidden = true; hl.style.opacity = 0; });
  return box;
}
function statsGraphs(tr) {
  const h = sessionHistory();
  const tabs = tr === 'all' ? Object.keys(TRACKS) : [tr];
  const xMax = Math.max(0, h.S - 1);
  // On All, the overall line leads and the three tabs sit behind it. Dots only for the leading line.
  const ser = (src, allName, dots) => [
    ...(tr === 'all' ? [{ name: allName, color: '#f5f5f7', pts: src.all, bold: true, dots: dots?.all }] : []),
    ...tabs.map((t) => ({ name: TRACKS[t].label, color: CAT_LOOK[t].color, pts: src[t], ...(tr === 'all' ? { faded: true } : { bold: true, dots: dots?.[t] }) })),
  ];
  const accSeries = ser(h.acc, 'All');
  const ratSeries = ser(h.perfAvg, 'Overall', h.perf);
  const rv = ratSeries.flatMap((s) => [...s.pts, ...(s.dots ?? [])].map((p) => p[1]));
  const lo = rv.length ? Math.floor((Math.min(...rv) - 50) / 100) * 100 : 0;
  const hi = rv.length ? Math.ceil((Math.max(...rv) + 50) / 100) * 100 : 100;
  const step = hi - lo > 1200 ? 400 : hi - lo > 600 ? 200 : 100;
  const rTicks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) rTicks.push(v);
  // Accuracy axis starts 10 points under your lowest accuracy (not at 0), so changes are easier to see.
  const av = accSeries.flatMap((s) => s.pts.map((p) => p[1]));
  const aLo = av.length ? Math.max(0, Math.floor((Math.min(...av) - 10) / 10) * 10) : 0;
  const aStep = 100 - aLo > 60 ? 25 : 100 - aLo > 30 ? 10 : 5;
  const aTicks = [];
  for (let v = 100; v >= aLo; v -= aStep) aTicks.unshift(v);
  const sec = el(`<section class="panel stats-graphs">
    <div class="sg-avg"><span id="avgLbl">Average of last</span>
      <span class="seg-tabs small" role="group" aria-labelledby="avgLbl">${AVG_CHOICES.map((n) => `<button type="button" data-n="${n}" class="${n === avgWindow() ? 'on' : ''}" aria-pressed="${n === avgWindow()}">${n}</button>`).join('')}</span><span>sessions</span></div>
    <div class="sg-card"><h2>Accuracy <span class="h2-meta">first try</span></h2><div class="sg-acc"></div></div>
    <div class="sg-card"><h2>Performance <span class="h2-meta">dots are single sessions</span></h2><div class="sg-rat"></div></div>
  </section>`);
  sec.querySelectorAll('.sg-avg button').forEach((b) => (b.onclick = () => {
    progress.settings.statsAvg = Number(b.dataset.n);
    saveProgress();
    sec.replaceWith(statsGraphs(tr));
  }));
  sec.querySelector('.sg-acc').append(lineChart({
    series: accSeries, xMax, yMin: aLo, yMax: 100, yTicks: aTicks,
    yFmt: (v) => `${Math.round(v)}%`, tipFmt: (v) => `${Math.round(v)}%`, empty: 'Solve some puzzles to see your accuracy here.',
  }));
  sec.querySelector('.sg-rat').append(lineChart({
    series: ratSeries, xMax, yMin: lo, yMax: hi, yTicks: rTicks,
    yFmt: (v) => `${Math.round(v)}`, tipFmt: (v) => `${Math.round(v)}`,
    empty: `Your performance graph starts once you finish ${tr === 'all' ? 'a' : `the ${TRACKS[tr].label}`} placement (sessions with ${PERF_MIN}+ rating puzzles).`,
  }));
  return sec;
}
const STATS_FILTERS = [['all', 'All'], ['openings', 'Openings'], ['tactics', 'Middlegames'], ['endgames', 'Endgames']];
const TOTALS_ROWS = 10; // before Show more
const statsView = { tr: 'all', period: 'day', open: null, unplayed: false, rows: TOTALS_ROWS };
const avg = (a) => (a.length ? Math.round(sum(a) / a.length) : null);
const accCell = (ok, n) => (n ? `<span class="acc ${accClass(ok / n)}">${Math.round((ok / n) * 100)}%</span>` : '–');
function showStats() {
  const tr = statsView.tr;
  const trs = tr === 'all' ? Object.keys(TRACKS) : [tr];
  const page = el(`<div class="sessions-page stats-page">
    <div class="sessions-head"><h1>Stats</h1>${statsTabs('overview')}
      <div class="seg-tabs" id="trf">${STATS_FILTERS.map(([k, l]) => `<button type="button" data-k="${k}" class="${k === tr ? 'on' : ''}">${l}</button>`).join('')}</div></div>
  </div>`);
  page.querySelectorAll('#trf button').forEach((b) => (b.onclick = () => { statsView.tr = b.dataset.k; statsView.open = null; statsView.rows = TOTALS_ROWS; showStats(); }));

  // Current day / week / month / year at a glance.
  const now = Date.now();
  const tiles = Object.entries(PERIODS).map(([p, P]) => {
    const r = periodTotals(p, tr).find((x) => x.k === P.key(now));
    const name = { day: 'Today', week: 'This week', month: 'This month', year: 'This year' }[p];
    return `<div class="dash-tile"><small>${name}</small><b>${(r?.n ?? 0).toLocaleString()}</b>
      <span>puzzles · ${r?.n ? `${Math.round((r.ok / r.n) * 100)}% · ` : ''}${fmtDur(r?.ms ?? 0)} · ${r?.setsCleared ?? 0} set${r?.setsCleared === 1 ? '' : 's'} cleared</span></div>`;
  }).join('');
  page.append(el(`<div class="dash">${tiles}</div>`));
  page.append(statsGraphs(tr));

  // Period totals table.
  const rows = periodTotals(statsView.period, tr);
  const rt = (r, t) => {
    if (r.end[t] == null) return '<td class="muted">–</td>';
    const d = r.end[t] - (r.start[t] ?? r.end[t]);
    if (!d) return `<td>${r.end[t]}</td>`;
    return `<td>${r.end[t]} <small class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</small></td>`;
  };
  const per = el(`<section class="panel"><h2>Totals <span class="seg-tabs small" id="pf">${Object.entries(PERIODS).map(([k, P]) =>
      `<button type="button" data-k="${k}" class="${k === statsView.period ? 'on' : ''}">${P.label}</button>`).join('')}</span></h2>
    ${rows.length ? `<div class="table-wrap"><table class="theme-table stats-table totals"><thead><tr><th>Period</th><th>Puzzles</th><th title="Solved for the first time">New</th><th title="First-try accuracy">Acc.</th><th>Time</th>
      <th title="Sets cleared">Sets</th>${trs.map((t) => `<th title="${TRACKS[t].label} rating">${tr === 'all' ? { openings: 'Open.', tactics: 'Middle.', endgames: 'End.' }[t] : 'Rating'}</th>`).join('')}</tr></thead>
      <tbody>${rows.slice(0, statsView.rows).map((r) => `<tr><td>${esc(PERIODS[statsView.period].fmt(r.k))}</td><td>${r.n.toLocaleString()}</td><td>${r.newSolves.toLocaleString()}</td>
        <td>${accCell(r.ok, r.n)}</td><td>${fmtDur(r.ms)}</td><td>${r.setsCleared}${r.perfect ? ` <small class="muted">(${r.perfect}★★★)</small>` : ''}</td>${trs.map((t) => rt(r, t)).join('')}</tr>`).join('')}</tbody></table></div>
      ${rows.length > statsView.rows ? '<div class="controls center"><button type="button" class="btn small" id="moreRows">Show more</button></div>' : ''}`
      : '<p class="muted">Nothing played yet. Totals appear here as you train.</p>'}
  </section>`);
  per.querySelectorAll('#pf button').forEach((b) => (b.onclick = () => { statsView.period = b.dataset.k; statsView.rows = TOTALS_ROWS; showStats(); }));
  per.querySelector('#moreRows')?.addEventListener('click', () => { statsView.rows += 20; const y = scrollY; showStats(); scrollTo(0, y); });
  page.append(per);

  // Sets: every ladder with sets available / played / cleared; click one for set-by-set stats.
  const bySet = setStats(tr);
  const { attempts } = statsModel();
  const ladders = [];
  for (const t of trs) {
    const cat = catalog(t);
    if (!cat) continue;
    for (const meta of cat.themes) {
      const sk = sessionKey(meta.key, t);
      const played = [...bySet.values()].filter((x) => x.sk === sk);
      const tp = progress[TRACKS[t].store]?.[meta.key];
      const stars = Object.values(tp?.stars || {});
      const atts = attempts.filter((a) => a.sk === sk);
      ladders.push({
        t, meta, sk, played,
        cleared: stars.filter((x) => x > 0).length, perfect: stars.filter((x) => x === 3).length,
        runs: sum(played.map((x) => x.attempts)), ms: sum(played.map((x) => x.ms)),
        puzzles: atts.length, ok: atts.filter((a) => a.ok).length,
        solver: avg(played.flatMap((x) => x.solvers)),
      });
    }
  }
  const shown = ladders.filter((l) => statsView.unplayed || l.runs || l.puzzles).sort((a, b) => b.runs - a.runs || b.puzzles - a.puzzles);
  const totalSets = sum(ladders.map((l) => l.meta.sets));
  const setsSec = el(`<section class="panel"><h2>Sets <span class="h2-meta">${sum(ladders.map((l) => l.played.length)).toLocaleString()} of ${totalSets.toLocaleString()} sets played · ${sum(ladders.map((l) => l.cleared)).toLocaleString()} cleared</span>
      <label class="unplayed"><input type="checkbox" id="unpl" ${statsView.unplayed ? 'checked' : ''}> Show ladders I haven't played</label></h2>
    ${shown.length ? `<div class="table-wrap"><table class="theme-table stats-table ladders"><thead><tr><th>Ladder</th>${tr === 'all' ? '<th>Tab</th>' : ''}<th>Sets available</th><th>Played</th><th>Cleared</th><th>Perfect</th>
      <th>Set attempts</th><th>Time in sets</th><th>Accuracy</th><th>Your rating when played</th></tr></thead><tbody></tbody></table></div>`
      : '<p class="muted">No sets played yet. Turn on "Show ladders I haven’t played" to see everything available.</p>'}
  </section>`);
  setsSec.querySelector('#unpl').onchange = (e) => { statsView.unplayed = e.target.checked; showStats(); };
  const tb = setsSec.querySelector('tbody');
  for (const l of shown) {
    const isOpen = statsView.open === l.sk;
    const tr1 = el(`<tr class="ladder-row ${isOpen ? 'open' : ''}" tabindex="0"><td><span class="caret">${l.played.length ? (isOpen ? '▾' : '▸') : ''}</span> ${esc(l.meta.name)}</td>
      ${tr === 'all' ? `<td class="muted">${TRACKS[l.t].label}</td>` : ''}<td>${l.meta.sets}</td><td>${l.played.length}</td><td>${l.cleared}</td><td>${l.perfect}</td>
      <td>${l.runs}</td><td>${l.ms ? fmtDur(l.ms) : '–'}</td><td>${accCell(l.ok, l.puzzles)}</td><td>${l.solver ?? '–'}</td></tr>`);
    if (l.played.length) {
      tr1.onclick = () => { statsView.open = isOpen ? null : l.sk; showStats(); };
      tr1.onkeydown = (e) => { if (e.key === 'Enter') tr1.onclick(); };
    }
    tb.append(tr1);
    if (!isOpen) continue;
    const cols = tr === 'all' ? 10 : 9;
    const detail = l.played.sort((a, b) => a.flat - b.flat).map((x) => {
      const b = bandOfFlat(l.meta, x.flat);
      return `<tr><td><a href="${hrefPlay(l.meta.key, x.flat, l.t)}">${shownRange(l.t, b)} · set ${b.n + 1}</a></td><td>${x.attempts}</td><td>${x.best}/${SET_SIZE}</td>
        <td class="stars">${starStr(x.bestStars)}</td><td>${fmtDur(x.ms)}</td><td>${fmtClock(x.ms / x.attempts)}</td>
        <td>${accCell(x.scoreSum, x.attempts * SET_SIZE)}</td><td>${x.solvers.length ? `${avg(x.solvers)}${x.solvers.length > 1 ? ` <small class="muted">(last ${x.solvers.at(-1)})</small>` : ''}` : '–'}</td>
        <td class="muted">${new Date(x.last).toLocaleDateString()}</td></tr>`;
    }).join('');
    tb.append(el(`<tr class="set-detail"><td colspan="${cols}"><table class="theme-table inner"><thead><tr><th>Set</th><th>Attempts</th><th>Best</th><th>Stars</th>
      <th>Total time</th><th>Avg / attempt</th><th>Accuracy</th><th>Your rating</th><th>Last played</th></tr></thead><tbody>${detail}</tbody></table>
      <div class="muted small-note">${l.meta.sets - l.played.length} of ${l.meta.sets} sets in this ladder not played yet.</div></td></tr>`));
  }
  page.append(setsSec);
  $app.replaceChildren(page);
}

// ---- Sessions page ------------------------------------------------------------
// Export everything in a stable, documented shape so it can later be uploaded and
// compared against a cohort (for a relative tactics rating).
function exportData() {
  const attempt = ([theme, rating, ok, ms, id, d]) => ({
    track: splitKey(theme)[0],
    theme: splitKey(theme)[1], puzzleId: id, puzzleRating: rating,
    firstTryCorrect: !!ok, msToResult: ms,
    ...(d ? {
      run: d.run, at: d.at, msToFirstMove: d.first, msTotal: d.total,
      finishedLine: !!d.solved, viewedSolution: !!d.sol,
      moves: (d.moves || []).map(([uci, thinkMs, correct]) => ({ uci, thinkMs, correct: !!correct })),
      ...(d.idle != null ? { idleMs: d.idle, timesSeenBefore: d.seen, wrongMoves: d.wrong } : {}),
      ...(d.acc != null ? { yourMoves: d.n, accuracy: d.acc, speed: d.spd, thinkingBonus: d.tb } : {}),
      ...(d.pl ? { placement: true } : {}), ...(d.cal ? { calibration: true } : {}),
    } : {}),
  });
  const setRow = ([theme, flat, min, score, stars, tm]) => ({
    track: splitKey(theme)[0],
    theme: splitKey(theme)[1], setIndex: flat, rungMin: min, score, stars,
    ...(tm ? { run: tm.run, start: tm.start, end: tm.end, ms: tm.ms, puzzleMs: tm.puzzleMs } : {}),
  });
  const data = {
    format: 'dojo-tactics-progression/sessions', version: 1, exportedAt: new Date().toISOString(),
    rules: { setSize: SET_SIZE, passScore: PASS_SCORE },
    totals: {
      xp: totalXp(), solved: solvedCount(),
      tracks: Object.fromEntries(Object.keys(TRACKS).map((tr) => [tr, { solved: solvedCount(tr), rating: trackRating(tr).shown, puzzleScaleRating: trackRating(tr).rating, rank: userRank(tr)[2] }])),
    },
    puzzles: progress.puzzles,
    sessions: progress.sessions.map((s) => ({
      id: s.id, start: s.start, end: s.end, xp: s.xp,
      sets: s.sets.map(setRow), attempts: s.attempts.map(attempt),
    })),
  };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dojo-tactics-forger-sessions-${today()}.json`;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function themeName(k) {
  const [tr, key] = splitKey(k);
  return catalog(tr)?.themes.find((t) => t.key === key)?.name ?? key.replace(/_/g, ' ');
}
const themeHref = (k) => hrefTheme(splitKey(k)[1], splitKey(k)[0]);
function accClass(a) {
  return a >= 0.85 ? 'hi' : a >= 0.7 ? 'mid' : 'lo';
}
function showSessions() {
  const sessions = progress.sessions.filter((s) => s.attempts.length || s.sets.length);
  const all = sessions.flatMap((s) => s.attempts);
  const page = el(`<div class="sessions-page stats-page"><div class="sessions-head"><h1>Stats</h1>${statsTabs('sessions')}
    <button class="btn ghost small" id="exportBtn" type="button" title="Download all session data, including per-move timing, as JSON">⬇ Export data</button></div></div>`);
  page.querySelector('#exportBtn').onclick = exportData;
  if (!all.length) {
    page.append(el(`<div class="empty-card">No sessions yet. Every time you train, the puzzles, themes, accuracy and time are logged here.
      A new session starts after 30 minutes away. <a class="btn primary" href="#">Start climbing</a></div>`));
    $app.replaceChildren(page);
    return;
  }
  const ok = all.filter((a) => a[2]).length;
  const allMoves = all.flatMap((a) => (a[5]?.moves || []).map((m) => m[1]));
  const allFirst = all.map((a) => a[5]?.first).filter((v) => v != null);
  const totalMs = sum(sessions.map((s) => s.end - s.start));
  const sets = sessions.flatMap((s) => s.sets);
  page.append(el(`<div class="dash">
    <div class="dash-tile"><small>Sessions</small><b>${sessions.length}</b><span>${fmtDur(totalMs)} total</span></div>
    <div class="dash-tile"><small>Puzzles</small><b>${all.length.toLocaleString()}</b><span>${ok.toLocaleString()} first-try</span></div>
    <div class="dash-tile"><small>Accuracy</small><b class="acc ${accClass(ok / all.length)}">${Math.round((ok / all.length) * 100)}%</b><span>first try</span></div>
    <div class="dash-tile"><small>Avg time</small><b>${fmtSec(sum(all.map((a) => a[3])) / all.length)}</b><span>per puzzle</span></div>
    <div class="dash-tile"><small>Avg move</small><b>${allMoves.length ? fmtSec(sum(allMoves) / allMoves.length) : '–'}</b><span>${allMoves.length.toLocaleString()} moves timed</span></div>
    <div class="dash-tile"><small>First move</small><b>${allFirst.length ? fmtSec(sum(allFirst) / allFirst.length) : '–'}</b><span>avg think time</span></div>
    <div class="dash-tile"><small>Sets</small><b>${sets.filter((x) => x[4] > 0).length}/${sets.length}</b><span>cleared · ${sets.filter((x) => x[4] === 3).length} perfect</span></div>
    <div class="dash-tile"><small>Avg puzzle</small><b>${shownAvg(all)}</b><span>puzzles played</span></div>
  </div>`));

  // Accuracy trend (last 20 sessions)
  const recent = sessions.slice(-20);
  const trend = el(`<section class="panel"><h2>Accuracy by session</h2><div class="trend"></div><div class="trend-axis"><span>older</span><span>latest</span></div></section>`);
  const tr = trend.querySelector('.trend');
  for (const s of recent) {
    const sm = sessionSummary(s);
    const h = Math.max(4, Math.round(sm.acc * 100));
    tr.append(el(`<div class="trend-col" title="${new Date(s.start).toLocaleString()} · ${sm.n} puzzles · ${Math.round(sm.acc * 100)}%">
      <span class="trend-val">${sm.n ? Math.round(sm.acc * 100) : '–'}</span>
      <div class="trend-bar ${accClass(sm.acc)}" style="height:${sm.n ? h : 2}%"></div>
      <span class="trend-n">${sm.n}</span></div>`));
  }
  page.append(trend);

  // Theme breakdown
  const byTheme = {};
  for (const [k, r, good, ms] of all) {
    const t = (byTheme[k] ??= { n: 0, ok: 0, ms: 0, r: 0 });
    t.n++; t.ok += good; t.ms += ms; t.r += r;
  }
  const rows = Object.entries(byTheme).sort((a, b) => b[1].n - a[1].n);
  const weakest = rows.length < 2 ? null : rows.filter(([, t]) => t.n >= 10).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n)[0];
  const tbl = el(`<section class="panel"><h2>By theme ${weakest ? `<span class="h2-meta">Weakest: <a href="${themeHref(weakest[0])}">${esc(themeName(weakest[0]))}</a> (${Math.round((weakest[1].ok / weakest[1].n) * 100)}%)</span>` : ''}</h2>
    <table class="theme-table"><thead><tr><th>Theme</th><th>Puzzles</th><th>Accuracy</th><th>Avg puzzle</th><th>Avg time</th></tr></thead><tbody></tbody></table></section>`);
  const tb = tbl.querySelector('tbody');
  for (const [k, t] of rows) {
    const a = t.ok / t.n;
    tb.append(el(`<tr><td><a href="${themeHref(k)}">${esc(themeName(k))}</a></td><td>${t.n}</td>
      <td><div class="acc-cell"><div class="acc-bar"><div class="${accClass(a)}" style="width:${Math.round(a * 100)}%"></div></div><span>${Math.round(a * 100)}%</span></div></td>
      <td>${shownRating(splitKey(k)[0], t.r / t.n)}</td><td>${fmtSec(t.ms / t.n)}</td></tr>`));
  }
  page.append(tbl);

  // Session list, newest first
  const list = el(`<section><h2 class="list-h">All sessions</h2><div class="session-list"></div></section>`);
  const sl = list.querySelector('.session-list');
  sessions.slice().reverse().forEach((s, i) => {
    const sm = sessionSummary(s);
    const n = sessions.length - i;
    const d = new Date(s.start);
    const live = Date.now() - s.end < SESSION_GAP;
    const chips = Object.entries(sm.themes).sort((a, b) => b[1].n - a[1].n)
      .map(([k, t]) => `<span class="chip"><b>${esc(themeName(k))}</b> ${t.n} · <span class="acc ${accClass(t.ok / t.n)}">${Math.round((t.ok / t.n) * 100)}%</span></span>`).join('');
    const card = el(`<details class="session-card">
      <summary>
        <div class="sc-head">
          <div><b>Session ${n}</b> ${live ? '<span class="live-dot">● live</span>' : ''}
            <div class="sc-date">${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${fmtDur(sm.duration)}</div></div>
          <div class="sc-stats">
            <div><b>${sm.n}</b><small>puzzles</small></div>
            <div><b class="acc ${accClass(sm.acc)}">${sm.n ? Math.round(sm.acc * 100) + '%' : '–'}</b><small>accuracy</small></div>
            <div><b>${sm.avgRating || '–'}</b><small>avg puzzle</small></div>
            <div><b>${sm.n ? fmtSec(sm.avgMs) : '–'}</b><small>avg puzzle</small></div>
            <div><b>${sm.moveN ? fmtSec(sm.avgMoveMs) : '–'}</b><small>avg move</small></div>
            <div><b>${sm.setsCleared}/${sm.setsPlayed}</b><small>sets</small></div>
            <div><b>+${s.xp}</b><small>XP</small></div>
          </div>
        </div>
        <div class="chips">${chips}</div>
      </summary>
      <div class="sc-body">
        ${s.sets.length ? `<div class="sc-sets">${s.sets.map(([k, f, min, score, st, tm]) => `<span class="set-chip ${st ? 'pass' : 'fail'}">${esc(themeName(k))} ${min} · ${score}/10 ${st ? starStr(st) : ''}${tm ? ` · ⏱ ${fmtClock(tm.ms)} · ${fmtSec(sum(tm.puzzleMs) / Math.max(1, tm.puzzleMs.length))}/puzzle` : ''}</span>`).join('')}</div>` : ''}
        <div class="attempts">${s.attempts.map(([k, r, good, ms, id, d]) => {
          const mv = d?.moves?.length ? `\nMoves: ${d.moves.map(([u, t, c]) => `${u} ${fmtSec(t)}${c ? '' : ' ✗'}`).join(', ')}` : '';
          const extra = d ? `\nFirst move ${d.first != null ? fmtSec(d.first) : '–'} · total ${fmtSec(d.total)}${d.sol ? ' · viewed solution' : ''}` : '';
          return `<button type="button" class="att ${good ? 'ok' : 'bad'}" data-id="${esc(id)}" title="Review this puzzle · ${esc(themeName(k))} · ${r} · ${fmtSec(ms)}${esc(extra)}${esc(mv)}">${good ? '✓' : '✗'} ${r} <small>${fmtSec(d?.total ?? ms)}</small></button>`;
        }).join('')}</div>
      </div>
    </details>`);
    sl.append(card);
  });
  page.append(list);
  list.addEventListener('click', (e) => {
    const b = e.target.closest('.att[data-id]');
    if (b) reviewById(b.dataset.id);
  });
  $app.replaceChildren(page);
}

// ---- Ladder ---------------------------------------------------------------------
const easyShown = new Set(); // ladders whose hidden easier stages you've opened
async function showLadder(key) {
  const meta = catalog(track).themes.find((t) => t.key === key);
  if (!meta) return (location.hash = track === 'tactics' && MOVED[key] ? hrefTheme(splitKey(key)[1], splitKey(key)[0]) : hrefHome());
  $app.replaceChildren(el(`<div class="loading">Loading ${esc(meta.name)}…</div>`));
  const theme = await loadTheme(key);
  const tp = themeProgress(key);
  // A set whose puzzles you've already solved first try elsewhere (Review, Custom, Top Puzzles...)
  // clears here too, by the same rule as Keep training. Otherwise it shows 10/10 but not cleared.
  const owed = theme.sets.map((_, f) => f).filter((f) => !(tp.stars[f] > 0) && theme.sets[f].puzzles.some((q) => isSolved(q.id)));
  if (owed.length) await clearFromRun(owed.map((flat) => ({ track, key, flat }))).catch(() => []);
  const page = el(`<div class="ladder-page">
    <div class="ladder-head">
      <a class="back" href="${hrefHome()}">${ICON.back}All ${T().nounPl}</a>
      <h1>${esc(theme.name)}</h1>
      ${track === 'openings' && !specialtyKeys().includes(key) ? `<div class="try-banner">Trying out an opening outside your specialty. Progress here is kept.
        <button type="button" class="btn small" id="makeSpec">Make it my specialty pick</button></div>` : ''}
      <div class="ladder-summary"></div>
    </div>
    <div class="ladder-actions">
        <button class="btn primary" id="cont">${tp.frontier >= theme.sets.length ? 'Ladder complete' : 'Continue climbing'}</button>
        <label class="jump">Jump to
          <select id="jump">${theme.bands.map((b, i) => {
            const flat = theme.sets.findIndex((s) => s.band === i);
            return `<option value="${flat}">${shownRange(track, b)}</option>`;
          }).join('')}</select>
        </label>
    </div>
    <div class="ladder"></div>
  </div>`);
  const ms = page.querySelector('#makeSpec');
  if (ms) {
    ms.onclick = () => {
      setSpecialty(meta.slot, key);
      toast(`${meta.name} is now in your specialty`);
      ms.parentElement.remove();
    };
  }
  const ladder = page.querySelector('.ladder');
  const byBand = new Map();
  theme.sets.forEach((s, flat) => {
    if (!byBand.has(s.band)) byBand.set(s.band, []);
    byBand.get(s.band).push(flat);
  });
  // Summary
  const total = theme.sets.length;
  const need = needSets(meta);
  const cleared = Object.values(tp.stars).filter((s) => s > 0).length;
  const stars = sum(Object.values(tp.stars));
  const perfect = Object.values(tp.stars).filter((s) => s === 3).length;
  const here = goFlat(meta);
  const top = Math.max(here, ...Object.keys(tp.stars).filter((f) => tp.stars[f] > 0).map(Number)); // the furthest you've been
  const curSet = theme.sets[Math.min(here, total - 1)];
  const rungNo = curSet.band + 1;
  const ltr = trackRating();
  const lrp = rankProgress(track);
  const [, rIcon, rTitle] = lrp.rank;
  page.querySelector('.ladder-summary').innerHTML = `
    <div class="sum-rank"><span class="rank-icon">${rankIcon(rIcon, 48)}</span><div class="sum-rank-main"><b>${rTitle}</b>
      <small>${T().label} rating ${ratingText(track)} · ${solvedCount(track).toLocaleString()} solved${lrp.next ? ` · next ${lrp.next[2]}` : ' · top rank'}</small>
      <div class="rr-bar small"><div style="width:${lrp.frac > 0 ? Math.max(2, lrp.frac * 100) : 0}%"></div></div></div></div>
    <div class="sum-tile"><small>Puzzle rating</small><b>${shownRange(track, curSet)}</b><span>Stage ${rungNo} of ${theme.bands.length}</span></div>
    <div class="sum-tile"><small>Sets cleared</small><b>${cleared}/${need}</b><span>${pct(cleared, need)}% complete</span></div>
    <div class="sum-tile"><small>Stars</small><b>★ ${stars}</b><span>of ${need * 3} · ${perfect} perfect</span></div>
    <div class="sum-bar"><div class="bar big"><div style="width:${pct(cleared, need)}%"></div></div></div>`;

  // Stages far below your rating stay out of the way behind a button.
  const easy = easyShown.has(key) ? 0 : easySets(meta);
  const bandEntries = [...byBand.entries()].filter(([, flats]) => flats.at(-1) >= easy || flats.includes(here)); // lowest rung first, work down the page
  const hiddenN = byBand.size - bandEntries.length;
  if (hiddenN) {
    const shown = new Set(bandEntries.map(([bi]) => bi));
    [...page.querySelector('#jump').options].forEach((o, bi) => shown.has(bi) || o.remove());
    const more = el(`<button type="button" class="easy-more">Show ${hiddenN} easier ${hiddenN === 1 ? 'stage' : 'stages'}</button>`);
    more.onclick = () => { easyShown.add(key); showLadder(key); };
    ladder.append(more);
  }
  bandEntries.forEach(([bi, flats], i) => {
    const b = theme.bands[bi];
    const rungCleared = flats.filter((f) => tp.stars[f] > 0).length;
    const rungStars = sum(flats.map((f) => tp.stars[f] || 0));
    const unlocked = flats[0] <= top;
    const isCurrent = flats.includes(here);
    const complete = rungCleared === flats.length;
    const rung = el(`<div class="rung ${isCurrent ? 'current' : ''} ${complete ? 'complete' : ''}">
      <div class="rung-label"><b>${shownRange(track, b)}</b><small>puzzle rating</small><span class="rung-no">Stage ${bi + 1}</span></div>
      <div class="rung-sets"></div>
      <div class="rung-count"><b>${rungCleared}/${flats.length}</b><small>sets</small><span>★ ${rungStars}/${flats.length * 3}</span></div>
    </div>`);
    const wrap = rung.querySelector('.rung-sets');
    for (const f of flats) {
      const st = tp.stars[f] || 0;
      const wait = st ? 0 : waitLeft(tp, f);
      const state = st ? 'done' : wait ? 'wait' : f === here ? 'next' : 'open';
      const known = theme.sets[f].puzzles.filter((pz) => isSolved(pz.id)).length;
      const open = openSet(sessionKey(key), f);
      const node = el(`<button class="node ${state} ${open ? 'resume' : ''}"
        title="Set ${theme.sets[f].n + 1} · ${shownRange(track, b)} · ${open ? `in progress, ${open.idx}/${theme.sets[f].puzzles.length} done · ` : ''}${known}/${theme.sets[f].puzzles.length} puzzles solved${wait ? ` · practice only, clear it in ${fmtWait(wait)}` : ''}">
        <span class="node-n">${theme.sets[f].n + 1}</span>
        <span class="node-stars">${open ? `${open.idx}/${theme.sets[f].puzzles.length}` : st ? starStr(st) : state === 'next' ? 'GO' : state === 'wait' ? ICON.lock : ''}</span>
        ${known && !st && !open ? `<span class="node-known">${known}/${theme.sets[f].puzzles.length}</span>` : ''}
      </button>`);
      node.onclick = () => (location.hash = hrefPlay(key, f));
      wrap.append(node);
    }
    // Rank milestone just above the rung where that rank starts
    const rank = RANKS.find(([r]) => r > shownEdge(track, b.min) - 1 && r < shownEdge(track, b.max));
    if (rank) {
      ladder.append(el(`<div class="milestone ${unlocked ? 'reached' : ''}"><span class="inline-rank">${rankIcon(rank[1], 20)} ${rank[2]} · ${rank[0]}</span></div>`));
    }
    ladder.append(rung);
  });
  page.querySelector('#cont').onclick = () => {
    if (tp.frontier < theme.sets.length) location.hash = hrefPlay(key, here);
  };
  const jump = page.querySelector('#jump');
  jump.value = String(theme.sets.findIndex((s) => s.band === curSet.band));
  jump.onchange = () => {
    // Moves your place to that stage: Continue and Next up carry on from there.
    tp.at = Number(jump.value);
    tp.own = true;
    saveProgress();
    showLadder(key).then(() => document.querySelector('.rung.current')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  };

  $app.replaceChildren(page);
  page.querySelector('.rung.current')?.scrollIntoView({ block: 'center' });
}

// ---- Play -------------------------------------------------------------------------
let cg = null;
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
let ticker = null;
// ---- Stockfish (review window) ------------------------------------------------------
// The site's own small Stockfish (/static/engine), in a worker inside this page. It's loaded the
// first time you turn it on and then kept; searches stop when the review window closes.
const ENGINE_DIR = document.querySelector('meta[name="asset-base"]')?.content.replace(/board\/?$/, 'engine') || '/engine';
const ENGINE_LIMIT = 'depth 24 movetime 12000';
const engine = {
  worker: null,
  ready: null,
  searching: false, // a "go" that hasn't answered with bestmove yet
  next: null, // the search to start once the current one has stopped
  job: null,
  load() {
    return (this.ready ??= new Promise((resolve, reject) => {
      const w = new Worker(`${ENGINE_DIR}/stockfish-19-lite.js#${ENGINE_DIR}/stockfish-19-lite.wasm`);
      this.worker = w;
      const fail = () => { clearTimeout(slow); this.reset(); reject(new Error('Stockfish did not start')); };
      const slow = setTimeout(fail, 45000);
      w.onerror = fail;
      w.onmessage = ({ data }) => {
        const line = String(data);
        if (line === 'uciok') {
          w.postMessage(`setoption name Threads value ${Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1))}`);
          w.postMessage('isready');
        } else if (line === 'readyok') {
          clearTimeout(slow);
          // If it dies later, say so instead of thinking forever.
          w.onerror = () => { const job = this.job; this.reset(); job?.onFail(); };
          resolve();
        } else if (line.startsWith('bestmove')) {
          this.searching = false;
          if (this.next) this.start();
        } else if (line.startsWith('info ') && this.job && !this.next) {
          const m = line.match(/ depth (\d+).* score (cp|mate) (-?\d+)\b(?! (?:lower|upper)bound).* pv (.+)/);
          if (m) this.job.onInfo({ depth: Number(m[1]), kind: m[2], value: Number(m[3]), pv: m[4].trim().split(/\s+/) });
        }
      };
      w.postMessage('uci');
    }));
  },
  reset() {
    this.worker?.terminate();
    Object.assign(this, { worker: null, ready: null, searching: false, next: null, job: null });
  },
  start() {
    this.job = this.next;
    this.next = null;
    this.searching = true;
    this.worker.postMessage(`position fen ${this.job.fen}`);
    this.worker.postMessage(`go ${ENGINE_LIMIT}`);
  },
  // Only one search runs at a time: a new one waits for the old one's bestmove, so its lines never mix.
  analyse(job) {
    this.next = job;
    if (this.searching) this.worker.postMessage('stop');
    else this.start();
  },
  stop() {
    this.next = null;
    this.job = null;
    if (this.searching) this.worker?.postMessage('stop');
  },
};
// ---- Reviewing a puzzle --------------------------------------------------------------
// A window over the puzzle page: the puzzle on its own board, the solution to step through
// (buttons, arrow keys or the move list), your own moves to try from any position, and Stockfish.
let review = null;
let runState = null; // the puzzle on the board: 'solving', or 'review' once it's over; null with no run
function closeReview() {
  if (!review) return;
  engine.stop();
  review.cg.destroy();
  review.node.remove();
  document.removeEventListener('keydown', review.keys, true);
  review = null;
}
// opts.retry adds Try again: solve it yourself as practice (not offered mid-run, where it would end the run).
function openReview(p, n, opts = {}) {
  closeReview();
  const c = new Chess(p.fen);
  const solver = c.turn() === 'w' ? 'black' : 'white';
  // main: the start position and one entry per solution move. side: your own moves, from main[sideFrom].
  const main = [{ fen: p.fen }];
  for (const u of p.moves) {
    try {
      const m = c.move(uciToMove(u));
      main.push({ fen: c.fen(), san: m.san, uci: m.from + m.to + (m.promotion ?? ''), last: [m.from, m.to] });
    } catch {
      break;
    }
  }
  let side = [];
  let sideFrom = 0;
  const node = el(`<div class="review-modal" role="dialog" aria-label="Review puzzle">
    <div class="rv-card">
      <div class="rv-head"><div><b>${n ? `Puzzle ${n}` : 'Puzzle'}</b> · rated ${shownRating(p.track ?? track, p.rating)}${p.key ? ` · ${esc(themeName(sessionKey(p.key, p.track)))}` : ''}
        <small>${solver === 'white' ? 'White' : 'Black'} to play · try any move on the board</small></div>
        <button type="button" class="rv-x" aria-label="Close">✕</button></div>
      <div class="rv-frame"><div class="rv-board cg-board-wrap dojo-board"></div></div>
      <div class="rv-engine">
        <button type="button" class="rv-sf" role="switch" aria-checked="false" title="Turn Stockfish on or off">Stockfish</button>
        <div class="rv-eval" aria-live="off"></div>
      </div>
      <div class="rv-nav">
        <button type="button" class="btn ghost small" data-go="first" aria-label="Start">⏮</button>
        <button type="button" class="btn ghost small" data-go="prev" aria-label="Back">◀</button>
        <button type="button" class="btn ghost small" data-go="next" aria-label="Forward">▶</button>
        <button type="button" class="btn ghost small" data-go="last" aria-label="End">⏭</button>
      </div>
      <div class="rv-moves">${main.slice(1).map((m, i) => `<button type="button" class="rv-mv ${i === 0 ? 'opp' : ''}" data-i="${i + 1}" title="${i === 0 ? 'Their move' : ''}">${esc(m.san)}</button>`).join('')}</div>
      <div class="rv-moves rv-side" hidden></div>
      ${voteButtons(p)}
      <div class="rv-actions">
        ${opts.retry ? '<button type="button" class="btn primary" id="rvRetry">Try again</button>' : ''}
        ${HOSTED ? '<button type="button" class="btn ghost" id="rvAnalyze">Analysis board</button>' : ''}
        <a class="btn ghost" href="https://lichess.org/training/${esc(p.id)}" target="_blank" rel="noopener">Open on Lichess</a>
        <button type="button" class="btn ghost rv-close">Close</button>
      </div>
    </div>
  </div>`);
  document.body.append(node);
  const frame = node.querySelector('.rv-frame');
  const boardEl = node.querySelector('.rv-board');
  const $side = node.querySelector('.rv-side');
  const $sf = node.querySelector('.rv-sf');
  const $eval = node.querySelector('.rv-eval');
  applyBoardLook(boardEl);
  let at = Math.min(1, main.length - 1); // just after their move: the position you solved
  let inSide = false; // at counts within side when true
  let pos; // the position on the board
  const rcg = Chessground(boardEl, {
    orientation: solver,
    coordinates: true,
    animation: { enabled: true, duration: 180 },
    movable: { free: false, showDests: dotsOn(), events: { after: onMove } },
    premovable: { enabled: false },
    trustAllEvents: new URLSearchParams(location.search).has('test'),
  });
  const show = (i, onSide = false) => {
    node.querySelector('.promo-pick')?.click(); // leaving a half-made promotion cancels it
    inSide = onSide && side.length > 0;
    at = Math.max(0, Math.min((inSide ? side : main).length - 1, i));
    const here = (inSide ? side : main)[at];
    pos = new Chess(here.fen);
    const turn = colorName(pos.turn());
    rcg.set({ fen: here.fen, turnColor: turn, lastMove: here.last, check: pos.inCheck(), movable: { color: turn, dests: dests(pos) } });
    node.querySelectorAll('.rv-mv').forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === at && (b.dataset.side === '1') === inSide));
    think();
  };
  const go = {
    first: () => show(0),
    prev: () => (inSide && at === 0 ? show(sideFrom) : show(at - 1, inSide)),
    next: () => show(at + 1, inSide),
    last: () => (inSide ? show(side.length - 1, true) : show(main.length - 1)),
  };
  function onMove(from, to) {
    const promo = pos.get(from)?.type === 'p' && (to[1] === '8' || to[1] === '1');
    if (!promo) return play(from, to, '');
    choosePromotion(frame, to, colorName(pos.turn()), solver).then((k) => {
      if (!node.isConnected) return;
      if (k) play(from, to, k);
      else show(at, inSide);
    });
  }
  // Your move: steps along the solution (or your line) if it's the move there, else starts a new line here.
  function play(from, to, promo) {
    const uci = from + to + promo;
    const m = pos.move(uciToMove(uci));
    playSound(m.san.includes('+') || m.san.includes('#') ? 'check' : m.captured ? 'capture' : 'move');
    if (!inSide && main[at + 1]?.uci === uci) return show(at + 1);
    const follows = inSide ? side[at + 1] : sideFrom === at ? side[0] : null;
    if (follows?.uci !== uci) {
      const made = { fen: pos.fen(), san: m.san, uci, last: [from, to] };
      if (inSide) side = [...side.slice(0, at + 1), made];
      else { side = [made]; sideFrom = at; }
      renderSide();
    }
    show(inSide ? at + 1 : 0, true);
  }
  function renderSide() {
    $side.hidden = false;
    $side.innerHTML = `<span class="rv-lbl">Your line</span>${side.map((m, i) => `<button type="button" class="rv-mv" data-side="1" data-i="${i}">${esc(m.san)}</button>`).join('')}`;
    $side.querySelectorAll('.rv-mv').forEach((b) => (b.onclick = () => show(Number(b.dataset.i), true)));
  }
  // Stockfish on the position shown: score (from White's side), depth, best line and an arrow.
  const engineOn = () => !!progress.settings.reviewEngine;
  const best = (u) => rcg.setAutoShapes(u ? [{ orig: u.slice(0, 2), dest: u.slice(2, 4), brush: 'paleGreen' }] : []);
  async function think() {
    const on = engineOn();
    $sf.setAttribute('aria-checked', String(on));
    best(null);
    if (!on) { engine.stop(); $eval.textContent = ''; return; }
    if (pos.isGameOver()) {
      engine.stop();
      $eval.innerHTML = `<b>${pos.isCheckmate() ? 'Checkmate' : 'Draw'}</b>`;
      return;
    }
    const fen = pos.fen();
    const current = () => node.isConnected && engineOn() && pos.fen() === fen;
    const failed = () => {
      if (node.isConnected && engineOn()) $eval.textContent = navigator.onLine ? 'Stockfish couldn’t start here.' : 'Stockfish needs a connection.';
    };
    $eval.textContent = engine.worker ? 'Thinking…' : 'Loading Stockfish…';
    try { await engine.load(); } catch { return failed(); }
    if (!current()) return;
    engine.analyse({
      fen,
      onFail: failed,
      onInfo: ({ depth, kind, value, pv }) => {
        if (!current()) return;
        const v = pos.turn() === 'w' ? value : -value;
        const score = kind === 'mate' ? `${v < 0 ? '-' : ''}M${Math.abs(v)}` : `${v > 0 ? '+' : ''}${(v / 100).toFixed(1)}`;
        const t = new Chess(fen);
        const sans = [];
        for (const u of pv.slice(0, 8)) { try { sans.push(t.move(uciToMove(u)).san); } catch { break; } }
        $eval.innerHTML = `<b class="${v < 0 ? 'neg' : ''}">${score}</b><small>depth ${depth}</small><span>${esc(sans.join(' '))}</span>`;
        best(pv[0]);
      },
    });
  }
  $sf.onclick = () => {
    progress.settings.reviewEngine = !engineOn();
    saveProgress();
    think();
  };
  node.querySelectorAll('[data-go]').forEach((b) => (b.onclick = go[b.dataset.go]));
  node.querySelectorAll('.rv-mv').forEach((b) => (b.onclick = () => show(Number(b.dataset.i))));
  node.querySelector('.rv-x').onclick = closeReview;
  node.querySelector('.rv-close').onclick = closeReview;
  // A click on the backdrop closes it. (No return value: returning false from onclick would cancel
  // every other click in the window, like Open on Lichess.)
  node.onclick = (e) => { if (e.target === node) closeReview(); };
  node.querySelector('#rvRetry')?.addEventListener('click', () => retryPuzzles([p], { title: 'Try again' }));
  node.querySelector('#rvAnalyze')?.addEventListener('click', () => {
    askHost('analyze', { fen: p.fen, moves: p.moves, orientation: solver, title: `Puzzle ${p.id} · ${shownRating(p.track ?? track, p.rating)}` }).catch(() => toast('Couldn’t open the analysis board'));
  });
  const keys = (e) => {
    if (node.querySelector('.promo-pick')) return; // the promotion picker has its own keys
    if (e.key === 'Escape') closeReview();
    else if (e.key === 'ArrowLeft') go.prev();
    else if (e.key === 'ArrowRight') go.next();
    else if (e.key === 'ArrowUp' || e.key === 'Home') go.first();
    else if (e.key === 'ArrowDown' || e.key === 'End') go.last();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener('keydown', keys, true);
  review = { cg: rcg, node, keys };
  show(at);
}
// Reviews a puzzle you've played, by id (Stats › Sessions, the Review queue): the review window
// with Try again. Falls back to Lichess for a puzzle that's no longer in the puzzle data.
async function reviewById(id) {
  const p = await findPuzzle(id).catch(() => null);
  if (p) return openReview(p, null, { retry: true });
  window.open(`https://lichess.org/training/${encodeURIComponent(id)}`, '_blank', 'noopener');
}
// Where a retry goes back to when it's done: the results screen it was started from (kept as it
// was), or else the page it was started on.
function returnPoint() {
  const hash = location.hash;
  const node = $app.firstElementChild;
  const fromResult = node?.classList.contains('result');
  return () => {
    cleanupBoard();
    if (fromResult) $app.replaceChildren(node);
    else if (location.hash === hash) route();
    else location.hash = hash;
  };
}
// Plays puzzles again as practice: no XP, no stats, and nothing on your review schedule or sets
// changes. Used by Retry missed and Try again.
function retryPuzzles(puzzles, { title = 'Retry missed', back = returnPoint() } = {}) {
  closeReview();
  cleanupBoard();
  playRun({
    mode: 'retry',
    practice: true,
    puzzles,
    backHref: location.hash || '#/',
    backLabel: '',
    head: `<h2>${esc(title)}</h2><div class="set-sub">Practice · doesn't count toward your stats, XP or sets</div>`,
    finish: (r) => {
      const missed = puzzles.filter((_, i) => !r.results[i]);
      runResult(r, puzzles, {
        title: missed.length ? 'Practice done' : 'All solved!',
        again: missed.length ? [`Retry missed (${missed.length})`, () => retryPuzzles(missed, { back })] : ['Back', back],
        back: missed.length ? ['Back', back] : ['Play again', () => retryPuzzles(puzzles, { title, back })],
        practice: true,
      });
    },
  });
}
// A finished run's puzzles, one row each in the order played. A row opens
// the puzzle for review (with Try again); Retry missed replays the misses as practice.
function resultListHtml(puzzles, results, ms) {
  const rows = puzzles.map((p, i) => ({ p, i, ok: !!results[i], t: ms[i] }));
  const missed = results.filter((x) => !x).length;
  return `<div class="res-list">
    <div class="res-head"><span>${missed ? `${missed} missed · tap a puzzle to review it` : 'Tap a puzzle to review it'}</span>
      ${missed ? `<button type="button" class="btn primary small res-retry">Retry missed (${missed})</button>` : ''}</div>
    ${rows.map(({ p, i, ok, t }) => `<button type="button" class="res-row ${ok ? 'ok' : 'bad'}" data-i="${i}">
      <span class="res-mark">${ok ? '✓' : '✗'}</span><span class="res-n">${i + 1}</span>
      <span class="res-theme">${esc(themeName(sessionKey(p.key, p.track)))}</span>
      <span class="res-r">${shownRating(p.track ?? track, p.rating)}</span><span class="res-t">${t != null ? fmtSec(t) : ''}</span><span class="res-go" aria-hidden="true">›</span></button>`).join('')}
  </div>`;
}
function wireResultList(panel, puzzles, results) {
  panel.querySelectorAll('.res-row').forEach((b) => {
    b.onclick = () => openReview(puzzles[Number(b.dataset.i)], Number(b.dataset.i) + 1, { retry: true });
  });
  panel.querySelector('.res-retry')?.addEventListener('click', () => retryPuzzles(puzzles.filter((_, i) => !results[i])));
}
function cleanupBoard() {
  closeReview();
  runState = null;
  clearInterval(ticker);
  ticker = null;
  timers.forEach(clearTimeout);
  timers = [];
  cg?.destroy();
  cg = null;
}

function dests(chess) {
  const d = new Map();
  for (const m of chess.moves({ verbose: true })) {
    if (!d.has(m.from)) d.set(m.from, []);
    d.get(m.from).push(m.to);
  }
  return d;
}
const uciToMove = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const colorName = (c) => (c === 'w' ? 'white' : 'black');

// The promotion picker: queen, rook, bishop, knight over the promotion file, like Lichess.
// Resolves with the piece letter, or null if the player clicks away (the pawn goes back).
function choosePromotion(frame, dest, color, orientation) {
  return new Promise((resolve) => {
    const file = dest.charCodeAt(0) - 97;
    const col = orientation === 'white' ? file : 7 - file;
    const fromTop = (orientation === 'white') === (dest[1] === '8');
    const pieces = [['q', 'queen'], ['r', 'rook'], ['b', 'bishop'], ['n', 'knight']];
    const pick = el(`<div class="promo-pick" role="dialog" aria-label="Promote to">
      <div class="promo-col" style="left:${col * 12.5}%;${fromTop ? 'top:0' : 'bottom:0;flex-direction:column-reverse'}">
        ${pieces.map(([k, name]) => `<button type="button" class="promo-btn" data-p="${k}" aria-label="${name}" title="${name[0].toUpperCase() + name.slice(1)}"><i class="cg-piece-img" style="background-image:var(--${color}-${name})"></i></button>`).join('')}
      </div></div>`);
    applyBoardLook(pick);
    const done = (p) => {
      pick.remove();
      document.removeEventListener('keydown', keys, true);
      resolve(p);
    };
    const keys = (e) => {
      const k = { Escape: null, q: 'q', r: 'r', b: 'b', n: 'n' }[e.key];
      if (k === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      done(k);
    };
    pick.onclick = (e) => {
      const b = e.target.closest('.promo-btn');
      done(b ? b.dataset.p : null);
    };
    document.addEventListener('keydown', keys, true);
    frame.append(pick);
  });
}

async function showPlay(key, flat) {
  const meta = catalog(track).themes.find((t) => t.key === key);
  if (!meta) return (location.hash = track === 'tactics' && MOVED[key] ? hrefPlay(splitKey(key)[1], flat, splitKey(key)[0]) : hrefHome());
  const theme = await loadTheme(key);
  const tp = themeProgress(key);
  const set = theme.sets[flat];
  if (!set) return (location.hash = hrefTheme(key));
  // Trying ahead: past an uncleared set at or above where your ladder starts (not set 1: placement
  // and Rating start skip the easy sets, which are never cleared).
  let home = ladderStart(meta, tp);
  while (home < theme.sets.length && tp.stars[home] > 0) home++;
  const tryingAhead = flat > home;
  const waitMs = waitLeft(tp, flat); // > 0: practice only, can't clear it yet
  tp.at = flat; // your place is wherever you play
  const cleared = Object.values(tp.stars).filter((s) => s > 0).length;
  const known = set.puzzles.filter((p) => isSolved(p.id)).length;
  const tr = track;
  // Puzzles an admin removed are skipped and count as solved, so the set is still out of 10.
  const removedN = set.puzzles.length - livePuzzles(set.puzzles).length;
  const setPuzzles = livePuzzles(set.puzzles).map((p) => ({ ...p, key, track: tr }));
  const sk = sessionKey(key);
  const oid = openSetId(sk, flat);
  let showResult = null;
  let resume = openSet(sk, flat);
  // Only if it's still the same puzzles (an admin may have removed one since).
  if (resume && (resume.ids?.join() !== setPuzzles.map((p) => p.id).join() || !(resume.idx < setPuzzles.length))) {
    delete progress.openSets[oid];
    resume = null;
  }
  playRun({
    mode: 'set',
    puzzles: setPuzzles,
    resume,
    save: (st) => { (progress.openSets ??= {})[oid] = st; saveProgress(); },
    backHref: hrefTheme(key),
    backLabel: '', // the title links back to the ladder
    head: `<a class="set-name" href="${hrefTheme(key)}" title="Back to the ${esc(theme.name)} ladder"><span class="set-back" aria-hidden="true">‹</span><h2>${esc(theme.name)}</h2></a>
      ${waitMs ? `<div class="wait-badge" title="You missed this set. Play it as much as you like; it can be cleared again in ${fmtWait(waitMs)}.">Practice only · clear it in ${fmtWait(waitMs)}</div>` : ''}
      ${tryingAhead && !waitMs ? `<div class="ahead-badge" title="You've skipped ahead of sets you haven't cleared. Clearing this one saves its stars and fills your ring; the lower sets stay open.">Trying ahead</div>` : ''}
      ${resume ? `<div class="resume-badge" title="You left this set partway; your results so far are kept.">Resumed · ${resume.idx}/${setPuzzles.length} done</div>` : ''}
      <div class="set-sub"><b>Puzzles ${shownRange(track, set)}</b> · Stage ${set.band + 1}/${theme.bands.length} · Set ${set.n + 1}/${theme.sets.filter((s) => s.band === set.band).length}${known ? ` · <span class="known-note" title="Puzzles you've solved before are underlined in the progress row.">${known}/${set.puzzles.length} seen before</span>` : ''}</div>`,
    progress: `<div class="theme-progress">
        <div class="tp-row"><span>Sets cleared</span><span>${cleared}/${needSets(meta)}</span></div>
        <div class="bar"><div style="width:${pct(cleared, needSets(meta))}%"></div></div>
      </div>`,
    rule: waitMs ? `Practice run: this set can be cleared again in ${fmtWait(waitMs)}.` : 'Your place is saved after every puzzle: you can leave and pick up where you left off.',
    passScore: PASS_SCORE - removedN,
    settle: (out) => { showResult = settleSet(out); },
    finish: () => showResult(),
  });

  // The set counts as soon as its last puzzle is done, even if you leave without opening the
  // results. Returns the function that shows them.
  function settleSet({ results, puzzleMs, runId, runStart, runMs, snapAtStart, newlySolved }) {
    if (progress.openSets) delete progress.openSets[oid];
    delete tp.own;
    const score = results.filter(Boolean).length + removedN;
    const prev = tp.stars[flat] || 0;
    const practice = waitMs > 0 && prev === 0; // started while waiting: can't clear it this time
    const stars = practice ? 0 : starsFor(score);
    if (!practice && stars === 0 && prev === 0) (tp.failed ??= {})[flat] = Date.now(); // start the wait
    if (stars > 0 && tp.failed) delete tp.failed[flat];
    const waitNow = waitLeft(tp, flat);
    const si = stageOf(key);
    const beforeFrac = clearedCount(key) / needSets(meta);
    const wasCleared = topDone(tp, theme.sets.length);
    const stageBefore = si >= 0 ? stageProgress(si).frac : 0;
    let bonus = 0;
    const firstClear = stars > 0 && prev === 0;
    if (firstClear) { // for the news feed (sent with saves; see cloudSummary)
      const [trk] = splitKey(sessionKey(key));
      if (TRACKS[trk]) progress.recentClears = [...(progress.recentClears ?? []), { name: theme.name, track: trk, set: flat + 1, stars, accuracy: results.length ? results.filter(Boolean).length / results.length : undefined, at: Date.now() }].slice(-5);
    }
    if (stars > 0) {
      if (stars > prev) tp.stars[flat] = stars;
      if (prev === 0) bonus += SET_CLEAR_XP;
      tp.at = flat;
      tp.frontier = lowestUncleared(tp, theme.sets.length);
      if (stars === 3 && prev < 3) bonus += PERFECT_XP;
      const d = today();
      if (progress.lastDay !== d) {
        const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
        progress.streak = progress.lastDay === y ? (progress.streak || 0) + 1 : 1;
        progress.lastDay = d;
      }
    }
    recordSet(sessionKey(key), flat, set.min, score, stars, bonus, { run: runId, start: runStart, end: Date.now(), ms: runMs, puzzleMs });
    renderStats();
    return () => {
      cleanupBoard();

      const next = theme.sets[flat + 1];
      const newRung = next && next.band !== set.band && firstClear;
      const passed = stars > 0;
      const rungSets = theme.sets.map((s, f) => (s.band === set.band ? f : -1)).filter((f) => f >= 0);
      const rungCleared = rungSets.filter((f) => tp.stars[f] > 0).length;
      const themeCleared = Object.values(tp.stars).filter((s) => s > 0).length;
      const xpb = xpBar(snapAtStart);
      const changes = ratingChanges(snapAtStart, xpb.tr);
      const solvedNote = newlySolved ? `<div class="solved-note">+${newlySolved} new puzzle${newlySolved === 1 ? '' : 's'} solved · ${solvedCount().toLocaleString()} total</div>` : '';
      const themeDoneNow = firstClear && !wasCleared && topDone(tp, theme.sets.length);
      const stageAfter = si >= 0 ? stageProgress(si).frac : 0;
      const ringDoneNow = si >= 0 && stageBefore < 1 && stageAfter >= 1;
      if (stars === 3 || themeDoneNow || ringDoneNow) confetti();
      if (ringDoneNow) toast(`${STAGES[si].name} complete!${si < STAGES.length - 1 ? ` ${STAGES[si + 1].name} awaits.` : ''}`);
      else if (themeDoneNow) toast(`${theme.name} cleared!`);
      const panel = el(`<div class="result ${passed ? 'pass' : 'fail'} ${stars === 3 ? 'perfect' : ''}">
        <div class="result-card">
          <div class="result-stars">${starStr(stars)}</div>
          <h1>${passed ? (stars === 3 ? 'Perfect set!' : 'Set cleared!') : practice && score >= PASS_SCORE ? 'Nice practice!' : 'Not quite'}</h1>
          <div class="result-score"><b>${score}</b>/${SET_SIZE}</div>
          ${resultListHtml(setPuzzles, results, puzzleMs)}
          <div class="controls center"></div>
          <div class="result-time">
            ${perfTile(setPuzzles, results)}
            <div><b>${fmtClock(runMs)}</b><small>set time</small></div>
            <div><b>${fmtSec(sum(puzzleMs) / puzzleMs.length)}</b><small>avg / puzzle</small></div>
          </div>
          <p>${passed
            ? newRung ? `New stage unlocked: <b>puzzles ${shownRange(track, next)}</b>` : bonus ? `<span class="xp">+${bonus} bonus XP</span>` : 'Stars updated.'
            : practice ? `Practice run. You can clear this set in <b>${fmtWait(waitNow)}</b>.`
            : `You need ${PASS_SCORE}/${SET_SIZE} to clear this set. You can practice it now and clear it in <b>24 hours</b>.`}</p>
          ${xpb.html}
          ${solvedNote}
          ${changes}
          ${voteButtons(setPuzzles.at(-1))}
          ${si >= 0 ? `<div class="result-ring">
            <div class="ring-wrap small">${ringsSvg({ stages: [si], size: 170, stroke: 18, gap: 0, highlight: key, before: { [key]: beforeFrac }, links: false })}
              <div class="ring-center"><small>${esc(STAGES[si].name)}</small><b style="color:${STAGE_COLORS[si]}">${ringPct(stageAfter)}%</b></div>
            </div>
            <div class="result-ring-text">${stageAfter > stageBefore
              ? `<b style="color:${STAGE_COLORS[si]}">+${ringPct(stageAfter - stageBefore)}%</b> ${esc(STAGES[si].name)}<br><small>${esc(theme.name)} slice ${ringPct(clearedCount(key) / needSets(meta))}% full</small>`
              : `<small>Clear the set to fill your ${esc(theme.name)} slice.</small>`}</div>
          </div>` : ''}
          <div class="result-progress">
            <div class="tp-row"><span>Puzzles ${shownRange(track, set)}</span><span>${rungCleared}/${rungSets.length} sets</span></div>
            <div class="segs">${rungSets.map((f) => `<span class="seg ${tp.stars[f] ? 'on' : ''} ${f === flat ? 'cur' : ''}"></span>`).join('')}</div>
            <div class="tp-row"><span>${esc(theme.name)} ladder</span><span>${themeCleared}/${needSets(meta)} sets · ${pct(themeCleared, needSets(meta))}%</span></div>
            <div class="bar"><div style="width:${pct(themeCleared, needSets(meta))}%"></div></div>
          </div>
        </div>
      </div>`);
      const ctr = panel.querySelector('.controls');
      const btn = (label, fn, cls) => {
        const b = el(`<button class="btn ${cls || ''}">${label}</button>`);
        b.onclick = fn;
        ctr.append(b);
      };
      const replay = () => (route());
      // Never down a stage after a clear or up after a miss: with only those left in this theme, on to
      // another theme at your level.
      const nx = goFlat(meta);
      const other = (score >= PASS_SCORE ? theme.sets[nx].band < set.band : theme.sets[nx].band > set.band) ? nextUp() : null;
      const go = other && other.key !== key ? other : { key, flat: nx };
      const canNext = go !== other ? nx !== flat && !(tp.stars[nx] > 0) : true;
      if (canNext) btn('Next set →', () => (location.hash = hrefPlay(go.key, go.flat)), 'primary');
      btn(passed ? 'Replay set' : waitNow ? 'Practice again' : 'Retry set', replay, passed || canNext ? 'ghost' : 'primary');
      btn('Ladder', () => (location.hash = hrefTheme(key)), 'ghost');
      wireResultList(panel, setPuzzles, results);
      $app.replaceChildren(panel);
      animateRings(panel);
      xpb.play(panel);
    };
  }

}

// Board size: drag the handle at the board's corner; double-click it to go back to the default.
// Kept per browser (a size that suits a desktop screen won't suit a phone).
const BOARD_SIZE_KEY = 'tacticsLadder.boardSize';
const BOARD_MIN = 240;
function applyBoardSize(px) {
  const root = document.documentElement.style;
  if (px) root.setProperty('--board-w', `${Math.round(px)}px`);
  else root.removeProperty('--board-w');
}
function savedBoardSize() {
  try {
    return Number(localStorage.getItem(BOARD_SIZE_KEY)) || 0;
  } catch {
    return 0;
  }
}
// Wide screens: in the right column, "White/Black to play" sits level with the middle of the board;
// the Settings button sits level with the board's bottom edge.
// Re-checked whenever the board or panel resizes.
let statusObs = null;
function alignStatus(page) {
  statusObs?.disconnect();
  const frame = page.querySelector('.board-frame');
  const side = page.querySelector('.play-side');
  const status = page.querySelector('#status');
  if (!frame || !side || !status || typeof ResizeObserver === 'undefined') return;
  const gear = page.querySelector('.play-settings');
  const place = () => {
    if (!status.isConnected) return statusObs?.disconnect();
    if (innerWidth <= 700) return (status.style.marginTop = gear ? (gear.style.marginTop = '') : '');
    status.style.marginTop = '0px';
    if (gear) gear.style.marginTop = '0px';
    const fr = frame.getBoundingClientRect(), st = status.getBoundingClientRect();
    const mid = (fr.top + fr.bottom) / 2 - (st.top + st.bottom) / 2;
    status.style.marginTop = mid > 0 ? `${Math.round(mid)}px` : '';
    // The Settings button's bottom sits level with the board's bottom; opened, it grows downward.
    if (gear) {
      const drop = fr.bottom - gear.querySelector('summary').getBoundingClientRect().bottom;
      gear.style.marginTop = drop > 0 ? `${Math.round(drop)}px` : '';
    }
  };
  statusObs = new ResizeObserver(() => requestAnimationFrame(place));
  statusObs.observe(frame);
  gear?.addEventListener('toggle', place);
  for (const c of side.children) if (c !== gear) statusObs.observe(c);
  place();
}
// Wide screens: the arrow at the top of the puzzle panel hides the right column (ranks, Today) so
// the board can grow into its room. Kept per browser; only the puzzle page uses it.
const PANEL_OFF_KEY = 'tacticsLadder.panelOff';
const panelOff = () => {
  try {
    return localStorage.getItem(PANEL_OFF_KEY) !== '0'; // off unless you turned it back on
  } catch {
    return false;
  }
};
function setupPanelToggle(page) {
  const btn = page.querySelector('#panelToggle');
  const show = (off) => {
    document.documentElement.classList.toggle('panel-off', off);
    btn.innerHTML = off ? ICON.back : ICON.chevron;
    btn.title = off ? 'Show the side panel' : 'Hide the side panel for a bigger board';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', String(off));
  };
  show(panelOff());
  btn.onclick = () => {
    const off = !document.documentElement.classList.contains('panel-off');
    try {
      localStorage.setItem(PANEL_OFF_KEY, off ? '1' : '0');
    } catch {}
    show(off);
  };
}
let boardFit = null; // the open puzzle page's layout check, re-run when the window resizes
window.addEventListener('resize', () => boardFit?.());
function setupBoardResize(page) {
  const frame = page.querySelector('.board-frame');
  const handle = page.querySelector('.board-resize');
  const SIDE = 284; // the side panel's 260px plus the gap
  // The puzzle panel always stays beside the board (phones stack them in CSS): a board bigger than
  // the room left shrinks to fit (its grid column is minmax(0, --board-w)).
  const fit = () => page.classList.remove('stacked');
  applyBoardSize(savedBoardSize());
  fit();
  boardFit = fit;
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const x0 = e.clientX, y0 = e.clientY, w0 = frame.getBoundingClientRect().width;
    const max = Math.max(BOARD_MIN, page.clientWidth > 700 ? page.clientWidth - SIDE : page.clientWidth);
    let w = w0;
    const move = (ev) => {
      w = Math.min(max, Math.max(BOARD_MIN, w0 + ((ev.clientX - x0) + (ev.clientY - y0)) / 2));
      applyBoardSize(w);
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      try {
        localStorage.setItem(BOARD_SIZE_KEY, String(Math.round(w)));
      } catch {}
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });
  handle.addEventListener('dblclick', () => {
    applyBoardSize(0);
    page.classList.remove('stacked');
    try {
      localStorage.removeItem(BOARD_SIZE_KEY);
    } catch {}
  });
}

// The puzzle player, shared by ladder sets, Practice and Review.
// run: { mode, puzzles: [{ id, fen, moves, rating, key, track }], backHref, backLabel,
//        head (html), progress (html), rule (text), passScore (sets only), finish(summary) }
// ---- Free plan: 30 minutes of solving a day ------------------------------------------------------
// The site says whether you're on the free plan (hello / load). Time is the puzzle time you've
// logged today (the same time the Today box shows); it resets at midnight. ?free tries it locally.
const FREE_DAILY_MS = 30 * 60e3;
const isFreePlan = () => cloud.free || new URLSearchParams(location.search).has('free');
function todayMs() {
  const key = ymd(new Date());
  return sum(statsModel().attempts.filter((a) => ymd(new Date(a.t)) === key).map((a) => a.ms));
}
const freeMsLeft = () => Math.max(0, FREE_DAILY_MS - todayMs());
const dailyLimitReached = () => isFreePlan() && freeMsLeft() <= 0;
function showDailyLimit() {
  cleanupBoard();
  const mid = new Date();
  mid.setHours(24, 0, 0, 0);
  const left = mid - Date.now();
  const h = Math.floor(left / 3600e3), m = Math.ceil((left % 3600e3) / 60e3);
  $app.replaceChildren(el(`<div class="result"><div class="result-card limit-card">
    <span class="limit-icon">${ICON.lock}</span>
    <h1>That's your 30 minutes for today</h1>
    <p>The free plan includes 30 minutes of puzzles a day. Your progress is saved, and your time resets in <b>${h ? `${h}h ` : ''}${m}m</b>.</p>
    <p>Upgrade to train as much as you like.</p>
    <div class="controls center">${HOSTED ? '<a class="btn primary" href="/prices" target="_top">Upgrade</a>' : ''}<a class="btn ghost" href="#">Dashboard</a></div>
  </div></div>`));
}
function playRun(run) {
  if (dailyLimitReached()) return showDailyLimit();
  const N = run.puzzles.length;
  // A set you left partway carries on from where you were (run.resume is what run.save kept).
  const saved = run.resume;
  const snapAtStart = saved?.snap ?? ratingSnap();
  const solvedAtStart = saved?.solvedAtStart ?? solvedCount();
  const results = saved ? saved.results.slice() : Array(N).fill(null);
  let idx = saved?.idx ?? 0;
  if (new URLSearchParams(location.search).has('test')) window.__run = { run, idx: () => idx };

  const page = el(`<div class="play">
    <div class="play-board">
      <div class="board-frame">
        <div id="board" class="cg-board-wrap dojo-board"></div>
        <span class="board-resize" role="separator" aria-label="Resize the board" title="Drag to resize the board · double-click to reset"></span>
      </div>
      <div class="controls board-next" id="boardNext" hidden></div>
    </div>
    <aside class="play-side">
      <div class="play-top">
        ${run.backLabel ? `<a class="back" href="${run.backHref}">← ${esc(run.backLabel)}</a>` : ''}
        <button class="panel-toggle" id="panelToggle" type="button"></button>
      </div>
      <div class="set-title">${run.head}</div>
      ${run.progress || ''}
      ${run.counts ? `<div class="cat-counts" id="catCounts">${run.counts()}</div>` : ''}
      <div class="pips"></div>
      <div class="combo" id="combo"></div>
      <div class="clock" id="clock" ${progress.settings.hideTimer ? 'hidden' : ''}></div>
      <div class="status" id="status"></div>
      <div class="puzzle-meta" id="pmeta"></div>
      <div class="vote-slot" id="voteSlot"></div>
      <div class="controls" id="controls"></div>
      ${run.rule ? `<p class="rule">${run.rule}</p>` : ''}
      <div class="live-session" id="liveSession"></div>
      <details class="play-settings">
        <summary>Settings</summary>
        <label class="ps-row"><span>Board</span><select id="setBoard">${Object.entries(BOARDS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
        <label class="ps-row"><span>Pieces</span><select id="setPieces">${Object.entries(PIECES).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
        <div class="ps-row"><span id="lblSound">Sound</span><button class="ps-switch" id="setSound" type="button" role="switch" aria-labelledby="lblSound"></button></div>
        <div class="ps-row" title="Stop after each puzzle so you can review it before the next one. A missed puzzle always stops."><span id="lblPause">Pause after each puzzle</span><button class="ps-switch" id="setPause" type="button" role="switch" aria-labelledby="lblPause"></button></div>
        <div class="ps-row" title="Shake the board when you play a wrong move"><span id="lblShake">Shake on wrong moves</span><button class="ps-switch" id="setShake" type="button" role="switch" aria-labelledby="lblShake"></button></div>
        <div class="ps-row" title="Hide the run and puzzle timer while you solve (times are still recorded)"><span id="lblTimer">Hide timer</span><button class="ps-switch" id="setTimer" type="button" role="switch" aria-labelledby="lblTimer"></button></div>
        <div class="ps-row" title="Show dots on the squares a piece can move to"><span id="lblDots">Legal move dots</span><button class="ps-switch" id="setDots" type="button" role="switch" aria-labelledby="lblDots"></button></div>
      </details>
    </aside>
  </div>`);
  $app.replaceChildren(page);
  const $pips = page.querySelector('.pips');
  const $status = page.querySelector('#status');
  const $meta = page.querySelector('#pmeta');
  const $controls = page.querySelector('#controls');
  const $vote = page.querySelector('#voteSlot');
  // Once a puzzle is done you can rate it; the buttons stay on it until the next one is done.
  const showVote = () => { $vote.innerHTML = voteButtons(run.puzzles[idx]); };

  const $board = page.querySelector('#board');
  applyBoardLook($board);
  setupBoardResize(page);
  setupPanelToggle(page);
  alignStatus(page);
  const $setBoard = page.querySelector('#setBoard');
  const $setPieces = page.querySelector('#setPieces');
  const $setSound = page.querySelector('#setSound');
  $setBoard.value = progress.settings.board;
  $setPieces.value = progress.settings.pieces;
  const soundLabel = () => $setSound.setAttribute('aria-checked', String(!!progress.settings.sound));
  soundLabel();
  $setBoard.onchange = () => { progress.settings.board = $setBoard.value; saveProgress(); applyBoardLook($board); checkOfflineReady(); };
  $setPieces.onchange = () => { progress.settings.pieces = $setPieces.value; saveProgress(); applyBoardLook($board); checkOfflineReady(); };
  $setSound.onclick = () => { progress.settings.sound = !progress.settings.sound; saveProgress(); soundLabel(); };
  const $setPause = page.querySelector('#setPause');
  const pauseLabel = () => {
    $setPause.setAttribute('aria-checked', String(pauseOn()));
  };
  pauseLabel();
  $setPause.onclick = () => { progress.settings.pauseAfter = !pauseOn(); saveProgress(); pauseLabel(); };
  // Shaking the board on a wrong move is off unless you turn it on.
  const $setShake = page.querySelector('#setShake');
  const shakeLabel = () => $setShake.setAttribute('aria-checked', String(!!progress.settings.shake));
  shakeLabel();
  $setShake.onclick = () => { progress.settings.shake = !progress.settings.shake; saveProgress(); shakeLabel(); };
  // Hide timer: the clock above the board goes away; times are still recorded for your stats.
  const $setTimer = page.querySelector('#setTimer');
  const timerLabel = () => {
    $setTimer.setAttribute('aria-checked', String(!!progress.settings.hideTimer));
    page.querySelector('#clock').hidden = !!progress.settings.hideTimer;
  };
  timerLabel();
  $setTimer.onclick = () => { progress.settings.hideTimer = !progress.settings.hideTimer; saveProgress(); timerLabel(); };

  // Legal move dots: on unless you turn them off.
  const $setDots = page.querySelector('#setDots');
  const dotsLabel = () => $setDots.setAttribute('aria-checked', String(dotsOn()));
  dotsLabel();
  $setDots.onclick = () => { progress.settings.dots = !dotsOn(); saveProgress(); dotsLabel(); cg.set({ movable: { showDests: dotsOn() } }); };

  const $live = page.querySelector('#liveSession');
  const renderLive = () => {
    const s = currentSession(false);
    if (!s || !s.attempts.length) {
      $live.innerHTML = '<div class="live-head">This session</div><div class="live-empty">Your session stats will show up here.</div>';
      return;
    }
    const sm = sessionSummary(s);
    $live.innerHTML = `<div class="live-head">This session <a href="#/stats/sessions">History →</a></div>
      <div class="live-grid">
        <div><b>${sm.n}</b><small>puzzles</small></div>
        <div><b>${Math.round(sm.acc * 100)}%</b><small>accuracy</small></div>
        <div><b>${fmtDur(Math.max(0, Date.now() - s.start))}</b><small>time</small></div>
        <div><b>+${s.xp}</b><small>XP</small></div>
      </div>`;
  };
  renderLive();

  const $combo = page.querySelector('#combo');
  let combo = 0;
  const placing = run.mode === 'placement' || run.mode === 'calibration'; // placement just shows accuracy
  // Placement shows your average puzzle accuracy (puzzleAccuracy) over the puzzles finished so far.
  // (Ratings still score each puzzle as solved first try or missed.)
  const accs = [];
  const accText = (more = []) => {
    const all = [...accs, ...more];
    return all.length ? `Accuracy ${Math.round((sum(all) / all.length) * 100)}%` : 'Accuracy –';
  };
  const renderCombo = () => {
    if (placing) return ($combo.innerHTML = `<span class="combo-streak">&nbsp;</span><span class="combo-safe">${accText()}</span>`);
    const score = results.filter(Boolean).length;
    const misses = results.filter((r) => r === false).length;
    const safe = run.passScore ? N - run.passScore - misses : null;
    $combo.innerHTML = `
      <span class="combo-streak ${combo >= 3 ? 'hot' : ''}">${combo >= 2 ? `${combo} in a row` : '&nbsp;'}</span>
      <span class="combo-safe ${safe == null ? '' : safe < 0 ? 'out' : safe === 0 ? 'edge' : ''}">${safe == null ? '' : safe < 0 ? 'Set can’t be cleared — finish for practice · ' : safe === 0 ? 'No more misses allowed! · ' : `${safe} miss${safe === 1 ? '' : 'es'} to spare · `}${score} ✓</span>`;
  };
  const renderPips = () => {
    renderCombo();
    // A finished puzzle's pip opens it for review (the current puzzle stays as it is).
    const canReview = (i) => i < idx || (i === idx && done);
    $pips.innerHTML = results
      .map((r, i) => `<span class="pip ${r === true ? 'ok' : r === false ? 'bad' : ''} ${i === idx ? 'cur' : ''} ${r === null && isSolved(run.puzzles[i].id) ? 'known' : ''} ${canReview(i) ? 'rv' : ''}" data-i="${i}" ${canReview(i) ? 'role="button" tabindex="0"' : ''}
        title="${canReview(i) ? 'Review this puzzle' : isSolved(run.puzzles[i].id) ? 'Solved before' : 'New puzzle'}">${i + 1}</span>`)
      .join('');
    $pips.querySelectorAll('.pip.rv').forEach((pip) => {
      const go = () => openReview(run.puzzles[Number(pip.dataset.i)], Number(pip.dataset.i) + 1);
      pip.onclick = go;
      pip.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  };
  const status = (cls, html) => {
    $status.className = `status ${cls}`;
    $status.innerHTML = html;
  };
  // "Next puzzle" (after a pause or the solution) goes right under the board so you don't have
  // to scroll to the side panel for it; every other button stays in the side panel.
  const $boardNext = page.querySelector('#boardNext');
  // The button that moves on: on the last puzzle it goes to the results.
  const nextLabel = () => (idx >= N - 1 ? 'See results →' : 'Next puzzle →');
  const controls = (buttons) => {
    const under = buttons.some(([label]) => label === nextLabel());
    const made = buttons.map(([label, fn, cls]) => {
      const b = el(`<button class="btn ${cls || ''}">${label}</button>`);
      b.onclick = fn;
      return b;
    });
    $controls.replaceChildren(...(under ? [] : made));
    $boardNext.replaceChildren(...(under ? made : []));
    $boardNext.hidden = !under;
  };

  cg = Chessground(page.querySelector('#board'), {
    animation: { enabled: true, duration: 220 },
    highlight: { lastMove: true, check: true },
    movable: { free: false, showDests: dotsOn() },
    // You can pick up your next piece (click or drag) while the opponent's reply is still coming,
    // and finish the move once it lands. These aren't premoves: a move made before the reply is
    // dropped (the piece goes back), so every move is judged against the position you see.
    premovable: { enabled: true, showDests: false, events: { set: () => cg.cancelPremove() } },
    draggable: { showGhost: true },
    trustAllEvents: new URLSearchParams(location.search).has('test'),
  });

  let chess, moves, ply, player, failed, done, tStart, tDecided, recorded;
  // Timing: one "run" per attempt at this set.
  const runId = saved?.runId ?? Date.now();
  const runStart = saved?.runStart ?? Date.now();
  const puzzleMs = saved ? saved.puzzleMs.slice() : [];
  let tTurn = 0; // when it last became your turn
  let moveLog = [];
  let idleMark = 0;
  let sawSolution = false;
  let newlySolved = saved?.newlySolved ?? 0;
  let newBests = saved?.newBests ?? 0;
  let solvedLine = false;
  // Saves your place in a set (after each puzzle, and as soon as the current one is missed, so
  // leaving and coming back can't undo a miss).
  const keepPlace = (missIdx = null, at = idx) => run.save?.({
    ids: run.puzzles.map((p) => p.id), idx: at, results, puzzleMs, runId, runStart,
    snap: snapAtStart, solvedAtStart, newlySolved, newBests, missIdx, at: Date.now(),
  });
  // Set time is solving time: the puzzles' own times, not time away or on a pause screen.
  const solvingMs = () => sum(puzzleMs) + (!recorded && tStart && ply > 0 ? (tEnd ?? performance.now()) - tStart : 0);
  let tEnd = null;
  const $clock = page.querySelector('#clock');
  const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  const tick = () => {
    if (!$clock.isConnected) return;
    const pz = tStart && ply > 0 ? (tEnd ?? performance.now()) - tStart : 0;
    $clock.innerHTML = `<span title="Solving time on this ${run.mode === 'set' ? 'set' : 'run'} (time away doesn't count)">${run.mode === 'set' ? 'Set' : 'Run'} <b>${mmss(solvingMs())}</b></span><span title="Time on this puzzle">Puzzle <b>${Math.floor(pz / 1000)}s</b></span>`; // whole seconds here; the exact time is what's saved
  };
  ticker = setInterval(tick, 200);
  tick();
  const moveSound = (m) => playSound(m.san.includes('+') || m.san.includes('#') ? 'check' : m.captured ? 'capture' : 'move');

  function sync(lastMove) {
    const turn = colorName(chess.turn());
    cg.set({
      fen: chess.fen(),
      turnColor: turn,
      check: chess.inCheck(),
      lastMove,
      // Your pieces stay movable on the opponent's turn too, so you can pick one up early.
      movable: { color: !done ? player : undefined, dests: !done && turn === player ? dests(chess) : new Map(), events: { after: onUserMove } },
    });
    if (done) cg.cancelPremove();
  }

  function playComputer() {
    const u = moves[ply];
    moveSound(chess.move(uciToMove(u)));
    ply++;
    sync([u.slice(0, 2), u.slice(2, 4)]);
    if (ply === 1) tStart = performance.now();
    tTurn = performance.now();
  }

  function startPuzzle() {
    const p = run.puzzles[idx];
    chess = new Chess(p.fen);
    moves = p.moves;
    ply = 0;
    failed = false;
    done = false;
    recorded = false;
    tStart = performance.now();
    idleMark = idleClock.ms + (idleClock.since != null ? performance.now() - idleClock.since : 0);
    runState = 'solving';
    tDecided = null;
    tEnd = null;
    moveLog = [];
    sawSolution = false;
    solvedLine = false;
    if (saved?.missIdx === idx && results[idx] === false) failed = true; // missed before you left: still a miss
    player = chess.turn() === 'w' ? 'black' : 'white';
    cg.cancelPremove();
    // You can pick up a piece before the opponent's first move too.
    cg.set({ orientation: player, fen: p.fen, turnColor: colorName(chess.turn()), lastMove: undefined, check: false, movable: { color: player, dests: new Map(), events: { after: onUserMove } } });
    renderPips();
    // Only the theme name, where the run mixes themes (custom, review). Placement gives no hints.
    $meta.innerHTML = ['practice', 'review', 'retry'].includes(run.mode) ? esc(themeName(sessionKey(p.key, p.track))) : '';
    status('', `<span class="dot ${player}"></span> <b>${player === 'white' ? 'White' : 'Black'} to play</b>${failed ? ' <small>· you missed this one before leaving, so it counts as a miss</small>' : ''}`);
    controls([]);
    later(playComputer, 550);
  }

  function onUserMove(orig, dest) {
    const piece = chess.get(orig);
    const isPromo = piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1');
    // A pawn on the last rank: ask which piece (picking for the player would give the answer away).
    if (isPromo) return choosePromotion(page.querySelector('.board-frame'), dest, player, player).then((promo) => (promo ? judgeMove(orig, dest, promo) : sync()));
    judgeMove(orig, dest, '');
  }
  function judgeMove(orig, dest, promo) {
    const expected = moves[ply];
    const uci = orig + dest + promo;
    let ok = uci === expected;
    if (!ok && ply === moves.length - 1) {
      // Any mate on the final move counts.
      const test = new Chess(chess.fen());
      try {
        test.move(uciToMove(uci));
        ok = test.isCheckmate();
      } catch {}
    }
    const now = performance.now();
    moveLog.push([uci, Math.round(now - tTurn), ok ? 1 : 0]);
    tTurn = now; // a retry's think time starts now
    if (!ok) {
      if (!failed) {
        failed = true;
        tDecided ??= performance.now();
        combo = 0;
        results[idx] = false;
        renderPips();
        keepPlace(idx);
      }
      playSound('move');
      status('bad', `✗ Not the move. Try again, or see the solution.`);
      controls([['Show solution', showSolution], ['Skip', finishPuzzle, 'ghost']]);
      later(() => sync(ply ? [moves[ply - 1].slice(0, 2), moves[ply - 1].slice(2, 4)] : undefined), 180);
      // Nudge the board itself: on phones .play-board is display: contents, which browsers move inconsistently.
      if (progress.settings.shake) {
        page.querySelector('.board-frame').classList.add('shake');
        later(() => page.querySelector('.board-frame').classList.remove('shake'), 400);
      }
      return;
    }
    moveSound(chess.move(uciToMove(uci)));
    ply++;
    if (ply >= moves.length) return solved([orig, dest]);
    sync([orig, dest]);
    status(failed ? 'bad' : 'good', failed ? '✓ Right — keep going.' : '✓ Good move — keep going!');
    later(() => {
      playComputer();
    }, 380);
  }

  // This puzzle's §7 scores so far (see scoreAttempt).
  function scoreNow(end) {
    const p = run.puzzles[idx];
    return scoreAttempt({
      moves: moveLog, n: Math.floor(p.moves.length / 2), rating: p.rating,
      total: end - tStart, first: moveLog[0]?.[1], idle: Math.max(0, idleSince(idleMark)),
    });
  }
  function solved(lastMove) {
    done = true;
    solvedLine = true;
    tDecided ??= performance.now();
    tEnd = performance.now();
    runState = 'review';
    sync(lastMove);
    if (placing) {
      results[idx] = !failed;
      combo = failed ? combo : combo + 1;
      if (!failed) addSessionXp(xpPreview(run.puzzles[idx]));
      const sc = scoreNow(tEnd);
      const pct = (x) => `${Math.round(x * 100)}%`;
      status('', `<b>Accuracy ${pct(sc.acc)} · Speed ${pct(sc.speed)}${sc.bonus >= 0.005 ? ` · <span title="Rewards calculating the solution before making your first move, when that preparation leads to accurate and efficient play.">Thinking Bonus +${Math.round(sc.bonus * 100)}%</span>` : ''}</b>
        <small>${accText([sc.acc]).replace('Accuracy', 'Placement accuracy')} · ${results.filter((r) => r != null).length} of ${N} done</small>`);
    } else if (!failed) {
      results[idx] = true;
      combo++;
      const p = run.puzzles[idx];
      const xp = run.practice ? 0 : xpPreview(p);
      if (xp) addSessionXp(xp);
      const ms = Math.round(tEnd - tStart);
      const prevRec = puzzleRec(p.id);
      const note = !prevRec?.ok ? ' <span class="pz-tag new">+1 puzzle solved</span>'
        : ms < prevRec.best ? ` <span class="pz-tag best">New best! ${fmtSec(ms)}</span>`
        : ` <small>(best ${fmtSec(prevRec.best)})</small>`;
      status('good', run.practice ? `✓ Solved in ${fmtSec(ms)}!` : `✓ Solved in ${fmtSec(ms)}! <span class="xp">+${xp} XP</span>${note}`);
    } else {
      status('bad', 'Line finished <small>· not on the first try, so it counts as a miss</small>');
    }
    renderPips();
    showVote();
    if (failed) return pauseHere(); // a miss always waits, so you can see what went wrong
    if (progress.settings.pauseAfter == null) return askPause();
    if (pauseOn()) return pauseHere();
    recordResult();
    later(finishPuzzle, 750);
  }
  // Your first correct solve asks whether to pause after each one (Yes is the default, and has
  // focus); the answer becomes the "Pause after each puzzle" setting.
  function askPause() {
    recordResult();
    $status.insertAdjacentHTML('beforeend', `<div class="pause-ask"><b>Pause after each puzzle?</b> You get time to review it before the next one. <small>You can change this in Settings.</small></div>`);
    const answer = (on) => {
      progress.settings.pauseAfter = on;
      saveProgress();
      pauseLabel();
      $status.querySelector('.pause-ask')?.remove();
      if (on) pauseHere();
      else finishPuzzle();
    };
    controls([['Yes', () => answer(true), 'primary'], ['No', () => answer(false), 'ghost']]);
    $controls.querySelector('.btn.primary')?.focus({ preventScroll: true });
  }
  // Pause after a puzzle (setting): it's saved now; the next one waits for you.
  function pauseHere() {
    recordResult();
    controls([[nextLabel(), finishPuzzle, 'primary'], ['Review', () => openReview(run.puzzles[idx], idx + 1)]]);
  }

  function showSolution() {
    if (!failed) {
      failed = true;
      tDecided ??= performance.now();
      combo = 0;
      results[idx] = false;
      renderPips();
      keepPlace(idx);
    }
    done = true;
    sawSolution = true;
    tEnd ??= performance.now();
    runState = 'review';
    controls([]);
    showVote();
    recordResult();
    status('bad', 'Solution:');
    const step = () => {
      if (ply >= moves.length) {
        controls([[nextLabel(), finishPuzzle, 'primary'], ['Review', () => openReview(run.puzzles[idx], idx + 1)]]);
        return;
      }
      playComputer();
      later(step, 700);
    };
    sync();
    later(step, 300);
  }

  function finishPuzzle() {
    timers.forEach(clearTimeout);
    timers = [];
    closeReview();
    recordResult();
    runState = null;
    idx++;
    if (idx < N && dailyLimitReached()) return showDailyLimit();
    if (idx < N) {
      // An adaptive run (the placement test) picks each next puzzle from the answers so far.
      if (run.counts) page.querySelector('#catCounts').innerHTML = run.counts();
      if (run.pick) run.puzzles[idx] = run.pick(idx, results.slice(0, idx), run.puzzles.slice(0, idx));
      keepPlace();
      return startPuzzle();
    }
    const out = outcome();
    // Set runs clear their own set. Any other run (Review, Custom, Top Puzzles, placement...) also
    // clears the ladder sets its first-try solves complete, before the result screen draws.
    if (run.mode === 'set' || run.practice) return run.finish(out);
    settleClears(run.puzzles.slice(0, idx)).catch(() => []).then(() => run.finish(out));
  }
  const outcome = () => ({
    results, puzzleMs, runId, runStart, runMs: sum(puzzleMs),
    snapAtStart, newlySolved, newBests, solvedAtStart,
  });
  // Saves the current puzzle's result once, as soon as it's over. In a set, leaving now carries on
  // from the next puzzle; after the last one the set is finished.
  function recordResult() {
    if (results[idx] === null) {
      results[idx] = false;
      combo = 0;
    }
    if (!recorded) {
      recorded = true;
      const p = run.puzzles[idx];
      const end = tEnd ?? performance.now();
      const total = Math.round(end - tStart);
      puzzleMs.push(total);
      const sk = sessionKey(p.key, p.track);
      if (run.practice) { // Retry / Try again: only the time counts (toward your training plan)
        logTrainingTime(total);
        return;
      }
      const seen = progress.puzzles[p.id]?.n ?? 0;
      const change = recordPuzzle(p, sk, results[idx], total);
      const sc = scoreNow(end);
      const r3 = (x) => Math.round(x * 1000) / 1000;
      if (placing) {
        accs.push(sc.acc);
        renderCombo();
      }
      if (change.firstSolve) newlySolved++;
      if (change.newBest) newBests++;
      recordAttempt(sk, p.rating, results[idx], (tDecided ?? end) - tStart, p.id, {
        run: runId, moves: moveLog, first: moveLog[0]?.[1] ?? null, total,
        solved: solvedLine ? 1 : 0, sol: sawSolution ? 1 : 0, at: Date.now(),
        seen, wrong: moveLog.filter((m) => !m[2]).length, idle: Math.max(0, idleSince(idleMark)),
        n: Math.floor(p.moves.length / 2), acc: r3(sc.acc), spd: r3(sc.speed), tb: r3(sc.bonus),
        ...(run.mode === 'placement' ? { pl: 1 } : {}),
        ...(run.mode === 'calibration' ? { cal: 1 } : {}),
      });
      logTrainingTime(total);
      renderStats();
      renderLive();
      if (idx < N - 1) keepPlace(null, idx + 1);
      else run.settle?.(outcome());
    }
  }


  startPuzzle();
}

// ---- Time on your Dojo training plan (only inside chessdojo.club) --------------------------
// Solving and review time goes to the "Dojo Tactics Forger" task on your training plan, in whole
// minutes: about once a minute while you play, and what's left (half a minute or more) when you
// leave the page. The page makes the API calls ('logTime'); one timeline entry grows per visit.
// Time not sent yet is kept on this device, so time played offline goes out once the connection
// is back, or on the next visit if the page was closed first.
const planEntry = { session: null, at: 0 };
const trainingTime = { ms: 0, puzzles: 0, sending: false, owner: null };
try { Object.assign(trainingTime, JSON.parse(localStorage.getItem(PENDING_TIME_KEY)) || {}); } catch {}
function keepTrainingTime() {
  try {
    if (trainingTime.ms > 0 || trainingTime.puzzles > 0) {
      const { ms, puzzles, owner } = trainingTime;
      localStorage.setItem(PENDING_TIME_KEY, JSON.stringify({ ms, puzzles, owner }));
    } else localStorage.removeItem(PENDING_TIME_KEY);
  } catch {}
}
// Review time counts too: a finished puzzle before you press Next, the review window, and the Review
// tab. Not while the tab is hidden, or after 2 minutes without a click, key, scroll or mouse move.
// It goes to the training plan only; puzzle times and stats stay solving time.
const REVIEW_IDLE_MS = 2 * 60e3;
let lastInput = performance.now();
for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'touchmove']) {
  window.addEventListener(ev, () => { lastInput = performance.now(); }, { capture: true, passive: true });
}
const reviewing = () => runState !== 'solving' && (runState === 'review' || !!review || location.hash === '#/review');
let reviewTick = performance.now();
let reviewSent = 0; // last try, so being offline doesn't retry every second
if (HOSTED) setInterval(() => {
  const now = performance.now();
  const ms = Math.min(now - reviewTick, 2000);
  reviewTick = now;
  if (!reviewing() || document.visibilityState === 'hidden' || now - lastInput > REVIEW_IDLE_MS) return;
  trainingTime.ms += ms;
  trainingTime.owner ??= cloud.username ?? progress.owner ?? null;
  keepTrainingTime();
  if (trainingTime.ms >= 60e3 && now - reviewSent > 30e3) { reviewSent = now; sendTrainingTime(); }
}, 1000);
function logTrainingTime(ms) {
  if (!HOSTED) return;
  trainingTime.ms += Math.max(0, ms);
  trainingTime.puzzles++;
  trainingTime.owner ??= cloud.username ?? progress.owner ?? null;
  keepTrainingTime();
  if (trainingTime.ms >= 60e3) sendTrainingTime();
}
async function sendTrainingTime(final = false) {
  if (!HOSTED || !cloud.username || trainingTime.sending) return;
  if (trainingTime.owner && trainingTime.owner !== cloud.username) {
    // Played while signed in as someone else: not this account's time.
    Object.assign(trainingTime, { ms: 0, puzzles: 0, owner: null });
    keepTrainingTime();
    return;
  }
  const minutes = final ? Math.round(trainingTime.ms / 60e3) : Math.floor(trainingTime.ms / 60e3);
  if (minutes < 1) return;
  const puzzles = trainingTime.puzzles;
  trainingTime.ms = Math.max(0, trainingTime.ms - minutes * 60e3);
  trainingTime.puzzles = 0;
  trainingTime.sending = true;
  try {
    // Review with no recent puzzle has no session: it stays on the entry last used, or gets one of its own.
    const session = currentSession(false)?.id ?? (Date.now() - planEntry.at < SESSION_GAP ? planEntry.session : Date.now());
    const res = await askHost('logTime', { minutes, puzzles, session });
    if (!res?.ok) throw new Error('logTime failed');
    Object.assign(planEntry, { session, at: Date.now() });
  } catch {
    // Keep it for the next try (e.g. offline).
    trainingTime.ms += minutes * 60e3;
    trainingTime.puzzles += puzzles;
  } finally {
    trainingTime.sending = false;
    if (!trainingTime.ms && !trainingTime.puzzles) trainingTime.owner = null;
    keepTrainingTime();
  }
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && sendTrainingTime(true));
// Past play: sessions from before live logging reached the site (TRAINING_LIVE_FROM) are added
// once per account, one entry per session on the day it was played. progress.trainingBackfill
// is the start of the last session added, so an interrupted run picks up where it stopped.
const TRAINING_LIVE_FROM = Date.parse('2026-11-25T04:20:08Z');
// Off: each added session made a newsfeed post, all at once. Accounts that opened the Forger
// while it was on already have their past sessions.
const BACKFILL_ON = false;
async function backfillTrainingTime() {
  if (!BACKFILL_ON || !HOSTED || !cloud.username || progress.trainingBackfill === -1) return;
  const done = progress.trainingBackfill ?? 0;
  const past = [];
  for (const s of progress.sessions ?? []) {
    if (s.start <= done) continue;
    const before = s.attempts.filter((a) => (a[5]?.at ?? s.start) < TRAINING_LIVE_FROM);
    if (!before.length) continue;
    const minutes = Math.round(sum(before.map((a) => a[5]?.total ?? a[3] ?? 0)) / 60e3);
    if (minutes >= 1) past.push({ start: s.start, minutes, puzzles: before.length });
  }
  for (let i = 0; i < past.length; i += 10) {
    const batch = past.slice(i, i + 10);
    const res = await askHost('backfill', { sessions: batch }, 120000).catch(() => null);
    if (!res?.ok) return; // try again next time
    progress.trainingBackfill = batch.at(-1).start;
    saveProgress();
  }
  progress.trainingBackfill = -1; // all done
  saveProgress();
}


// ---- Saving to your Dojo account (only inside chessdojo.club) --------------------------------
// The page around the frame (TacticsForgerFrame on the site) makes the signed-in API calls; the app
// asks it over postMessage. Progress is loaded once at start, merged with this browser's copy, and
// saved a few seconds after each change. If another device saved in between (409), the app loads
// that copy, merges and saves again.
let hostSeq = 0;
function askHost(type, body, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const id = ++hostSeq;
    const done = (e) => {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      if (e.data?.source !== 'tactics-forger-host' || e.data.id !== id) return;
      window.removeEventListener('message', done);
      clearTimeout(timer);
      resolve(e.data);
    };
    const timer = setTimeout(() => {
      window.removeEventListener('message', done);
      reject(new Error(`host ${type} timed out`));
    }, timeoutMs);
    window.addEventListener('message', done);
    window.parent.postMessage({ source: 'tactics-forger', id, type, body }, location.origin);
  });
}

// Combines two copies of progress (this browser's and the saved one) without losing anything:
// best stars per set, every puzzle record (most plays, any first-try solve, fastest time), every
// session (by id), the higher XP, and settings from whichever copy was saved last.
function mergeProgress(a, b) {
  for (const p of [a, b]) { moveLadders(p); resizeLadders(p); }
  const newer = (a.savedAt ?? 0) >= (b.savedAt ?? 0) ? a : b;
  const older = newer === a ? b : a;
  const out = { ...older, ...newer };
  out.xp = Math.max(a.xp ?? 0, b.xp ?? 0);
  // When ratings switched to calibration: the earliest either copy saw.
  const v2 = [a.ratingV2, b.ratingV2].filter((x) => x != null);
  if (v2.length) out.ratingV2 = Math.min(...v2);
  // The latest weekly rating update either copy has seen.
  const seenUpd = Math.max(a.seenUpdate ?? 0, b.seenUpdate ?? 0);
  if (seenUpd) out.seenUpdate = seenUpd;
  // Past sessions already added to the training plan: the furthest either copy got.
  const reach = (v) => (v === -1 ? Infinity : v ?? 0); // -1 = all done
  const bf = Math.max(reach(a.trainingBackfill), reach(b.trainingBackfill));
  if (bf) out.trainingBackfill = bf === Infinity ? -1 : bf;
  // Openings specialty: slot by slot, so a copy that has only some slots picked (e.g. a new browser
  // where you picked White before your account loaded) can't wipe the others. Each slot keeps the
  // latest pick (specialtyAt); a slot with no pick time falls back to the newer copy.
  // An empty slot hides the Openings rating.
  if (a.specialty || b.specialty) {
    out.specialty = { ...older.specialty, ...newer.specialty };
    const at = {};
    for (const k of Object.keys(out.specialty)) {
      const ta = a.specialtyAt?.[k], tb = b.specialtyAt?.[k];
      const src = ta == null && tb == null ? null : (ta ?? -1) >= (tb ?? -1) ? a : b;
      if (!src || src.specialty?.[k] == null) continue;
      out.specialty[k] = src.specialty[k];
      at[k] = src.specialtyAt[k];
    }
    if (Object.keys(at).length) out.specialtyAt = at;
    else delete out.specialtyAt;
  }
  // Latest set clears for the news feed: both copies', newest 5.
  const rc = new Map([...(a.recentClears ?? []), ...(b.recentClears ?? [])].map((c) => [`${c.track}|${c.name}|${c.set}`, c]));
  if (rc.size) out.recentClears = [...rc.values()].sort((x, y) => x.at - y.at).slice(-5);
  // The first cohort kept stays; the latest placement test counts.
  out.seed = older.seed ?? newer.seed;
  if (a.placedFrom || b.placedFrom) out.placedFrom = { ...a.placedFrom, ...b.placedFrom };
  out.placement = [a.placement, b.placement].filter(Boolean).sort((x, y) => (y.at ?? 0) - (x.at ?? 0))[0];
  // Placement history: every test from either copy, once each, oldest first, minus deleted ones.
  const gone = new Set([...(a.placementsDeleted ?? []), ...(b.placementsDeleted ?? [])]);
  const tests = new Map([...(a.placements ?? []), ...(b.placements ?? [])].map((t) => [t.at, t]));
  if (out.placement && !tests.has(out.placement.at)) tests.set(out.placement.at, out.placement);
  out.placements = [...tests.values()].filter((t) => !gone.has(t.at)).sort((x, y) => x.at - y.at);
  if (gone.size) out.placementsDeleted = [...gone];
  if (out.placement && gone.has(out.placement.at)) {
    const latest = out.placements.at(-1);
    if (latest) {
      const { puzzles, ...rest } = latest;
      out.placement = rest;
    } else delete out.placement;
  }
  if (!out.placements.length) delete out.placements;
  if (!out.seed) delete out.seed;
  if (!out.placement) delete out.placement;
  for (const st of ['themes', 'openings', 'endgames']) {
    const merged = {};
    for (const src of [older[st] ?? {}, newer[st] ?? {}]) {
      for (const [key, tp] of Object.entries(src)) {
        const m = (merged[key] ??= { ...tp, stars: {}, failed: { ...(tp.failed ?? {}) } });
        for (const [f, n] of Object.entries(tp.stars ?? {})) m.stars[f] = Math.max(m.stars[f] ?? 0, n);
        m.start = Math.min(m.start ?? 0, tp.start ?? 0);
        m.frontier = Math.min(m.frontier ?? 0, tp.frontier ?? 0);
        if (tp.at != null) { // newer copy's place wins
          m.at = tp.at;
          if (tp.own) m.own = true;
          else delete m.own;
        }
        if (tp.floor != null) m.floor = Math.max(m.floor ?? 0, tp.floor);
        for (const [f, t] of Object.entries(tp.failed ?? {})) (m.failed ??= {})[f] = Math.max(m.failed?.[f] ?? 0, t);
      }
    }
    out[st] = merged;
  }
  const puzzles = { ...(older.puzzles ?? {}) };
  for (const [id, r] of Object.entries(newer.puzzles ?? {})) {
    const o = puzzles[id];
    if (!o) { puzzles[id] = r; continue; }
    const best = [o.best, r.best].filter((x) => x != null);
    const later = (r.last ?? 0) >= (o.last ?? 0) ? r : o;
    puzzles[id] = { ...o, ...r, n: Math.max(o.n ?? 0, r.n ?? 0), ok: Math.max(o.ok ?? 0, r.ok ?? 0),
      best: best.length ? Math.min(...best) : null, last: later.last, rev: later.rev };
    for (const f of ['due', 'step']) {
      if (later[f] == null) delete puzzles[id][f];
      else puzzles[id][f] = later[f];
    }
  }
  out.puzzles = puzzles;
  const sessions = new Map();
  for (const s of [...(older.sessions ?? []), ...(newer.sessions ?? [])]) {
    const o = sessions.get(s.id);
    if (!o || (s.attempts?.length ?? 0) + (s.sets?.length ?? 0) >= (o.attempts?.length ?? 0) + (o.sets?.length ?? 0)) sessions.set(s.id, s);
  }
  out.sessions = [...sessions.values()].sort((x, y) => x.start - y.start);
  return out;
}

// Moves saved progress for ladders that changed tabs (MOVED) to their new key: stars and place, puzzle
// records, session history and half-played sets. Runs on every load, since a copy saved by an older
// version (another device) can still have the old key; when both are there, the best of each is kept.
function moveLadders(p) {
  for (const [from, to] of Object.entries(MOVED)) {
    const [tr, key] = splitKey(to);
    const old = p.themes?.[from];
    if (old) {
      const all = (p[TRACKS[tr].store] ??= {});
      const cur = all[key];
      if (!cur) all[key] = old;
      else {
        cur.stars ??= {};
        for (const [f, n] of Object.entries(old.stars ?? {})) cur.stars[f] = Math.max(cur.stars[f] ?? 0, n);
        for (const [f, t] of Object.entries(old.failed ?? {})) (cur.failed ??= {})[f] = Math.max(cur.failed?.[f] ?? 0, t);
        cur.at ??= old.at;
      }
      delete p.themes[from];
    }
    for (const r of Object.values(p.puzzles ?? {})) if (r.k === from) r.k = to;
    for (const s of p.sessions ?? []) {
      for (const a of s.attempts ?? []) if (a[0] === from) a[0] = to;
      for (const x of s.sets ?? []) if (x[0] === from) x[0] = to;
    }
    for (const id of Object.keys(p.openSets ?? {})) {
      if (!id.startsWith(`${from}#`)) continue;
      p.openSets[`${to}${id.slice(from.length)}`] ??= p.openSets[id];
      delete p.openSets[id];
    }
  }
}

// Ladders rebuilt with a different number of sets: theme key -> [sets before, sets now]. Set numbers in
// saved progress are scaled to the new size, so the same share of the ladder stays cleared.
// Opening ladders give their old stages in index.json (`was`) and are scaled stage by stage, so a
// cleared set stays at its own rating.
// progress.resized marks a copy as done; both copies are done before a merge, so numbers never mix.
const RESIZED = { underPromotion: [45, 33] };
// Old set number -> new one, from each stage's sets then and now. A stage that's gone maps to the next one up.
function stageMap(was, bands) {
  const size = new Map(bands.map(([min, n]) => [min, n]));
  const map = [];
  let at = 0;
  for (const [min, n] of was) {
    const now = size.get(min) ?? 0;
    for (let i = 0; i < n; i++) map.push(now ? { f: at + Math.min(now - 1, now >= n ? i : Math.floor((i * now) / n)) } : { f: at, gone: true });
    at += now;
  }
  return (f) => map[f] ?? { f: at };
}
function resizeLadders(p) {
  for (const [key, [was, now]] of Object.entries(RESIZED)) {
    resizeLadder(p, 'tactics', key, now, (f) => ({ f: Math.min(now - 1, Math.floor((f * now) / was)) }));
  }
  for (const t of catalogs.openings?.themes ?? []) {
    if (t.was) resizeLadder(p, 'openings', t.key, t.sets, stageMap(t.was, t.bandSets));
  }
}
function resizeLadder(p, tr, key, now, map) {
  if (p.resized?.[key] === now) return;
  (p.resized ??= {})[key] = now;
  const sk = sessionKey(key, tr);
  const to = (f) => Math.min(now - 1, map(Number(f)).f);
  const tp = p[TRACKS[tr].store]?.[key];
  if (tp) {
    const best = (old) => {
      const out = {};
      for (const [f, v] of Object.entries(old ?? {})) if (!map(Number(f)).gone) out[to(f)] = Math.max(out[to(f)] ?? 0, v);
      return out;
    };
    tp.stars = best(tp.stars);
    tp.failed = best(tp.failed);
    for (const f of Object.keys(tp.failed)) if (tp.stars[f] > 0) delete tp.failed[f];
    if (tp.at != null) tp.at = to(tp.at);
    if (tp.floor != null) tp.floor = to(tp.floor);
    tp.start = 0;
    tp.frontier = lowestUncleared(tp, now);
  }
  for (const s of p.sessions ?? []) for (const x of s.sets ?? []) if (x[0] === sk) x[1] = to(x[1]);
  for (const id of Object.keys(p.openSets ?? {})) if (id.startsWith(`${sk}#`)) delete p.openSets[id];
}

// Swaps in a new progress object and refreshes everything computed from it.
function setProgress(next) {
  progress = next;
  progress.puzzles ??= {};
  progress.sessions ??= [];
  moveLadders(progress);
  resizeLadders(progress);
  progress.settings ??= { board: 'standard', pieces: 'standard', sound: true };
  progress.ratingV2 ??= Date.now(); // a copy from before calibration: all of it is rating history
  for (const tr of Object.keys(TRACKS)) {
    for (const [key, tp] of Object.entries(progress[TRACKS[tr].store] || {})) {
      const meta = catalog(tr)?.themes.find((t) => t.key === key);
      if (meta) tp.frontier = lowestUncleared(tp, meta.sets);
    }
  }
  puzzlesVersion++;
  engineCache = { n: -1 };
  statsMemo = { n: -1 };
  try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch {}
}

// The frame can start before the site page is listening, so say hello until it answers.
async function waitForHost(timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const hi = await Promise.race([askHost('hello'), new Promise((_, no) => setTimeout(no, 700))]);
      cloud.free = !!hi?.free; // free plan: daily time limit (see FREE_DAILY_MS)
      cloud.admin = !!hi?.admin; // admins can remove puzzles on the Top Puzzles page
      cloud.pictures = typeof hi?.picturesBucket === 'string' ? hi.picturesBucket : null; // newsfeed avatars
      loadVotes(); // the removed-puzzle list, before any set is played
      if (hi?.cohort && hi.cohort !== cloud.cohort) {
        cloud.cohort = hi.cohort; // for the rating start and the starting place
        if (!progress.start?.[track] && !location.hash.includes('/play/')) route();
      }
      return true;
    } catch {}
  }
  return false;
}

// Loads the saved progress at start. This browser's copy is merged in unless it belongs to a
// different Dojo account (then the account's copy replaces it).
async function cloudLoad() {
  if (!HOSTED || !(await waitForHost())) return false;
  const res = await askHost('load').catch(() => null);
  if (!res?.ok) return false;
  cloud.username = res.username ?? null;
  cloud.cohort = res.cohort ?? cloud.cohort ?? null;
  if ('free' in res) cloud.free = !!res.free;
  cloud.version = res.data.version;
  const remote = res.data.progress;
  const mine = !progress.owner || progress.owner === cloud.username;
  // A browser profile that has never synced with an account (e.g. the first visit on a new site
  // or device) counts as older than the account copy, so its choices (repertoire, settings) can
  // only fill gaps; its puzzles, sessions and stars still merge in.
  const local = progress.owner ? progress : { ...progress, savedAt: 0 };
  const next = !remote ? (mine ? progress : loadDefaults()) : mine ? mergeProgress(local, remote) : remote;
  next.owner = cloud.username;
  setProgress(next);
  keepSeedCohort();
  cloud.ready = true;
  feed.posted = feedKey(cloudSummary()); // what you'd cleared before this visit
  loadFeed();
  loadCalPeople(true); // everyone's numbers (dashboard card, Leaderboard → Dojo), now that you're signed in
  if (!remote || JSON.stringify(next) !== JSON.stringify(remote)) cloudSaveSoon(0);
  else markUnsynced(false);
  return true;
}
const loadDefaults = () => ({ xp: 0, themes: {}, streak: 0, lastDay: null, solved: 0 });

// Offline or a failed save: the progress stays on this device, marked as not yet saved to the
// account, and goes out when the connection is back (or on the next try, 30 s doubling to 5 min).
function cloudRetryLater() {
  cloud.retryMs = Math.min((cloud.retryMs || 15000) * 2, 300000);
  if (navigator.onLine) cloudSaveSoon(cloud.retryMs);
}
function markUnsynced(on) {
  if (offline.unsynced === on) return;
  offline.unsynced = on;
  try { on ? localStorage.setItem(UNSYNCED_KEY, '1') : localStorage.removeItem(UNSYNCED_KEY); } catch {}
  renderOfflineChip();
}
function cloudSaveSoon(delay = 4000) {
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(() => void cloudSave(), delay);
}

// The leaderboard numbers that go with each save.
function cloudSummary() {
  const p = myProfile();
  const track = (tr) => ({ solved: solvedCount(tr), rating: trackRating(tr).calibrated ? trackRating(tr).rating : null, rank: userRank(tr)[2], accuracy: recentAccuracy(tr) });
  return {
    ratingChange: p.ratingChange ?? undefined,
    solved: p.solved, setsCleared: p.setsCleared, stars: p.stars, attempts: p.attempts,
    accuracy: p.accuracy, avgMs: p.avgMs, xp: Math.max(0, p.xp),
    tracks: { tactics: track('tactics'), openings: track('openings'), endgames: track('endgames') },
    recentClears: (progress.recentClears ?? []).slice(-5).map((c) => ({ ...c, name: String(c.name).slice(0, 80) })),
  };
}

async function cloudSave(retry = true) {
  if (!cloud.ready) return;
  if (cloud.saving) { cloud.again = true; return; }
  cloud.saving = true;
  try {
    const savedAt = progress.savedAt;
    const summary = cloudSummary();
    const res = await askHost('save', { progress, baseVersion: cloud.version, summary });
    if (res.ok) {
      feedAfterSave(summary);
      cloud.version = res.data.version;
      cloud.retryMs = 0;
      if (progress.savedAt === savedAt) markUnsynced(false);
    } else if (res.status === 409 && retry) {
      const latest = await askHost('load');
      if (latest?.ok && latest.data.progress) {
        setProgress({ ...mergeProgress(progress, latest.data.progress), owner: cloud.username });
        cloud.version = latest.data.version;
        renderStats();
      }
      cloud.saving = false;
      return cloudSave(false);
    } else {
      console.warn('Tactics Forger: save failed', res.status);
      cloudRetryLater();
    }
  } catch (err) {
    console.warn('Tactics Forger: save failed', err);
    cloudRetryLater();
  } finally {
    cloud.saving = false;
  }
  if (cloud.again) { cloud.again = false; cloudSaveSoon(1000); }
}

// ---- Offline ---------------------------------------------------------------------
// sw.js keeps the app and every puzzle file you've opened, so it loads and plays with no
// connection. "Download for offline" fetches the rest of Tactics, Endgames and your specialty
// openings ahead of time. Progress is always saved on this device first; on chessdojo.club it's
// sent to your account when the connection is back.
// Everything offline play needs, with how many puzzles each file holds (0 for the rest): every
// Middlegames, Endgames and Openings puzzle (all openings, not just your picks), sounds and your board.
const offlinePuzzles = {};
function offlineUrls() {
  const urls = ['data/index.json', 'data/openings/index.json', 'data/endgames/index.json'];
  const add = (u, n) => { urls.push(u); offlinePuzzles[new URL(u, location.href).href] = n; };
  for (const t of catalog('tactics')?.themes ?? indexes.tactics?.themes ?? []) add(`data/${t.key}.json`, t.puzzles);
  for (const t of catalog('endgames')?.themes ?? indexes.endgames?.themes ?? []) add(`data/endgames/${t.key}.json`, t.puzzles);
  for (const t of catalogs.openings?.themes ?? []) add(`data/openings/${t.key}.json`, t.puzzles);
  for (const k of Object.values(progress.specialty ?? {})) if (k && !catalogs.openings) urls.push(`data/openings/${k}.json`);
  urls.push(...['move', 'capture', 'check'].map((n) => `${ASSETS}/sounds/${n}.mp3`));
  // The board and pieces you play with (other looks are kept once you've used them online).
  const [, bg] = BOARDS[progress.settings.board] ?? BOARDS.standard;
  const [, dir, ext] = PIECES[progress.settings.pieces] ?? PIECES.standard;
  urls.push(`${ASSETS}/backgrounds/${bg}`);
  for (const c of 'wb') for (const p of 'PNBRQK') urls.push(`${ASSETS}/pieces/${dir}/${c}${p}${ext}`);
  return urls.map((u) => new URL(u, location.href).href);
}
async function checkOfflineReady() {
  if (!offline.sw || !('caches' in window)) return;
  const hits = await Promise.all(offlineUrls().map((u) => caches.match(u)));
  offline.ready = hits.every(Boolean);
  renderOfflineChip();
}
async function downloadForOffline() {
  if (offline.dl || !offline.sw) return;
  const urls = [];
  for (const u of offlineUrls()) if (!(await caches.match(u))) urls.push(u);
  // Files only get cached by the service worker once it controls this page (right after install).
  if (!navigator.serviceWorker.controller) {
    await new Promise((res) => {
      navigator.serviceWorker.addEventListener('controllerchange', res, { once: true });
      setTimeout(res, 3000);
    });
  }
  const size = (u) => offlinePuzzles[u] || 0;
  const have = sum(offlineUrls().map(size)) - sum(urls.map(size)); // puzzles already on this device
  offline.dl = { done: have, total: have + sum(urls.map(size)) };
  offline.failed = false;
  renderOfflineChip();
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const u = urls[next++];
      try {
        const r = await fetch(u);
        if (!r.ok) throw new Error(r.status);
        await r.arrayBuffer(); // the service worker stores it on the way through
      } catch { offline.failed = true; }
      offline.dl.done += size(u);
      renderOfflineChip();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  offline.dl = null;
  await checkOfflineReady();
  if (offline.ready) toast('Ready to play offline ✓');
  else if (offline.failed) toast('Some puzzles didn\'t download. Try again when the connection is better.');
}
function offlineChip() {
  const st = !offline.online ? ['off', ICON.offline, 'Offline']
    : offline.dl ? ['dl', ICON.download, `${Math.round((offline.dl.done / Math.max(1, offline.dl.total)) * 100)}%`]
    : offline.ready ? ['ready', ICON.check, 'Offline']
    : offline.sw ? ['get', ICON.download, 'Download'] : null;
  if (!st) return '<button type="button" class="stat offline-chip" data-offline hidden></button>'; // filled in once the worker is ready
  return `<button type="button" class="stat offline-chip oc-${st[0]}" data-offline title="Offline play">${st[1]}<b>${st[2]}</b></button>`;
}
function renderOfflineChip() {
  const html = offlineChip();
  document.querySelectorAll('[data-offline]').forEach((b) => (b.outerHTML = html));
  if (offline.open) renderOfflineCard();
}
const offlineTotal = () => { offlineUrls(); return sum(Object.values(offlinePuzzles)); };
function renderOfflineCard() {
  let card = document.getElementById('offlineCard');
  if (!offline.open) return card?.remove();
  if (!card) {
    card = el('<div id="offlineCard" class="offline-card" role="dialog" aria-label="Offline play"></div>');
    document.body.append(card);
  }
  const acct = !HOSTED ? 'Your progress is saved on this device.'
    : !offline.online ? 'Your progress is saved on this device and goes to your Dojo account when you\'re back online.'
    : cloud.ready && !offline.unsynced ? 'Your progress is saved to your Dojo account.'
    : cloud.ready ? 'Saving your latest progress to your Dojo account…'
    : 'Your progress is saved on this device.';
  const body = !offline.sw
    ? '<p>This browser can\'t keep the puzzles for offline use.</p>'
    : offline.dl
      ? `<p>Downloading puzzles… ${offline.dl.done.toLocaleString()} / ${offline.dl.total.toLocaleString()}</p><div class="rr-bar small"><div style="width:${(offline.dl.done / Math.max(1, offline.dl.total)) * 100}%"></div></div>`
      : offline.ready
        ? `<p><b>✓ Ready to play offline.</b> All ${offlineTotal().toLocaleString()} puzzles (Openings, Middlegames and Endgames) are on this device.</p>`
        : `<p>Puzzles you've already opened work offline. Download all ${offlineTotal().toLocaleString()} puzzles (Openings, Middlegames and Endgames, about 14 MB) to play anywhere.</p>
           <button type="button" class="btn primary" id="offlineGo" ${offline.online ? '' : 'disabled'}>⬇ Download for offline</button>`;
  card.innerHTML = `<div class="oc-head"><b>${offline.online ? 'Offline play' : '⚡ You\'re offline'}</b><button type="button" class="oc-close" aria-label="Close">✕</button></div>
    ${body}<p class="oc-acct">${acct}</p>`;
  card.querySelector('.oc-close').onclick = () => { offline.open = false; renderOfflineCard(); };
  const go = card.querySelector('#offlineGo');
  if (go) go.onclick = () => downloadForOffline();
}
function setupOffline() {
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-offline]')) {
      offline.open = !offline.open;
      renderOfflineCard();
    } else if (offline.open && !e.target.closest('#offlineCard')) {
      offline.open = false;
      renderOfflineCard();
    }
  });
  const net = () => { offline.online = navigator.onLine; renderOfflineChip(); };
  window.addEventListener('online', net);
  window.addEventListener('offline', net);
  if (progress.settings.sound) ['move', 'capture', 'check'].forEach(loadSound);
  if (!('serviceWorker' in navigator) || !('caches' in window)) return renderOfflineChip();
  navigator.serviceWorker.register('sw.js').then(async (reg) => {
    // Older app versions on the site live in other folders, each with its own worker: drop them.
    for (const r of await navigator.serviceWorker.getRegistrations()) {
      if (r !== reg && r.scope.includes('/tactics-forger/') && r.scope !== reg.scope) r.unregister();
    }
    await navigator.serviceWorker.ready;
    offline.sw = true;
    checkOfflineReady();
  }).catch((err) => { console.warn('Tactics Forger: offline support unavailable', err); renderOfflineChip(); });
}

// ---- Boot ----------------------------------------------------------------------
(async () => {
  document.querySelector('.brand-mark').outerHTML = LOGO_SVG;
  const sideLogo = document.querySelector('.side-logo');
  if (sideLogo) sideLogo.innerHTML = LOGO_SVG.replace('width="36" height="36"', 'width="76" height="76"');
  const fav = document.createElement('link');
  fav.rel = 'icon';
  fav.href = LOGO_DATA_URI;
  document.head.append(fav);
  try {
    indexes.tactics = await fetch('data/index.json').then((r) => r.json());
    catalogs.openings = await fetch('data/openings/index.json').then((r) => r.json()).catch(() => null);
    if (catalogs.openings) refreshSpecialty();
    indexes.endgames = await fetch('data/endgames/index.json').then((r) => r.json()).catch(() => null);
    setTrack('tactics');
  } catch {
    $app.innerHTML = '<div class="loading">Could not load data/index.json. Serve this folder over HTTP (see README).</div>';
    return;
  }
  await migrateProgress();
  moveLadders(progress);
  resizeLadders(progress);
  backfillPuzzles();
  // Everything played before this version is rating history (see Ratings).
  if (progress.ratingV2 == null) {
    progress.ratingV2 = Date.now();
    saveProgress();
  }
  for (const tr of Object.keys(TRACKS)) {
    if (!indexes[tr]) continue;
    for (const [key, tp] of Object.entries(progress[TRACKS[tr].store] || {})) {
      const meta = catalog(tr).themes.find((t) => t.key === key);
      if (meta) tp.frontier = lowestUncleared(tp, meta.sets);
    }
  }
  saveProgress();
  renderStats();
  // Open the page the site's address names (after a refresh or from a shared link).
  const siteHash = siteLocation()?.hash;
  const siteRest = sitePath()?.rest;
  if (!location.hash && siteRest) history.replaceState(null, '', `#/${siteRest}`);
  else if (!location.hash && siteHash?.startsWith('#/')) history.replaceState(null, '', siteHash); // old #/… links
  route();
  setupOffline();
  pruneReview();
  // Pinned rows (the ladder's Continue bar) sit just under the top bar, whose height changes as it wraps.
  const topbar = document.querySelector('.topbar');
  if (topbar && 'ResizeObserver' in window) {
    new ResizeObserver(() => document.documentElement.style.setProperty('--topbar-h', `${topbar.offsetHeight}px`)).observe(topbar);
  }
  // On chessdojo.club: bring in the progress saved to the account, then redraw with it. If that
  // fails (offline), keep playing on this device and try again once the connection is back.
  const connect = async () => {
    if (cloud.ready || cloud.connecting) return;
    cloud.connecting = true;
    const ok = await cloudLoad().catch(() => false);
    cloud.connecting = false;
    const firstTry = !cloud.loadTried;
    cloud.loadTried = true; // from here on, a failed load (offline) no longer holds up the Openings tab
    if (!ok && firstTry && document.querySelector('.account-loading')) route();
    if (ok) {
      renderStats();
      if (!location.hash.includes('/play/')) route(); // don't restart a puzzle already in progress
      pruneReview(); // the account's review queue may still list puzzles that are gone
      backfillTrainingTime();
      sendTrainingTime(true); // time left from an offline visit
    }
  };
  await connect();
  if (HOSTED) {
    window.addEventListener('online', () => {
      if (!cloud.ready) return connect();
      cloudSaveSoon(500);
      sendTrainingTime(true);
    });
    setInterval(() => { if (!cloud.ready && navigator.onLine) connect(); }, 60000);
  }
})();

// Set numbers are positions in a theme's ladder, so saved stars and your place must be
// remapped whenever the set layout changes. Old layouts are kept in data/layout-v1.json.
async function migrateProgress() {
  const store = progress.themes || {};
  const hasProgress = Object.keys(store).length > 0;
  if (!hasProgress) {
    progress.dataMin = index.minRating;
    progress.tacticsLayout = index.layout ?? 1;
    progress.castlingMigrated = true;
    return saveProgress();
  }
  let v1 = null;
  // Castling was briefly missing from layout 2, so a save migrated then may still hold layout-1 Castling sets.
  const castlingPending = progress.tacticsLayout === 2 && store.castling && !store.castling.layout2 && !progress.castlingMigrated;
  const needsV1 = castlingPending || (progress.dataMin ?? 600) !== 400 || (progress.tacticsLayout ?? 1) !== (index.layout ?? 1);
  if (needsV1) v1 = await fetch('data/layout-v1.json').then((r) => r.json()).catch(() => null);
  if (!v1) {
    progress.castlingMigrated = true; // nothing old left to remap
    return saveProgress();
  }

  // 1) Very old saves started at 600: shift onto layout 1 (which starts at 400).
  if ((progress.dataMin ?? 600) > 400) {
    for (const [key, tp] of Object.entries(store)) {
      const off = sum((v1.themes[key] || []).filter(([min]) => min < (progress.dataMin ?? 600)).map(([, n]) => n));
      if (!off) continue;
      tp.stars = Object.fromEntries(Object.entries(tp.stars).map(([f, st]) => [Number(f) + off, st]));
      tp.frontier += off;
      tp.start = (tp.start ?? 0) + off;
    }
    progress.dataMin = 400;
  }

  // 2) Layout 1 (400–2000, 10 sets per rung) -> layout 2 (each stage has its own range, 5 sets per rung).
  //    Map by rating rung: clearing k of a rung's old sets clears the same share of its new sets.
  const remapAll = (progress.tacticsLayout ?? 1) === 1 && (index.layout ?? 1) === 2;
  if (remapAll || castlingPending) {
    // This maps straight onto today's sets, so they don't need resizing after.
    if (remapAll) progress.resized = Object.fromEntries(Object.entries(RESIZED).map(([k, [, now]]) => [k, now]));
    const locate = (bandSets, flat) => {
      let acc = 0;
      for (const [min, n] of bandSets) {
        if (flat < acc + n) return { min, n: flat - acc, count: n };
        acc += n;
      }
      return null;
    };
    for (const [key, tp] of Object.entries(store)) {
      if (!remapAll && key !== 'castling') continue;
      const oldBands = v1.themes[key];
      const meta = index.themes.find((t) => t.key === key)
        ?? (MOVED[key] ? catalog(splitKey(key)[0])?.themes.find((t) => t.key === splitKey(key)[1]) : null);
      if (!oldBands || !meta) continue;
      const newStart = {};
      let acc = 0;
      for (const [min, n] of meta.bandSets) { newStart[min] = { at: acc, n }; acc += n; }
      // Cleared sets and best stars per rung.
      const perRung = {};
      for (const [f, st] of Object.entries(tp.stars)) {
        if (!(st > 0)) continue;
        const loc = locate(oldBands, Number(f));
        if (!loc) continue;
        const r = (perRung[loc.min] ??= { k: 0, best: 0, count: loc.count });
        r.k++; r.best = Math.max(r.best, st);
      }
      const stars = {};
      for (const [min, r] of Object.entries(perRung)) {
        const nb = newStart[min];
        if (!nb) continue; // rung no longer in this theme's range
        const k = Math.min(nb.n, Math.ceil((r.k * nb.n) / r.count));
        for (let i = 0; i < k; i++) stars[nb.at + i] = r.best;
      }
      // Your place: same rung, same share of the way through it.
      const loc = locate(oldBands, tp.frontier);
      let frontier;
      if (!loc) frontier = meta.sets; // finished the old ladder
      else if (newStart[loc.min]) frontier = newStart[loc.min].at + Math.floor((loc.n * newStart[loc.min].n) / loc.count);
      else frontier = loc.min < meta.min ? 0 : meta.sets;
      while (stars[frontier] > 0) frontier++;
      tp.stars = stars;
      tp.frontier = Math.min(frontier, meta.sets);
      tp.start = 0;
      tp.layout2 = true;
    }
    progress.tacticsLayout = 2;
    progress.castlingMigrated = true;
  }
  saveProgress();
}
if (new URLSearchParams(location.search).has('test')) window.__dbg = { xpDemo: (tr, from, to) => { const b = { [tr]: { xp: from } }; const x = xpBar(b, { [tr]: to }); const p = el(`<div class="result pass"><div class="result-card">${x.html}</div></div>`); $app.replaceChildren(p); x.play(p); }, place: placeFromPlacement, progress: () => progress, rating: trackRating };
