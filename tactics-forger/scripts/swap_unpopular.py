#!/usr/bin/env python3
"""Swap out unpopular puzzles, in place.

A puzzle is swapped when its Lichess popularity is below MIN_POP (or it is no longer in the
Lichess file). Its replacement is a puzzle the same ladder would take (same rules as the build
scripts: theme and rating range for Tactics, opening family and side for Openings, themes and
few pieces for Endgames; rating deviation at most TOP_MAX_RD from TOP_FROM up), in the same
50-point stage, with popularity at least GOOD_POP and at least GOOD_PLAYS plays (or, where a
stage has run out of those, at least OK_POP and OK_PLAYS), and the closest rating (then the most
popular). It takes the old puzzle's exact slot, so every set keeps its size
and number and saved progress stays where it is. A replacement is never already anywhere in the
app (each puzzle in one tab only). A puzzle with no good replacement stays.

Writes swap_unpopular_log.csv next to the Lichess file. --dry-run writes only the log.

Usage: python3 scripts/swap_unpopular.py /path/to/lichess_db_puzzle.csv[.zst] [--dry-run]
"""
import csv
import glob
import importlib.util
import io
import json
import os
import sys
from collections import defaultdict

MIN_POP = 80  # swap puzzles less popular than this
GOOD_POP = 90  # replacements at least this popular
GOOD_PLAYS = 1000  # and played at least this often
OK_POP = 80  # fallback when a stage has no good replacement left
OK_PLAYS = 200

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")


def load_module(name):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, f"{name}.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


L, O, E = load_module("build_ladder"), load_module("build_openings"), load_module("build_endgames")
TOP_FROM, TOP_MAX_RD = L.TOP_FROM, L.TOP_MAX_RD


def ladder_files(sub):
    d = os.path.join(DATA, sub) if sub else DATA
    return sorted(f for f in glob.glob(os.path.join(d, "*.json")) if not f.endswith(("index.json", "layout-v1.json")))


def rows(src):
    if src.endswith(".zst"):
        import zstandard
        fh = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(open(src, "rb"), read_across_frames=True), encoding="utf-8", newline="")
    else:
        fh = open(src, newline="", encoding="utf-8")
    reader = csv.reader(fh)
    next(reader)
    yield from reader


def main():
    src, dry = sys.argv[1], "--dry-run" in sys.argv
    docs = {}  # file -> (tab, doc)
    for tab, sub in (("tactics", ""), ("openings", "openings"), ("endgames", "endgames")):
        for f in ladder_files(sub):
            docs[f] = (tab, json.load(open(f, encoding="utf-8")))
    everywhere = {p[0] for _, d in docs.values() for b in d["bands"] for p in b["puzzles"]}

    # Pass 1: popularity of every puzzle in the app.
    pop = {}
    for row in rows(src):
        if row[0] in everywhere:
            pop[row[0]] = int(row[5])
    weak = {pid for pid in everywhere if pop.get(pid, -1) < MIN_POP}
    need = defaultdict(list)  # (file, band_min) -> [(index, puzzle)]
    for f, (_, d) in docs.items():
        for b in d["bands"]:
            for i, p in enumerate(b["puzzles"]):
                if p[0] in weak:
                    need[(f, b["min"])].append((i, p))
    print(f"puzzles to swap: {sum(len(v) for v in need.values())} ({len(weak)} unique)", file=sys.stderr)

    # Which ladders each CSV row could fill.
    key_of = {f: d["key"] for f, (_, d) in docs.items()}
    tac = {key_of[f]: f for f, (t, _) in docs.items() if t == "tactics"}
    ops = {key_of[f]: f for f, (t, _) in docs.items() if t == "openings"}
    egs = {key_of[f]: f for f, (t, _) in docs.items() if t == "endgames"}
    by_family = defaultdict(list)
    for key, _, side, _, _, _, fams in O.OPTIONS:
        if key in ops:
            for fam in fams:
                by_family[(fam, side)].append(ops[key])
    eg_low = [(egs[k], test) for k, _, _, test in E.LADDERS if k in egs]
    eg_top = [(egs[k], E.TOP_LADDERS.get(k) or E.TOP_DEFAULT(k)) for k in egs]

    cands = defaultdict(list)  # (file, band_min) -> [(rating, pop, plays, id, fen, moves)]
    for row in rows(src):
        pid = row[0]
        if pid in everywhere:
            continue
        rating, rd, p, plays = int(row[3]), int(row[4]), int(row[5]), int(row[6])
        if p < OK_POP or plays < OK_PLAYS or not (L.MIN_RATING <= rating < L.MAX_RATING):
            continue
        band = (rating - L.MIN_RATING) // L.BAND * L.BAND + L.MIN_RATING
        top = band >= TOP_FROM
        if top and rd > TOP_MAX_RD:
            continue
        themes = set(row[7].split())
        targets = []
        for t in themes & tac.keys():
            lo, hi = L.THEME_RANGE.get(t, L.DEFAULT_RANGE)
            if lo <= rating < hi:
                targets.append(tac[t])
        if row[9]:
            fam = row[9].split()[0]
            fam = O.MERGE.get(fam, fam)
            side = "b" if row[1].split()[1] == "w" else "w"
            targets += by_family.get((fam, side), [])
        if "endgame" in themes and E.few_pieces(row[1]):
            targets += [f for f, test in (eg_top if top else eg_low) if test(themes)]
        for f in targets:
            if (f, band) in need:
                cands[(f, band)].append((rating, p, plays, pid, row[1], row[2]))

    # Endgames first, then Openings, then Tactics (the order the tabs claim puzzles in).
    used = set(everywhere)
    swapped, kept, log = 0, [], []
    order = {"endgames": 0, "openings": 1, "tactics": 2}
    for (f, bmin) in sorted(need, key=lambda k: (order[docs[k[0]][0]], k)):
        band = next(b for b in docs[f][1]["bands"] if b["min"] == bmin)
        pool = cands.get((f, bmin), [])
        for i, old in need[(f, bmin)]:
            best = None
            for good in (lambda c: c[1] >= GOOD_POP and c[2] >= GOOD_PLAYS, lambda c: True):
                best = min((c for c in pool if c[3] not in used and good(c)),
                           key=lambda c: (abs(c[0] - old[3]), -c[1], -c[2], c[3]), default=None)
                if best:
                    break
            if not best:
                kept.append((key_of[f], bmin, old[0], pop.get(old[0])))
                continue
            used.add(best[3])
            band["puzzles"][i] = [best[3], best[4], best[5], best[0]]
            log.append((docs[f][0], key_of[f], bmin, old[0], old[3], pop.get(old[0]), best[3], best[0], best[1], best[2]))
            swapped += 1

    print(f"swapped {swapped}; kept {len(kept)} (no good replacement)", file=sys.stderr)
    log_path = os.path.join(os.path.dirname(os.path.abspath(src)), "swap_unpopular_log.csv")
    print(f"log: {log_path}", file=sys.stderr)
    with open(log_path, "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo)
        w.writerow(["tab", "ladder", "stage", "old_id", "old_rating", "old_popularity", "new_id", "new_rating", "new_popularity", "new_plays"])
        w.writerows(log)
        for k in kept:
            w.writerow(["kept", k[0], k[1], k[2], "", k[3], "", "", "", ""])
    if dry:
        return
    for f, (_, d) in docs.items():
        if any(k[0] == f for k in need):
            with open(f, "w", encoding="utf-8") as out:
                json.dump(d, out, separators=(",", ":"))


if __name__ == "__main__":
    main()
