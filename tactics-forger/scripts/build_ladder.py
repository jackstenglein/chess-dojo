#!/usr/bin/env python3
"""Build the Tactics Ladder data from the Lichess puzzle CSV.

For each theme, the rating range is split into 50-point bands (600-650, 650-700, ...).
Each band gets up to PER_BAND puzzles (50), picked by quality
(popularity, play count, rating deviation), then sorted by rating so difficulty
climbs gradually. Bands from TOP_FROM (2000) up use the stricter rules in top_band().
The app slices each band into sets of 10.

Each puzzle is in one tab only: run build_endgames.py and build_openings.py first; puzzles
in their ladders are left out here.

Usage: python3 scripts/build_ladder.py /path/to/lichess_db_puzzle.csv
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
PER_BAND = 50  # puzzles per 50-point rung (5 sets of 10)

# Each theme's rating range. Basic themes start at 400, Intermediate at 1000 and Advanced at 1500; all run
# to MAX_RATING, so a strong player gets hard puzzles in the basic themes too. (The stages above 1000 and
# 1500 were added later by extend_ladders.py.)
# Keep these lists in sync with TACTIC_STAGES in app.js.
STAGE_RANGES = [
    ((400, MAX_RATING), ['hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'attackingF2F7',
                   'mateIn1', 'backRankMate', 'smotheredMate']),
    ((1000, MAX_RATING), ['trappedPiece', 'promotion', 'doubleCheck', 'capturingDefender', 'deflection',
                    'attraction', 'sacrifice', 'exposedKing', 'kingsideAttack', 'advancedPawn', 'enPassant',
                    'mateIn2', 'anastasiaMate', 'arabianMate', 'hookMate', 'operaMate',
                    'cornerMate', 'killBoxMate', 'triangleMate']),
]
DEFAULT_RANGE = (1500, 2500)  # Advanced Tactics (incl. castling, whose puzzles are mostly 1450+), and any theme not listed above
THEME_RANGE = {k: rng for rng, keys in STAGE_RANGES for k in keys}
# At the starting position, at least this many pieces besides kings and pawns (both sides together):
# one more than the Endgames tab allows (MAX_PIECES in build_endgames.py), so a position is in one or
# the other. scripts/cull_middlegame_pieces.py applies it to the existing ladders in place.
MIN_PIECES = 5
MIN_PUZZLES_PER_THEME = 50  # drop themes too thin to make a ladder

# Tactical motifs and mating patterns (phase/length/evaluation tags are left out).
THEMES = {
    "fork": "Fork",
    "pin": "Pin",
    "skewer": "Skewer",
    "discoveredAttack": "Discovered Attack",
    "doubleCheck": "Double Check",
    "deflection": "Deflection",
    "attraction": "Attraction",
    "clearance": "Clearance",
    "interference": "Interference",
    "intermezzo": "Intermezzo",
    "xRayAttack": "X-Ray Attack",
    "sacrifice": "Sacrifice",
    "hangingPiece": "Hanging Piece",
    "trappedPiece": "Trapped Piece",
    "capturingDefender": "Capture the Defender",
    "exposedKing": "Exposed King",
    "kingsideAttack": "Kingside Attack",
    "queensideAttack": "Queenside Attack",
    "attackingF2F7": "Attacking f2/f7",
    "advancedPawn": "Advanced Pawn",
    "promotion": "Promotion",
    "underPromotion": "Underpromotion",
    "quietMove": "Quiet Move",
    "defensiveMove": "Defensive Move",
    "mateIn1": "Mate in 1",
    "mateIn2": "Mate in 2",
    "mateIn3": "Mate in 3",
    "mateIn4": "Mate in 4",
    "backRankMate": "Back Rank Mate",
    "smotheredMate": "Smothered Mate",
    "anastasiaMate": "Anastasia's Mate",
    "arabianMate": "Arabian Mate",
    "bodenMate": "Boden's Mate",
    "doubleBishopMate": "Double Bishop Mate",
    "dovetailMate": "Dovetail Mate",
    "hookMate": "Hook Mate",
    "killBoxMate": "Kill Box Mate",
    "vukovicMate": "Vukovic Mate",
    "operaMate": "Opera Mate",
    "pillsburysMate": "Pillsbury's Mate",
    "triangleMate": "Triangle Mate",
    "balestraMate": "Balestra Mate",
    "blindSwineMate": "Blind Swine Mate",
    "cornerMate": "Corner Mate",
    "epauletteMate": "Epaulette Mate",
    "morphysMate": "Morphy's Mate",
    "swallowstailMate": "Swallow's Tail Mate",
    "enPassant": "En Passant",
    "castling": "Castling",
}

# Themes with too few puzzles for 50-point stages: stages this many points wide, and as many full
# sets as there are puzzles.
WIDE = {"underPromotion": 75}


def wide_bands(items, key):
    """Bands for a WIDE theme. items: every usable puzzle as (rating, popularity, plays, id, fen, moves).
    All of them in rating order, cut into sets of 10 (the least popular are left out to make it even);
    each set goes in the stage its middle puzzles are in. The last stage runs to the theme's top."""
    width = WIDE[key]
    lo, hi = THEME_RANGE.get(key, DEFAULT_RANGE)
    keep = sorted(items, key=lambda x: (-x[1], -x[2], x[3]))[: len(items) // 10 * 10]
    keep.sort(key=lambda x: (x[0], x[3]))
    last = (hi - lo) // width - 1
    stages = defaultdict(list)
    for i in range(0, len(keep), 10):
        group = keep[i : i + 10]
        stages[min((group[5][0] - lo) // width, last)] += group
    return [{"min": lo + s * width, "max": hi if s == last else lo + (s + 1) * width,
             "puzzles": [[x[3], x[4], x[5], x[0]] for x in g]} for s, g in sorted(stages.items())]


def theme_entry(key, name, bands):
    """A theme's line in index.json. A stage that isn't BAND wide also gets its top: [min, sets, max]."""
    total = sum(len(b["puzzles"]) for b in bands)
    return {
        "key": key,
        "name": name,
        "puzzles": total,
        "sets": total // 10,
        "bands": len(bands),
        "min": bands[0]["min"],
        "max": bands[-1]["max"],
        "bandSets": [[b["min"], len(b["puzzles"]) // 10] + ([] if b["max"] - b["min"] == BAND else [b["max"]]) for b in bands],
    }


def piece_count(fen):
    return sum(ch in "nbrqNBRQ" for ch in fen.split()[0])


def enough_pieces(fen):
    return piece_count(fen) >= MIN_PIECES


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


def other_tab_ids(*subdirs):
    """Puzzles already in other tabs' ladders (data/<subdir>/*.json): each puzzle is in one tab only."""
    import glob
    out = set()
    for sub in subdirs:
        for f in glob.glob(os.path.join(os.path.dirname(__file__), "..", "data", sub, "*.json")):
            if f.endswith("index.json"):
                continue
            for b in json.load(open(f))["bands"]:
                out.update(p[0] for p in b["puzzles"])
    return out


def main():
    src = sys.argv[1]
    out_dir = os.path.join(os.path.dirname(__file__), "..", "data")
    os.makedirs(out_dir, exist_ok=True)
    nbands = (MAX_RATING - MIN_RATING) // BAND
    heaps = defaultdict(list)  # (theme, band) -> min-heap of (score, id, row)
    wide = defaultdict(list)  # WIDE theme -> every usable puzzle
    tops = defaultdict(list)  # (theme, band) -> candidates for bands from TOP_FROM up
    wanted = set(THEMES)

    taken = other_tab_ids("endgames", "openings")
    with open(src, newline="") as f:
        reader = csv.reader(f)
        next(reader)
        for n, row in enumerate(reader):
            if n % 1_000_000 == 0:
                print(f"  {n:,} rows", file=sys.stderr)
            if row[0] in taken:
                continue
            rating = int(row[3])
            if rating < MIN_RATING or rating >= MAX_RATING:
                continue
            plays = int(row[6])
            pop = int(row[5])
            if plays < 50 or pop < 50:
                continue
            themes = wanted.intersection(row[7].split())
            if not themes or not enough_pieces(row[1]):
                continue
            rd = int(row[4])
            if rating >= TOP_FROM and rd > TOP_MAX_RD:
                continue
            score = quality(pop, plays, rd)
            band = (rating - MIN_RATING) // BAND
            item = (score, row[0], row[1], row[2], rating, pop, plays)
            for t in themes:
                lo_r, hi_r = THEME_RANGE.get(t, DEFAULT_RANGE)
                if rating < lo_r or rating >= hi_r:
                    continue
                if t in WIDE:
                    wide[t].append((rating, pop, plays, row[0], row[1], row[2]))
                    continue
                if rating >= TOP_FROM:
                    tops[(t, band)].append(item)
                    continue
                h = heaps[(t, band)]
                if len(h) < PER_BAND:
                    heapq.heappush(h, item)
                elif score > h[0][0]:
                    heapq.heapreplace(h, item)

    index = []
    for key, name in THEMES.items():
        bands = []
        total = 0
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
            bands.append({
                "min": lo,
                "max": lo + BAND,
                "puzzles": [[i[1], i[2], i[3], i[4]] for i in items],
            })
            total += len(items)
        if key in WIDE:
            bands = wide_bands(wide[key], key)
            total = sum(len(b["puzzles"]) for b in bands)
        if total < MIN_PUZZLES_PER_THEME:
            print(f"skip {key}: only {total}", file=sys.stderr)
            continue
        with open(os.path.join(out_dir, f"{key}.json"), "w") as f:
            json.dump({"key": key, "name": name, "bands": bands}, f, separators=(",", ":"))
        index.append(theme_entry(key, name, bands))
        print(f"{key}: {total} puzzles, {len(bands)} bands", file=sys.stderr)

    with open(os.path.join(out_dir, "index.json"), "w") as f:
        json.dump({"minRating": MIN_RATING, "bandSize": BAND, "setSize": 10, "layout": 2, "themes": index}, f, indent=1)


if __name__ == "__main__":
    main()
