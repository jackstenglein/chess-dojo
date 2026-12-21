#!/usr/bin/env python3
"""Build the Openings "specialty" ladders from the Lichess puzzle CSV.

You pick your specialty: one opening as White, one defence against 1.e4 and one against 1.d4.
Each choice is one ladder of tactics from real games in that opening (all its variations),
from the side you play (the solver is the side NOT to move in the puzzle FEN), in 50-point
stages from 400 to 2500 (stages from TOP_FROM up use top_band()). PER_BAND is set so a full specialty (3 ladders) is about the size
of the Endgames tab. Output goes to data/openings/.

Each puzzle is in one tab only: run build_endgames.py first; puzzles in its ladders are left
out here (and build_ladder.py leaves out these).

Usage: python3 scripts/build_openings.py /path/to/lichess_db_puzzle.csv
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
PER_BAND = 150  # 15 sets per stage; 3 ladders x 32 stages x 150 = ~14,400 puzzles per specialty

MERGE = {
    "Kings_Gambit_Accepted": "Kings_Gambit",
    "Kings_Gambit_Declined": "Kings_Gambit",
    "Danish_Gambit_Accepted": "Danish_Gambit",
    "Russian_Game": "Petrovs_Defense",
    "Vienna_Gambit_with_Max_Lange_Defense": "Vienna_Game",
}

OPEN_GAMES = [
    "Italian_Game", "Ruy_Lopez", "Scotch_Game", "Philidor_Defense", "Four_Knights_Game",
    "Kings_Gambit", "Petrovs_Defense", "Vienna_Game", "Bishops_Opening", "Kings_Pawn_Game",
    "Center_Game", "Ponziani_Opening", "Elephant_Gambit", "Three_Knights_Opening",
    "Danish_Gambit", "Kings_Knight_Opening", "Latvian_Gambit",
]
E4_OTHERS = ["Sicilian_Defense", "French_Defense", "Caro-Kann_Defense", "Scandinavian_Defense",
             "Modern_Defense", "Pirc_Defense", "Nimzowitsch_Defense", "Alekhine_Defense",
             "Owen_Defense", "St_George_Defense", "Czech_Defense"]
D4 = [
    "Queens_Pawn_Game", "Queens_Gambit_Declined", "Indian_Defense", "Slav_Defense",
    "Queens_Gambit_Accepted", "Benoni_Defense", "Kings_Indian_Defense", "Englund_Gambit",
    "Englund_Gambit_Complex", "Englund_Gambit_Declined", "Englund_Gambit_Complex_Declined",
    "Horwitz_Defense", "Dutch_Defense", "Nimzo-Indian_Defense", "Semi-Slav_Defense",
    "Rapport-Jobava_System", "Blackmar-Diemer_Gambit", "Blackmar-Diemer_Gambit_Accepted",
    "Blackmar-Diemer_Gambit_Declined", "Rat_Defense", "English_Defense", "Trompowsky_Attack",
    "Grunfeld_Defense", "Old_Indian_Defense", "Tarrasch_Defense", "Catalan_Opening",
    "Queens_Indian_Defense", "London_System", "Torre_Attack", "Mikenas_Defense",
    "Bogo-Indian_Defense", "Benko_Gambit",
]
FLANK = [
    "English_Opening", "Zukertort_Opening", "Reti_Opening", "Kings_Indian_Attack",
    "Nimzo-Larsen_Attack", "Bird_Opening", "Vant_Kruijs_Opening", "Hungarian_Opening",
    "Polish_Opening", "Grob_Opening", "Van_Geet_Opening", "Mieses_Opening", "Saragossa_Opening",
]

SLOTS = [
    ("white", "As White", "What do you open with?"),
    ("e4", "Against 1.e4", "As Black, how do you meet 1.e4?"),
    ("d4", "Against 1.d4", "As Black, how do you meet 1.d4?"),
]
# (key, slot, side the solver plays, name, moves, blurb, families)
OPTIONS = [
    ("w_e4", "white", "w", "1.e4", "1.e4", "King's pawn: open games, Sicilians, French, Caro-Kann and the rest.", OPEN_GAMES + E4_OTHERS),
    ("w_d4", "white", "w", "1.d4", "1.d4", "Queen's pawn: Queen's Gambit, Indian defences, London and friends.", D4),
    ("w_flank", "white", "w", "1.c4 / 1.Nf3", "1.c4 · 1.Nf3", "English, Réti and the other flank openings.", FLANK),
    ("b_e5", "e4", "b", "1...e5", "1.e4 e5", "Open games: Italian, Ruy Lopez, Scotch, King's Gambit, Petrov and more.", OPEN_GAMES),
    ("b_sicilian", "e4", "b", "Sicilian Defense", "1.e4 c5", "Every Sicilian: Najdorf, Dragon, Alapin, Smith-Morra and the rest.", ["Sicilian_Defense"]),
    ("b_french", "e4", "b", "French Defense", "1.e4 e6", "Solid and counterattacking: Winawer, Tarrasch, Advance, Exchange.", ["French_Defense"]),
    ("b_caro", "e4", "b", "Caro-Kann Defense", "1.e4 c6", "Rock-solid structure: Classical, Advance, Exchange, Panov.", ["Caro-Kann_Defense"]),
    ("b_pirc", "e4", "b", "Pirc / Modern", "1.e4 d6 · 1.e4 g6", "Hypermodern: let White build a centre, then hit it.", ["Pirc_Defense", "Modern_Defense"]),
    ("b_alekhine", "e4", "b", "Alekhine Defense", "1.e4 Nf6", "Provoke the pawns forward and attack them.", ["Alekhine_Defense"]),
    ("b_scandi", "e4", "b", "Scandinavian Defense", "1.e4 d5", "Hit the centre at once and get the queen out.", ["Scandinavian_Defense"]),
    ("b_qgd", "d4", "b", "Queen's Gambit Declined", "1.d4 d5 2.c4 e6", "Classical QGD, Tarrasch and Catalan structures.", ["Queens_Gambit_Declined", "Tarrasch_Defense", "Catalan_Opening"]),
    ("b_slav", "d4", "b", "Slav / Semi-Slav", "1.d4 d5 2.c4 c6", "Solid d5 with ...c6, including the Semi-Slav.", ["Slav_Defense", "Semi-Slav_Defense"]),
    ("b_qga", "d4", "b", "Queen's Gambit Accepted", "1.d4 d5 2.c4 dxc4", "Take the pawn and play for free development.", ["Queens_Gambit_Accepted"]),
    ("b_kid", "d4", "b", "King's Indian", "1.d4 Nf6 2.c4 g6", "Fianchetto and counterattack on the kingside (plus Old Indian).", ["Kings_Indian_Defense", "Old_Indian_Defense"]),
    ("b_nimzo", "d4", "b", "Nimzo / Queen's Indian", "1.d4 Nf6 2.c4 e6", "Nimzo-Indian, Queen's Indian and Bogo-Indian.", ["Nimzo-Indian_Defense", "Queens_Indian_Defense", "Bogo-Indian_Defense"]),
    ("b_grunfeld", "d4", "b", "Grünfeld Defense", "1.d4 Nf6 2.c4 g6 3.Nc3 d5", "Give White the centre, then blow it up.", ["Grunfeld_Defense"]),
    ("b_dutch", "d4", "b", "Dutch Defense", "1.d4 f5", "Grab e4 and go for the kingside.", ["Dutch_Defense"]),
    ("b_benoni", "d4", "b", "Benoni / Benko", "1.d4 Nf6 2.c4 c5", "Unbalanced pawn structures and queenside play.", ["Benoni_Defense", "Benko_Gambit"]),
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
    out_dir = os.path.join(os.path.dirname(__file__), "..", "data", "openings")
    os.makedirs(out_dir, exist_ok=True)
    nbands = (MAX_RATING - MIN_RATING) // BAND
    by_family = defaultdict(list)  # (family, side) -> option keys
    for key, _, side, _, _, _, fams in OPTIONS:
        for fam in fams:
            by_family[(fam, side)].append(key)
    heaps = defaultdict(list)
    tops = defaultdict(list)  # (option, band) -> candidates for bands from TOP_FROM up

    taken = other_tab_ids("endgames")
    with open(src, newline="") as f:
        reader = csv.reader(f)
        next(reader)
        for n, row in enumerate(reader):
            if n % 1_000_000 == 0:
                print(f"  {n:,} rows", file=sys.stderr)
            if not row[9]:
                continue
            if row[0] in taken:
                continue
            rating = int(row[3])
            if rating < MIN_RATING or rating >= MAX_RATING:
                continue
            plays, pop = int(row[6]), int(row[5])
            if plays < 50 or pop < 50:
                continue
            fam = row[9].split()[0]
            fam = MERGE.get(fam, fam)
            side = "b" if row[1].split()[1] == "w" else "w"  # FEN is before the opponent's move
            keys = by_family.get((fam, side))
            if not keys:
                continue
            rd = int(row[4])
            band = (rating - MIN_RATING) // BAND
            if rating >= TOP_FROM:
                if rd <= TOP_MAX_RD:
                    for key in keys:
                        tops[(key, band)].append((0, row[0], row[1], row[2], rating, pop, plays))
                continue
            score = quality(pop, plays, rd)
            item = (score, row[0], row[1], row[2], rating)
            for key in keys:
                h = heaps[(key, band)]
                if len(h) < PER_BAND:
                    heapq.heappush(h, item)
                elif score > h[0][0]:
                    heapq.heapreplace(h, item)

    index = []
    for key, slot, side, name, moves, blurb, _ in OPTIONS:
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
        full = f"{name} ({'White' if side == 'w' else 'Black'})"
        with open(os.path.join(out_dir, f"{key}.json"), "w") as f:
            json.dump({"key": key, "name": full, "bands": bands}, f, separators=(",", ":"))
        index.append({
            "key": key, "name": full, "opening": name, "slot": slot, "side": "white" if side == "w" else "black",
            "moves": moves, "blurb": blurb,
            "puzzles": total, "sets": total // 10, "bands": len(bands),
            "min": bands[0]["min"], "max": bands[-1]["max"],
            "bandSets": [[b["min"], len(b["puzzles"]) // 10] for b in bands],
        })
        thin = [b["min"] for b in bands if len(b["puzzles"]) < PER_BAND]
        print(f"{key}: {total} puzzles, {len(bands)} stages, thin stages {thin}", file=sys.stderr)

    with open(os.path.join(out_dir, "index.json"), "w") as f:
        json.dump({
            "minRating": MIN_RATING, "bandSize": BAND, "setSize": 10, "layout": 4,  # 4: specialty choices
            "slots": [{"key": s[0], "name": s[1], "question": s[2]} for s in SLOTS],
            "groups": [],
            "themes": index,
        }, f, indent=1)


if __name__ == "__main__":
    main()
