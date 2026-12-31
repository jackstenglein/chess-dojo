# Dojo Tactics Forger

A gamified tactics ladder built from the Lichess puzzle database.

This folder is the Forger's source. Edit it here, then export it into the site (see
[On chessdojo.club](#on-chessdojoclub)); never edit the exported copy in
`frontend/public/static/tactics-forger/`, since the next export replaces it.

- **Tactics tab** (shown as Middlegames): 49 themes in three tiers — Basic Tactics start at 400, Intermediate at 1000 and Advanced at 1500 — and every theme runs to 2500, or as far as its puzzles go (`scripts/extend_ladders.py`). Continue solving and Keep training go around the three tiers, so everyone gets basic, intermediate and advanced themes at their own level (a tier joins once its puzzles start within 100 points of you). 50 puzzles (5 sets) per 50-point stage; Underpromotion, which has few puzzles, has 33 sets in 75-point stages. Every position has at least 5 pieces besides kings and pawns; anything with fewer belongs to Endgames.
- **Openings tab — your Specialty:** first you choose your specialty in a step-by-step starter picker (red 1.e4 "The Attacker", blue 1.d4 "The Strategist", green 1.c4 / 1.Nf3 "The Universalist"; then your red-side answer to 1.e4 and blue-side answer to 1.d4, each confirmed with "Go with it?", then a "Your repertoire" summary to lock in): one opening as White (1.e4, 1.d4 or 1.c4 / 1.Nf3), one defence against 1.e4 (1...e5, Sicilian, French, Caro-Kann, Pirc / Modern, Alekhine, Scandinavian) and one against 1.d4 (QGD, Slav / Semi-Slav, QGA, King's Indian, Nimzo / Queen's Indian, Grünfeld, Dutch, Benoni / Benko). Each choice is one ladder of tactics from real games in that opening (all variations), in positions that still have the opening's typical pawn structure, from your side of the board, up to 150 puzzles per 50-point stage (rarer defences have fewer). The tab, the Openings rating pool and the rank minimums follow your three picks. Swap any pick in place from the dropdowns at the top of the Openings page (or "See all options" for the full picker). "Try other openings" lists every other opening: play its ladder without changing your specialty, or hit "Make it my … pick". Progress in every opening is kept and all of it counts toward your Openings rating. Custom has "Your specialty" and (once all three are picked) "All openings" ranges. You only need a White pick to start: after choosing it you get "Start training" or "Explore the openings". The first time you open a Black ladder (or the "Choose your opening" slot on the Openings page), you're asked to pick your answer to 1.e4 or 1.d4 first, with the one you clicked offered straight away; it then takes you on to that ladder. Every card shows a small board of the opening's first moves (Black ones from Black's side).
- **Opening styles:** every opening is tagged 🔥 Aggressive (red), 🌊 Strategic (blue) or 🌍 Universal (green), the same colors as the White starters. Aggressive: 1.e4, Sicilian, Pirc / Modern, Alekhine, King's Indian, Grünfeld, Dutch, Benoni / Benko. Strategic: 1.d4, French, Caro-Kann, QGD, Slav / Semi-Slav. Universal: 1.c4 / 1.Nf3, 1...e5, Scandinavian, QGA, Nimzo / Queen's Indian. The picker colors cards by style, can highlight one style, marks Black options that match your White style, and sums up your specialty ("Mostly aggressive" etc.). Styles also show on the Openings page and the Try other openings cards. Edit `OPENING_STYLE` in `app.js` to retag.
- **Endgames tab:** 400–2000. Ten ladders in two stages: Endgames by Material (pawn, rook, bishop, knight, queen, queen & rook; checkmates left out so they stay about technique) and Endgame Skills (passed pawns & promotion, endgame tactics, endgame checkmates, zugzwang). 50 puzzles per 50-point stage, each with at most 4 pieces besides kings and pawns. Zugzwang starts at 1500 and counts toward the Endgame Tricks rating instead of having its own.
- One progress ring at a time with a switcher; each theme is a slice that fills as you clear its sets.
- **Dojo scale:** ratings (yours and the puzzles') are worked out and saved on the Lichess puzzle scale and shown on the Dojo scale, where a typical 1200–1300 player is about 1250. `DOJO_SCALE` in `app.js` holds each tab's conversion, fitted on rated players' cohorts; refit it as more players get rated. The ratings below in this file and in the scripts are on the Lichess scale.
- Tactics, Openings and Endgames each have their own rating (a slow Elo from that tab's puzzles, K = 0.2, so it climbs about 1 point per 10 puzzles solved, and gets harder and harder in any bucket you've played far more than the others: themes of your current Tactics tier, the Endgames ladders, your Openings repertoire. Up to 10 puzzles over your fair share count fully, past that a win counts (fair share + 10) / puzzles in that bucket. A Balance line under the rank shows which are slowed; Custom and Review count toward the puzzle's own tab) and their own rank. A rank needs both that tab's rating and a share of that tab's puzzles solved first try, so the minimums scale with each tab's size: Jester 600 / 3%, Apprentice 800 / 8%, Squire 1000 / 16%, Ninja 1200 / 28%, Warrior 1400 / 45%, Beast 1600 / 65%, Wizard 1800 / 85% (Tactics needs 720 … 20,000 solved, Endgames 430 … 12,000, Openings scaled to your specialty, e.g. 400 … 11,000 for 13,450 puzzles).
- Get 8/10 on the first try to clear a set and unlock the next (8 = ★, 9 = ★★, 10 = ★★★).
- XP, levels, rank titles, combo bonuses, day streak.
- Leaderboard tab: your rank and percentile vs other Dojoers on puzzles solved, sets cleared, accuracy, speed and your Tactics, Openings and Endgames ratings, plus a leaderboard. Today the cohort is only this device (you're #1 of 1); `COHORT_SOURCES` in `app.js` is where ChessDojo member data plugs in. Add `?demo-cohort` to the URL to preview with 1,000 fake Dojoers.
- Stats tab: daily, weekly, monthly and yearly totals (puzzles, new solves, accuracy, time, sets played/cleared, average puzzle rating, your rating at the end of each period with the change), plus every ladder's sets available / played / cleared / perfect, set attempts, time, accuracy and your rating when you played. Click a ladder for set-by-set stats (attempts, best score, stars, total and average time, accuracy, your rating). Filter by All / Tactics / Openings / Endgames. All derived from your saved sessions.
- Custom tab: random puzzles from a tactics tier, endgames stage or openings group and a rating range (optionally only ones you haven't solved), 10 at a time.
- Review tab: every puzzle missed on the first try, until you solve it first try.
- Every puzzle is remembered (solved, tries, best first-try time). "Puzzles solved" counts unique puzzles, so a puzzle solved in Custom also shows as done in its ladder set and isn't counted twice.
- Puzzle page: drag the board's corner to resize it; on wide screens the arrow at the top of the puzzle panel hides the right column (ranks, Today) and the board grows to the window's height. Both are kept per browser.
- Timing: every set run is timed, and every move you play (right or wrong) is logged with its think time.
- Sessions page: every session (30 min idle starts a new one) logs puzzles, themes, first-try accuracy, time per puzzle, sets and XP, with per-theme breakdowns and links to each puzzle on Lichess.
- ChessDojo board backgrounds, piece sets and move sounds (the site's own `frontend/public/static/board`; `scripts/serve.py` serves it as `assets/`). Progress is saved in the browser (localStorage).

## Run

Double-click `Launch Tactics Forger.command` (Mac), or from this folder:

```sh
python3 scripts/serve.py 8077
```

then open http://localhost:8077. Use `serve.py` rather than a plain `python3 -m http.server`: it
also serves the board images and sounds from `frontend/public/static/board`.

## Rebuild the puzzle data

The builders read the Lichess puzzle database, which isn't kept in the repo. Download
`lichess_db_puzzle.csv.zst` from https://database.lichess.org/#puzzles and unpack it (for example
`zstd -d lichess_db_puzzle.csv.zst`) into `lichess/`, which git ignores. Then, from this folder:

```sh
python3 scripts/build_ladder.py /path/to/lichess_db_puzzle.csv
python3 scripts/build_openings.py /path/to/lichess_db_puzzle.csv
python3 scripts/build_endgames.py /path/to/lichess_db_puzzle.csv   # MAX_RATING sets how high the endgame ladders go
```

To swap endgame positions out of the Middlegames ladders in place (fewer than 5 pieces besides kings and pawns), the same way: `python3 scripts/cull_middlegame_pieces.py /path/to/lichess_db_puzzle.csv[.zst]` (`--dry-run` only reports).

To swap unpopular puzzles (Lichess popularity under 80) for more popular ones in place, keeping every set's size and number so saved progress stays: `python3 scripts/swap_unpopular.py /path/to/lichess_db_puzzle.csv[.zst]` (`--dry-run` writes only the log).

To keep only positions with the opening's own pawn structure in the Openings ladders: `python3 scripts/cull_opening_structures.py /path/to/lichess_db_puzzle.csv[.zst]` (`--dry-run` only reports). The structures are listed in `scripts/opening_structures.py`. Run it after `build_openings.py`. It changes how many sets the rarer openings have; `resizeLadders` in `app.js` carries saved stars over (`node scripts/test_resize.mjs` checks it).

To move rook puzzles that open with a forced rook trade (any other move loses the rook) into Pawn Endgames: `python3 scripts/move_forced_trades.py /path/to/lichess_db_puzzle.csv[.zst]`. Run it after rebuilding the endgame ladders.

The Sessions page's **Export data** button downloads every session as JSON (`format: dojo-tactics-progression/sessions`, version 1), including per-move think times, for later cohort comparison.

Tune `MIN_RATING`, `MAX_RATING`, `BAND`, `PER_BAND` and the `THEMES` list at the top of the script.
Rules (`SET_SIZE`, `PASS_SCORE`, XP) are at the top of `app.js`.

## On chessdojo.club

`tactics-forger/scripts/export_to_site.sh` copies the app into the site at
`frontend/public/static/tactics-forger/<version>/` and writes that version to the
`/tactics-forger` page (`frontend/src/app/[locale]/(scoreboard)/tactics-forger/`), which shows it
under the site navbar. The site copy uses the site's own board images (`/static/board`) and Stockfish
(`/static/engine`, in the review window). Run it
after every change here and commit both this folder and the export in the same PR. The export only
changes when the app or its data changes, so a scripts-only change exports nothing new.

On the site, progress is saved to the player's Dojo account: the page around the frame
(`TacticsForgerFrame.tsx`) answers the app's load/save/leaderboard requests over postMessage and calls
`/tactics-trainer/progress` and `/tactics-trainer/leaderboard` (backend: its own service,
`backend/tacticsTrainerService`). The app merges the saved copy with the browser's at start,
saves a few seconds after each change, and merges and retries if another device saved first. The
Leaderboard tab shows ChessDojo members with a My cohort filter. Standalone, it stays browser-only.
The ratings video on the How it works page is `frontend/public/static/tactics/forger-ratings.mp4`: it only
shows on the site, and to change it you replace that file (no export needed).
`scripts/host-test.html` stands in for the site (fake API) to test this locally.

Locally, `python3 scripts/serve.py` (or the Launch command) serves the app with caching off.

## How "Continue solving" picks a set

Each theme starts a bit below your current level: your rating plus this week's puzzles, so it reacts before the weekly update. 9 or 10 moves you up a stage, 8 gives the next set, 7 another at the same stage, and 6 or less an easier one. At their level a player clears about half the sets. The theme changes after every set, and your weaker themes come up twice as often. `node scripts/test_next_set.mjs` tests this.
