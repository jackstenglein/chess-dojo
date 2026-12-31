#!/usr/bin/env python3
"""Extend the Tactics ladders up to MAX_RATING, in place.

Basic themes used to stop at 1000 and Intermediate ones at 1500, so strong players never met a hard
fork or hanging piece. This adds the missing 50-point stages on top of each ladder. Existing sets
aren't touched and keep their numbers, so saved progress stays where it is. A theme whose puzzles
run out gets fewer sets, or stops earlier.

Puzzles follow build_ladder.py's rules and swap_unpopular.py's popularity bar (MIN_POP). Ones no
ladder has yet come first (themes with the fewest puzzles choose first); a stage that would
otherwise be short takes puzzles another Tactics ladder also has.

Usage: python3 scripts/extend_ladders.py /path/to/lichess_db_puzzle.csv
"""
import csv
import json
import os
import sys
from collections import defaultdict

import build_ladder as B
from swap_unpopular import MIN_POP

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")


def main():
    index = json.load(open(os.path.join(DATA, "index.json")))
    ladders = {t["key"]: json.load(open(os.path.join(DATA, f"{t['key']}.json"))) for t in index["themes"]}
    top = {k: v["bands"][-1]["max"] for k, v in ladders.items() if k in B.THEME_RANGE}
    taken = B.other_tab_ids("endgames", "openings")
    used = {p[0] for v in ladders.values() for b in v["bands"] for p in b["puzzles"]}
    inside = {k: {p[0] for b in ladders[k]["bands"] for p in b["puzzles"]} for k in top}

    cands = defaultdict(list)  # (theme, stage's lowest rating) -> puzzles
    with open(sys.argv[1], newline="") as f:
        rows = csv.reader(f)
        next(rows)
        for row in rows:
            rating, rd, pop, plays = int(row[3]), int(row[4]), int(row[5]), int(row[6])
            if not 1000 <= rating < B.MAX_RATING or pop < MIN_POP or plays < 50 or row[0] in taken:
                continue
            if rating >= B.TOP_FROM and rd > B.TOP_MAX_RD:
                continue
            keys = [k for k in row[7].split() if k in top and rating >= top[k]]
            if not keys or not B.enough_pieces(row[1]):
                continue
            # From TOP_FROM the most popular first, then the most played; below it, the quality score.
            rank = (-pop, -plays) if rating >= B.TOP_FROM else (-B.quality(pop, plays, rd), 0)
            for k in keys:
                if row[0] not in inside[k]:
                    cands[k, rating // B.BAND * B.BAND].append((rank, row[0], row[1], row[2], rating))

    supply = {k: sum(len(v) for (t, _), v in cands.items() if t == k) for k in top}
    for key in sorted(top, key=lambda k: (supply[k], k)):
        bands = ladders[key]["bands"]
        before = len(bands)
        for lo in range(top[key], B.MAX_RATING, B.BAND):
            pick = sorted(cands[key, lo], key=lambda x: (x[1] in used, x[0], x[1]))[: B.PER_BAND]
            pick = pick[: len(pick) // 10 * 10]
            if not pick:
                continue
            used.update(x[1] for x in pick)
            pick.sort(key=lambda x: (x[4], x[1]))
            bands.append({"min": lo, "max": lo + B.BAND, "puzzles": [list(x[1:]) for x in pick]})
        with open(os.path.join(DATA, f"{key}.json"), "w") as f:
            json.dump(ladders[key], f, separators=(",", ":"))
        added = sum(len(b["puzzles"]) for b in bands[before:])
        print(f"{key}: +{added // 10} sets, to {bands[-1]['max']}")
    index["themes"] = [B.theme_entry(t["key"], t["name"], ladders[t["key"]]["bands"]) if t["key"] in top else t for t in index["themes"]]
    with open(os.path.join(DATA, "index.json"), "w") as f:
        json.dump(index, f, indent=1)


if __name__ == "__main__":
    main()
