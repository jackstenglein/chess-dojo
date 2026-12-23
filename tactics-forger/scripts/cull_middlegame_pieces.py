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
Positions with the fewest pieces are replaced first. A puzzle with no replacement stays; how many
is listed per stage.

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
        for b in d["bands"]:
            for i, p in enumerate(b["puzzles"]):
                if not L.enough_pieces(p[1]):
                    need[(d["key"], b["min"])].append((i, p))
    print(f"to replace: {sum(map(len, need.values()))}", file=sys.stderr)

    cands = defaultdict(list)  # (theme, stage) -> [(rating, popularity, plays, id, fen, moves, pieces)]
    for row in S.rows(src):
        rating, rd, pop, plays = int(row[3]), int(row[4]), int(row[5]), int(row[6])
        if row[0] in everywhere or pop < 50 or plays < 50 or not (L.MIN_RATING <= rating < L.MAX_RATING):
            continue
        if rating >= L.TOP_FROM and rd > L.TOP_MAX_RD:
            continue
        stage = (rating - L.MIN_RATING) // L.BAND * L.BAND + L.MIN_RATING
        keys = [t for t in row[7].split() if (t, stage) in need]
        if not keys or not L.enough_pieces(row[1]):
            continue
        for t in keys:
            cands[(t, stage)].append((rating, pop, plays, row[0], row[1], row[2], L.piece_count(row[1])))

    # Stages with the fewest candidates to spare pick first, so shared puzzles go where they're needed.
    used, by_tier, short = set(), Counter(), Counter()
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
                short[(key, stage)] += 1
                continue
            used.add(best[3])
            by_tier[tier] += 1
            band["puzzles"][i] = [best[3], best[4], best[5], best[0]]

    print(f"swapped {sum(by_tier.values())}, by tier {dict(sorted(by_tier.items()))}", file=sys.stderr)
    print(f"no replacement: {sum(short.values())}", file=sys.stderr)
    for (key, stage), n in sorted(short.items()):
        print(f"  {key} {stage}: {n}", file=sys.stderr)
    if dry:
        return
    for key in {k for k, _ in need}:
        f, d = docs[key]
        with open(f, "w", encoding="utf-8", newline="\n") as out:
            json.dump(d, out, separators=(",", ":"))


if __name__ == "__main__":
    main()
