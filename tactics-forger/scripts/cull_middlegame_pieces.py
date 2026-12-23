#!/usr/bin/env python3
"""Swap endgame positions out of the Middlegames ladders, in place.

Rule: at the puzzle's starting position (the Lichess FEN), at least MIN_PIECES pieces that aren't
kings or pawns (knights, bishops, rooks, queens of both colours together). It's the other side of
the Endgames rule (at most MAX_PIECES in build_endgames.py), so no position fits both tabs.

Each failing puzzle is replaced by a passing one that the same ladder would take (same theme,
rating range and quality rules as build_ladder.py), in the same 50-point stage. The replacement
takes the failing puzzle's exact slot, so every set keeps its size and number and saved progress
stays where it is. A replacement is never already anywhere in the app. The best tier with a puzzle
left is used, and within it the closest rating (then the most popular):
  1. popularity 90+, 1,000+ plays, and a full middlegame board (FULL_PIECES or more)
  2. popularity 80+, 200+ plays, full board
  3. popularity 80+, 200+ plays
  4. the ladder's own minimum (popularity 50+, 50+ plays)
Where a stage has run out, the ladder's own minimum still applies, and the first of these with a
puzzle left is used:
  5. the same theme, at most 200 rating points away, then 300
  6. the same theme, at most 400 points away
Themes in build_ladder.WIDE (Underpromotion) have too few puzzles for that: their ladder is rebuilt
from every usable puzzle, in wider stages. That renumbers their sets, so when it changes a ladder's
size, add the old size to RESIZED in app.js, which carries saved stars over.

Usage: python3 scripts/cull_middlegame_pieces.py /path/to/lichess_db_puzzle.csv[.zst] [--dry-run]
"""
import json
import os
import sys
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_ladder as L  # noqa: E402
import swap_unpopular as S  # noqa: E402

FULL_PIECES = 7  # Lichess calls a position with 6 or fewer pieces an endgame

TIERS = [
    lambda c: c[1] >= 90 and c[2] >= 1000 and c[6] >= FULL_PIECES,
    lambda c: c[1] >= 80 and c[2] >= 200 and c[6] >= FULL_PIECES,
    lambda c: c[1] >= 80 and c[2] >= 200,
    lambda c: True,
]


def main():
    src, dry = sys.argv[1], "--dry-run" in sys.argv
    everywhere = set()
    for sub in ("", "openings", "endgames"):
        for f in S.ladder_files(sub):
            for b in json.load(open(f, encoding="utf-8"))["bands"]:
                everywhere.update(p[0] for p in b["puzzles"])
    docs = {}
    need = defaultdict(list)  # (theme, stage) -> [(index, puzzle)]
    for f in S.ladder_files(""):
        d = json.load(open(f, encoding="utf-8"))
        docs[d["key"]] = (f, d)
        if d["key"] in L.WIDE:
            continue
        for b in d["bands"]:
            for i, p in enumerate(b["puzzles"]):
                if not L.enough_pieces(p[1]):
                    need[(d["key"], b["min"])].append((i, p))
    print(f"to replace: {sum(map(len, need.values()))}", file=sys.stderr)

    wide = defaultdict(list)
    wide_now = {k: {p[0] for b in docs[k][1]["bands"] for p in b["puzzles"]} for k in L.WIDE}
    cands = defaultdict(list)  # (theme, stage) -> [(rating, popularity, plays, id, fen, moves, pieces)]
    for row in S.rows(src):
        rating, rd, pop, plays = int(row[3]), int(row[4]), int(row[5]), int(row[6])
        if pop < 50 or plays < 50 or not (L.MIN_RATING <= rating < L.MAX_RATING):
            continue
        if rating >= L.TOP_FROM and rd > L.TOP_MAX_RD:
            continue
        for t in L.WIDE:
            lo, hi = L.THEME_RANGE.get(t, L.DEFAULT_RANGE)
            free = row[0] not in everywhere or row[0] in wide_now[t]
            if t in row[7].split() and free and lo <= rating < hi and L.enough_pieces(row[1]):
                wide[t].append((rating, pop, plays, row[0], row[1], row[2]))
        if row[0] in everywhere:
            continue
        stage = (rating - L.MIN_RATING) // L.BAND * L.BAND + L.MIN_RATING
        keys = [t for t in row[7].split() if (t, stage) in need]
        if not keys or not L.enough_pieces(row[1]):
            continue
        for t in keys:
            cands[(t, stage)].append((rating, pop, plays, row[0], row[1], row[2], L.piece_count(row[1])))

    # Stages with the fewest candidates to spare pick first, so shared puzzles go where they're needed.
    used, by_tier, short = set(), Counter(), []
    rebuilt = {}
    for key in L.WIDE:
        rebuilt[key] = L.wide_bands(wide[key], key)
        used.update(p[0] for b in rebuilt[key] for p in b["puzzles"])
        print(f"{key}: {len(wide[key])} usable, {[(b['min'], b['max'], len(b['puzzles']) // 10) for b in rebuilt[key]]}", file=sys.stderr)
    for (key, stage) in sorted(need, key=lambda k: (len(cands[k]) - len(need[k]), k)):
        band = next(b for b in docs[key][1]["bands"] if b["min"] == stage)
        # Fewest pieces first: if a stage runs out, what's left looks the least like an endgame.
        for i, old in sorted(need[(key, stage)], key=lambda x: L.piece_count(x[1][1])):
            for tier, good in enumerate(TIERS, 1):
                best = min((c for c in cands[(key, stage)] if c[3] not in used and good(c)),
                           key=lambda c: (abs(c[0] - old[3]), -c[1], -c[2], c[3]), default=None)
                if best:
                    break
            if not best:
                short.append((key, stage, i, old))
                continue
            used.add(best[3])
            by_tier[tier] += 1
            band["puzzles"][i] = [best[3], best[4], best[5], best[0]]

    # Sets with the most gaps pick first.
    near = defaultdict(list)
    if short:
        themes = {k for k, *_ in short}
        for row in S.rows(src):
            keys = themes.intersection(row[7].split())
            if not keys or row[0] in everywhere or row[0] in used or not L.enough_pieces(row[1]):
                continue
            rating, rd, pop, plays = int(row[3]), int(row[4]), int(row[5]), int(row[6])
            if pop < 50 or plays < 50 or (rating >= L.TOP_FROM and rd > L.TOP_MAX_RD):
                continue
            for t in keys:
                near[t].append((rating, pop, plays, row[0], row[1], row[2], L.piece_count(row[1])))
    gaps = Counter((k, s, i // 10) for k, s, i, _ in short)
    steps = [
        (5, 200),
        (5, 300),
        (6, 400),
    ]
    for tier, limit in steps:
        todo, short = short, []
        while todo:
            slot = max(todo, key=lambda x: (gaps[(x[0], x[1], x[2] // 10)], -L.piece_count(x[3][1]), x[0], x[1], x[2]))
            todo.remove(slot)
            key, stage, i, old = slot
            best = min((c for c in near[key] if c[3] not in used and abs(c[0] - old[3]) <= limit),
                       key=lambda c: (abs(c[0] - old[3]), -c[1], -c[2], c[3]), default=None)
            if not best:
                short.append(slot)
                continue
            used.add(best[3])
            by_tier[tier] += 1
            gaps[(key, stage, i // 10)] -= 1
            band = next(b for b in docs[key][1]["bands"] if b["min"] == stage)
            band["puzzles"][i] = [best[3], best[4], best[5], best[0]]
    unfilled = Counter((k, s) for k, s, *_ in short)

    print(f"swapped {sum(by_tier.values())}, by tier {dict(sorted(by_tier.items()))}", file=sys.stderr)
    print(f"no replacement (left as they are): {sum(unfilled.values())} {dict(unfilled)}", file=sys.stderr)
    if dry:
        return
    for key, bands in rebuilt.items():
        docs[key][1]["bands"] = bands
    for key in {k for k, _ in need} | set(rebuilt):
        f, d = docs[key]
        with open(f, "w", encoding="utf-8", newline="\n") as out:
            json.dump(d, out, separators=(",", ":"))
    index_path = os.path.join(S.DATA, "index.json")
    index = json.load(open(index_path, encoding="utf-8"))
    index["themes"] = [L.theme_entry(t["key"], t["name"], rebuilt[t["key"]]) if t["key"] in rebuilt else t for t in index["themes"]]
    with open(index_path, "w", encoding="utf-8", newline="\n") as out:
        json.dump(index, out, indent=1)


if __name__ == "__main__":
    main()
