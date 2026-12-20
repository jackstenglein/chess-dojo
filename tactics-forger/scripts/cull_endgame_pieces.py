#!/usr/bin/env python3
"""Swap out endgame puzzles with too many pieces, in place.

Rule: at the puzzle's starting position (the Lichess FEN), at most MAX_PIECES pieces that aren't
kings or pawns (knights, bishops, rooks, queens of both colours together).

Each failing puzzle is replaced by a passing one that the same ladder would take (same Lichess
themes and quality filters as build_endgames.py), in the same 50-point stage, with the closest
rating. The replacement takes the failing puzzle's exact slot, so every set keeps its size and
number and saved progress stays where it is. Replacements are never already in the ladder, in
another endgame ladder, or in the Openings or Middlegames files (each puzzle in one tab only).

Usage: python3 scripts/cull_endgame_pieces.py /path/to/lichess_db_puzzle.csv
"""
import csv
import glob
import json
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(__file__))
import build_endgames as B  # noqa: E402

MAX_PIECES = B.MAX_PIECES


def main():
    src = sys.argv[1]
    root = os.path.join(os.path.dirname(__file__), "..", "data")
    eg_dir = os.path.join(root, "endgames")
    ladders = {}
    for f in sorted(glob.glob(os.path.join(eg_dir, "*.json"))):
        if f.endswith("index.json"):
            continue
        d = json.load(open(f))
        ladders[d["key"]] = (f, d)

    # Puzzles already used anywhere: no replacement may be one of these.
    used = set()
    for f in glob.glob(os.path.join(root, "**", "*.json"), recursive=True):
        if f.endswith("index.json") or "layout" in os.path.basename(f):
            continue
        try:
            for b in json.load(open(f)).get("bands", []):
                for p in b["puzzles"]:
                    used.add(p[0])
        except Exception:
            pass

    need = defaultdict(int)  # (ladder, band index) -> puzzles to replace
    for key, (_, d) in ladders.items():
        for b in d["bands"]:
            bi = (b["min"] - B.MIN_RATING) // B.BAND
            need[(key, bi)] += sum(1 for p in b["puzzles"] if not B.few_pieces(p[1]))
    print("to replace:", sum(need.values()), file=sys.stderr)

    tests = {key: test for key, _, _, test in B.LADDERS}
    top_tests = {key: B.TOP_LADDERS.get(key) or B.TOP_DEFAULT(key) for key in tests}
    cands = defaultdict(list)  # (ladder, band) -> [(rank, id, fen, moves, rating)]
    with open(src, newline="") as f:
        reader = csv.reader(f)
        next(reader)
        for n, row in enumerate(reader):
            if n % 1_000_000 == 0:
                print(f"  {n:,} rows", file=sys.stderr)
            rating = int(row[3])
            if rating < B.MIN_RATING or rating >= B.MAX_RATING:
                continue
            plays, pop = int(row[6]), int(row[5])
            if plays < 50 or pop < 50:
                continue
            themes = set(row[7].split())
            if "endgame" not in themes or row[0] in used or not B.few_pieces(row[1]):
                continue
            rd = int(row[4])
            band = (rating - B.MIN_RATING) // B.BAND
            top = rating >= B.TOP_FROM
            if top and rd > B.TOP_MAX_RD:
                continue
            rank = (pop + 0.0, plays) if top else (B.quality(pop, plays, rd), 0)
            for key in tests:
                if (key, band) not in need or not need[(key, band)]:
                    continue
                if (top_tests[key] if top else tests[key])(themes):
                    cands[(key, band)].append((rank, row[0], row[1], row[2], rating))

    taken = set()
    short = 0
    for key, (path, d) in ladders.items():
        swapped = 0
        for b in d["bands"]:
            bi = (b["min"] - B.MIN_RATING) // B.BAND
            pool = sorted(cands.get((key, bi), []), key=lambda c: c[0], reverse=True)
            for i, p in enumerate(b["puzzles"]):
                if B.few_pieces(p[1]):
                    continue
                # Best-ranked unused candidates first; among the top few, the closest rating.
                avail = [c for c in pool if c[1] not in taken][:20]
                if not avail:
                    short += 1
                    print(f"  no replacement for {key} {p[0]} ({p[3]})", file=sys.stderr)
                    continue
                c = min(avail, key=lambda c: abs(c[4] - p[3]))
                taken.add(c[1])
                b["puzzles"][i] = [c[1], c[2], c[3], c[4]]
                swapped += 1
        with open(path, "w") as f:
            json.dump(d, f, separators=(",", ":"))
        print(f"{key}: swapped {swapped}", file=sys.stderr)
    if short:
        print(f"{short} puzzles had no replacement and were left as they are", file=sys.stderr)


if __name__ == "__main__":
    main()
