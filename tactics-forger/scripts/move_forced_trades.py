#!/usr/bin/env python3
"""Move rook puzzles that open with a forced rook trade from Rook Endgames to Pawn Endgames, in place.

Forced: the first move trades the last rooks (leaving only kings and pawns), and every other legal
move loses the rook. If the rook could move away or be defended the puzzle stays, even when that
loses the game: whether to trade is then a real rook endgame decision. No engine evaluation is used.

Every set keeps its size and number, so saved progress stays where it is:
  - in Pawn Endgames, each moved puzzle takes the exact slot of one of the stage's 10 least popular
    puzzles, the one closest in rating;
  - in Rook Endgames, its slot goes to an unused, popular rook puzzle of the same stage (the rules of
    swap_unpopular.py) that doesn't open with a rook trade, the closest in rating.
Run it again after build_endgames.py.

Needs python-chess (and zstandard for a .zst file).
Usage: python3 scripts/move_forced_trades.py /path/to/lichess_db_puzzle.csv[.zst]
"""
import glob
import json
import os
import sys
from collections import defaultdict

import chess

sys.path.insert(0, os.path.dirname(__file__))
import build_endgames as B  # noqa: E402
import swap_unpopular as S  # noqa: E402

VALUE = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}


def only_pawns(board):
    return not any(p.piece_type not in (chess.KING, chess.PAWN) for p in board.piece_map().values())


def start(fen, moves):
    """The position to solve (after the opponent's first move) and the solution's moves."""
    board = chess.Board(fen)
    line = [chess.Move.from_uci(m) for m in moves.split()]
    board.push(line[0])
    return board, line[1:]


def opens_with_trade(fen, moves):
    board, line = start(fen, moves)
    if only_pawns(board) or len(line) < 2 or board.piece_type_at(line[0].to_square) != chess.ROOK:
        return False
    for m in line[:2]:
        board.push(m)
    return only_pawns(board)


def loses_rook(board, move):
    """After this move, can the opponent win a rook for less than a rook?"""
    me, board = board.turn, board.copy()
    if board.piece_type_at(move.to_square) in (chess.ROOK, chess.QUEEN):
        return False
    board.push(move)
    if not board.pieces(chess.ROOK, me):
        return True
    for reply in board.legal_moves:
        if board.piece_type_at(reply.to_square) != chess.ROOK:
            continue
        after = board.copy()
        cost = VALUE[after.piece_type_at(reply.from_square)]
        after.push(reply)
        if cost < VALUE[chess.ROOK] or not any(m.to_square == reply.to_square for m in after.legal_moves):
            return True
    return False


def forced_trade(fen, moves):
    if not opens_with_trade(fen, moves):
        return False
    board, line = start(fen, moves)
    return all(loses_rook(board, m) for m in board.legal_moves if m != line[0])


def main():
    root = os.path.join(os.path.dirname(__file__), "..", "data")
    paths = {k: os.path.join(root, "endgames", f"{k}.json") for k in ("rookEndgame", "pawnEndgame")}
    ladders = {k: json.load(open(p)) for k, p in paths.items()}
    rook, pawn = ({b["min"]: b["puzzles"] for b in ladders[k]["bands"]} for k in paths)

    moving = {lo: [p for p in ps if forced_trade(p[1], p[2])] for lo, ps in rook.items()}
    moving = {lo: ps for lo, ps in moving.items() if ps}
    print("forced trades:", sum(map(len, moving.values())), file=sys.stderr)

    used = set()  # puzzles already used anywhere: no replacement may be one of these
    for f in glob.glob(os.path.join(root, "**", "*.json"), recursive=True):
        d = json.load(open(f))
        for b in d.get("bands", []) if isinstance(d, dict) else []:
            used.update(p[0] for p in b.get("puzzles", []) if isinstance(p, list))

    pawn_ids = {p[0] for lo in moving for p in pawn[lo]}
    pawn_pop, cands = {}, defaultdict(list)
    for row in S.rows(sys.argv[1]):
        if row[0] in pawn_ids:
            pawn_pop[row[0]] = (int(row[5]), int(row[6]))
        rating = int(row[3])
        lo = B.MIN_RATING + (rating - B.MIN_RATING) // B.BAND * B.BAND
        if lo not in moving or row[0] in used:
            continue
        pop, plays, themes = int(row[5]), int(row[6]), set(row[7].split())
        if pop < S.GOOD_POP or plays < S.GOOD_PLAYS or not {"endgame", "rookEndgame"} <= themes or themes & B.MATES:
            continue
        if B.few_pieces(row[1]) and int(row[4]) <= B.TOP_MAX_RD:
            cands[lo].append([row[0], row[1], row[2], rating])

    taken = set()
    for lo, puzzles in moving.items():
        # Puzzles no longer in the Lichess file count as least popular.
        weakest = sorted(pawn[lo], key=lambda p: pawn_pop.get(p[0], (-1000, 0)))[:10]
        for p in puzzles:
            pool = sorted((c for c in cands[lo] if c[0] not in taken), key=lambda c: (abs(c[3] - p[3]), c[0]))
            new = next(c for c in pool if not opens_with_trade(c[1], c[2]))
            taken.add(new[0])
            rook[lo][rook[lo].index(p)] = new
            out = min(weakest, key=lambda w: abs(w[3] - p[3]))
            weakest.remove(out)
            pawn[lo][pawn[lo].index(out)] = p
            print(f"{lo}: {p[0]} ({p[3]}) to Pawn, replacing {out[0]} ({out[3]}, popularity "
                  f"{pawn_pop.get(out[0], ('gone',))[0]}); Rook gets {new[0]} ({new[3]})")

    for k, p in paths.items():
        with open(p, "w") as f:
            json.dump(ladders[k], f, separators=(",", ":"))


if __name__ == "__main__":
    main()
