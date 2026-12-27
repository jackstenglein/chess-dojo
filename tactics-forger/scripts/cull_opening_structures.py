#!/usr/bin/env python3
"""Keep only positions with the opening's own pawn structure in the Openings ladders.

A puzzle stays when the position to solve has one of its opening's structures (see
opening_structures.py). The others are replaced, per 50-point stage and up to the stage's present
size, in this order:
  1. puzzles already in the ladder with a known structure
  2. new ones with a known structure
  3. puzzles already in the ladder with a related structure
  4. new ones with a related structure
New puzzles follow swap_unpopular.py: popularity GOOD_POP+ and GOOD_PLAYS+ plays first, then
OK_POP+ and OK_PLAYS+; from TOP_FROM up, rating deviation at most TOP_MAX_RD. None is already
anywhere in the app. Stages keep whole sets of 10, so a stage short of puzzles gets fewer sets.
1.e4 and 1.d4 use the structures of whatever Black played. 1.c4 / 1.Nf3 has no typical structure
and is left alone.

A ladder's old stage sizes go to index.json as `was`, which app.js (resizeLadders) uses to carry
saved stars over. It holds one step only: if ladders whose sizes players already have saved are
resized again, resizeLadders needs a chain of them.

Needs python-chess (and zstandard for a .zst file).
Usage: python3 scripts/cull_opening_structures.py /path/to/lichess_db_puzzle.csv[.zst] [--dry-run]
"""
import json
import os
import sys
from collections import Counter, defaultdict

import chess

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_openings as O  # noqa: E402
import swap_unpopular as S  # noqa: E402
from opening_structures import fit  # noqa: E402

SKIP = {"w_flank"}


def sections():
    """(family, side) -> [(ladder key, structure section)]"""
    fams = {o[0]: o[6] for o in O.OPTIONS}
    of = {f: k[2:] for k, fs in fams.items() if k.startswith("b_") for f in fs}
    of["Catalan_Opening"] = "qgd"
    out = defaultdict(list)
    for key, _, side, *_ in O.OPTIONS:
        if key in SKIP:
            continue
        for f in fams[key]:
            section = of.get(f, "d4_other" if key == "w_d4" else None)
            if section:
                out[(f, side)].append((key, section))
    return out


def pawns(fen, moves):
    board = chess.Board(fen)
    board.push_uci(moves.split()[0])
    return board.pawns & board.occupied_co[chess.WHITE], board.pawns & board.occupied_co[chess.BLACK]


def main():
    src, dry = sys.argv[1], "--dry-run" in sys.argv
    where, docs, elsewhere = {}, {}, set()
    for sub in ("", "openings", "endgames"):
        for f in S.ladder_files(sub):
            d = json.load(open(f, encoding="utf-8"))
            for b in d["bands"]:
                for p in b["puzzles"]:
                    if sub == "openings" and d["key"] not in SKIP:
                        where[p[0]] = d["key"]
                    else:
                        elsewhere.add(p[0])
            if sub == "openings" and d["key"] not in SKIP:
                docs[d["key"]] = (f, d)
    old = {k: {b["min"]: [p[0] for p in b["puzzles"]] for b in d["bands"]} for k, (_, d) in docs.items()}

    by_family = sections()
    pool = defaultdict(list)  # (ladder, stage) -> [(order, id, fen, moves, rating)]
    fits = {}  # id -> fit, for the ladders' present puzzles
    for row in S.rows(src):
        if not row[9] or row[0] in elsewhere:
            continue
        rating, rd, pop, plays = int(row[3]), int(row[4]), int(row[5]), int(row[6])
        present = row[0] in where
        if not present and (
            pop < S.OK_POP or plays < S.OK_PLAYS or not O.MIN_RATING <= rating < O.MAX_RATING
            or (rating >= O.TOP_FROM and rd > O.TOP_MAX_RD)
        ):
            continue
        fam = row[9].split()[0]
        side = "b" if row[1].split()[1] == "w" else "w"
        keys = by_family.get((O.MERGE.get(fam, fam), side))
        if not keys:
            continue
        white, black = pawns(row[1], row[2])
        for key, section in keys:
            level = fit(section, white, black)
            if present and where[row[0]] == key:
                fits[row[0]] = level
            elif level and not present:
                good = pop >= S.GOOD_POP and plays >= S.GOOD_PLAYS
                stage = (rating - O.MIN_RATING) // O.BAND * O.BAND + O.MIN_RATING
                pool[(key, stage)].append(((level, 1, not good, -O.quality(pop, plays, rd), row[0]), row[0], row[1], row[2], rating))

    index_path = os.path.join(S.DATA, "openings", "index.json")
    index = json.load(open(index_path, encoding="utf-8"))
    entries = {t["key"]: t for t in index["themes"]}
    for key, (f, d) in docs.items():
        bands, count = [], Counter()
        for b in d["bands"]:
            have = [((fits[p[0]], 0, False, 0, p[0]), *p) for p in b["puzzles"] if fits.get(p[0])]
            picked = sorted(have + pool[(key, b["min"])])[: len(b["puzzles"])]
            picked = sorted(picked[: len(picked) // 10 * 10], key=lambda x: (x[4], x[1]))
            count.update((x[0][0], x[0][1]) for x in picked)
            if picked:
                bands.append({"min": b["min"], "max": b["max"], "puzzles": [list(x[1:]) for x in picked]})
        total = sum(len(b["puzzles"]) for b in bands)
        was = sum(map(len, old[key].values()))
        print(f"{key}: {was // 10} -> {total // 10} sets, {len(bands)} stages; structure kept {count[1, 0]} new {count[1, 1]}, "
              f"related kept {count[2, 0]} new {count[2, 1]}; smallest stage {min(len(b['puzzles']) for b in bands) // 10}", file=sys.stderr)
        d["bands"] = bands
        t = entries[key]
        if [b["min"] for b in bands] != [m for m, _ in t["bandSets"]] or [len(b["puzzles"]) // 10 for b in bands] != [n for _, n in t["bandSets"]]:
            t["was"] = t["bandSets"]
        t.update(puzzles=total, sets=total // 10, bands=len(bands), min=bands[0]["min"], max=bands[-1]["max"],
                 bandSets=[[b["min"], len(b["puzzles"]) // 10] for b in bands])
    if dry:
        return
    for f, d in docs.values():
        with open(f, "w", encoding="utf-8", newline="\n") as out:
            json.dump(d, out, separators=(",", ":"))
    with open(index_path, "w", encoding="utf-8", newline="\n") as out:
        json.dump(index, out, indent=1)


if __name__ == "__main__":
    main()
