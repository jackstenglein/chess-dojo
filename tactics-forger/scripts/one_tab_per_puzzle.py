#!/usr/bin/env python3
"""Make every puzzle belong to one tab: Endgames first, then Openings, then Tactics.

A puzzle in an Endgames ladder stays there and is taken out of Openings and Tactics; a puzzle
in an Openings ladder (and not Endgames) is taken out of Tactics. Each removed puzzle is
replaced by the next-best puzzle for the same ladder and stage, picked with that build
script's rules, so every stage keeps its size and saved stars stay on the same sets:
  - stages below TOP_FROM: the build script's quality score (popularity, plays, deviation);
  - stages from TOP_FROM: rating deviation at most TOP_MAX_RD, most popular, then most played.
A replacement is never a puzzle that's already in the ladder or in an earlier tab. If a stage
runs out of replacements, it keeps the shared puzzle (reported at the end).

Usage: python3 scripts/one_tab_per_puzzle.py /path/to/lichess_db_puzzle.csv
"""
import csv
import glob
import heapq
import importlib.util
import json
import os
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")


def load_module(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, f"{name}.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


L, O = load_module("build_ladder"), load_module("build_openings")
TOP_FROM, TOP_MAX_RD = L.TOP_FROM, L.TOP_MAX_RD


def ladder_files(sub):
    d = os.path.join(DATA, sub) if sub else DATA
    return sorted(f for f in glob.glob(os.path.join(d, "*.json")) if not f.endswith(("index.json", "layout-v1.json")))


def ids_of(files):
    out = set()
    for f in files:
        for b in json.load(open(f))["bands"]:
            out.update(p[0] for p in b["puzzles"])
    return out


def main():
    src = sys.argv[1]
    tactics, openings, endgames = ladder_files(""), ladder_files("openings"), ladder_files("endgames")
    endgame_ids = ids_of(endgames)
    opening_ids_now = ids_of(openings)

    # What each file loses: openings lose endgame puzzles; tactics lose endgame and opening ones
    # (the openings' own replacements are checked again after they're picked).
    plan = {}  # file -> {"tab", "doc", "drop": {band_min: set(ids)}}
    for tab, files, gone in (("openings", openings, endgame_ids), ("tactics", tactics, endgame_ids | opening_ids_now)):
        for f in files:
            doc = json.load(open(f))
            drop = {b["min"]: {p[0] for p in b["puzzles"] if p[0] in gone} for b in doc["bands"]}
            drop = {k: v for k, v in drop.items() if v}
            if drop:
                plan[f] = {"tab": tab, "doc": doc, "drop": drop}
    need = {(f, m): len(ids) for f, p in plan.items() for m, ids in p["drop"].items()}
    print(f"files to fix: {len(plan)}, puzzles to replace: {sum(need.values())}", file=sys.stderr)

    # Which (file, band) each CSV row could fill. Tactics: by theme; openings: by family and side.
    tac_keys = {os.path.basename(f)[:-5]: f for f in plan if plan[f]["tab"] == "tactics"}
    op_keys = {os.path.basename(f)[:-5]: f for f in plan if plan[f]["tab"] == "openings"}
    by_family = defaultdict(list)
    for key, _, side, _, _, _, fams in O.OPTIONS:
        if key in op_keys:
            for fam in fams:
                by_family[(fam, side)].append(op_keys[key])
    in_file = {f: ids_of([f]) for f in plan}
    # Popularity and plays are only needed to order the stages from TOP_FROM up.
    top_ids = {x[0] for f, p in plan.items() for b in p["doc"]["bands"] if b["min"] >= TOP_FROM for x in b["puzzles"]}
    keep = 3  # candidates kept per open slot, for the ones that turn out to be taken
    heaps = defaultdict(list)
    stats = {}  # id -> (pop, plays) for puzzles in top bands, to order them like the build does

    with open(src, newline="") as fh:
        reader = csv.reader(fh)
        next(reader)
        for n, row in enumerate(reader):
            if n % 1_000_000 == 0:
                print(f"  {n:,} rows", file=sys.stderr)
            pid, rating, rd, pop, plays = row[0], int(row[3]), int(row[4]), int(row[5]), int(row[6])
            if pid in top_ids:
                stats[pid] = (pop, plays)
            if plays < 50 or pop < 50:
                continue
            band = (rating - L.MIN_RATING) // L.BAND * L.BAND + L.MIN_RATING
            targets = []
            themes = set(row[7].split())
            for t in themes & tac_keys.keys():
                lo, hi = L.THEME_RANGE.get(t, L.DEFAULT_RANGE)
                if lo <= rating < hi:
                    targets.append(tac_keys[t])
            if row[9] and by_family:
                fam = row[9].split()[0]
                fam = O.MERGE.get(fam, fam)
                side = "b" if row[1].split()[1] == "w" else "w"
                targets += by_family.get((fam, side), [])
            for f in targets:
                k = (f, band)
                if k not in need or pid in in_file[f]:
                    continue
                if band >= TOP_FROM:
                    if rd > TOP_MAX_RD:
                        continue
                    score = (pop, plays)
                else:
                    score = (L.quality(pop, plays, rd), 0)
                item = (score, pid, row[1], row[2], rating)
                h = heaps[k]
                if len(h) < need[k] * keep + 20:
                    heapq.heappush(h, item)
                elif item > h[0]:
                    heapq.heapreplace(h, item)

    def order(f, band_min, puzzles):
        if band_min >= TOP_FROM:
            # Rating order; the same rating stays most popular, then most played.
            return sorted(puzzles, key=lambda p: (p[3], -stats.get(p[0], (0, 0))[0], -stats.get(p[0], (0, 0))[1], p[0]))
        return sorted(puzzles, key=lambda p: (p[3], p[0]))

    kept_shared = []
    replaced = 0
    taken = {"openings": set(), "tactics": set()}
    # Openings first: their replacements become off-limits for Tactics.
    for tab in ("openings", "tactics"):
        off_limits = endgame_ids if tab == "openings" else endgame_ids | ids_of(openings)
        for f, p in plan.items():
            if p["tab"] != tab:
                continue
            used = set(in_file[f])
            for b in p["doc"]["bands"]:
                drop = p["drop"].get(b["min"])
                if not drop and tab == "tactics":
                    # Opening replacements may have made more puzzles shared.
                    drop = {x[0] for x in b["puzzles"] if x[0] in off_limits}
                if not drop:
                    continue
                cands = sorted(heaps.get((f, b["min"]), []), reverse=True)
                fill = []
                for item in cands:
                    if len(fill) == len(drop):
                        break
                    pid = item[1]
                    if pid in used or pid in off_limits:
                        continue
                    used.add(pid)
                    if b["min"] >= TOP_FROM:
                        stats[pid] = item[0]
                    fill.append([pid, item[2], item[3], item[4]])
                short = len(drop) - len(fill)
                keep_back = sorted(drop)[:short] if short else []
                kept_shared += [(os.path.basename(f), b["min"], x) for x in keep_back]
                gone = drop - set(keep_back)
                rest = [x for x in b["puzzles"] if x[0] not in gone]
                b["puzzles"] = order(f, b["min"], rest + fill)
                replaced += len(fill)
            if tab == "openings":
                with open(f, "w") as out:
                    json.dump(p["doc"], out, separators=(",", ":"))
        if tab == "tactics":
            for f, p in plan.items():
                if p["tab"] == "tactics":
                    with open(f, "w") as out:
                        json.dump(p["doc"], out, separators=(",", ":"))

    # Tactics files that only became shared through opening replacements.
    final_off = endgame_ids | ids_of(openings)
    leftovers = [(os.path.basename(f), x) for f in tactics for x in ids_of([f]) & final_off]
    print(f"replaced {replaced} puzzles; kept {len(kept_shared)} shared (no replacement); tactics still shared: {len(leftovers)}", file=sys.stderr)
    for k in kept_shared[:20]:
        print("  kept", *k, file=sys.stderr)


if __name__ == "__main__":
    main()
