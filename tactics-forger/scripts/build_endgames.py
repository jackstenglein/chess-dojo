#!/usr/bin/env python3
"""Build the Endgames ladders from the Lichess puzzle CSV.

Same structure as build_ladder.py (50-point stages of 50 puzzles, sets of 10), but each
ladder is a kind of endgame (by material, or by skill) from Lichess's endgame-tagged puzzles.
The ladders run 400-2500; stages from TOP_FROM (2000) up use the rules in TOP_LADDERS and
top_band(). Output goes to data/endgames/.

Each puzzle is in one tab only. Run this first: build_openings.py and build_ladder.py leave
out puzzles that are in these ladders.

Usage: python3 scripts/build_endgames.py /path/to/lichess_db_puzzle.csv
"""
import csv
import heapq
import json
import math
import os
import sys
from collections import defaultdict

MIN_RATING = 400
MAX_RATING = 2500
# Stages below TOP_FROM keep their original picks, so saved progress keeps its set numbers.
# Stages from TOP_FROM to MAX_RATING were added later with stricter quality rules:
# rating deviation at most TOP_MAX_RD, most popular first, then most played.
TOP_FROM = 2000
TOP_MAX_RD = 110
BAND = 50
PER_BAND = 50
MIN_PUZZLES = 100  # ladders thinner than this are skipped

MATES = {"mate", "mateIn1", "mateIn2", "mateIn3", "mateIn4", "mateIn5"}

# At the starting position, at most this many pieces besides kings and pawns (both sides together),
# so every endgame puzzle really looks like an endgame. scripts/cull_endgame_pieces.py applies the
# same rule to the existing ladders without moving any sets.
MAX_PIECES = 4


def few_pieces(fen):
    return sum(ch in "nbrqNBRQ" for ch in fen.split()[0]) <= MAX_PIECES

# (key, name, group, test(themes)). Material ladders leave out checkmates, which get
# their own ladder, so they stay about endgame technique: promoting, winning pawns, races.
LADDERS = [
    ("pawnEndgame", "Pawn Endgames", "material", lambda t: "pawnEndgame" in t and not t & MATES),
    ("rookEndgame", "Rook Endgames", "material", lambda t: "rookEndgame" in t and not t & MATES),
    ("bishopEndgame", "Bishop Endgames", "material", lambda t: "bishopEndgame" in t and not t & MATES),
    ("knightEndgame", "Knight Endgames", "material", lambda t: "knightEndgame" in t and not t & MATES),
    ("queenEndgame", "Queen Endgames", "material", lambda t: "queenEndgame" in t and not t & MATES),
    ("queenRookEndgame", "Queen & Rook Endgames", "material", lambda t: "queenRookEndgame" in t and not t & MATES),
    ("passedPawns", "Passed Pawns & Promotion", "skills",
     lambda t: bool(t & {"promotion", "advancedPawn"}) and not t & MATES),
    ("endgameTactics", "Endgame Tricks", "skills",
     lambda t: bool(t & {"fork", "skewer", "pin", "discoveredAttack", "hangingPiece", "deflection"}) and not t & MATES),
    ("endgameMates", "Endgame Checkmates", "skills", lambda t: bool(t & MATES)),
    ("zugzwang", "Zugzwang", "skills", lambda t: "zugzwang" in t),
]
# Ladders that start higher than MIN_RATING.
LADDER_MIN = {"zugzwang": 1500}

# Tactic themes for Endgame Tactics from TOP_FROM up: the Tactics tab's motifs, without mating
# patterns and without pawn or defensive themes (those belong to Passed Pawns or aren't tactics).
TOP_TACTICS = {
    "attackingF2F7", "attraction", "capturingDefender", "castling", "clearance", "deflection",
    "discoveredAttack", "doubleCheck", "exposedKing", "fork", "hangingPiece", "interference",
    "intermezzo", "kingsideAttack", "pin", "queensideAttack", "quietMove", "sacrifice", "skewer",
    "trappedPiece", "xRayAttack",
}
# Which puzzles each ladder takes from TOP_FROM up (every puzzle here is already endgame-tagged).
TOP_LADDERS = {
    "endgameMates": lambda t: "mate" in t,
    "endgameTactics": lambda t: bool(t & TOP_TACTICS) and "mate" not in t,
    "passedPawns": lambda t: "advancedPawn" in t,
}
TOP_DEFAULT = lambda key: (lambda t: key in t)  # material ladders: their own Lichess theme

GROUPS = [
    ("material", "Endgames by Material", "Pawn, rook, minor-piece and queen endgames"),
    ("skills", "Endgame Skills", "Passed pawns, tactics, mates and zugzwang with few pieces left"),
]


def quality(popularity, plays, rd):
    return popularity + 5 * min(math.log10(max(plays, 1)), 4) - rd / 10


def top_band(cands, per_band, used):
    """A stage from TOP_FROM up: per_band puzzles (no more than the ladder's biggest lower stage),
    the most popular first, then the most played, leaving out any
    the ladder already has in a lower stage, kept as whole sets of 10 and then put in rating order
    (puzzles with the same rating stay most popular first)."""
    picked = sorted((x for x in cands if x[1] not in used), key=lambda x: (-x[5], -x[6], x[1]))[:per_band]
    picked = picked[: len(picked) // 10 * 10]
    return sorted(picked, key=lambda x: x[4])


def main():
    src = sys.argv[1]
    out_dir = os.path.join(os.path.dirname(__file__), "..", "data", "endgames")
    os.makedirs(out_dir, exist_ok=True)
    nbands = (MAX_RATING - MIN_RATING) // BAND
    heaps = defaultdict(list)
    tops = defaultdict(list)  # (ladder, band) -> candidates for bands from TOP_FROM up
    top_tests = {key: TOP_LADDERS.get(key) or TOP_DEFAULT(key) for key, *_ in LADDERS}

    with open(src, newline="") as f:
        reader = csv.reader(f)
        next(reader)
        for n, row in enumerate(reader):
            if n % 1_000_000 == 0:
                print(f"  {n:,} rows", file=sys.stderr)
            rating = int(row[3])
            if rating < MIN_RATING or rating >= MAX_RATING:
                continue
            plays, pop = int(row[6]), int(row[5])
            if plays < 50 or pop < 50:
                continue
            themes = set(row[7].split())
            if "endgame" not in themes or not few_pieces(row[1]):
                continue
            rd = int(row[4])
            band = (rating - MIN_RATING) // BAND
            if rating >= TOP_FROM:
                if rd <= TOP_MAX_RD:
                    item = (0, row[0], row[1], row[2], rating, pop, plays)
                    for key, test in top_tests.items():
                        if test(themes):
                            tops[(key, band)].append(item)
                continue
            score = quality(pop, plays, rd)
            item = (score, row[0], row[1], row[2], rating)
            for key, _, _, test in LADDERS:
                if not test(themes) or rating < LADDER_MIN.get(key, MIN_RATING):
                    continue
                h = heaps[(key, band)]
                if len(h) < PER_BAND:
                    heapq.heappush(h, item)
                elif score > h[0][0]:
                    heapq.heapreplace(h, item)

    index = []
    for key, name, group, _ in LADDERS:
        bands, total = [], 0
        used = set()  # puzzles already in this ladder's lower stages
        biggest = 0  # largest lower stage; top stages are no bigger
        for b in range(nbands):
            if MIN_RATING + b * BAND >= TOP_FROM:
                items = top_band(tops.get((key, b), []), min(PER_BAND, biggest or PER_BAND), used)
            else:
                items = sorted(heaps.get((key, b), []), key=lambda x: (x[4], x[1]))
                items = items[: len(items) // 10 * 10]  # keep whole sets of 10 only
                used.update(i[1] for i in items)
                biggest = max(biggest, len(items))
            if not items:
                continue
            lo = MIN_RATING + b * BAND
            bands.append({"min": lo, "max": lo + BAND, "puzzles": [[i[1], i[2], i[3], i[4]] for i in items]})
            total += len(items)
        if total < MIN_PUZZLES:
            print(f"skip {key}: only {total}", file=sys.stderr)
            continue
        with open(os.path.join(out_dir, f"{key}.json"), "w") as f:
            json.dump({"key": key, "name": name, "bands": bands}, f, separators=(",", ":"))
        index.append({
            "key": key, "name": name, "group": group,
            "puzzles": total, "sets": total // 10, "bands": len(bands),
            "min": bands[0]["min"], "max": bands[-1]["max"],
            "bandSets": [[b["min"], len(b["puzzles"]) // 10] for b in bands],
        })
        print(f"{key}: {total} puzzles, {len(bands)} bands, per band {[len(b['puzzles']) for b in bands]}", file=sys.stderr)

    with open(os.path.join(out_dir, "index.json"), "w") as f:
        json.dump({
            "minRating": MIN_RATING, "maxRating": MAX_RATING, "bandSize": BAND, "setSize": 10,
            "groups": [{"key": g[0], "name": g[1], "sub": g[2]} for g in GROUPS],
            "themes": index,
        }, f, indent=1)


if __name__ == "__main__":
    main()
