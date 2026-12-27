"""The pawn structures each Openings ladder is made of.

A structure lists pawns in the position to solve (after the opponent's first move):
  Wd4   a white pawn on d4          Bc67  a black pawn on c6 or c7
  !We   no white pawn on the e-file
Pawns it doesn't mention can be anywhere.

STRUCTURES are the opening's known structures, including the usual ones after common trades.
RELATED keep a recognisable part of one; they only fill stages that run out of the first kind.
Edit these and run cull_opening_structures.py to change what the ladders take.
"""

STRUCTURES = {
    "french": [
        "Wd4 We5 Bd5 Be6",  # Advance chain
        "Wd4 We4 Bd5 Be6",  # Classical, Winawer, Tarrasch before a trade
        "!Wd We5 Bd5 Be6",  # chain after ...cxd4
        "Wd4 !We Bd5 Be6",  # e5 traded by ...f6
        "Wd4 !We !Bd Be6",  # Rubinstein
        "Wd4 !We Bd5 !Be",  # Exchange
        "!Wd !We !Bc Bd5 !Be",  # Tarrasch, isolated d5
        "Wd3 We4 Bd5 Be6",  # King's Indian Attack
    ],
    "caro": [
        "Wd4 We5 Bd5 Be67",  # Advance
        "Wd4 We4 Bc6 Bd5",
        "Wd4 !We Bc6 !Bd",  # Classical
        "Wd4 !We !Bc Bd5",  # Exchange
        "!Wc Wd4 !We !Bc !Bd",  # Panov, isolated d4
        "!Wd We5 Bd5 Be6",
    ],
    "sicilian": [
        "!Wd We4 !Bc Bd6",  # Najdorf, Dragon, Scheveningen
        "!Wd We4 !Bc Bd7 Be56",  # Taimanov, Kan, Sveshnikov
        "Wd23 We4 Bc5",  # Closed, Rossolimo
        "Wd4 We5 !Bc",  # Alapin
        "!Wc Wd4 !We !Bc",  # Alapin, isolated d4
        "!Wd We5 !Bc Be6",
    ],
    "scandi": [
        "Wd234 !We Bc67 !Bd Be67",
        "Wd34 !We !Bd Be5",
    ],
    "pirc": [
        "Wd45 We4 Bd6",
        "Wd4 We45 Bd5",  # Modern with ...c6 and ...d5
        "Wd4 We5 Bd67",
        "!Wd We4 !Bd Be5",  # dxe5
        "!Wd We4 Bd6",  # ...exd4 or ...cxd4
    ],
    "alekhine": [
        "Wd4 We5 Bd67",
        "Wd4 !We Bd6",  # Exchange
        "We5 Be6",
        "Wc4 Wd5 Bd6",
        "We5 Bd5",
    ],
    "e5": [
        "We4 Be5",
        "!Wd We4 Bd67 !Be",  # Scotch and other open centres
        "Wd4 We4 !Be",
        "We5 Bd567 !Be",
        "Wd4 !We Bd5 !Be",
        "We4 !Be Bf4",  # King's Gambit
    ],
    "qgd": [
        "Wc4 Wd4 Bd5 Be6",
        "!Wc Wd4 Bd5 !Be",  # Exchange (Carlsbad)
        "Wc5 Wd4 Bd5",
        "!Wc Wd4 !Bd Be6",  # ...dxc4, Catalan
        "!Wc Wd4 Bd5 Be6",
        "!Wd !Bc Bd5 !Be",  # Tarrasch, isolated d5
    ],
    "slav": [
        "Wd4 Bc6 Bd5",
        "!Wc Wd4 Bc6 !Bd",  # ...dxc4
        "!Wc Wd4 !Bc Bd5",  # Exchange
        "Wd4 !Bc !Bd Be6",  # Semi-Slav after ...c5
    ],
    "qga": [
        "Wd4 Bc4",
        "!Wc Wd4 !Bd Be67",
        "!Wc Wd45 !Bd Be5",
        "!Wc Wd5 !Bd",
    ],
    "kid": [
        "Wc4 Wd4 Bd6",
        "Wd5 Bd6",
        "Wc4 !Wd We4 !Bd Be5",  # dxe5
        "Wc4 !Wd We4 Bd6 !Be",  # ...exd4
    ],
    "nimzo": [
        "Wc4 Wd4",
        "!Wc Wd4 Bd5",
        "!Wc Wd4 !Bd Be6",
        "Wc4 !Wd Be6",
    ],
    "grunfeld": [
        "Wd4 We4 !Bd",  # Exchange
        "Wd4 Bd5 Bg6",
        "Wd4 We23 !Bd",
        "Wd5 We4 !Bd",
        "!Wd !Bd Be7",
    ],
    "dutch": ["Bf5"],
    "benoni": [
        "Wd5 Bc5",
        "Wd5 !Bc Bd6",
    ],
    # 1.d4 openings with no section of their own (London, Colle, Trompowsky, Jobava...)
    "d4_other": [
        "Wd4 Bd5",
        "Wd4 We3 !Bd Be67",
        "Wc4 Wd4",
        "Wd4 We4",
    ],
}

RELATED = {
    "french": ["Bd5 Be6", "Wd4 Be6", "We45 Be6", "Wd4 Bd5", "We5 Bd5"],
    "caro": ["Bc6 Bd5", "Wd4 Bc6", "We45 Bc6", "Bd5 Be6", "Wd4 Bd5", "Wd4 Be6"],
    "sicilian": ["!Wd We4", "We4 Bc5"],
    "scandi": ["Wd234 !We !Bd", "!We Bc67 !Bd"],
    "pirc": ["Bd6 Bg6", "We45 Bg6", "Wd45 Bg6", "We4 Bd6", "Wd5 Bd6"],
    "alekhine": ["We5", "Wc4 Bd6", "Wd45 Bd6", "Wc4 Wd45", "Wd4 Be6", "Wd4 Bd5"],
    "e5": ["We4", "Be5"],
    "qgd": ["Bd5 Be6", "Wd4 Be6", "Wd4 Bd5", "Wc4 Be6", "Wc4 Wd4", "We3 Bd5"],
    "slav": ["Bc6 Bd5", "Wd4 Bc6", "Wd4 Be6", "Bc6 Be6", "Bd5 Be6"],
    "qga": ["Wd45 !Bd", "We4 !Bd", "Bc4", "!Wc !Bd Be6"],
    "kid": ["Wc4 Bd6", "We4 Bd6", "Bd6 Be5", "Wc4 We4", "Wd45 Bg6", "Be5 Bg6"],
    "nimzo": ["Wc34 Be6", "Wd4 Be6", "Wd4 Bd5", "Bb6 Be6", "Wc34 Wd4", "Bd5 Be6"],
    "grunfeld": ["Wd45 Bg6", "We45 Bg6", "!Bd Be7 Bg6", "We3 !Bd Bg6"],
    # ...f5 traded: the half-open f-file
    "dutch": ["Bf4", "Wd4 !Bf", "Be6 !Bf", "Bd6 !Bf", "Wc4 Wd4 Be6", "Bd5 Be6"],
    "benoni": ["Wd5", "Wc4 Bc5", "We4 Bc5 Bd6"],
    "d4_other": [],
}


def _parse(text):
    out = []
    for t in text.split():
        none = t[0] == "!"
        t = t.lstrip("!")
        file = "abcdefgh".index(t[1])
        mask = sum(1 << (file + 8 * (int(r) - 1)) for r in (t[2:] or "12345678"))
        out.append((t[0] == "B", none, mask))
    return out


_RULES = {k: [[_parse(s) for s in group[k]] for group in (STRUCTURES, RELATED)] for k in STRUCTURES}


def fit(section, white, black):
    """1: one of the section's known structures. 2: related. 0: neither. white, black: pawn bitboards."""
    for level, group in enumerate(_RULES[section], 1):
        for rule in group:
            if all(bool((black if is_black else white) & mask) != none for is_black, none, mask in rule):
                return level
    return 0
