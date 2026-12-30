// id | rating | theme | position | moves to picture | the tactic and what follows | the mate it ends in, if smothered or back-rank. Made by tools/frozen-*. From Lichess puzzles and their games.
const FROZEN=[
`EDmbR|627|Back-rank mate|6k1/p1Q2ppp/8/pq3n2/8/P4N2/1B3PPP/4r1K1 w - -|f3e1 b5b2|c7d8|Back-rank mate
HR2E0|637|Hanging piece|2k2b1r/ppp1q1p1/7p/5p2/3rp3/4B3/PPQ2PPP/RN2R1K1 b - -|e7b4 e3d4|b4e1|Back-rank mate
vMHiB|641|Mate in 1|1kbB4/5N2/1R6/2pP4/1pP1B3/1PbK4/q2N4/8 b - -|b8a7 f7d6|a2d2
620Zh|643|Back-rank mate|5rk1/pp2qr1p/1b1p2p1/4pP2/3P2Q1/2B5/PPP3PP/3R1R1K b - -|f7f5 d4e5|f5f1 d1f1 f8f1|Back-rank mate
adJlP|652|Discovered attack|5r1k/7p/p5p1/8/5N1P/P1P3P1/5R2/3r2K1 w - -|g1g2 d1c1|f4g6 h7g6 f2f8
HFUzN|664|Discovered attack|r5k1/pbp2p2/1p1q1Pp1/4r3/2pP1Q2/2P4P/PP3KP1/4R3 w - -|e1e5 c7c5|e5e8 a8e8 f4d6
ChZeL|667|Back-rank mate|3r1rk1/p4bpp/1p3p2/8/3q4/PP1n1P1Q/2B3PP/3R1R1K b - -|d3f2 f1f2|d4d1 c2d1 d8d1 f2f1 d1f1|Back-rank mate
YZxtN|676|Fork|7b/1p5p/3R2pk/1b6/3P4/1B3P2/5KPP/8 b - -|h8g7 d6b6|g7d4 f2e1 d4b6
jBv4O|677|Kingside attack|3r1rk1/b4p1p/pq4p1/1p6/2p1N3/P1P3P1/1P2RP1P/1Q2R1K1 w - -|b1c1 f8e8|e4f6 b6f6 e2e8
YqpVh|677|Hanging piece|6k1/2p1r2p/5npb/3p4/1B1P4/4qPP1/4N2P/1R1QK2R b K -|e3f3 b4e7|f3h1 e2g1 h1g1
7ASS7|680|Skewer|8/k1p5/pb3Q2/6p1/Pp6/6KP/1P4P1/1r6 b - -|b6e3 g3f3|b1f1 f3e3 f1f6
KwvTk|680|Skewer|8/8/R7/5k2/8/1KP5/8/5r2 b - -|f1e1 a6b6|e1b1 b3c4 b1b6
yboyd|686|Skewer|5R2/8/8/4k1p1/7p/7P/5P1K/5r2 w - -|h2g2 f1e1|f8e8 e5f5 e8e1
z4E7Q|691|Mate in 2|r2r2k1/5pp1/p7/1p2PpP1/5P2/P4K2/1PR5/7R w - -|c2h2 g7g6|h2h8 g8g7 h1h7
BKLTK|699|Mate in 1|r2r2k1/pb3ppp/1p2pb2/3q4/1P1B1P2/P4N2/4B1PP/2RQ1RK1 b - -|f6d4 f3d4|d5g2
oLX2c|706|Mate in 2|b2r3r/p1k3pp/5p2/5N2/1R6/P1P5/5PPP/4R1K1 b - -|h8e8 e1e8|d8d1 e8e1 d1e1|Back-rank mate
CTfBx|719|Hanging piece|r1bq2kr/pp2b2p/2n3pQ/4p3/4P3/2PB1N2/P4PP1/R1B1K2R w KQ -|d3c4 c8e6|c4e6
LgAeA|728|Kingside attack|r1b2k2/pp3p1p/3q2p1/2p5/n2b4/PR1P3P/B1PQRPP1/6K1 w - -|d2h6 f8g8|e2e8 d6f8 e8f8|Back-rank mate
oThy1|730|Sacrifice|r3k2r/2qpn1pp/4p3/1P6/2n2Q2/P1P3P1/7P/2KR1R2 w kq -|f4f7 e8d8|f7f8 h8f8 f1f8|Back-rank mate
FiWrU|734|Discovered attack|r1bq3r/5pk1/p2b2p1/1p1p1P2/2p4p/P1P1PQ2/1PBP2PP/R1B2RK1 b - -|g6g5 f3d5|d6h2 g1h2 d8d5
hwDMl|753|Mate in 1|3rr1k1/p5pp/2Q5/1p4q1/4Pp2/P1B2PnP/1P3KP1/2RR4 w - -|d1d5 d8d5|c6e8|Back-rank mate
PAJPm|760|Kingside attack|6k1/ppp2ppp/2nb4/8/3P1pQ1/1PP2N1P/P1qBr1P1/5RK1 w - -|d2f4 d6f4|g4c8 c6d8 c8d8 e2e8 d8e8|Back-rank mate
cVo2S|764|Sacrifice|r3r3/pp2q1kp/2n3p1/8/1b3n2/1Q1P4/PPP2PPP/RNB2RK1 b - -|e7e1 c1f4|e1f1 g1f1 e8e1|Back-rank mate
f2YRI|764|Mate in 2|1k4r1/2pp3p/Qp6/3bq3/8/2PK2p1/5rB1/R7 w - -|a6a7 b8c8|a7a8 d5a8 a1a8|Back-rank mate
fhYkQ|764|Pin|8/5k2/2p2n1p/5p2/2P5/1P6/K2p4/2qB2Q1 w - -|b3b4 c1c4|d1b3 c4b3 a2b3
M2mir|768|Mate in 1|r1bq3r/pp1k1ppp/5n2/3pn3/1b6/2N5/PPP1QPPP/R1B1KB1R w KQ -|e2e5 h8e8|f1b5
oKnKw|775|Hanging piece|3r1rk1/pp4bp/2n2pp1/q1P1Pb2/2P5/1Q2PN2/PB4PP/RN2R1K1 b - -|c6e5 f3e5|a5e1|Back-rank mate
ieLNI|780|Pin|2r1k2r/p1B3pp/1p3p2/1b6/3P4/P3P3/1P1bNPPP/3R1K1R b k -|c8c7 d1d2|c7c1 d2d1 c1d1|Back-rank mate
3c2fJ|782|In-between move|r2qkb1r/1p2pppp/p1n5/8/3P1BP1/5b2/PP2B2P/R2QK2R w KQkq -|e2f3 d8d4|f3c6 b7c6 d1d4
KfSgQ|782|Kingside attack|r3r1k1/4qpp1/p6p/1p1pn3/2pPn1b1/2P5/PPQN1PPP/RB2R1K1 w - -|d4e5 e4d2|c2h7 g8f8 h7h8|Back-rank mate
bkWnP|784|X-ray|r2r2k1/p2q1ppp/8/2QR4/1PP5/P7/5PPP/R5K1 b - -|d7g4 a1d1|g4d1 d5d1 d8d1|Back-rank mate
IuFPs|785|Skewer|8/7p/p6R/6B1/4bPkP/KP6/P5r1/8 b - -|e4b1 h6a6|g2a2 a3b4 a2a6
wOx0F|785|Fork|8/4kp2/3np1p1/1p1p3p/3N1P2/1R6/r1P3PP/6K1 w - -|c2c3 a2a5|d4c6 e7f6 c6a5
m6cQE|786|Sacrifice|5rk1/1p4pp/pq2R3/8/1P1r4/PQ6/5PPP/R5K1 b - -|d4d1 a1d1|b6f2 g1h1 f2f1 d1f1 f8f1|Back-rank mate
CHy9I|789|Kingside attack|Q4rk1/pbqnb1pp/1p2N3/5p2/3P4/3B4/PP3PPP/R1B2RK1 b - -|c7c6 e6f8|c6g2
F8mVM|789|Fork|rbb2rk1/p3N2p/5pp1/1R2n3/1P1nPB1P/P5Q1/2P2PP1/6K1 b - -|g8h8 f4e5|d4e2 g1h1 e2g3
jtV5d|789|Sacrifice|1r4k1/p1p2pp1/2p4p/3PB2P/1q2p3/3b4/R4PP1/K1Q4R b - -|c6d5 c1c7|b4b1 h1b1 b8b1|Back-rank mate
vfKzg|789|Mate in 2|1k3r2/1pp5/p3rBQ1/5R1p/2P1p3/1P6/P3q1PP/5R1K b - -|e6f6 f5f6|e2f1 f6f1 f8f1|Back-rank mate
iifJW|789|Deflection|2r2k2/pp2Rppp/2q5/8/1P6/P7/5PPP/4Q1K1 w - -|e7e3 c6c1|e3e8 c8e8 e1c1
S5SVN|790|Kingside attack|r1bqr1k1/ppp2p2/3p2pb/6N1/5Q2/P2B3P/1PP5/R3K1R1 w Q -|d3e2 e8e5|f4f7 g8h8 f7h7
SM9RF|792|Back-rank mate|1k1r4/pp4Rp/8/4Q3/3n1P2/7b/PPP4P/2K5 b - -|b8a8 e5c7|d4e2 c1b1 d8d1|Back-rank mate
Wrey0|793|Fork|8/6p1/kp1N1p2/3rp1p1/6Pn/B3P2P/2R2P2/6K1 b - -|h4f3 g1g2|f3e1 g2f1 e1c2
4oZYM|795|Hanging piece|8/6P1/4b3/4B1K1/8/7p/6k1/8 b - -|e6d5 e5h2|g2h2 g7g8r d5g8
jO7f8|795|Remove the defender|8/1k6/2p5/1p1b2p1/4r3/P3K2p/1P5R/4B3 w - -|e3d3 e4h4|e1h4 g5h4 h2h3
fcUE6|795|Skewer|8/4rkp1/pp5p/3K4/1b1B1PPP/8/P7/3R4 b - -|b6b5 d4e5|e7d7 d5e4 d7d1
IXyqT|796|In-between move|8/p1p1kp2/5q2/2b2b2/P3P3/1P5P/3P2QP/5R1K b - -|f5e4 f1f6|e4g2 h1g2 e7f6
7gkHr|798|Fork|r5k1/pp3p1p/6p1/q3N3/4n1Q1/bP2P1P1/P4P1P/1R1R2K1 b - -|e4c3 g4f4|c3e2 g1g2 e2f4
7XMPq|798|Discovered attack|3r2k1/1p3pp1/p6p/8/2Pq4/1P1pR3/P2Q1PPP/6K1 w - -|g1f1 d4f4|e3e8 d8e8 d2f4
y0aHl|800|Mate in 1|r4rk1/1b2ppbp/p1n3p1/1p1qP3/8/P4N1P/1PPBB1P1/R2Q1RK1 b - -|c6e5 f3e5|d5g2
41Y85|805|Hanging piece|4r3/1bq2k1Q/1p1p2p1/1PpPp3/2P1n3/6nP/4B1P1/2R3K1 b - -|f7f6 h7c7|g3e2 g1h2 e2c1
PTJuQ|810|Remove the defender|1b6/ppq2kp1/2p3p1/2Pp2p1/PP1P4/6NP/5PP1/4Q1K1 b - -|c7f4 e1e3|f4e3 f2e3 b8g3
dsZvI|821|Skewer|2kbr3/7R/2p1p3/PpP1Pp2/5K2/1B5P/1P6/8 b - -|d8a5 h7h6|a5d2 f4f3 d2h6
KvxX4|822|Hanging piece|r7/pp3rkp/4Q1p1/3pPP2/8/2p5/Pq4PP/R4R1K b - -|f7f5 f1f5|b2a1 f5f1 a1f1|Back-rank mate
w4nxL|832|Discovered attack|r5k1/pp3p1p/4b1p1/2qPQ3/8/P7/1P4PP/R4R1K b - -|e6d5 a1d1|d5g2 h1g2 c5e5
1iAlc|833|In-between move|r1bqk2r/pp3p1p/6p1/1B1pb3/8/2N1P1P1/PP3PP1/R2QK2R b KQkq -|e8f8 d1d5|e5c3 b2c3 d8d5
KTBhy|835|Smothered mate|r2qnrk1/2pn2bp/bp1p2p1/3P1p2/1PP1p3/4P2P/3NNPPB/2RQKB1R b K -|d7e5 b4b5|e5d3|Smothered mate
RmTWM|840|X-ray|1k3r2/5Pr1/4p3/4P3/1pqP1Q2/2p1KN1R/5P2/8 w - -|h3h8 g7f7|h8f8 f7f8 f4f8
oHGyC|841|Hanging piece|2r2rk1/2q1b1p1/p3Nn1p/1p6/4b3/1P2P3/PQ3PPP/R1BR2K1 b - -|c7c2 e6f8|c2d1|Back-rank mate
ToR03|844|Sacrifice|r1b1r1k1/pp3ppp/2p5/4q3/2Q5/NPP4P/P5P1/2R2RK1 w - -|c4f7 g8h8|f7f8 e8f8 f1f8|Back-rank mate
clT1z|850|Back-rank mate|8/1b4pk/p4p1p/1p2p3/2rnP3/1B1N1P2/Q5PP/7K b - -|c4c3 d3c5|c3c1 b3d1 c1d1|Back-rank mate
Vsamm|856|Hanging piece|r1r1b1k1/6p1/2p1p2p/pqN1Pn2/3p4/7Q/PPP2PPP/1R2R1K1 w - -|c5e6 e8f7|h3f5 f7e6 f5e6
k685y|862|Mate in 1|2R5/p2k2p1/p1R1p2p/3pP3/3P4/1P6/6PP/1q4K1 w - -|c6c1 b1b3|c1c7
Og4Rs|864|Mate in 2|r2q1kr1/5pp1/p2P1n1p/1pP1P2b/5P2/PBB5/2Q3P1/R4R1K b - -|f6g4 c3d4|d8h4 h1g1 h4h2
bVjNr|866|X-ray|4r1k1/2q2pp1/3p1nnp/p2Pp3/RrP1P3/1N1QPN1P/6P1/1R4K1 w - -|b1a1 c7c4|d3c4 b4c4 a4c4
25cID|866|Attraction|r2r4/pQ6/1p1pk3/5p2/5P2/8/PRP1n1PP/5R1K b - -|d8h8 f1e1|h8h2 h1h2 a8h8 b7h7 h8h7
yMhDS|868|Kingside attack|r1bq1rk1/3p1pp1/pb1P4/1p2R1p1/6Q1/1BN5/PP3PPP/R1B3K1 b - -|d8f6 g4g5|f6f2 g1h1 f2f1|Back-rank mate
dtthL|872|Mate in 1|6k1/4p2p/pr1pNp2/1r1n1Pp1/8/7P/4Q1PK/8 w - -|e2h5 d5f4|h5e8|Back-rank mate
lUH8n|872|Double check|r4rk1/p1q1p2p/2p3p1/2pp2Nn/6P1/1PNP4/P1P3Pb/R1B1QR1K b - -|h5g3 h1h2|g3f1 h2g1 c7h2
RhNKv|873|Deflection|1r3bk1/p4ppp/1q1P4/4P3/nr6/1p3RP1/2QN3P/1K1R4 w - -|c2c7 b6b5|c7f7 g8h8 f7f8 b8f8 f3f8|Back-rank mate
S3nrb|875|In-between move|r3k2r/pp3pp1/2n1pq1p/8/3b4/5NP1/PP3PBP/R2Q1RK1 w kq -|f3d4 f6d4|g2c6 b7c6 d1d4
5SnUD|877|Fork|r3qBk1/ppp2ppp/3p4/3P4/2B3n1/2N2N2/PP3bPP/R2QR2K b - -|f2e1 f3e1|g4f2 h1g1 f2d1
P9Jmm|879|Fork|Q3kb1r/p1q2pp1/2r1p2p/3p4/8/1PP3P1/P2N2PP/R4RK1 b k -|c7c8 a8a7|f8c5 a7c5 c6c5
BWU5u|881|Discovered attack|r3r1k1/pppbnpp1/3q3p/8/3b4/3B1N1P/PPPQ1PP1/R3R1K1 w - -|f3d4 d6d4|d3h7 g8h7 d2d4
AZt8d|884|Pin|5r2/Rk1r2pb/1Bp4p/6bP/6P1/8/1PPNR3/2K5 b - -|b7b6 a7d7|f8f1 e2e1 f1e1|Back-rank mate
yqurd|887|Smothered mate|6rk/pp4pp/8/8/2NQ4/1q1P3P/1P1K4/8 w - -|c4e5 b3b5|e5f7|Smothered mate
W3RHA|890|Skewer|r5k1/6p1/p2pP2p/3P4/4Q3/1nqB4/2P2r2/1K1R3R w - -|b1a2 a8b8|e4h7 g8f8 h7h8 f8e7 h8b8
5TPAq|890|Mate in 2|r1b2rk1/2p1qp1p/3p2p1/2p5/2PbPP2/1PN2BP1/P1Q3KP/4RR2 b - -|e7e6 e1e2|e6h3 g2h1 h3f1|Back-rank mate
BQmYN|893|Attraction|5rk1/ppR2pp1/5q1p/P2Pp1r1/1P1bP3/3N1P2/4Q1PP/5R1K b - -|g5h5 c7b7|h5h2 h1h2 f6h4
jTXCt|894|Sacrifice|3r2k1/2Bn1pb1/p1Q3pp/2p5/8/2P2N2/qP3PPP/3R2K1 b - -|a2b3 d1d7|b3d1 d7d1 d8d1 f3e1 d1e1|Back-rank mate
0EYiI|894|Remove the defender|r2R2k1/p3qn1p/4bpp1/1p2p3/Q7/PNP1P1BP/5PP1/R5K1 b - -|f7d8 a4b4|e7b4 a3b4 e6b3
74Nar|894|Pin|8/1R4pk/5p1p/1p1Np3/1P1n2r1/8/5PKP/8 w - -|g2f1 d4c2|d5f6 h7g6 f6g4
LhEz3|896|Smothered mate|r1b1k2r/p3nppp/1bNp4/8/B3n3/1QP5/P4qPP/RNBR3K b kq -|f2g1 d1g1|e4f2|Smothered mate
C10aa|897|Remove the defender|3r1rk1/pp3ppp/6b1/3pN3/2P3P1/2K4P/PP3P2/R2R4 b - -|f8e8 d1d5|d8d5 c4d5 e8e5
juC4Z|897|Back-rank mate|r1b1r1k1/p4ppp/1q3b2/3p4/4p3/1BP5/PP3PPP/RN1QR2K w - -|d1d5 b6f2|d5f7 g8h8 f7e8|Back-rank mate
0QLLL|899|Skewer|5R2/8/8/8/5Krk/8/8/8 w - -|f4f3 g4g1|f8h8 h4g5 h8g8 g5f6 g8g1
MMJDl|924|Remove the defender|3r2k1/2b2ppp/4p3/p5q1/P7/5Q1R/1P3PPP/2r1R1K1 w - -|f3e2 g5d2|e2d2 d8d2 e1c1
bJ9cR|928|Trapped piece|2N5/7p/2b1k1p1/1p2p3/8/PP4P1/5P1P/6K1 b - -|e6d7 c8b6|d7c7 b6c4 b5c4
oGCJx|936|X-ray|1r3nk1/4b1pp/3p1p2/3P4/2R1P3/1p1N1PB1/r5PP/1R4K1 b - -|b3b2 c4c2|a2a1 c2b2 a1b1 b2b1 b8b1
SFzYr|954|Skewer|8/1p1b2p1/1b1p2P1/p1nk1P1p/P6P/1P3K2/2BB4/8 w - -|f3f4 c5a6|c2e4 d5d4 d2e3 d4c3 e3b6
cJ0JG|967|X-ray|3r2k1/3P1pp1/p6p/1p2r3/8/1P4K1/1P4PP/1R1R4 w - -|b1c1 e5e7|c1c8 e7d7 c8d8 d7d8 d1d8
Vo1Xb|973|Hanging piece|3r3k/p2P2p1/8/4Q1qp/3B1p2/2P5/5PPP/1R1R2K1 b - -|g5g4 b1b8|g4d1 e5e1 d1e1|Back-rank mate
vkPEs|974|Back-rank mate|3r1r2/ppp2pkB/2n3pB/4P3/7Q/5P2/PPP1q1PP/R6K b - -|g7h8 h6f8|d8d1 a1d1 e2d1 h4e1 d1e1|Back-rank mate
tPTSI|982|Discovered attack|1qr4r/Rp2Qpbk/4pn1p/1B1p1bp1/3P4/1P2PN2/3N1PPP/R5K1 b - -|c8c7 e7d6|c7c1 a1c1 b8d6
vzvpT|988|Hanging piece|r2r2k1/3R1ppp/p3p3/1pq5/4QP2/2P3P1/PP1R3P/6K1 w - -|g1g2 d8d7|e4a8 c5f8 a8f8 g8f8 d2d7
n3EwF|992|Fork|1R6/5p1k/5bpp/2q5/5P2/7P/r3p1PK/1Q6 w - -|b1a2 e2e1q|a2f7 f6g7 f7g8
FvABJ|993|Remove the defender|r5k1/1p2qrp1/p1ppNn2/3Pp3/PPP5/4Q2P/2R2PP1/4R1K1 b - -|c6d5 c4d5|f6d5 e3b3 e7e6
1cK7I|1005|Pin|r2q1rk1/1b3ppp/p2p1b1B/1p1PpP2/3p4/3P2Q1/PPP1N1PP/R4RK1 w - -|h6g7 f6g7|f5f6 d8f6 f1f6
XdYHT|1028|Deflection|1kr4r/pp3pp1/4p3/1PNnPn1p/P7/2B2qP1/2Q2P1P/2R1R1K1 w - -|c3d2 h5h4|c5d7 b8a8 c2c8 h8c8 c1c8|Back-rank mate
scM0J|1037|Attraction|4R3/pp3r1k/6q1/3Q4/8/P5Pb/1P3P1P/6K1 w - -|d5e4 h3f5|e4h4 g6h6 e8h8 h7h8 h4h6
XrYKF|1049|Back-rank mate|2k4r/ppp1pQ2/8/4q1pp/8/2P5/PP4PP/3R3K w - -|f7d5 e5f6|d5d7 c8b8 d7d8 h8d8 d1d8|Back-rank mate
NFuA4|1063|Attraction|2kr2R1/pbp2p2/1p2pN2/3pP3/3P4/8/3K1r2/6R1 w - -|d2e3 f2a2|g8d8 c8d8 g1g8 d8e7 g8e8
iChbx|1070|X-ray|6k1/ppp3rb/3pR3/3Pb1pB/3q4/8/PP2Qr2/K3RN2 w - -|e6e5 f2e2|e5e8 e2e8 e1e8|Back-rank mate
ND70s|1074|Remove the defender|2r2rk1/4q1pp/1p1RB3/8/4pQ2/1P2P3/P6P/5R1K b - -|g8h8 e6c8|f8f4 f1f4 e7d6
6bKDx|1079|Deflection|5r2/1pp1n2k/3pqrp1/1P2p2p/2P1P3/1N2QPPP/1B4K1/3R1R2 b - -|e6c4 e3c3|c4e2 f1f2 e2d1
fibYR|1085|Hanging piece|5nk1/2B2ppp/ppp5/2b5/4P3/P1N4P/1P3PP1/6K1 b - -|f8e6 c3a4|e6c7 a4c5 b6c5
9R1F6|1090|Mate in 1|7k/R6p/3p1Np1/6P1/4P3/2n2P2/2P5/1qK5 w - -|c1d2 c3a2|a7h7
OyG1X|1101|Sacrifice|3rrn2/6k1/2p5/3P2p1/1Pp4p/p2B2qP/P1QB4/1K3R2 w - -|d2c3 g7g8|d3h7 f8h7 c2g6
AX2b2|1103|Back-rank mate|5r1k/6p1/7p/3N4/1p1P4/1P2Q3/3q1PPP/4R1K1 b - -|d2b2 e3e7|b2f2 g1h1 f2f1 e1f1 f8f1|Back-rank mate
jc2vp|1108|X-ray|3r1rk1/pp4pp/2p1b3/4pp2/3qP3/1P1PQ1PP/P4PBK/R2R4 b - -|f5e4 g2e4|f8f2 e3f2 d4f2
bsR7V|1110|Trapped piece|r6r/1p1n2kp/1q1p1np1/2p1p3/1pP1P3/P2P1Q2/3B1PPP/RN2K2R b KQ -|b4b3 f3h3|b3b2 a1a2 b6b3 a2b2 b3b2
jiJCh|1111|Kingside attack|r3r1k1/pp2qppp/2np4/8/3P1B2/2P3Pb/P1P1BP1P/R2QR1K1 b - -|d6d5 e2g4|e7e1 d1e1 e8e1 a1e1 h3g4
BhsUU|1113|Mate in 1|1k1r3r/pppq1p2/5n1p/3Pp1p1/2P1p3/4P3/PP3P1P/1QKB1RR1 b - -|c7c6 d5c6|d7d2
LHgV8|1118|Double check|q4rk1/7p/p2Np1pQ/1pRPP3/1P4P1/P6P/4n1K1/8 b - -|e2f4 g2f2|f4d3 f2g3 d3c5
QtCBt|1120|Pin|3r2k1/b1RN2p1/p7/3b1p2/Pp5p/5P1P/6Q1/3q3K w - -|h1h2 a7b8|d7f6 g8h8 g2g7
un0b1|1122|Fork|5rk1/1p4pp/p4rn1/3P4/1bP2p2/1P3B2/PR2N2P/5R1K b - -|g6h4 e2d4|b4c3 b2e2 c3d4
bw1Db|1125|Pin|R7/7p/3p4/4p3/Bk2P3/3Pq2P/1rP4K/6R1 w - -|a8b8 b4a3|g1a1 b2a2 b8b3 a3a4 a1a2
bd2BH|1126|Discovered attack|2kr3r/p4p2/1p1b1q1p/3B2p1/6Q1/3P3P/PPP2PP1/R3K2R b KQ -|c8b8 e1c1|d6f4 c1b1 d8d5
jB1sE|1127|Kingside attack|r1bqr1k1/ppp3p1/7p/3pP2Q/3b4/3B3P/PPP3P1/RN2KR2 w Q -|e1d1 e8e5|h5f7 g8h8 f7f8 d8f8 f1f8|Back-rank mate
kTk2d|1128|In-between move|r3k2r/pp3pbp/1qnpb1p1/2p1p1Nn/4P3/2PP3P/PPBNQPP1/R1B1R1K1 b kq -|h5f4 g5e6|f4e2 e1e2 f7e6
xXZBa|1130|Pin|r5k1/p2Rb1p1/b1p1pr2/8/4BP2/P5Q1/2P3P1/6K1 b - -|e7f8 g3h4|f8c5 g1h2 f6h6 h4h6 g7h6
1Cuj4|1132|Skewer|5Q2/8/6K1/p7/1p2k3/1P6/P7/3q4 w - -|f8f5 e4d4|f5d7 d4c5 d7d1
kljmk|1134|In-between move|4r1k1/pp1nqp1p/2p3p1/3p3P/3Pn3/2PB1QN1/PP3PP1/4R1K1 b - -|e4g5 e1e7|g5f3 g2f3 e8e7
EVnMw|1135|Kingside attack|4rrk1/p5pp/1pp5/2bqBP2/6Q1/2P5/PP4PP/4RRK1 w - -|e5d4 e8e1|g4g7
JovDf|1135|Mate in 2|r7/3RP2p/8/6p1/8/p1k5/K4P1P/8 b - -|a8b8 a2a3|b8a8 d7a7 a8a7
UKNoh|1136|Kingside attack|1r3rk1/5pp1/p3pn1p/3bN3/1q1P4/pP1Q1P2/2B3PP/R3R1K1 w - -|e5d7 d5b3|d7f6 g7f6 d3h7
ivWTf|1137|Attraction|r4rk1/pp1b2b1/5qRp/3p4/5B1P/2N1PP2/PPQ5/2KR4 b - -|f6f5 d1g1|f5c2 c1c2 d7f5 c2d1 f5g6
7BEt9|1138|Trapped piece|6k1/2p5/1p1p4/p2P4/2P1r1p1/P5Pp/5K2/1R6 w - -|b1c1 e4d4|f2e3 d4d5 c4d5
btMgZ|1138|Hanging piece|1r5k/6bp/3p4/2p5/2P5/pPqR4/4Q1PP/1R5K b - -|c3c4 b3c4|b8b1 d3d1 b1d1 e2d1 a3a2
6XK35|1141|Skewer|4r3/2pr1k1p/p1p3p1/1p3P1b/4PB2/P1NP4/1PP2K2/7R w - -|c3e2 h5e2|h1h7 f7g8 h7d7
ClRoo|1143|Fork|1k4rr/2p1b3/1pq2pn1/p2Np3/P1P1P1Q1/3PB1Pp/8/R4RK1 w - -|g1h2 g6f4|d5e7 g8g4 e7c6
i7lo4|1145|Remove the defender|4r3/4r1bk/1p3pp1/p6p/q7/3PBQP1/1P1RPP2/2R3K1 b - -|a4b4 c1c6|e7e3 f2e3 b4d2
6dGpb|1147|Pin|r1b2rk1/2q1bppp/p3pN2/1pn3B1/6P1/P2B1N1P/1PPQ1P2/2KR3R b - -|e7f6 g5f6|c5b3 c1b1 b3d2
WZXOC|1149|Double check|8/5pk1/3rN1p1/pB2n2p/8/4KP1P/PRP3P1/8 b - -|d6e6 b5d3|e5c4 e3d4 c4b2
I2Lju|1152|Discovered attack|8/1kp5/p5PR/1p6/6r1/5p2/PPP2Pb1/3R2K1 b - -|g4g5 d1d7|g2h3 g1h1 h3d7
O4t8t|1157|X-ray|5rk1/pp2Bppp/1n6/3pPR2/8/2q4P/P2r1QP1/5RK1 w - -|f5f7 d2f2|f7f8 f2f8 f1f8|Back-rank mate
DpX7l|1162|Pin|6k1/3qp1b1/1pn4p/p1p5/4B1r1/2PPpN2/PP2QR2/6K1 w - -|f2g2 c6e5|f3e5 g4g2 e2g2
UsyYw|1167|Sacrifice|7R/Q1k1b3/p1b5/2p5/3Pn3/1P6/PBP2qPP/R6K b - -|c6b7 h8h7|e4g3 h2g3 f2g2
bkPKi|1174|Sacrifice|1r3b1r/4p3/p2pk3/4pRPN/2P1p1PP/4P2K/P7/3R4 b - -|b8b2 h5g3|h8h4 h3h4 b2h2
YSM7V|1176|Double check|r4rk1/1p3p1p/p4PP1/2q5/1nP1p3/N3P1Q1/1Bb5/K2q3R w - -|h1d1 c2d1|g6h7 g8h7 g3g7
tXf3r|1176|Double check|r1q2r2/7k/p3R1p1/1pp3pP/8/7Q/PPP2b1P/4R1K1 w - -|g1h1 f2e1|h5g6 h7g8 h3h7
u0CYo|1180|Sacrifice|3r1r2/p1R3pp/4Q1k1/8/3q4/8/5PPP/4R1K1 b - -|f8f6 e6e7|d4f2 g1h1 f2f1 e1f1 f6f1|Back-rank mate
0YRjN|1188|Back-rank mate|6k1/pp4pp/q1p2pb1/2Pp4/1Q5P/6B1/PP3PP1/4r1K1 w - -|b4e1 a6a2|e1e6 g8h8 e6c8 g6e8 c8e8|Back-rank mate
DoTnE|1189|Back-rank mate|6k1/3q1pp1/7p/2p5/8/4P3/1pQP1PPP/rR4K1 b - -|d7a4 c2b2|a4d1 b1d1 a1d1|Back-rank mate
CuC8I|1197|Mate in 1|r2r2k1/pp4pp/n2R4/1Np2bP1/1PP1pq2/PQ6/KB2B3/8 w - -|b3c3 d8d6|c3g7
dpr4X|1205|Smothered mate|r1b2rk1/1p2bppP/p2pp3/q6P/1n1NP3/1PN1B3/1PPQ1P2/2KR3R b - -|g8h8 h5h6|a5a1 c3b1 b4a2|Smothered mate
3Ckhq|1212|Mate in 2|5k2/1pp2p2/1p1pb3/r3p2n/2P1P3/1PN2q1P/P1PQ1P2/R3K1R1 b Q -|h5f4 g1g3|f3h1 g3g1 h1g1|Back-rank mate
Qyt0u|1215|Discovered attack|3k4/R4pr1/2pP1p2/2P1PP1p/5K2/8/8/8 b - -|f6e5 f4e5|f7f6 e5f6 g7a7
H3ekw|1215|Attraction|8/4kppp/1p1p4/1PnPpP2/4P3/2r5/3NK1PP/R7 b - -|c3c2 e2d1|c2d2 d1d2 c5b3 d2c3 b3a1
Wps3m|1220|Deflection|6rr/1q1k4/2pnp1p1/1p1p1p1p/p2P1Q2/P3P3/3N1PPP/R1R3K1 w - -|d2f3 b7c8|f3e5 d7e8 c1c6
d5WSH|1234|Mate in 1|r1bqrk2/1p3ppQ/p1nppNn1/4P1N1/5P2/4b3/PP4PP/R4R1K w - -|h7g8 f8e7|g8f7
XiHU7|1237|Hanging piece|8/3B4/KPn5/8/7k/5p2/5P2/8 b - -|c6b8 a6b7|b8d7 b7c6 d7b6
7MbKK|1241|Sacrifice|4rrk1/2p3pp/3P4/2P5/3QP3/8/1Pq3PP/4R1K1 b - -|e8e4 d4e4|c2f2 g1h1 f2f1 e1f1 f8f1|Back-rank mate
tLPGA|1248|Mate in 1|r2q1b1r/ppp3pk/2n1Q2p/3p4/3P2P1/2P4N/PP3P1P/R1B1K1Nb w Q -|g4g5 d8e7|g5g6
P6tCk|1250|Hanging piece|8/7P/6K1/3k2p1/6P1/3q4/8/8 w - -|g6g7 d3h7|g7h7 d5e5 h7g6 e5f4 g6h5
ut8Kr|1252|Remove the defender|3r1rk1/pp3pb1/1q4pp/3Pp3/1n6/1Q2P3/PP2BPPP/R1BR2K1 b - -|b4d5 d1d5|b6b3 a2b3 d8d5
PXO6l|1258|Skewer|2Q5/1R5p/r5p1/5p2/4p3/3p2P1/3K1k1P/8 b - -|a6a2 d2c3|a2c2 c3d4 c2c8
Rszq9|1261|Discovered attack|rn2k2r/pp3ppp/2p5/3bN3/3P2Pq/4BP2/P1P1Q3/2KR1B2 w kq -|e5c6 b8c6|e3g5 d5e6 g5h4
9vmEd|1268|Mate in 1|4R3/8/p7/6p1/7P/2p1k1P1/r7/4K3 b - -|e3f3 h4g5|a2a1|Back-rank mate
AumKN|1277|In-between move|2rq1rk1/3nnpb1/ppB1p1pp/2p5/3P3B/2P2Q2/PP1N1PPP/R3R1K1 w - -|d4c5 c8c6|h4e7 d8e7 f3c6
hj3Cf|1284|Attraction|4Q3/3n1p1k/p2Bb1pp/1p6/3pB3/6PP/q4P2/4R1K1 b - -|d7f6 e8e7|f6e4 e1e4 a2b1 g1h2 b1e4
V6af2|1291|Back-rank mate|1n3r1k/4r2p/5pp1/8/R1q5/2N3Q1/5PPP/3R2K1 b - -|c4b3 d1b1|b3b1 c3b1 e7e1|Back-rank mate
PZxwU|1292|Hanging piece|8/pp2kp1p/8/8/2pn4/3p2N1/PP1K1PPP/8 w - -|d2c3 b7b5|c3d4 d3d2 g3f5 e7d7 f5e3
tbnRA|1297|Fork|2r2rk1/1bq3pp/pp1bp3/3p4/P2NnPP1/2P1B2P/1PQ3B1/R4RK1 b - -|f8e8 f4f5|d6h2 g1h1 e4g3 h1h2 g3f1
UfyPg|1303|Back-rank mate|2r3k1/2r2ppp/Q3p1b1/3p4/1P6/2P1qP2/P3B1PP/2RR2K1 w - -|g1h1 c7c3|a6c8 c3c8 c1c8|Back-rank mate
9Y8by|1307|Remove the defender|r4rk1/p1b2ppp/1npqpn2/3pN3/1P1P4/P2QP2P/1B1N1PP1/2R2RK1 b - -|f6d7 c1c6|d7e5 d4e5 d6c6
s59D7|1308|Hanging piece|3r1rk1/ppp2ppp/1n6/8/2P5/1B2q3/PP4PP/4R1KR w - -|e1e3 b6c4|b3c4 d8d1 c4f1
4wDCR|1312|Fork|4q3/1p3pk1/p4n1p/3p1Qp1/8/2PB3P/PP3PP1/5K2 b - -|f6e4 f2f3|e4g3 f1f2 g3f5
KfbQP|1315|Discovered attack|8/5pk1/5p2/5P2/6QP/3q1r2/P3RP2/6K1 b - -|g7h6 e2e3|d3d1 g1g2 f3f2 g2f2 d1g4
0tIFs|1324|Pin|r1b1kb1r/p2n1p2/2p1pP2/q5B1/1p1PN3/2P5/P4PPP/2RQKB1R b Kkq -|b4c3 f1d3|c3c2 d1d2 f8b4 e1g1 b4d2
ogj4F|1325|Sacrifice|2k1r3/ppp2p2/2p2Q1p/q3B1p1/1b2P3/1PN5/P4PPP/3R2K1 w - -|f6f7 a5e5|f7d7 c8b8 d7d8 e8d8 d1d8|Back-rank mate
b3i8L|1330|In-between move|4r3/5k2/4b3/4B1p1/1P4P1/4R1K1/8/8 w - -|e5d6 e6g4|e3e8 f7e8 g3g4
r26nf|1332|Attraction|2kr3r/1pq1bp2/2p4p/p3nPp1/PP1N4/2P3P1/3BQP1P/R4RK1 b - -|f7f6 d4e6|d8d2 e2d2 e5f3 g1g2 f3d2
O5tBW|1337|Mate in 2|r6r/pp3pk1/3p2p1/3Np2n/3pP2q/3P2P1/PPP1QP2/R3R1K1 b - -|h5g3 f2g3|h4h1 g1f2 h8h2
yXJDu|1338|Double check|r2qk1nr/ppp2ppp/1b1p4/1N1P4/Q3P3/3n1N2/P4PPP/R1B1K2R w KQkq -|e1f1 d3c1|b5c7 e8f8 c7a8
H8ilG|1341|Skewer|8/p1p1r1pk/np3pp1/2pP4/2P1qB1P/P5Q1/6PK/2R5 w - -|f4d2 e4e2|c1e1 e2d2 e1e7
cZCsZ|1344|In-between move|2kr2r1/pp3p1p/2p2p2/3bp3/4q3/1NP4P/PP2NKP1/R3Q1R1 w - -|e2g3 g8g3|e1e4 d5e4 f2g3
C61dL|1346|Smothered mate|r2r1k2/pp2bpp1/2b1pn1p/q3NP2/3P4/4B1RR/PP2Q1PP/1B5K b - -|f6e4 e2h5|a5e1 e3g1 e4f2|Smothered mate
1xcGb|1346|Fork|5r1k/1r3p2/pp2p1p1/5nBp/8/8/Pq3PPP/2RQR1K1 w - -|c1c2 b2d4|d1d4 f5d4 g5f6 h8h7 f6d4
I9LNZ|1350|X-ray|r2qnrk1/pp3p2/2pp3p/2n1pNb1/2P5/P4N2/1PPQ1PPP/R3R1K1 w - -|f3g5 d8g5|f5h6 g5h6 d2h6
dDp3M|1351|Back-rank mate|3rr2k/pp3Qp1/2p1n1p1/q1P5/P2P4/7R/1B1b1PPP/4R1K1 b - -|d2h6 e1e6|a5e1 e6e1 e8e1|Back-rank mate
UTohM|1357|Double check|r7/pb1nq1bk/1p1pp1Np/2p5/3P4/2P1P1P1/PPQN2PP/R4rK1 w - -|a1f1 e7g5|g6f8 h7h8 c2h7
JRccA|1365|X-ray|1r4k1/4qppp/4p3/1rNn4/1P4Q1/p6P/P4PP1/1R2R1K1 w - -|g4g3 b5b4|g3b8 b4b8 b1b8
J30W0|1367|Deflection|6r1/4nk2/2p5/1pQp4/4b3/5PN1/PP2RKPP/3q4 b - -|e7f5 g3f5|g8g2 f2g2 d1e2
7K9Lg|1372|Discovered attack|3r3k/pp4pp/2n2r2/6N1/4P1P1/2Qb2KP/P2N4/8 b - -|c6d4 c3d3|d4f5 g4f5 d8d3
jkpSI|1374|Trapped piece|3r2k1/pp2np1p/2pNb1pB/4P3/2PQ4/6q1/PPP3P1/R5K1 w - -|c4c5 e7f5|d6f5 d8d4 f5g3
2bD3x|1380|Deflection|r3nrk1/pp6/2b1p1p1/2qnN1PQ/8/2P5/PP3P2/R1B2RK1 w - -|e5g6 e8g7|h5h8 g8f7 g6e5 f7e8 h8g7
jVkZ2|1381|Sacrifice|6Q1/5r2/1p5k/p1p2q1n/P2p3P/8/1P2P3/K5R1 w - -|g1g5 f5h7|g5h5 h6h5 g8g5
9XSHl|1382|X-ray|B3r3/pQ2bp1p/1p3p1k/8/3P3q/8/PPP1R2P/2K4R b - -|f6f5 h1e1|e7g5 c1b1 h4e1 e2e1 e8e1|Back-rank mate
qaJTQ|1387|Remove the defender|rnbq2k1/pp3ppp/2pn4/3p4/5B2/1B1P1N2/P1PN1PPP/b3Q1K1 w - -|e1a1 d8f6|a1f6 g7f6 f4d6
F1yTY|1391|Pin|r1b2r1k/pp4pp/2n5/8/2BPpb1q/P1N4N/1P2QPP1/1K1R3R b - -|f4h6 e2e4|c8f5 e4f5 f8f5
CF9Em|1392|Skewer|2r5/p6p/3p1k2/1p6/2n1Pp2/6P1/P4K1P/2R2B2 w - -|g3f4 f6e6|f1h3 e6e7 h3c8
VmB60|1394|Trapped piece|7r/3r1kpp/p2q1pn1/2pN3Q/2P1R3/1P2P3/P4PPP/3R2K1 b - -|h8d8 h5h7|d8h8 h7h8 g6h8
QxHh8|1404|Skewer|8/pQ4pp/1p2kp2/3r4/8/4q2P/P4R1P/6K1 w - -|b7c6 d5d6|c6e8 e6d5 e8e3
9jqwD|1411|Deflection|8/p3r1b1/1p6/2PRpkp1/1P2R2p/P2K3P/6P1/8 b - -|f5e6 d3c4|b6b5 c4b5 e6d5
RfFFX|1413|Pin|4rrk1/p1q4p/1p1bp1p1/2p5/2P5/1P1N1Q1P/P5P1/4RR1K w - -|f3g4 f8f5|f1f5 e6f5 e1e8 g8f7 g4e2
YfkhY|1414|Back-rank mate|4r1k1/2Q3p1/3p3p/1p1Pq3/4P3/1P6/P5PP/2R3K1 b - -|e5e4 c7c6|e4e3 g1h1 e3e1 c1e1 e8e1|Back-rank mate
tzoIK|1416|Kingside attack|7k/pb1q1pnB/1p2p2Q/1P1pbN2/P7/2r1P3/5PPP/3R2K1 w - -|h7g6 h8g8|h6h7 g8f8 h7h8|Back-rank mate
ooJkb|1418|Mate in 2|3q1rk1/Q1pp2pp/1pb1p1r1/5p2/2PP1P2/P1PBP2P/5RPK/6R1 b - -|d8h4 g2g3|h4h3 h2h3 g6h6
4wERb|1421|X-ray|1r3r2/1p1b2k1/p1n1pq2/3pp2Q/2pP1P1R/2P5/1P4PP/R1B1N1K1 b - -|f8h8 f4e5|f6h4 h5h4 h8h4
3B4XZ|1422|Pin|r5k1/1p3rp1/3p3p/7P/1p2qP2/1Q6/1P1KN3/3R2R1 b - -|a8a5 b3d3|a5d5 d3d5 e4d5
gBd9c|1428|Mate in 1|5r1k/1bp1RN2/pp4p1/6Pn/3b1P2/1BN5/PPP3n1/5K2 b - -|f8f7 e7f7|h5g3
nfZ85|1430|Mate in 2|6k1/p1q3p1/1p2b2p/1Qp2p1B/P2bpP2/1R4BP/2Pr2P1/6K1 w - -|g1h2 e6b3|b5e8 g8h7 h5g6
qKdJp|1432|Hanging piece|r3kb2/pp1q1pp1/2pp2p1/8/P3P1nr/2N5/1PPBB1K1/R2Q1R2 w q -|d2g5 g4e3|g5e3 d7h3 g2f2 h3h2 f2e1
aUfEE|1441|In-between move|2rq2k1/1p3ppp/p4n2/3pr3/1P6/P1NQP2P/5PP1/2R1R1K1 w - -|c3d5 c8c1|d5f6 d8f6 e1c1
dzHaz|1443|X-ray|r3k3/pp2b1Qp/1nN3b1/8/5r2/8/PPP2qPP/R3R1K1 w q -|g1h1 f4f7|e1e7 f7e7 g7e7
fSMvr|1446|Attraction|r1b2rk1/1pq2p1p/p1n1p1p1/8/P7/2NP2P1/2PQ1PBP/R4RK1 b - -|c6d4 a1c1|c7c3 d2c3 d4e2 g1h1 e2c3
wIETM|1447|Double check|r2qkbr1/1p3p1p/p1n1P3/2p5/2Pp4/N2P1R1P/PP1B4/R3Q1K1 w q -|g1h2 d8c7|d2f4 f8d6 e6f7
Ct9Ly|1451|Discovered attack|1q5r/5R1k/3Q2p1/1p2r3/pP1NP3/P2P3P/6PK/8 b - -|h7h6 d6f6|e5f5 h2g1 f5f6
PR8kH|1453|Mate in 2|4k3/2p1P2R/1p2K3/2pP2P1/8/p7/8/4r3 w - -|e6f6 a3a2|h7h8 e8d7 h8d8
vxrom|1455|Hanging piece|r4rk1/1pp3bp/2n1q1pB/p3pp2/2Pp4/3P1BPb/PP2PPNP/R1Q2RK1 b - c3|e5e4 g2f4|g7h6 f4e6 h6c1
BI2Jo|1455|Hanging piece|2rq1rk1/3np3/Q1p3pp/3N4/3bpP2/7P/PPP4P/R1B2R1K b - -|d7c5 d5e7|d8e7 a6c4 c5e6
aliOY|1458|Trapped piece|Q1bq1rk1/3nbppp/2p2n2/2Pp4/3B4/2N1PN2/4BPPP/5RK1 b - -|d8c7 c3a4|c8b7 a8a7 f8a8 a7a8 b7a8
3NTFm|1460|Hanging piece|r2q1nr1/p4k1p/1p2p1p1/4PpP1/3P1Q2/P2B4/4KPRP/6R1 b - -|d8d5 g1c1|d5g2 c1c7 f7e8
PX08j|1464|Trapped piece|1r5k/p1q4p/2p2bpQ/3p1p2/6b1/1PN1P1P1/P4P1P/2R1R1K1 b - -|c7e7 c3e2|f6g5 h6g5 e7g5
0hW9J|1467|Kingside attack|2rqr1k1/pbp1bp2/1p2pn1Q/8/2PP4/3B1N2/PP4PP/3R1R1K w - -|f3g5 e7f8|d3h7 f6h7 h6h7
XTuJZ|1471|Smothered mate|1r3r1k/p2b2bp/3P2p1/6N1/2B2p2/3Q3P/PqP1N2K/5R2 w - -|d3d5 b2e5|d5g8 f8g8 g5f7|Smothered mate
ftLtV|1471|Sacrifice|r1b2r1k/2q2ppB/2p1pn2/pp1pN3/3P4/2P1P1P1/PPQ2PP1/R3K2R w KQ -|e5g4 f6g4|h7g8 h8g8 c2h7
9bhQD|1476|Fork|6k1/3Q1p2/2p3np/4p1b1/4P3/BPN3P1/P4qBK/8 b - -|g6f4 g3f4|g5f4 h2h1 f2e1 g2f1 e1f1|Back-rank mate
2gzRj|1486|Kingside attack|r4r1k/pp2b1p1/2np2np/3Bp3/4N3/P1P1B2q/1P3P1N/R2Q1RK1 b - -|g6h4 d1g4|h4f3 g4f3 f8f3 h2f3 h3f3
zeRX6|1486|Sacrifice|r2b1r2/pppq1p1k/3p1Ppp/3Nn3/8/3BR3/PPPQ1PPP/R5K1 b - -|c7c6 e3h3|d7h3 g2h3 e5f3 g1g2 f3d2
eEHc5|1488|Discovered attack|8/4nkpp/p1R2r2/1p6/1P4b1/P1R5/6KP/2B5 b - -|g4e6 c6a6|e6d5 g2g3 f6a6
m12fO|1488|In-between move|2rr4/R4pk1/6p1/2n1p2p/2N5/2P2P2/P3R1PP/1K6 b - -|c5d3 c4e5|c8b8 b1a1 d3e5
Qetr8|1490|Discovered attack|r2q1rk1/b1p2pp1/ppp2n1p/4p3/N3P3/3PB1QP/PPP2PP1/3R1RK1 b - -|d8d6 e3h6|f6h5 g3g5 d6h6 g5h6 g7h6
3XR6n|1490|Back-rank mate|5rk1/1b4p1/p1p5/2p5/3pP2Q/3P1q1P/PPP2p1R/1K3R2 b - -|f3e2 h2f2|e2f1 f2f1 f8f1 h4e1 f1e1|Back-rank mate
UdqqS|1495|Discovered attack|2kr3r/1pp2ppp/p2b1n2/q2Pn2P/3QN3/1B2Bp1P/PPP2P2/R4RK1 b - -|e5c6 d5c6|d6h2 g1h2 d8d4 e3d4 f6e4
jI4RS|1496|Skewer|r6r/3nk1p1/pp2p2p/2b5/4N3/5P2/PP5P/R1BR3K w - -|c1f4 h8f8|e4c5 b6c5 f4d6 e7f6 d6f8
8mivB|1507|Hanging piece|r4rk1/1pp2pp1/p1n2q1p/2b1p3/3NP1b1/2NP4/PPP1B1PP/R2Q1R1K b - -|g4e2 d1e2|c6d4 f1f6 d4e2
9nnbj|1507|Remove the defender|2kr3r/ppqnbpp1/2p1pn2/6B1/3P4/2N2B1P/PPP1QP2/2KR3R w - -|c1b1 f6d5|c3d5 c6d5 g5e7
4USUq|1512|In-between move|3r2k1/1p3q1p/p5p1/P3r3/2Qp4/1P3P2/6PP/3R1RK1 w - -|d1d4 f7c4|d4d8 g8f7 b3c4
WTKBi|1514|Deflection|2kR3r/1pp5/p1p2p2/5Pp1/2N4n/2P2P1p/PP5B/4R1K1 b - -|h8d8 e1e7|h4f3 g1f2 f3h2
tV0DU|1523|Remove the defender|rq3rk1/5pp1/p3p2p/N1Q5/8/1b6/1P3PPP/3RR1K1 w - -|d1d7 b8b5|c5b5 a6b5 a5b3
6f9Yj|1527|Remove the defender|2kr2nr/1pp2ppp/p2b2q1/5b2/B4B2/2NP1Q2/PPP2PPP/R4RK1 b - -|f5g4 f3e4|g6e4 c3e4 d6f4
0bE9W|1533|Mate in 1|8/8/6R1/5k2/5q2/7K/6R1/8 b - -|f4f3 g2g3|f3h1
UypsF|1551|Sacrifice|Q7/1r6/6p1/8/4pk2/2R5/5PKP/3q4 b - -|d1g4 c3g3|g4f3 g3f3 e4f3 g2f1 b7b1|Back-rank mate
qhW7B|1560|Mate in 2|4q2k/1pb4p/2n3pP/p1p1p1B1/2PpP2P/PP4r1/5r1K/5Q2 w - -|f1f2 g3g5|f2f6 h8g8 f6g7
4SzoH|1571|Attraction|7r/pr1bppk1/2pp2p1/8/1P2q3/P5Q1/2P1B1PP/1R3R1K w - -|e2d3 e4h4|f1f7 g7f7 g3g6 f7f8 b1f1
YGecr|1574|Skewer|5b2/8/1r2k2p/4p1p1/1P4P1/2K3NP/8/R7 b - -|e5e4 g3e4|f8g7 c3c4 g7a1
U1M4v|1589|Skewer|8/8/4B3/7p/p3kP1K/1R4P1/8/r3b3 w - -|b3b5 a1a3|b5e5 e4f3 e5e1
X7lsk|1590|Smothered mate|r3k2Q/4p3/p2pNpp1/3P4/8/3n4/PP1r1qPP/3R2RK b - -|e8d7 h8a8|f2g1 d1g1 d3f2|Smothered mate
4OkBG|1595|Mate in 2|r1b2kr1/1p2nNbp/2q3p1/8/4PPn1/1B6/PPPQ2PP/2KR3R w - -|d2d8 c6e8|d8e8 f8e8 d1d8|Back-rank mate
0w5MO|1601|Double check|r2r4/p4pkp/5Np1/3Q1n2/8/qP6/P4PPK/2R2R2 w - -|d5e5 a3d6|f6e8 g7g8 e8d6
bZjK6|1603|Pin|1q3rk1/5p1p/Q1npb3/1N2pp2/4P3/8/1PP2PPP/4KB1R b K -|c6b4 a6d6|b4c2 e1d2 f8d8 d6d8 b8d8
piaWb|1606|Fork|r2qr1k1/3b1pp1/2p4p/pp2p3/8/P2P1N1P/BPP1Q1P1/5RK1 w - -|f3e5 d8e7|a2f7 e7f7 f1f7
td3qJ|1606|Mate in 1|r5k1/5p2/1p1b2pp/p1pP4/2Pn2q1/P1N1Q3/1P3P2/R3RK2 b - -|d4f3 c3e4|f3h2
9MbT8|1614|X-ray|4r1k1/1bp2p1p/3p2pq/1p3P2/r3P3/3Q4/PPP3PP/4RR1K w - -|d3b5 a4e4|b5e8 e4e8 e1e8
cp9UM|1615|Attraction|4R1k1/6p1/p5rp/1p1p4/3P1r1q/2P2Q2/PP3P1P/4R2K b - -|g8h7 f3d5|h4h2 h1h2 f4h4
IpLMw|1618|Remove the defender|2kr3r/1pp3p1/p1p3b1/4N2p/5nP1/3PR3/PPP2P2/RN3K2 w - -|e3f3 d8f8|f3f4 f8f4 e5g6
p133e|1622|Double check|8/1q1P1k2/5p2/4r1p1/6P1/3R3P/3Q3K/8 b - -|b7b8 d7d8q|e5e2 h2g1 b8h2 g1f1 h2f2
H35Em|1622|Pin|2kr1b1r/ppp1pppp/8/q3N2B/1R6/P6P/2PP1PP1/2Bn1RK1 w - -|h5g4 f7f5|g4f5 e7e6 f5e6 c8b8 e5c6
q7j0B|1623|Smothered mate|1r1q1rk1/3p2bp/1p1P2p1/p1pNPpN1/3n1P2/PQ4P1/1P1B3P/5RK1 w - -|d5f6 g8h8|b3g8 f8g8 g5f7|Smothered mate
LF2Rz|1623|Fork|3r1k1r/2q1BpR1/p6p/n7/3P4/5B1P/P1P1QP1P/R3K3 b Q -|f8g7 e7d8|c7c3 e1f1 c3a1 f1g2 h8d8
W28Pp|1623|In-between move|r4rk1/1ppbq1p1/p1n1p2p/5p2/PbpP4/2N1PNP1/1P3PBP/R2Q1RK1 w - -|d4d5 b4c3|d5c6 d7c6 b2c3
cZsdj|1629|Hanging piece|8/p1B4R/1kr1Q3/8/2P2P2/1P6/P5PK/3q4 b - -|b6c5 h7h5|d1h5 e6h3 h5h3 h2h3 c6c7
cBTtq|1630|Skewer|8/8/1nk5/Q3p3/P2pP3/3P2PK/1q6/8 w - -|a5e5 b6a4|e5e8 c6b6 e8a4
uiz3K|1634|X-ray|6k1/1Q2pr1p/3pp1nB/8/q3P1P1/2r5/P1P5/2KR1R2 w - -|b7b8 g6f8|b8f8 f7f8 f1f8|Back-rank mate
HLWNl|1641|Kingside attack|r2q1rk1/ppp2pbp/2n3p1/5P2/2B2p2/P1N3QP/1P4P1/1R3RK1 w - -|g3f4 g8h8|f5f6 g7f6 f4f6 d8f6 f1f6
bMera|1650|Mate in 2|6rk/1p5p/P1p5/1PPpB3/3Pp1q1/1Q3p1N/6rP/5R1K b - -|g8g7 a6b7|g2h2 e5h2 g4g2
btGNU|1654|Deflection|3r2k1/5pnp/p2pb1p1/4P3/2p1P3/P1P4P/1P1QNqP1/1R1R3K b - -|g7h5 e2d4|h5g3 h1h2 g3f1 d1f1 f2d2
T7CwF|1664|Skewer|rb3rk1/2q4p/p1P4p/3p4/1P3p2/P1QP3P/4P3/R4RK1 w - -|g1h1 f4f3|f1g1 g8f7 g1g7 f7e6 g7c7
VNpuE|1665|Hanging piece|r2qk2r/pp1nbpp1/2p1p2p/4N3/3PbPPB/5B1P/PPPQ4/2KR2R1 b kq -|d7e5 h4e7|e5f3 e7d8 f3d2
tAAGy|1667|Deflection|6kr/pp4p1/2p2p2/Q3q3/2P5/5K2/P5R1/8 w - -|a5d8 g8f7|d8d7 e5e7 g2g7 f7g7 d7e7
xQ3qa|1669|Back-rank mate|r1b2r1k/ppp1Nppp/1b6/4n1N1/2B4P/8/PPP3P1/2KR1R2 w - -|f1f7 e5f7|g5f7 f8f7 d1d8 f7f8 d8f8|Back-rank mate
juO1o|1671|Mate in 1|6k1/3p2p1/3Q3p/1q6/5p2/P2R1bP1/5P1n/3RK3 b - -|f3d1 d3d1|h2f3
SIzkM|1674|Remove the defender|4r1k1/6qp/p5p1/1p3pn1/3N4/1Pr1PR2/P3Q1PP/5R1K w - -|f3g3 g7d4|e3d4 e8e2 g3c3
UCUCe|1677|Attraction|k2r4/n2pqp2/Q2Rp3/p1N1P3/1r6/8/1PP2P2/1K6 w - -|a6a5 d8b8|a5a7 a8a7 d6a6
D1hm4|1686|Hanging piece|8/6p1/K2k4/7p/PP1n4/8/8/8 w - -|b4b5 d4b5|a4b5 d6c7 a6a7 g7g5 b5b6
Ld7j0|1697|Kingside attack|r1bq1rk1/pp3ppp/8/6N1/2BB2n1/8/PPP2PPb/RN1QR2K w - -|d1f3 d8g5|f3f7 f8f7 e1e8|Back-rank mate
xkSx1|1704|Mate in 2|2r3k1/5ppp/p7/5bN1/1K3P2/3r2N1/PP4PP/R3R3 b - -|d3d4 b4b3|f5c2 b3a3 d4a4
hduEk|1709|X-ray|4rqk1/3R1ppp/2Q5/2P5/4nB2/8/P1r2PPP/4R1K1 b - -|f8c5 c6e4|c5f2 g1h1 f2e1 e4e1 e8e1|Back-rank mate
33PcX|1712|Back-rank mate|3r4/2Q3kp/pNP3p1/1pb5/4P3/P4P2/Bq3RPP/2R3K1 b - -|g7h6 c1c5|d8d1 f2f1 b2d4 g1h1 d1f1|Back-rank mate
pX6Vq|1722|Attraction|8/5qpk/2p4p/p2p4/P2p1r1n/1P5Q/2PR1B2/5R1K b - -|h4f5 f2e1|f4f1 h3f1 f5g3 e1g3 f7f1
yxxYa|1729|Fork|8/6pk/8/5RPp/5n1K/5P2/8/8 b - -|f4g2 h4h5|g7g6 h5g4 g2e3 g4f4 e3f5
LsOaS|1729|Sacrifice|r1br2k1/p3ppbp/1qp3p1/8/3PpB1P/8/PPPQBPP1/2KR3R w - -|c2c3 c6c5|d4c5 d8d2 c5b6 d2e2 d1d8
7Zbol|1731|Skewer|8/p7/1N1k3p/5Qp1/8/8/PPP3KP/3nr3 b - -|e1e2 g2f3|e2f2 f3e4 f2f5 e4f5 a7b6
8UTjE|1734|Double check|r4rk1/1p2p2R/p5p1/3pq3/2Q1P3/2N5/PPP2nP1/1K1R4 w - -|c3d5 f2d1|d5f6
4uJJR|1738|In-between move|r2q1rk1/1b2ppbp/p2p1np1/1pn5/3NPPP1/2NBBQ2/PPP4P/R4RK1 w - -|g4g5 c5d3|g5f6 e7f6 c2d3
TYSBP|1741|Sacrifice|2r2r1k/Q2RN3/1p6/2p2p1p/6n1/6P1/PqP2PBP/6K1 w - -|e7f5 f8f5|d7h7 h8g8 g2d5 f5d5 a7f7
AciIb|1741|Discovered attack|6k1/1R6/4PK1p/8/8/5r2/8/8 w - -|f6e7 g8g7|e7d8 g7g6 e6e7
zfyqL|1755|Remove the defender|r2q1rk1/3np1b1/2pppnpB/p5Qp/Pp1PP3/5P2/1PP1N1PP/2KR2NR b - -|d8e8 e2f4|f6h7 g5g6 e8g6 f4g6 g7h6
x5mGr|1757|Smothered mate|8/kb1R1N2/p3Q3/1p5n/1n2Pq2/2N5/PPP2PP1/1K6 b - -|f4f2 e6e5|f2c2 b1a1 c2c1 c3b1 b4c2|Smothered mate
SCjVH|1758|Back-rank mate|3r3k/Rp1r2pp/2pPQp2/2qnp3/8/6BP/5PP1/3R2K1 w - -|a7a8 c5d6|e6e8 d8e8 a8e8 d6f8 e8f8|Back-rank mate
cA8Xw|1765|Skewer|8/1Q3ppp/1p1kb3/b7/3pP3/q2P4/5PPP/5RK1 w - -|b7b8 d6c5|b8f8 c5c6 f8a3
QRpAp|1766|Mate in 2|5rk1/pp2r1p1/5q1p/4p3/1P1pRnQn/P2P2NP/1BP2PP1/4R1K1 b - -|f4h3 g2h3|f6f2 g1h1 f2g2
PeZuL|1770|Trapped piece|r4rk1/1b1n1p1p/p3p1pQ/1pbpP3/2q4P/2P2N2/PPB2PP1/R1B1R1K1 b - -|f8d8 c1g5|c5f8 g5d8 f8h6
8cD7Q|1770|Trapped piece|r3kn2/pp6/2p1p1b1/3pqnPp/1B5P/1P3P2/P1P2Q2/RN2K1R1 w Qq -|e1d2 e5a1|b1c3 a1b2 g1b1 b2b1 c3b1
J0o3v|1778|Smothered mate|2kr3r/pp3ppp/2n1p3/2p4q/6n1/2PPBN2/PP1NBPPb/R2QRK2 b - -|h2g3 d2e4|h5h1 f3g1 g4h2|Smothered mate
fPJIc|1780|Deflection|k6r/1p4pb/pPp1R2p/1n6/1b3BP1/3r3B/7P/R5K1 w - -|h3g2 h8d8|a1a6 b7a6 g2c6
relXA|1798|Fork|3k3r/3b1q2/3Q3r/pp1pPp2/2pP1P2/2P2N2/PP2K1P1/6R1 w - -|f3g5 h6d6|g5f7 d8e7 f7d6
4yeme|1822|Sacrifice|1r6/3bppkp/p2p1np1/q6P/Nr1NP3/1P3P2/2PQB1P1/1K1R3R b - -|d7a4 h5g6|a4b3 c2b3 b4b3 d4b3 b8b3
ZOLhk|2180|Smothered mate|rn1q3r/1p1k2pp/1bp5/4N3/P1BPn1b1/B1p5/6PP/RN1Q1RK1 b - -|d7c7 d1g4|d8d4 g1h1 d4g1 f1g1 e4f2|Smothered mate
VXrtM|2227|Hanging piece|6k1/pb3p1p/1p6/6p1/1PP1r3/1BB2NPP/5PK1/8 b - -|e4e2 g2f1|b7f3 b3d1 e2a2 d1f3 a2a3 c3e5 a3f3
FwhZN|2577|Skewer|8/p2k3R/p1p1pr2/2P5/3P4/1K2RPr1/P7/8 b - -|d7c8 e3e4|f6f3 b3c2 f3f2 c2d1 f2a2
i7gOE|2685|Sacrifice|8/pbp2R2/1p2PQkp/2P3p1/1P2p3/P3n1P1/4q1BP/7K b - -|g6h5 g3g4|e2g4 f6f2 e3g2 f2g2 e4e3 g2b7 e3e2
eID81|2712|Trapped piece|7n/8/8/p7/2B1kpK1/1P6/P7/8 w - -|g4g5 f4f3|g5f6 e4d4 a2a4 f3f2 f6g7 f2f1r c4f1 h8f7 g7f7
klhdB|2768|X-ray|2q4k/2p2R2/2Qp3p/6p1/3b2P1/1P5P/5P2/4r1K1 w - -|g1g2 d4b6|c6c3 e1e5 c3f3 c8e6 f3a8 e6e8 f7f8 e8f8 a8f8`,
`Ow7Vn|801|Sacrifice|5r2/6kp/pq2p1p1/1p1pQ3/8/Pr6/5PPP/1B1R1RK1 b - -|g7g8 d1d5 b3b1 f1b1|b6f2 g1h1 f2f1 b1f1 f8f1|Back-rank mate
hX2GF|805|Back-rank mate|2r3k1/1p3ppp/p7/q2n4/P2p4/5B2/4QPPP/R5K1 w - -|e2e5 a5c3 a1e1 d4d3|e5e8 c8e8 e1e8|Back-rank mate
W99hM|811|Hanging piece|r6k/p1pp2pp/1p3q2/8/1PB1QP2/8/PKP2P1P/6r1 w - -|b2b3 g1b1 b3a3 a7a6|e4a8 f6d8 a8d8|Back-rank mate
Dk4zQ|817|X-ray|3r2k1/5ppp/Q3p2q/1p6/1r6/1B3PP1/P1Pn1K1P/3R3R w - -|a6a5 b4d4 f2e2 d2b3|a5d8 d4d8 d1d8|Back-rank mate
EYyMh|824|Hanging piece|3rr3/1p4pk/6p1/2B5/Pp4P1/3B2q1/1PK5/3Q4 w - -|d1h1 h7g8 d3c4 e8e6|c4e6
XypDg|833|Back-rank mate|2kr4/ppp2rbp/6p1/8/2p2P2/3B4/PPK4P/3R1R2 w - -|d3c4 d8d1 f1d1 f7f4|c4e6 c8b8 d1d8|Back-rank mate
Njant|835|Fork|4r1k1/6bp/pR3Bp1/8/P3p3/1P1b4/6PP/3R2K1 b - -|g7f8 f6d4 e8d8 d4f6|f8c5 g1h1 c5b6 f6d8 b6d8
0cqb0|841|Attraction|6k1/5pbp/4P1p1/p2pP3/q1rB2P1/P6P/1P1R1Q1K/8 b - -|f7e6 f2e3 c4d4 e3d4|a4d4 d2d4 g7e5 h2g2 e5d4
wUieh|842|Pin|6k1/3n2b1/6p1/pNp5/P3P3/8/1pP2P2/1K1B4 w - -|f2f3 d7b6 c2c4 b6c4|d1b3 g8h7 b3c4
C1KrW|845|Mate in 1|2r3k1/2rq2pp/5p2/p1pn4/1p3P2/1P1P3B/PB1QP2P/2R2RK1 b - -|d7h3 g1h1 d5e3 f1f3|h3g2
oQfUi|853|Pin|5rk1/5ppp/4p3/4P3/2N5/P4B1P/1r1p1PP1/3R2K1 b - -|b2c2 c4d2 f8d8 d2e4|d8d1 f3d1 c2c1 g1f1 c1d1
b1EJ3|858|Skewer|2r4k/5R1p/6p1/pp1N4/3bB3/P5PP/8/7K b - -|c8c1 h1g2 c1g1 g2f3|g1f1 f3e2 f1f7
XesSN|862|Kingside attack|r1b1r1k1/pp3B1p/1qpB2p1/6N1/4P1n1/2b3P1/PPQ2P1P/R3R1K1 b - -|g8g7 c2c3 g7h6 h2h4|b6f2 g1h1 f2h2
wihtv|865|Mate in 2|5r1k/2q2nb1/B1Pp2p1/3Qp2p/p3P3/5R2/1P1B2PP/6K1 b - -|c7b6 g1h1 b6a6 f3f7|a6f1 f7f1 f8f1|Back-rank mate
cOMZa|870|Fork|r2qk2r/pp3ppp/2n1bb2/1BP5/4p3/2N2N2/PP3PPP/R2QK2R w KQkq -|c3e4 d8a5 d1d2 a5b5|e4d6 e8e7 d6b5
MfObG|872|Skewer|6r1/p3k3/bp6/7r/8/2PR3N/PP3PP1/R5K1 b - -|a6d3 h3f4 h5g5 f4d3|g5g2 g1f1 g2g1 f1e2 g1a1
U0F1a|873|Smothered mate|r1q1r1k1/1p3Npp/pb6/5p2/8/1Q2P3/PP3PPP/R2R2K1 w - -|f7h6 g8h8 b3g8 e8g8|h6f7|Smothered mate
P0wXu|876|Pin|1r4k1/1P3p1p/6p1/3rp3/8/2pB3P/2Pb1PP1/1R2R2K w - -|e1e2 f7f5 f2f4 e5e4|d3c4 g8g7 c4d5
HVpA2|877|Remove the defender|7q/5pkp/p1p3p1/2p1PpP1/P1br1P1Q/1rN4R/1P5P/1R4K1 w - -|h4h6 g7g8 h3f3 c4d5|c3d5 d4d5 f3b3
Q55Yq|880|Smothered mate|r4k1r/pppPNppp/8/8/1QP5/6Pb/PP2N3/R1B1KB1q w Q -|e7g6 f8g8 b4f8 a8f8|g6e7|Smothered mate
GKmNw|882|Remove the defender|r6k/2p2rp1/b2p3p/4n3/pPp1PN2/4BP2/P1P3PP/3RR1K1 b - -|c4c3 a2a3 e5c4 d1a1|c4e3 e1e3 f7f4
EcvVd|884|Deflection|8/pb5p/1p4pk/2p1R3/6P1/P1P2pK1/1P3R2/6q1 w - -|g3f4 g1f2 e5e7 b7c6|g4g5 h6h5 e7h7
k9hns|888|Double check|2r1r1k1/p1N2qbp/3B2p1/8/Q3p3/4P2P/P3bPP1/2RR2K1 w - -|c7e8 e2d1 c1c8 d1a4|e8f6
glEbi|890|Smothered mate|5rk1/pp3Npp/2p1Q3/8/3qP3/8/PP4PP/2R4K w - -|f7h6 g8h8 e6g8 f8g8|h6f7|Smothered mate
26aBm|893|Remove the defender|r4rk1/pp1q1ppp/2nbp3/1B1p1b2/Q2P1B2/2P1PN2/P4PPP/R3K2R w KQ -|e1g1 a7a6 b5c6 d7c6|a4c6 b7c6 f4d6
30VHc|894|Remove the defender|r3r1k1/1ppb1pp1/p2p2qp/8/4P3/P1PQ1N1P/2P2PPK/4RR2 w - -|e4e5 d6e5 f3e5 g6d6|d3d6 c7d6 e5d7 e8e1 f1e1
rXB8B|895|Back-rank mate|7r/2p2kp1/R4n1p/4r3/8/2P5/P2P1PPP/R1B2K2 b - -|h8e8 c1a3 f6e4 d2d3|e4d2 f1g1 e5e1 a1e1 e8e1|Back-rank mate
aF9ZE|896|Deflection|2knQ3/ppp5/1b3N2/4p1p1/1P4P1/2P3B1/P6K/6q1 w - -|h2h3 g1h1 g3h2 b6g1|e8d7 c8b8 d7d8|Back-rank mate
MvIyT|897|Mate in 2|r3rbk1/ppq2ppp/2ppbn2/8/2BP1P2/2P2N1P/PPQB2P1/R4RK1 w - -|c4d3 e6d7 f3g5 h7h6|d3h7 f6h7 c2h7
aamJS|898|Double check|8/1pr1rpk1/7p/1R1B4/4PpK1/7P/8/8 w - -|g4f4 g7g6 h3h4 g6h5|d5f7 h5h4 b5h5
i0vc4|899|Deflection|2kr3r/1pqb1pN1/p1pb4/2p5/4P3/3P1Q1P/PPP3P1/R1B2RK1 b - -|d8g8 f3f7 g8f8 f7g6|d6h2 g1h1 f8f1|Back-rank mate
6h1Fp|900|Discovered attack|3r1rk1/1q3p1p/1p2pbp1/p1p5/2Pp2Q1/P2P2N1/1P2RPPP/R5K1 w - -|g3e4 f6g7 g4f3 f7f5|e4f6 g7f6 f3b7
18icl|923|Back-rank mate|3r2k1/pp4pp/2ppq3/4b1N1/2P2rPP/3R4/PP2Q3/K2R4 b - -|e6g4 e2e5 f4c4 d3d6|g4d1 d6d1 d8d1|Back-rank mate
0YemS|925|Mate in 2|rn3b1r/pp2k2p/2p3n1/4p1p1/2B5/4Pb1P/PPP2PP1/R1BR2K1 w - -|g2f3 h7h5 e3e4 g5g4|c1g5 e7e8 d1d8|Back-rank mate
XOCeS|932|Mate in 2|8/8/2R1p3/2Pp1k2/P2P1P2/2N1P3/2K2n1r/8 b - -|f2e4 c2b3 e4d2 b3a3|d2c4 a3b4 h2b2
v7J6j|939|Remove the defender|2rr2k1/pp3ppp/2n1pq2/6P1/2NP1b2/P2QnN1P/1P3PK1/R1R5 w - -|f2e3 f4g5 c4d2 f6g6|d3g6 h7g6 f3g5
0ivZC|954|Hanging piece|6k1/3nb1pp/3p4/2p1pp2/2P1N3/5PBP/1r3P2/3R2K1 w - -|e4d6 f5f4 d6f5 f4g3|f5e7 g8f7 d1d7
Btorv|958|Deflection|3r4/pp2p1bp/2rpk1p1/3n4/5Q2/1P6/P4PPP/2R3K1 w - -|f4e4 e6d7 c1c6 d7c6|e4c4 c6b6 c4d5
SMTJe|963|Mate in 2|6rk/R5b1/8/7p/4r3/3N4/PPP5/2K4R b - -|g7h6 c1d1 g8g2 h1h5|g2g1 d3e1 g1e1|Back-rank mate
paoFa|969|Trapped piece|r5k1/1pp2p2/p1p3pp/8/1P2PPn1/P2P1NPq/2P2R1P/R5K1 w - -|f2e2 a8e8 a1e1 h6h5|f3g5 g4h2 g5h3
VgeVm|969|Smothered mate|r4rk1/pp2Bpp1/1q2p2p/3pPb2/8/1PP5/P1QNBnPP/R3R1K1 b - -|f2h3 g1h1 b6g1 e1g1|h3f2|Smothered mate
mGk9W|974|Fork|3q1rk1/1p2bppp/p1bp1n2/3BpP2/P3P3/2PQ4/2P3PP/R1B2R1K b - -|c6d5 e4d5 h7h6 f1f3|e5e4 d3e2 e4f3
FDAaJ|974|Sacrifice|r4r1k/2p3pp/p1Q5/1p5q/8/1BPNP3/PP1N2PP/R5K1 b - -|h5e2 c6e4 e2d2 d3e5|d2f2 g1h1 f2f1 a1f1 f8f1|Back-rank mate
FENKn|975|Remove the defender|r2q1rk1/pp3ppp/1bp2nb1/4p1B1/1P1pP1P1/P6P/B1PNQP2/R4RK1 w - -|d2c4 b6c7 a1d1 g6e4|g5f6 d8f6 e2e4
dr1f3|976|X-ray|4r1k1/pp4pp/3P1p2/3R4/8/7P/PP2r1P1/1K3R2 w - -|d6d7 e8d8 f1c1 e2e7|c1c8 e7d7 c8d8 d7d8 d5d8
8Wzua|981|Mate in 1|3b4/5Rk1/p3B3/2p1P3/2P2P2/PKpP4/2P5/3q4 b - -|g7h6 e6f5 d1b1 b3c3|d8a5
rXAX3|983|X-ray|1r2r1k1/5pp1/8/8/3Q4/PpR5/1Pq2PPP/3R2K1 b - -|c2b2 d1d2 b2b1 d2d1|e8e1 d1e1 b1e1|Back-rank mate
gpQ8Y|984|Attraction|1r4k1/1p3p2/3p3p/R1p3pq/2P4P/2PP1bP1/P2Q1P1K/5R2 b - -|g5h4 d2f4 f3g4 f1g1|h4g3 h2g3 h5h3
UR7X2|986|Double check|3krb1r/B1pb1ppp/Bp6/4n3/4p3/2P3P1/PPP4P/2KR2NR w - -|g1e2 g7g5 e2d4 d7g4|d4c6
wzyRw|990|Smothered mate|r4rk1/pp4pp/1qn1R3/1B1Q4/8/1N6/PPP2nPP/R5K1 b - -|f2h3 g1h1 b6g1 a1g1|h3f2|Smothered mate
4j0q0|990|Sacrifice|r3kbnr/1b3pp1/2p1p3/p3q2p/1n6/N1P2Q2/PP2BPPP/R1B1K1NR b KQkq -|a8d8 c3b4 f8b4 e1f1|d8d1 e2d1 e5e1|Back-rank mate
ycLxy|991|Discovered attack|2r1r1k1/1p4p1/p4nqp/3p1p2/2nN1B2/2P4P/PP3PP1/1Q1R1RK1 w - -|d4f5 e8e4 g2g4 f6g4|f5e7 e4e7 b1g6
5pkr0|993|Pin|6k1/2q5/p3p1R1/1p1pP2p/1PrP1P1P/P6K/3Q4/8 b - -|g8f7 g6f6 f7e7 d2g2|c4c3 h3h2 c3c2
5kPzy|997|Mate in 1|r2qr3/pb1p3p/k1nQ4/4P3/Pp6/2N1B3/1PP3PP/R3K2R w KQ -|d6c5 e8e5 c5b5 e5b5|a4b5
0X3Mw|1004|X-ray|r2r3k/p2P1p1p/6p1/1R1q4/2p5/8/P4PPP/3R2K1 w - -|b5d5 a7a5 d5c5 a8a7|c5c8 a7d7 c8d8 d7d8 d1d8
cGXQH|1006|Remove the defender|4rr1k/7p/p1N5/1p2b1qb/4B3/2P2nPQ/PP3P1P/R4R1K w - -|a1d1 e5g7 d1d5 e8e4|d5g5 f3g5 h3h5
BSXcS|1013|Double check|6k1/5p1p/1p1N2p1/p1b1P3/4QPP1/3p1K1P/2q5/8 w - -|e4a8 g8g7 d6e8 g7g8|e8f6 g8g7 a8g8 g7h6 g8h7
NbmZA|1014|Smothered mate|rnb1k2r/ppppbN1p/5n2/7Q/3Pq3/8/PPP1B2P/RNB1K3 w Qkq -|f7d6 e8d8 h5e8 f6e8|d6f7|Smothered mate
MC9EF|1017|Sacrifice|r4rk1/5p2/1b4pp/p1p1B3/6R1/5R2/PPP3PP/7K w - -|f3h3 g8h7 e5f6 f8e8|h3h6 h7h6 g4h4
EKDAX|1029|Skewer|5r2/pkp5/2p2p2/3p4/1P1P2N1/P3P3/2b1K3/5R2 b - -|f6f5 g4h6 c2a4 h6f5|a4b5 e2e1 b5f1
cdTdQ|1038|Kingside attack|r2q1rk1/4bppp/p2pbn2/1p2p3/3nP3/PPN2B2/1BPN1PPP/R2Q1RK1 w - -|c3d5 d4f3 d1f3 e6g4|d5f6 e7f6 f3g4
R9Z5p|1039|In-between move|r2qk2r/pp2bpp1/2n2n1p/2Pp4/7B/P1N1PP2/1P3P1P/R2QKB1R b KQkq -|e8g8 h4f6 e7f6 d1d5|f6c3 b2c3 d8d5
kAZH3|1045|Mate in 1|r1bq1bnr/ppNpk1p1/7p/n3N3/4P3/1Q6/PP3PPP/R1B1K2R w KQ -|e5g6 e7f6 b3f3 f6g6|f3f5
aIsrR|1049|Kingside attack|rn3rk1/5pp1/2p1pn1p/1b2N2P/pqpPBP2/2N1P3/1PQ2P2/2KR2R1 w - -|e5g4 f6e4 c2e4 a4a3|g4f6 g8h8 e4h7
9iDtM|1050|Discovered attack|rn1qr1k1/pp1bbppp/2p2p2/8/5B2/3B1N2/PPP1QPPP/R3R1K1 w - -|a1d1 e7b4 e2e8 d7e8|d3h7 g8h7 d1d8
WUyAl|1063|Attraction|r2qr1k1/p1pp1pbp/1pn1p1pB/6P1/P2n1P2/2N5/BPP4P/R2Q1RK1 w - -|c3b5 d4b5 a4b5 c6d4|h6g7 g8g7 d1d4
sWOOi|1064|Back-rank mate|r1bq1rk1/pp2bppp/2n5/1Bp5/3pQ3/3P1N2/PPP2PPP/R1B2RK1 w - -|f1e1 f8e8 c1g5 e7g5|e4e8 d8e8 e1e8|Back-rank mate
fiIsz|1066|Skewer|rn1r2k1/pp1q1ppp/2p2n2/2b1p1P1/4P2P/2P1NQ2/PPB2P2/R1B1K2R b KQ -|c5e3 c1e3 d7g4 h1h3|g4g1 e1e2 g1a1
EekZ0|1073|Skewer|r3k2r/p1q2p2/b1p1p1pp/2ppn3/5B1Q/2P1P3/PP3PPP/RN2K2R w KQkq -|h4f6 e5d3 e1d2 d3f4|f6h8 e8e7 h8a8
6lmQW|1073|Deflection|8/8/p2rk2p/1bp3p1/2p1B1P1/2BnP2P/1P3K2/R7 w - -|f2e2 d3e5 a1f1 b5c6|e4f5 e6e7 c3e5
zHK1r|1075|Remove the defender|1r1qr1k1/1p3pbp/p2p2p1/PbpPn3/8/2N3PP/1P2PPB1/R1BQ1RK1 w - -|f1e1 d8c7 e2e4 e5d3|c3b5 a6b5 d1d3
mqtoj|1076|Hanging piece|1k2r3/pp1bp2n/2q1pn2/2pP4/5Pp1/N2QB1Pp/PP5P/R1R3K1 b - -|f6d5 c1c5 c6d6 d3h7|d5e3 h7e4 d6c5
CpQbn|1080|Back-rank mate|2r5/1p6/p5pk/2q1p3/P4r2/3PR2Q/2P3PP/2R3K1 b - -|h6g7 c1e1 c5c2 e3e5|c2f2 g1h1 f2f1 e1f1 f4f1|Back-rank mate
iaA5O|1080|Smothered mate|r4rk1/pp2q1bp/2p2n2/3p4/3P3Q/4P3/PP1B2BP/R4R1K b - -|a8e8 f1g1 f6e4 h4e7|e4f2|Smothered mate
Sxh7w|1085|Mate in 1|2rqr3/pp3pkp/5np1/3p1b2/3Q4/2P2N1P/PP1N1PP1/2KR3R b - -|d8a5 g2g4 c8c3 b2c3|a5a3
6YClP|1088|Trapped piece|r2qkbnr/1pp2pp1/p1np2bp/8/3NP3/2N4P/PPP1BPP1/R1BQR1K1 b kq -|c6d4 d1d4 f8e7 d4g7|e7f6 g7h8 f6h8
IwzJ3|1089|Hanging piece|8/2bk4/1p6/p1p1p3/P1P1K1PN/8/5P2/8 b - -|d7e6 g4g5 c7d8 g5g6|d8h4 g6g7 e6f7
dpDxL|1090|Hanging piece|3r1n1r/ppk1bppp/2p2n2/4p1B1/N3P3/P2R1P1B/1PP2P1P/2KR4 b - -|f8e6 h3e6 f7e6 a4c5|e7c5 d3d8 h8d8
6YguL|1095|Skewer|8/PK6/3r4/4p3/1k6/1P1p4/8/1R6 b - -|d6d7 b7b8 e5e4 a7a8q|d7d8 b8c7 d8a8
vdONx|1102|Sacrifice|5rk1/pp2r2p/5q2/3Q2p1/4p3/P7/1P2R1PP/4R1K1 b - -|g8g7 e2e4 e7e4 d5e4|f6f2 g1h1 f2f1 e1f1 f8f1|Back-rank mate
fckIE|1105|X-ray|3n1rk1/1p2q1p1/5r1p/P2pP3/6Q1/2PB1R2/6PP/5RK1 b - -|e7e5 g1h1 f6f3 f1f3|e5e1 d3f1 e1f1 f3f1 f8f1|Back-rank mate
06Unf|1108|Kingside attack|r2q1rk1/3bbpp1/p1p2nn1/3Pp1p1/2p5/2N2P2/PPQNB2R/2K4R w - -|d2e4 f6e4 c2e4 g5g4|h2h8 g6h8 e4h7
TX1lz|1111|Back-rank mate|2r5/p5Q1/5r2/2q3k1/4P3/3P4/PP3PP1/1K5R b - -|f6g6 f2f4 g5f4 g7g6|c5c2 b1a1 c2c1 h1c1 c8c1|Back-rank mate
iPPBZ|1111|Attraction|4r1k1/pp1n1ppp/2p5/3p1Q2/3P2R1/5P2/PPP2P1q/R4K2 b - -|d7f6 g4g2 h2h6 a1e1|h6h1 g2g1 e8e1 f1e1 h1g1
F09Nn|1113|Smothered mate|r6k/p5pp/2p1Q3/q1b2p2/4b3/2P2NB1/PP3PPP/4R1K1 w - -|f3g5 e4d5 e6e8 a8e8|e1e8 c5f8 e8f8 d5g8 g5f7|Smothered mate
5Jesk|1117|Sacrifice|5r2/5n1k/p1b1p3/1p1p2q1/1P6/4P2R/P3Q1PP/3R2K1 b - -|f7h6 e2c2 g5f5 c2c6|f5f2 g1h1 f2f1 d1f1 f8f1|Back-rank mate
FhJhf|1121|In-between move|3r1r2/ppq1b1pk/2n4p/5p2/2Q1p2N/1PP4P/PB3PP1/3RR1K1 w - -|h4f5 f8f5 c4e4 d8d1|e4f5 h7h8 e1d1
qnBix|1122|Attraction|4r3/p7/1pp5/8/4p2R/2kn4/P3K1PP/3R4 b - -|c6c5 e2e3 c5c4 h4e4|e8e4 e3e4 d3f2 e4e5 f2d1
fST9a|1124|Fork|2krq3/pp4pr/3b2p1/3N1p2/5Pn1/4PQN1/PP1B2P1/2RR2K1 b - -|c8b8 d2c3 e8h8 g1f1|g4h2 f1e2 h2f3
RiGyH|1126|In-between move|rnb1kb1r/1p3p2/p3pP1p/2q5/2BN3p/2N5/P1PQ2PP/1R2K2R w Kkq -|d2d3 b8d7 c4e6 f7e6|d3g6 e8d8 d4e6
rgvRk|1128|Mate in 1|2r1k3/1p3pn1/2n1pRp1/1Q1pP1P1/3P2P1/P4KNr/5B1q/2R5 b - -|h3g3 f2g3 h2d2 b5b7|c6d4
Wd3iu|1129|Hanging piece|2kr3r/ppq3pn/2pbb3/4p2p/4P2P/5NB1/P2Q1PPN/R3R1K1 w - -|d2e3 b7b6 f3g5 d6c5|g5e6 c5e3 e6c7
5PpS8|1132|Deflection|1k5q/pp3p2/3p1p1r/3Pp3/PP2P3/2r4P/3Q1RP1/6RK b - -|c3c8 g1f1 c8g8 b4b5|h6h3 g2h3 h8h3 f2h2 h3f1|Back-rank mate
qFYD1|1133|Mate in 1|7k/8/3pP2b/1Np1p3/2P1P3/2K3Q1/8/5q2 b - -|f1c1 c3b3 c1b1 b3a4|b1b4
ByYge|1134|Pin|3q2rk/7p/3p1p2/p2Pp2Q/3bP3/1P4P1/P4P2/2R2RK1 b - -|g8g5 h5h4 d8g8 h4h3|g5g3 g1h2 g3h3
1VMgh|1134|Double check|r4rk1/p1q2ppp/1pp1pnb1/3p1n2/1P1P4/PN1NP2P/1BP1BPPb/R2Q1R1K b - -|f6e4 d3e1 e4g3 h1h2|g3f1 h2g1 c7h2 g1f1 h2h1|Back-rank mate
9Jkrw|1137|Sacrifice|r2q1rk1/1p4pp/p1ppbp2/b1nN4/P1BQ4/2P3R1/1B3PPP/R5K1 w - -|d5f4 e6c4 d4c4 g8h8|f4g6 h7g6 g3h3
SuhK1|1137|Discovered attack|r5k1/7p/3q4/1p3p2/1rpPp3/4P2P/2Q2P2/1R3R1K w - -|f1g1 g8h8 c2c3 b4b1|d4d5 d6e5 c3e5
Y9mCa|1139|X-ray|rr4k1/1p3pp1/pR6/2Pp3p/3Pq3/P3PpPQ/5P1P/1R4K1 b - -|g7g6 h3d7 e4d3 b6b7|d3b1 b7b1 b8b1|Back-rank mate
b0cvY|1141|Pin|2kr3r/pPp1qppp/4b3/8/Q1P5/2n5/P3BPPP/R1B1K1NR b KQ -|c8b8 a4b3 e6c4 b3c4|d8d1|Back-rank mate
r42tU|1145|Attraction|8/2Q3kp/3p1r2/5p2/1P6/PbR1PqPK/5P2/6R1 b - -|b3f7 c3c4 f6h6 c4h4|h6h4 h3h4 f3h5
Xeww5|1146|Skewer|8/2Q5/8/8/p7/P1p5/2K5/4qk2 b - -|e1f2 c2c3 f2e3 c3c4|e3c1 c4d5 c1c7
UH2iw|1147|In-between move|1r1q1r1k/p5bp/2Bn4/1b3p2/3P1P2/4BQ1P/P4N2/1R2R1K1 b - -|d8a5 c6b5 b8b5 b1b5|a5e1 g1h2 d6b5
V5IGG|1152|X-ray|r3r1k1/5npp/5p2/8/p7/5Q2/5PPP/B2R2K1 b - -|a8b8 d1d4 b8b1 d4d1|e8e1 d1e1 b1e1|Back-rank mate
MMxxW|1154|Sacrifice|1r2r1k1/2p2p1p/p1Q3p1/8/4p2P/2P1P1R1/1q3P2/6RK w - -|h4h5 b2f2 h5g6 h7g6|g3g6 f7g6 c6g6 g8h8 g6g7
0FGj0|1160|Kingside attack|3r3r/pp1n1kp1/4p1p1/2qn4/2N3P1/1P3Q1P/P4P2/3R1RK1 b - -|f7e7 f1e1 d8f8 f3d5|c5f2 g1h1 h8h3
cXUqm|1162|Deflection|3r2k1/p1q2pp1/1p2pn1p/2p5/B7/5PP1/PP2Q2P/5R1K w - -|f1d1 d8d1 e2d1 c7b7|d1d8 g8h7 a4c2 g7g6 d8f6
CX2ID|1167|X-ray|3r2k1/p4ppp/q7/5p2/1prN4/2PQ3P/PP3PP1/3R1RK1 w - -|d3f5 b4c3 f5g5 c4d4|g5d8 d4d8 d1d8|Back-rank mate
lJeo9|1174|Mate in 1|4R3/8/8/8/1P6/P4k2/7r/4K3 b - -|h2a2 e8a8 f3e3 a3a4|a2a1|Back-rank mate
txls0|1176|Back-rank mate|3r2k1/5ppp/p1pPqb2/1p6/4p3/5N2/PPPQ1PPP/3R2K1 w - -|f3g5 f6g5 d2g5 d8d6|g5d8 d6d8 d1d8 e6e8 d8e8|Back-rank mate
uXItM|1178|Mate in 1|3r2kr/1bq3p1/pp2p1Qp/n3N3/P1PP3R/6P1/4KPP1/1R6 w - -|g6e6 g8h7 h4h6 g7h6|e6g6
wYVms|1183|X-ray|5rk1/pp3ppp/2p1p3/2P5/1P1rQ3/P1qP4/5PPP/R2R2K1 w - -|e4e5 f8d8 e5c7 d4d3|c7d8 d3d8 d1d8|Back-rank mate
S0J1B|1188|Fork|2Q3k1/b3qp1p/p2r1p2/3P4/8/1P4P1/PB3P1P/5BK1 b - -|d6d8 c8g4 g8f8 f1c4|e7e1 g1g2 e1f2 g2h3 f2b2
gR7TG|1189|Hanging piece|7k/1bqn1p1p/p3r1p1/bp2pNQn/2p1P3/2P1R3/PPB2PPP/3R2K1 w - -|e3h3 d7f8 g5h6 g6f5|h6f8|Back-rank mate
7JbcV|1200|Smothered mate|5rk1/2p3pp/p2b1q2/2np4/2p3Q1/2P1B1N1/PP4PP/4R2K b - -|c5d3 e1f1 f6f1 g3f1|f8f1 e3g1 d3f2|Smothered mate
FyGmE|1210|Hanging piece|8/5p2/8/p3k3/3ppR1p/P6P/4npK1/8 w - -|g2f1 d4d3 f4f2 d3d2|f1e2 d2d1r e2d1
9desn|1217|Hanging piece|r5k1/p1q1bppp/b1p1pn2/2p5/N1P1P3/1P3N2/P3QPPP/R1Br2K1 w - -|e2d1 f6e4 d1e2 a8d8|e2e4 d8d1 f3e1
Fwktc|1225|Hanging piece|4q3/k7/pp3r2/3Q4/PB2p3/4PnP1/1R2K3/8 w - -|b4c3 f6c6 c3d4 e8e7|d5c6 f3d4 e3d4
iGOL5|1238|Mate in 2|3r1qk1/6p1/1p5p/p3B3/P3Q2P/1p6/1P3PPK/8 w - -|e4c4 g8h8 c4c1 f8f2|c1h6 h8g8 h6g7
X8AQK|1244|Kingside attack|3r3r/1pp2pk1/p1np4/2bBp3/4PPb1/2PP4/PP4PP/RN3R1K b - -|g4e2 f1e1 c5f2 e1e2|h8h2 h1h2 d8h8
yciOI|1256|Discovered attack|6R1/8/6P1/1B3k2/P2b4/5K2/2r5/8 b - -|c2c3 f3e2 c3e3 e2f2|e3e8 f2f3 e8g8
07e4t|1259|Trapped piece|1r1qkbnr/1b1ppppp/p7/4P3/2p5/2NP1Q2/PPP2PPP/R1B1K2R w KQk -|f3g3 e7e6 c1e3 f8b4|g3g7 b4f8 g7h8
erpkZ|1262|Mate in 2|1Q4k1/4rp2/p1p3p1/P7/2RP4/q5P1/5PP1/6K1 b - -|g8g7 c4c6 a3a5 c6c8|e7e1 g1h2 a5h5
bnjUr|1272|Remove the defender|r1bqr1k1/pp2bppp/2n2n2/3p4/3N4/2N1P1P1/PP3PBP/R1BQ1RK1 w - -|f1e1 a7a6 d1b3 e7b4|d4c6 b7c6 b3b4
wvoWg|1280|Pin|2r2rk1/p4ppp/4pq2/1Np5/Qn6/3P4/PPP2PPP/2KR3R b - -|f6f2 d1d2 f2f4 g2g3|b4d3 c2d3 f4a4
b5BrV|1289|Skewer|r7/5p1p/6p1/P2p4/k2P1P2/1b1K2P1/6BP/R7 b - -|a4b4 a1b1 b4a3 d3c3|a8c8 c3d2 c8c2 d2e3 c2g2
UQmsA|1292|In-between move|3r1r2/2qn1pk1/p5p1/1p4bp/1P6/2P2Q1B/P5PP/3R1R1K w - -|f3d5 d7f6 d5g5 d8d1|g5f6 g7g8 f1d1
OwyWq|1300|Attraction|2r3k1/5pp1/2P1r2p/8/2R1p2P/4N1b1/6P1/5R1K w - -|e3f5 g3b8 g2g4 c8c6|c4c6 e6c6 f5e7 g8f8 e7c6
bomzT|1308|Pin|b3k3/r5r1/p1q1P2p/8/2pP1R2/2P4Q/P3R1PP/6K1 w - -|e2b2 e8e7 f4f5 c6e6|f5e5 e6e5 d4e5
0QA4Q|1309|Mate in 2|2k3r1/1pp5/p5n1/5r2/1P1Np3/2P1B3/P4PPP/3R1RK1 b - -|f5h5 d4e6 g6h4 e6f4|h4f3 g1h1 h5h2
QZadA|1311|Kingside attack|r2q1rk1/pp3ppp/1b3n2/3pN1B1/1P4b1/P1NQ4/5PPP/n4RK1 w - -|e5g4 a1b3 c3d5 d8d5|g4f6 g7f6 d3d5
v2jOh|1314|Trapped piece|2rr2k1/2qnbppp/p3bn2/1p2p3/1Pp1P3/2P2NNP/P1QBBPP1/3R1RK1 w - -|c2c1 d7f8 f3e5 c7e5|d2f4 e5f4 c1f4
kYmUm|1324|Mate in 2|rnb1k2r/pp3pp1/5q2/3p2Bp/8/1BP3KP/PP4P1/RN1Q2NR b kq -|h5h4 g5h4 f6h4 g3h2|h4f4 g2g3 f4f2
zNuMn|1328|Skewer|8/8/4p2q/4Kb2/1Q6/5P2/4k3/8 w - -|b4c4 e2f3 c4f1 f3e3|f1c1 e3d3 c1h6
TGPLi|1330|Kingside attack|3qr1k1/r1p3bp/p4Np1/1p1P1p2/6Q1/8/PP1B1PPP/R3R1K1 b - -|g7f6 e1e8 d8e8 a1e1|e8e1 d2e1 f5g4
NHNJf|1330|In-between move|r2qr1k1/2n3bp/pp1p2p1/2P2p2/5N2/P1P1B1QP/1P3PP1/1R2R1K1 b - -|b6c5 b1d1 a8b8 e3c5|e8e1 d1e1 d6c5
KlxNO|1332|Fork|4rrk1/ppp4p/3pR1n1/3P2q1/2B5/2Q5/PP3P1P/6RK b - -|g5f5 f2f4 b7b5 c4d3|f5d5 d3e4 d5e6
hUL3N|1333|Pin|8/1p2qk1p/3r2p1/2QP1p2/1P2p3/5B1P/5PPK/8 w - -|f3e2 e7e5 g2g3 e5d5|e2c4 d5c4 c5c4
5aFX0|1338|Fork|8/2R4p/8/p2p1kP1/1b1p3P/1P1P2P1/7K/8 b - -|f5g6 g3g4 h7h6 h2g3|b4d6 g3f3 d6c7 g5h6 g6h6
0DyM8|1339|Deflection|2b1r1k1/6pp/1p1p4/p2P2PP/2Pp4/1P6/2B5/5RK1 w - -|g5g6 h7g6 c2g6 e8f8|g6h7 g8h7 f1f8
8E22e|1345|Kingside attack|rnb1k2r/ppp2p2/3n4/3Pq2p/2B2p1P/8/PPP1Q1PR/RNB3K1 b kq -|d6c4 e2c4 f4f3 c1f4|e5e1 c4f1 f3f2 g1h1 e1f1|Back-rank mate
X3g6V|1347|X-ray|8/4kp1p/8/1p1B1pp1/3P4/r3P1PP/1br2P2/1R1R1K2 w - -|d1e1 a3c3 e1e2 b5b4|b1b2 c2b2 e2b2
oHH4a|1352|Skewer|1n2r1k1/p4p2/2p4p/2q4P/8/1B4P1/P1P3P1/bN1Q1KNR b - -|c5g5 g1e2 e8d8 d1c1|g5c1 e2c1 d8d1 f1e2 d1h1
k5T4h|1358|Pin|r2q1rk1/ppp3p1/6Qp/3nN3/3N4/8/PP3PPP/R4RK1 b - -|d5f4 g6e4 d8g5 f1e1|f4h3 g1h1 h3f2
LoNKX|1366|Attraction|5r1k/2Rb1ppp/p1N5/P5Q1/4p3/7P/1r3qPK/8 w - -|c7d7 e4e3 d7d8 f8g8|d8g8 h8g8 g5d8|Back-rank mate
QiTqD|1369|Deflection|2R2R2/r4p2/p3prpk/1p1p4/3P4/PP4KP/5P2/8 w - -|f8h8 h6g5 h8h4 g5f5|h4f4 f5g5 h3h4 g5h6 f4f6
Adjn1|1371|Hanging piece|R7/ppp2rpk/2nq3p/5b2/8/1Q1B4/P4PPP/bN4K1 w - -|b3f7 d6d3 b1d2 d3d2|f7f5 g7g6 f5f7 a1g7 f7g8
EXWHr|1373|Attraction|3R4/p5rk/1p5r/8/8/P1P3p1/1P1R2K1/8 w - -|d8d7 h6h2 g2f3 g3g2|d7g7 h7g7 d2g2 h2g2 f3g2
1Otx3|1374|Trapped piece|r2q1rk1/pp2b1pp/n1ppbn2/5p2/2PP4/P1NB1N2/1P3PPP/R1BQR1K1 b - -|e6d7 f3h4 f6e4 c3e4|f5e4 d3e4 e7h4
inY2g|1379|In-between move|r3r1k1/2p1bpp1/p1nq1n1p/1p1pN2b/3P4/1BP3B1/PPQN1PPP/R3R1K1 b - -|d6e6 e5g6 h5g6 c2g6|e6e1 a1e1 f7g6
q5T5T|1381|Mate in 1|5R2/k2K4/p2Bp3/P2b1p2/2r5/8/8/8 w - -|d7e7 a7b7 f8b8 b7c6|b8b6
xfYOd|1385|In-between move|r3r1k1/pp3bpp/5p2/3p1P2/q2P1QP1/1P1B4/P4K1P/R3R3 b - -|a4b4 a1c1 a8c8 c1c8|b4e1 f2g2 e8c8
sJvIy|1388|Trapped piece|r1bqk2r/2p2ppp/p1pb4/1pn1p1N1/8/P7/BPP2PPP/RNBQ1RK1 b kq -|e8g8 d1f3 d8e7 f3c6|c8b7 c6b7 c5b7
IjQEB|1392|Kingside attack|2rqr1k1/5pp1/p1n4p/1p2N3/3pNQ2/PP1P4/1P3PPP/2R1R1K1 b - -|c6e5 c1c8 d8c8 e4d6|e5f3 g2f3 e8e1
PcwBr|1395|Sacrifice|1k1r1b1r/pppqn1pp/5n2/QP3p1b/P2p4/3P2P1/2P1NP1P/1RB1KNR1 w - -|c1f4 e7d5 e2d4 d5f4|d4c6 b7c6 b5c6 b8a8 c6d7
5MCpV|1407|Smothered mate|r1b2rk1/p1p3pp/2p5/2bp1p2/3Nn2q/1QP2N2/PP3PPP/R1B1R1K1 b - -|h4f2 g1h1 c8e6 d4e6|f2g1 f3g1 e4f2|Smothered mate
lOlVa|1417|Hanging piece|1r3rk1/2q1b1pp/p2ppn2/8/2p1PB2/P1N2Q2/1PP3PP/R4R1K w - -|a1b1 e6e5 f4e3 f6d5|c3d5 f8f3 d5c7 f3f1 b1f1
GcUY5|1419|Fork|r3k2r/pp1B1ppp/4pn2/3pq3/1P4n1/P1N3N1/2QB1PPP/R4RK1 b kq -|e8d7 c2a4 d7e7 f2f4|e5d4 g1h1 d4d2
NrIwp|1423|Attraction|5q2/6pk/1Q2p2p/3pP3/4b1P1/1p2P1K1/1P2B2P/8 b - -|f8f7 b6b3 h6h5 h2h3|h5h4 g3h4 f7f2
TkRmC|1429|Back-rank mate|5k1r/pp1r3p/2n4p/5R2/8/1B6/PPP2PPP/2K4R b - -|f8g7 h1d1 c6d4 f5f4|d4e2 c1b1 d7d1|Back-rank mate
Jv5Yn|1433|Remove the defender|r1bqkb1r/pp2npp1/2n1p3/3pP1N1/3P2B1/8/PP3P1P/RNBQ1RK1 b kq -|e7g6 d1f3 f7f6 g5e6|c8e6 g4e6 c6d4
qK0PU|1438|Back-rank mate|8/p5pk/2Q1B1b1/4R2p/3P1q1n/2P1p2P/PP3r2/K2R4 b - -|e3e2 d1e1 f2f1 e5e2|f4c1 e1c1 f1c1|Back-rank mate
NbU8K|1445|Double check|r5k1/pp2q1rn/2n2p1R/2bpp1p1/6b1/PP2PN2/1BP1QPB1/1NKR4 w - -|d1d5 e5e4 e2c4 e4f3|d5d8|Back-rank mate
NSMCG|1447|Trapped piece|r4rk1/pbp1qppp/2p5/2bpP3/B4B2/5Q2/PPP2PPP/2KRR3 b - -|e7e6 f3g3 a7a5 a4b3|a5a4 b3d5 c6d5
TPKFC|1452|Pin|3r4/p6k/5b2/2q2bp1/8/1BP1BQP1/PP3P1K/4R3 b - -|c5c8 f3h5 h7g7 e3g5|d8h8 g5f6 g7f6 h5h8 c8h8
P1djU|1454|Double check|r2qr1k1/ppp4p/6p1/5B1n/3b2R1/2N4P/PPP3P1/R2Q3K b - -|d8d6 f5d3 h5g3 h1h2|g3f1 h2h1 d6h2
RMkti|1458|Smothered mate|8/6bk/6pp/4pb2/4N3/2Q1q1Pn/P5BP/5R1K b - -|e3b6 c3f3 f5e4 f3e4|b6g1 f1g1 h3f2|Smothered mate
mPkGY|1462|Back-rank mate|2kr1r2/ppp3p1/6q1/4p2p/1b2P2P/4Q1P1/PP4BK/R4R2 w - -|e3a7 g6a6 f1f8 a6a7|g2h3 c8b8 f8d8|Back-rank mate
Gw2U6|1469|Skewer|2q5/R1P1rkpp/2Q5/1p1p4/3B4/1P2P3/6PP/5K2 b - -|c8f5 f1e2 f5g4 e2d3|g4d1 d3c3 d1c1 c3b4 c1c6
y6tFC|1471|Double check|2k3rr/pppnqp2/3pb3/3Pp3/2B1P2p/2N2P2/PPP1N2K/R4QR1 b - -|e6f5 e4f5 g8g3 e2g3|h4g3 h2g3 e7h4 g3g2 h4h2
bbjja|1479|Deflection|r4rk1/p2bRp2/1p4pp/2pP4/2P1n1P1/3B3P/P2K1P2/4R3 w - -|e1e4 a8d8 f2f3 f8e8|e7d7 d8d7 e4e8
kRYMJ|1484|Hanging piece|8/p3kp1p/1p1pp1p1/2b1P3/5PP1/3K3P/1P6/2R5 b - -|d6e5 f4e5 a7a5 c1c5|b6c5 g4g5 e7d7 d3c4 d7c6
26F84|1488|Hanging piece|r2qkbnr/2p2ppp/3p4/4p3/1N2b3/5N2/PPP2PPP/R1BQ1RK1 b kq -|g8f6 c1g5 d6d5 f3e5|f8b4 e5c6 d8d6 c6b4 d6b4
lQ7dN|1492|Deflection|2r1k1r1/1p2bp1p/p3P3/1b1p1p1N/5B2/1Pq5/3Q2PP/R6K w - -|e6f7 e8f7 d2d5 f7f8|f4h6 f8e8 d5g8
RUdEE|1498|Deflection|1n5r/1b3pk1/1q2pp2/1Bb4p/Q1R5/5P2/PPP3PP/1K3R2 w - -|c4h4 b8c6 g2g4 h5g4|a4g4 g7f8 h4h8
1bWNl|1500|Smothered mate|r6k/p4Qpp/p4b2/2qp4/P3n3/3R4/5PPP/2B2RK1 b - -|e4f2 f7d5 f2h3 g1h1|c5g1 f1g1 h3f2|Smothered mate
IwnaY|1502|Trapped piece|r4rk1/5pp1/p3p2p/1p1pb3/3N2R1/2P5/qPQ2PPP/3R2K1 w - -|d4b3 b5b4 g4b4 e5d6|d1a1 a2a1 b3a1 d6b4 c3b4
q8RVW|1506|Hanging piece|r4rk1/pp3pp1/2pp1b1p/8/8/1b4P1/qPQBPPBP/3RR1K1 w - -|c2f5 b3d1 g2e4 g7g6|f5f6 a2e6 f6e6 f7e6 e1d1
TQReh|1508|In-between move|r3r1k1/1pp2pp1/p1q2n1p/2P1p3/3P4/1N5P/PPQ2PP1/3RR1K1 b - -|e5d4 b3d4 c6d5 d4e6|e8e6 d1d5 e6e1 g1h2 f6d5
bMSs7|1511|Skewer|1n3qk1/r5b1/p7/1p1ppp1Q/P2P4/8/1PP5/2K4R w - -|h5h7 g8f7 h7f5 f7g8|f5h7 g8f7 h1f1 f7e7 f1f8
fJlxw|1512|Deflection|r1q2bnr/pp2pkp1/n1P2pp1/8/6P1/3P3P/PPQ1PPB1/RNB1K2R b KQ -|a6b4 c2b3 e7e6 c6b7|c8c1 b3d1 b4c2 e1f1 c1d1|Back-rank mate
WtDCh|1518|Attraction|5rrk/3R1p1p/p4PpQ/4p3/2p5/3R4/1PP2PPP/q1K5 w - -|c1d2 c4d3 d7d3 a1b2|h6h7 h8h7 d3h3
PaxTE|1525|Fork|r4rk1/ppqbppbp/2np1np1/2p5/4PP2/2NPB1PP/PPPQN1B1/1R3RK1 b - -|f6h5 f1f3 c6d4 e2d4|c5d4 c3d5 d4e3 d5c7 e3d2
cTIkR|1526|Pin|7r/p4kp1/8/3Qp1pq/6R1/P5K1/1P3PP1/8 b - -|f7f6 d5f3 f6e7 f3f5|h5h2 g3f3 h8f8 f5f8 e7f8
spyl3|1528|Smothered mate|3r1rk1/1pp2ppp/p7/2P1q1N1/P5n1/1QP1B3/B5PP/5RK1 w - -|f1f7 e5e3 f7f2 g8h8|b3g8 f8g8 g5f7|Smothered mate
tihxX|1535|X-ray|2r3k1/1q3pp1/R1p1bn1p/Q1Pp4/3N4/1p1BPP1P/1P4P1/6K1 w - -|d4c6 c8c6 a6a8 c6c8|a5d8 f6e8 d8e8 c8e8 a8e8|Back-rank mate
Pemur|1535|Back-rank mate|3r4/5pkp/p5p1/1q6/PP6/3b4/3Q1PPP/3R2K1 b - -|b5a4 d2c3 g7g8 d1d3|a4d1 d3d1 d8d1 c3e1 d1e1|Back-rank mate
Ycllh|1537|Trapped piece|8/7k/2R3p1/7p/2p5/5PPP/2r5/4K3 w - -|h3h4 c2g2 c6c4 g2g3|e1f2 g3h3 f2g2 h3h4 c4h4
Y2YRk|1549|X-ray|2kr4/2p2pQp/2p5/8/8/4qPB1/P5PP/5R1K b - -|e3e2 f1e1 d8d1 g7c3|e2f1 e1f1 d1f1|Back-rank mate
ozHal|1552|Sacrifice|4r3/pp4k1/3p2p1/3Pb1B1/8/1P5P/P5K1/4R3 w - -|h3h4 e8c8 e1e2 b7b5|e2e5 d6e5 d5d6 c8b8 d6d7
Acjpb|1552|Discovered attack|8/8/8/2nk4/2p5/1r6/1PRB4/3K4 b - -|b3h3 c2c3 c5d3 c3a3|d3b2 d1c1 h3a3
MtHYN|1553|Discovered attack|1r5k/1P5p/p7/P1q5/2PnBp2/5P2/5KP1/1R1R4 w - -|b1b6 d4c6 f2f1 c5a5|b6c6 b8b7 c6c8 h8g7 e4b7
q2z20|1563|In-between move|1r3rk1/p1p2pp1/4pnp1/8/4P3/q3B3/2QK2PP/4RB1R w - -|e1b1 f8d8 d2e2 f6e4|b1b8 d8b8 c2e4
teLef|1563|Double check|2rr2k1/4Nppp/p7/8/qp2P2P/P2PR3/1PbQ2P1/K6R b - -|g8h8 e7c8 b4a3 c8b6|a3b2 a1b2 a4b3 b2a1 b3a3
ZnT19|1569|Remove the defender|r2qk2r/ppp2pp1/1bnp1n1p/8/2BPP3/2N2b1P/PP3PP1/R1BQR1K1 w kq -|g2f3 c6d4 c3d5 e8g8|d5b6 a7b6 d1d4
dstt5|1572|Pin|r4rk1/1p2b1pp/p2p4/3Ppb2/8/2BQ4/qP3PPP/2R1KB1R w K -|d3g3 a2d5 c3d2 e5e4|f1c4 d5c4 c1c4
sJ1Hq|1572|Smothered mate|r5rk/ppp5/2N4p/8/3pPp1q/PQ1P1B2/5nPP/R1R3K1 b - -|f2h3 g1h1 h4f2 b3e6|f2g1 c1g1 h3f2|Smothered mate
YYnBr|1579|Mate in 1|2kr2r1/2p5/pp2P3/2bP3p/2qBQp1P/5P2/PR3KP1/7R w - -|h1d1 d8d5 b2d2 d5d4|e4a8|Back-rank mate
THCJ4|1579|Mate in 2|7n/2q3pk/4Q2p/1pp4P/3p4/5NP1/1P3P2/6K1 w - -|f3e5 c5c4 e5g6 h8g6|h5g6 h7h8 e6e8|Back-rank mate
oCNp2|1582|Skewer|2r3k1/1p3pp1/p3p2p/2qpP3/8/P4N1P/1P3PP1/1RnQ2K1 w - -|b2b4 c5c3 a3a4 c1d3|b1b3 c3c1 b3d3
HALlH|1584|Back-rank mate|2k5/pp5R/2p1p3/3p4/1K3r2/1P1P3B/1Bq5/8 w - -|b4a3 f4f6 b2f6 c2d3|h3e6 c8b8 f6e5 b8a8 h7h8|Back-rank mate
mmRhQ|1589|Double check|4rrk1/1p1q2bp/p2p2p1/2pNn3/2Pp4/PQ3P2/1P4PP/R1B2RK1 w - -|h2h3 b7b5 c4b5 a6b5|d5f6 g8h8 f6d7
4paKz|1591|Sacrifice|8/1b2k3/4p1p1/2p1PpPp/2P4P/4K3/4B3/8 w - -|e3f4 e7d8 e2d1 d8c7|d1h5 g6h5 g5g6
ToND5|1598|Back-rank mate|2kr4/ppp2ppp/2n5/6Q1/1b2p1q1/2P1B3/PP3PPP/R3K1NR b KQ -|g4d7 c3b4 c6b4 e1f1|d7d3 g1e2 d3d1 a1d1 d8d1|Back-rank mate
3NifC|1598|Hanging piece|2r2rk1/4qppp/p2R1b2/1pn1P3/8/2N1Bb1P/PPQ2PP1/5RK1 w - -|c3d5 f3d5 e3c5 c8c5|c2c5 f6e5 d6d5 e7c5 d5c5
Dc50b|1599|Kingside attack|r2q1rk1/p3bppp/2p1b3/2ppP3/3P4/2P2Q2/P1P1N1PP/R1B2RK1 w - -|f3g3 g8h8 e2f4 e7h4|f4e6 f7e6 f1f8 d8f8 g3h4
FdRqA|1602|Deflection|3r1rk1/pp2qppp/2p1p2P/4P3/5B2/2P1Q3/P1K5/R4R2 b - -|e7a3 h6g7 f8e8 f1d1|a3a4 c2b2 d8d1 a1d1 a4d1
dlXRP|1603|Mate in 2|5rk1/p1q2pp1/1p2p3/4P2Q/3R4/P7/2r2PPP/B4nK1 w - -|d4h4 f7f6 e5f6 c2c1|f6f7 c7f7 h5h8|Back-rank mate
wFy8l|1606|Double check|8/pp4kp/5p2/3P2p1/P2P1pQ1/1Pb4P/5PP1/4q1BK w - -|h3h4 c3d4 h4g5 d4f2|g5f6 g7f6 g4f4
2U3Ex|1614|Skewer|8/1P6/2PK1k2/4r2p/6p1/6b1/8/1R6 w - -|d6d7 e5e7 d7d8 g3b8|b1f1 f6e6 f1e1 e6d5 e1e7
nJZKl|1617|Fork|r1bq1rk1/p5p1/5p1p/2pnp2P/3p2P1/P2Q1PB1/1PP1P3/R3KB1R w KQ -|g4g5 f6g5 e1c1 c8f5|e2e4 f5e6 e4d5
nLFcS|1623|Remove the defender|r2q1rk1/1b2np2/p5p1/1p1p2Np/2pB3Q/P1Np4/BPP3PP/R4RK1 b - -|d3c2 a1c1 e7c6 g5f3|d8h4 f3h4 c6d4
9CQUy|1625|Mate in 1|r1b4r/2q1k1pp/p3P3/2p5/2n5/8/1R4QP/5RK1 w - -|g2g7 e7d6 f1d1 d6c6|g7g2
9uMUg|1631|In-between move|r3k1r1/pp1b1p1p/4p2Q/2bpq2p/8/2P5/PPN2PPP/1R2KB1R w Kq -|f1e2 d7b5 c2e3 c5e3|e2b5 e8e7 h6e3 e5e3 f2e3
nufNE|1637|Attraction|r1b2r1k/1p1p2pp/1q3b2/p2R3Q/4p3/1B6/P1P2PPP/1K4NR w - -|d5b5 b6f2 g1h3 f2g2|h5h7 h8h7 b5h5 h7g6 h3f4
H8A4z|1641|Kingside attack|2r3rk/1b3ppp/pq6/1p2PpQP/3Np3/P1P3R1/1P4P1/R3K3 w Q -|e5e6 f7e6 h5h6 b6c7|d4e6 c7f7 h6g7
f96CR|1652|Mate in 1|8/8/4kpp1/p2p4/Pb1P2P1/1Pn1PK2/7R/8 b - -|c3e4 h2c2 e4d2 f3f4|b4d6
dgFdt|1656|Sacrifice|5r1k/7p/2p4r/p1q1p3/4P1R1/5NK1/3RBN2/8 w - -|f2d3 c5c3 d3e5 a5a4|e5f7 f8f7 d2d8 f7f8 d8f8|Back-rank mate
51j5Q|1664|Kingside attack|4nrk1/p5pp/4b3/q3Pp2/4rB2/P5QP/4NPP1/2R1R1K1 b - -|e6c4 f4e3 f5f4 g3f3|f4e3 f3e4 e3f2
HBZm7|1665|Pin|r5r1/pp2nB1k/2nq3p/2p4N/3pPp2/2PP1Q1P/PP5K/2R3R1 b - -|g8g1 c1g1 c6e5 f3f4|e5f3 h2g2 d6f4 h5f4 f3g1
xsOoE|1671|Trapped piece|8/1k1r1pB1/p1p1p1q1/1pPr2p1/1P1P2P1/P2R3P/6K1/3RQ3 b - -|g6g7 e1e4 f7f5 e4e6|d7e7 g4f5 e7e6
U8l71|1675|X-ray|3r3k/2p1q1pp/pb6/1p1Q4/1P1P1p2/P7/3B1PPP/5RK1 w - -|d5c6 d8d4 f1e1 d4d2|c6e8 e7e8 e1e8|Back-rank mate
JsFj8|1690|Remove the defender|3q1rk1/p3bppp/4p3/3pP3/b1pP4/Pr2B3/1P2BPPP/1R1Q1RK1 w - -|d1d2 d8b6 e2d1 b3a3|b2a3 b6b1 d1a4
LDTNQ|1700|Back-rank mate|r2B1rk1/pb1p1pbp/5Np1/1Bp1p3/4P3/8/PPP2PPP/2KR2nR b - -|g8h8 d1d7 f8d8 d7b7|g7h6 f2f4 h6f4 c1b1 d8d1|Back-rank mate
qzuCI|1701|Smothered mate|r1b1r1k1/2q2pp1/p3pn2/1p1p2N1/2pP1P1Q/2P5/PP3PPP/2KR3R w - -|d1e1 c7e7 e1e3 b5b4|e3h3 g8f8 h4h8 f6g8 g5h7|Smothered mate
4wYsO|1705|Mate in 2|r2qkb1r/1b2pppp/p1np4/1p6/3N2Q1/1B6/PPP2PPP/R1B1R1K1 w kq -|b3f7 e8f7 g4f3 f7g8|f3d5 e7e6 d5e6
oHkVu|1709|Fork|3r2k1/p4ppp/1p2p2q/4R3/2P5/1Q5P/PP3PP1/6K1 b - -|h6c1 g1h2 d8d1 b3a4|c1f4 g2g3 f4f2
Oz9hX|1710|Smothered mate|r5k1/p4ppp/2N2n2/1pQ5/1P2P3/q4bP1/6BP/4R1K1 w - -|c5e7 f3g2 c6d8 g2f3|e7f7 g8h8 f7f8 f6g8 d8f7|Smothered mate
wFT0H|1714|X-ray|rn1q2nr/pbpkbQ1p/1p2p3/3pp1p1/3PP3/2PB4/PP3PPP/RN2K1NR w KQ -|d4e5 d5e4 d3c4 b7d5|c4d5 e6d5 f7d5
hiZn7|1716|In-between move|r1b1r1k1/2p2pp1/pp1q3p/3P4/4N3/1B5P/PP3RP1/2RQ2K1 b - -|e8e4 d1f3 d6e7 c1c7|e4e1 g1h2 e7c7
1n8Gi|1721|Hanging piece|1r6/1P3pk1/3p4/3p4/3P2n1/3rPpP1/R4PNp/1R5K w - -|g2f4 b8b7 b1c1 b7c7|f4d3 c7c1 d3c1
wfsZW|1727|Mate in 1|8/5pk1/p2Q2p1/3Pp3/7P/5PK1/P3q2P/8 b - -|e2e3 a2a4 a6a5 h2h3|e3g1
btU5Q|1728|Trapped piece|5k2/5ppp/ppr5/3p4/P2P1PP1/2P5/1P3KP1/4R3 b - -|g7g6 e1e5 c6d6 f2e3|f7f6 e5d5 d6d5
NusWb|1731|Mate in 1|r2q1br1/pbpnpk2/1p1p4/8/3P1B2/2P1P3/PPQ2P1P/RN2K1R1 w Q -|c2h7 f8g7 f4h6 d8f8|h7g6
7wVAA|1733|Smothered mate|6k1/4Qppp/4p3/1P1p4/3PnP2/5N2/1P4PP/q3N1K1 b - -|h7h6 b5b6 a1b2 b6b7|b2f2 g1h1 f2f1 f3g1 e4f2|Smothered mate
iXMjb|1733|In-between move|r1b2r1k/1p2q1bp/5np1/p2p1p2/4p3/NQP1PNB1/PP3PPP/R3K2R w KQ -|f3e5 f6h5 b3d5 h5g3|e5g6 h7g6 h2g3 g7h6 h1h6
6uFPv|1739|Sacrifice|6k1/2B2ppp/8/2b5/p2p4/2PK1P2/1P4PP/8 b - -|d4c3 d3c3 a4a3 b2b3|c5d4 c3d4 a3a2
y7sGX|1740|Remove the defender|2r1k1r1/p3b2p/1pn1pp1p/3pP3/3P4/PN3NP1/1P2KP1P/R1R5 w - -|c1c2 e8d7 a1c1 f6e5|c2c6 c8c6 f3e5
vkapX|1744|Back-rank mate|4k3/3R3Q/pq2pbp1/8/8/2P5/PP3PPP/2K5 b - -|f6g5 c1b1 b6f2 d7b7|f2f5 b1a1 f5f1|Back-rank mate
pFj62|1747|Sacrifice|2k2b1r/ppp2ppp/4p3/4q3/P7/1PN2Q1P/5PP1/3R2K1 w - -|c3b5 f8c5 f3f7 h8f8|f7d7 c8b8 d7d8 f8d8 d1d8|Back-rank mate
ycnHB|1748|Remove the defender|rn3rk1/1bp2p1n/p2p1q2/1p2p1bQ/4P3/P2P1N1P/BPP2PP1/RN3RK1 w - -|h3h4 g5h6 f3h2 g8h8|h2g4 f6g6 h5g6 f7g6 g4h6
nbiCH|1759|Double check|3rkb1r/pp3ppp/2n5/q1p1Pb2/5B2/1QN1P2P/PPP2PP1/R3KB1R b KQk -|c6b4 e3e4 f5e4 c3e4|b4c2 e1e2 c2d4
aTHkh|1763|Back-rank mate|r3r1k1/ppP2pbp/6p1/2p5/4nB2/5B2/Pq4PP/1R1Q1R1K b - -|b2d4 b1b7 e4f2 f1f2|d4d1 f3d1 e8e1 f2f1 e1f1|Back-rank mate
TTnWp|1767|Pin|r1q3k1/3b3r/pp1p1p2/2pPp2p/P1P1PpP1/R4P1P/1P1Q4/3BR2K w - -|e1e2 h5g4 f3g4 d7g4|e2g2 f6f5 e4f5
CBzu7|1768|Hanging piece|3rrb1k/5ppP/p2q4/1pp2P2/2p2N2/2P1Bb2/PPP2Q2/1K2R1R1 b - -|f3e4 f4h5 d6d5 f5f6|d5h5 f6g7 f8g7
WL18u|1768|Kingside attack|r1bq1rk1/pp3ppp/2n2b2/3Q4/2B5/5N2/PP3PPP/R1B1R1K1 w - -|d5b5 a7a6 b5h5 d8a5|h5f7 f8f7 e1e8|Back-rank mate
MxEBc|1775|Kingside attack|r1bqr1k1/pp1p1ppp/2p2n2/1B6/3bP3/2NP4/PP3PPP/R1BQR1K1 w - -|b5a4 d7d5 e4d5 f6d5|e1e8 d8e8 c3d5
m72IL|1780|Attraction|5r2/R3Qpk1/6p1/6N1/3q1P2/6P1/5PK1/8 b - -|d4d5 g2h2 f8h8 g5h3|h8h3 h2h3 d5h1 h3g4 h1h5
pF1Qk|1791|Attraction|2r3k1/1br2p2/p1n1p1pQ/2RpP3/1p1P4/6R1/PP3PPP/6K1 b - -|c6d4 c5c7 c8c7 g3h3|c7c1 h6c1 d4e2 g1f1 e2c1
Uxjnk|1792|Deflection|r5k1/pp2r1p1/3p4/5Q1R/2Pq4/7P/P5P1/5RK1 w - -|g1h1 d4e4 f5g5 a8f8|h5h8 g8h8 f1f8 h8h7 g5h5
lxVrz|1801|Hanging piece|8/8/2bN4/8/2pKppk1/2P5/2P2P2/8 w - -|d6c4 g4f3 c4e5 f3f2|e5c6 e4e3 c6e5 e3e2 e5d3
DEOoB|1801|Fork|1r4k1/p2b1pbp/1qnpp1p1/8/1P2PP2/3P1N1P/2QBB1P1/5R1K w - -|f1b1 c6d4 f3d4 b6d4|c2c7 b8f8 c7d7 d4f2 b1e1
mSZ8X|1819|Mate in 2|2k1r3/1p6/3p1Q2/p2B1N2/2P5/P2n3P/1P3qP1/1R5K b - -|e8e1 h1h2 f2f4 g2g3|f4f2 d5g2 f2g1
RXJoO|1823|X-ray|4r1k1/1r3npp/p1p2p2/1p1pQP2/6P1/PB1P3P/1PP1R3/R5K1 b - -|f7e5 g1g2 b7e7 a1e1|e5d3 e2e7 d3e1 e7e1 e8e1
RdYtF|1828|X-ray|2r5/2r1kp1p/1p4p1/2n1p3/8/PN3P2/2R3PP/2R2K2 w - -|b3d2 c5e6 d2c4 b6b5|c4b6 c7c2 b6c8 c2c8 c1c8
VIsuT|1833|Fork|6k1/1p3r2/1n2p3/3pP1p1/3P1pP1/1PP5/7R/1qNQ3K w - -|d1d2 b1e4 h1g1 f4f3|d2g5 f7g7 g5d8 g8f7 d8f6
IOlui|1834|Deflection|2r2b2/pkq3p1/2n4r/1p1b4/3Q4/2R5/PPP2PPP/2KR4 w - -|d4d5 c7f4 c1b1 h6h2|d5b5 b7a8 c3c6
RjkXO|1834|Discovered attack|8/2R2p2/4N1pk/4Pn1p/5P1P/6q1/4K3/8 w - -|e6g5 g3h2 e2d3 h2f4|g5f7 h6g7 f7g5 g7h8 c7c8
rzaNz|1836|Trapped piece|3q1rk1/p1rn1pbp/1p1Q1np1/3Pp3/4P3/4BB2/PP1N1PPP/2R2RK1 b - -|d7c5 e3c5 b6c5 d6e5|f6h5 e5c7 d8c7
BjgUQ|1840|Pin|5r2/3Q1pk1/3PpR2/4P3/6p1/P3R3/3q1PPK/8 b - -|d2d4 e3g3 d4e5 f6e6|f8h8 h2g1 e5a1 e6e1 a1e1|Back-rank mate
5Ppeq|1850|Fork|7k/1p4p1/p1p5/2PpNr2/1P1Pp1qn/P4rP1/3QRP1K/5R2 b - -|g4h5 g3g4 f3f2 e2f2|h4f3 h2g3 h5h4 g3g2 h4h2
SmITy|1858|Discovered attack|5r2/p1pn1pk1/1pQq2p1/1B1p3p/3P3P/5P1R/PPP3P1/4rK2 w - -|f1e1 f8e8 e1f2 d6e6|c6e6 e8e6 b5d7
ib5zW|1858|Mate in 1|6k1/5pp1/p6p/1q1P4/3Q1P2/4PKPP/8/8 b - -|b5f1 f3g4 g7g6 h3h4|f7f5
az3Gk|1862|Skewer|r1b1k2r/pp3ppp/4pn2/n2p4/4P3/5P2/PPPB2PP/R3KB1R w KQkq -|d2a5 d5e4 e1c1 e4f3|d1d8 e8e7 d8h8
wySlX|1862|Skewer|1R6/5k2/p1p5/1p2pK2/1P1rPb2/P7/8/8 w - -|b8b7 f7e8 f5e6 d4d8|b7h7 e8f8 h7h8 f8g7 h8d8
CsO8w|1868|Double check|r1bq3r/pp3pk1/2np1n2/4p1B1/2P5/2PBPQ2/P4PPP/R4RK1 w - -|h2h4 d8e7 f3g3 f6h5|g5f6 g7f8 f6e7
nO7Rg|1874|Double check|2r3rk/5pnp/3R1Q2/8/1q5P/3B4/2P1K1P1/5R2 b - -|c8e8 e2f2 b4c5 f2g3|c5d6 f6d6 g7f5 g3f4 f5d6
WYMcw|1879|Mate in 2|5r1k/2Q3p1/1p1R1q2/p6p/8/2P2P2/1P4PP/6K1 b - -|f6g5 c7b6 f8e8 d6g6|g5c1 g1f2 c1e1
uG7iE|1879|Sacrifice|7r/ppk2pp1/2n5/2p3P1/2PpN1N1/3Pp2r/PP4K1/R4R2 b - -|h3h4 f1f7 c7b6 g2g3|h4g4 g3g4 c6e5 g4f5 e5f7
0C50u|1895|In-between move|2r1r1k1/pp2qpbp/1npR1np1/4B3/4P3/1PN2NP1/P1P1QP1P/2KR4 b - -|c8d8 e5f6 g7f6 d6d8|e7a3 c1d2 e8d8 d2e1 f6c3
Xsht3|1897|Pin|2k2b1R/p1pn2p1/1p1r1p2/3PP1q1/2Q3P1/8/PP1N4/2K2R2 b - -|g5e5 d2e4 d6d5 f1e1|d5c5 e4c5 e5e1
hThNi|1901|Skewer|5r2/5p2/p1p2R2/1p2R3/3pP1k1/PB1P4/1PP3rp/1K6 w - -|b3f7 h2h1q b1a2 g2c2|f7e6 g4h4 f6h6 h4g3 h6h1
sxS8Q|1902|Smothered mate|r2qrk2/pp1nbppB/2p2n1p/3p2N1/3P2b1/2P5/PPQN1PPP/R1B1R1K1 w - -|d2f3 h6g5 f3g5 f6h7|c2h7 d7f6 h7h8 f6g8 g5h7|Smothered mate
Kzh2V|1909|Double check|r3kb1r/pp2p2p/n1p3p1/4Np2/2P2q2/8/PP2QPPP/3RR1K1 w kq -|d1d7 a6c5 d7c7 f8g7|c7e7 e8e7 e5g6 e7f6 g6f4
t9pVH|1917|Hanging piece|8/8/b4p2/8/3N4/1pKp2k1/1P6/8 w - -|d4b3 f6f5 b3c5 f5f4|c5a6 f4f3 a6c5 f3f2 c5e4
3Kk0I|1927|Double check|r1bqr3/pp1n1pk1/2p5/3p2Np/2n2N1P/4P3/PPP2PP1/R2Q1RK1 w - -|f4h5 g7g6 d1g4 d7f6|h5f4 g6g7 g5e6 g7h8 g4g7
1erQz|1932|Kingside attack|6k1/p4p1p/bp4p1/2qp1p2/3Nr3/2P5/PP3PPP/1R1Q2K1 w - -|d1d2 c5d6 b1e1 e4h4|e1e8 g8g7 d4f5 g6f5 d2g5
IkFPb|1935|Sacrifice|2kr3r/pp1n1p2/1qp2p2/3p3p/1b1PbN1P/2N1P1Q1/PP3PP1/2R1KB1R w K -|f1e2 b4c3 c1c3 b6b2|c3c6 b7c6 e2a6 b2b7 a6b7
itwQL|1935|Sacrifice|7r/1b3pk1/p2qpNp1/n5Q1/2pP4/P1P4P/5PP1/3R2K1 w - -|f6g4 g7f8 g4e5 h8h5|e5g6 f7g6 g5f6 f8e8 f6g6
SxmJQ|1939|Trapped piece|7Q/3k4/2p1p1n1/1p1pP3/3P3K/2P5/2P5/8 w - -|h4g5 g6h8 g5f6 d7c7|f6g7 c6c5 g7h8
Bc7A6|1946|Remove the defender|r1r3k1/4b2p/3p2p1/3PppPn/4B2P/PpN2P2/1P1R4/1K5R w - f6|g5f6 e7f6 h1g1 f6h4|d2h2 h4g3 h2h5 g6h5 g1g3
KFUNG|1946|Deflection|r1b2rk1/p2qnpbp/1p4p1/2p5/2B5/P2P1NB1/2P2PPP/1R1Q1RK1 w - -|f1e1 c8b7 c4b5 b7c6|e1e7 d7e7 b5c6
k5Ee1|1951|Mate in 1|2r2k2/5p1p/1rp2B2/5N1b/8/2NP1P2/P1P3PP/6K1 w - -|f6e7 f8e8 c3e4 h5g6|e4f6
6BnuL|1954|Attraction|1kr5/4b2q/p2p1Q2/1p1Pp1pp/2p1P3/2PnN1P1/P2R1P1P/6K1 w - -|f6e6 h7e4 e3f5 e7d8|e6c8 b8c8 f5d6 c8d7 d6e4
CvdCp|1956|Pin|8/5p2/p2k4/1p1n1P1p/1P1K3P/P7/8/2B5 w - -|c1g5 f7f6 g5h6 d5e7|h6f8 d6d7 f8e7 d7e7 d4c5
k2WYM|1957|Sacrifice|8/8/4Nbpk/3R3p/P7/2P2P2/1P6/K4b2 b - -|f1c4 d5d6 h5h4 d6c6|h4h3 c6c4 h3h2
exESD|1958|Remove the defender|r1b1r1k1/pp1q1pbp/1npp1np1/6B1/2PP4/1PN2N1P/P2QBPP1/R4RK1 b - -|c6c5 d4c5 d6c5 d2d7|f6d7 g5d2 g7c3 d2c3 e8e2
V8GKA|1958|Fork|r1b1r1k1/pp4p1/1qpb1n1p/8/3Pp3/2NQ2P1/PP1N2BP/1R3RK1 w - -|d2e4 f6e4 c3e4 d6f8|e4f6 g7f6 d3g6 g8h8 g6e8
wZgeP|1963|Back-rank mate|4rr1k/1pq4p/2p3p1/p3p3/N3P3/3B3Q/PPP3P1/2K4R b - -|c7f7 c1b1 e8d8 a4c5|f7f1 h1f1 f8f1 d3f1 d8d1|Back-rank mate
dt81U|1968|Mate in 2|8/7R/1p4p1/p7/P2k3P/KP6/6r1/8 b - -|d4d3 h7b7 d3c2 b7b6|c2b1 b3b4 g2g3
bz9W3|1969|Fork|r6k/p6p/1p2QrpB/3n4/3p4/2PB4/qP3P1P/2K4R w - -|e6d7 a8g8 c3c4 d5f4|h6g7 g8g7 d7d8 g7g8 d8f6
leyv4|1970|Discovered attack|6k1/pp4p1/1bppN2p/3P1Q2/8/5P1P/PPP3PK/4q3 b - -|b6g1 h2h1 g1d4 h1h2|d4g1 h2h1 g1f2 h1h2 f2g3
1i6Nt|1971|Pin|2r4k/p1p4p/1p4p1/3N4/3P4/5n1P/PP1B2PK/1R3r2 w - -|g2f3 f1b1 d2c3 c7c6|d5e7 c8g8 d4d5 g8g7 d5c6
ozo0t|1974|Back-rank mate|2b1rnk1/4b1pp/pq6/1p1pNP2/3Pn3/1P1B4/PB4PP/3Q1RK1 w - -|f5f6 e7f6 d1h5 f6e5|h5f7 g8h8 f7f8 e8f8 f1f8|Back-rank mate
vn4Dq|1976|Pin|3Q4/3R1pbk/1p2rppp/8/2P5/q6P/5PP1/5BK1 w - -|d7f7 a3d6 d8a8 e6e7|a8f8 e7f7 f8d6
SjWv0|1982|Kingside attack|r4rk1/pbp2ppp/3b4/8/3Np3/2P1B1Pq/PP2Q2P/RN2R1K1 b - -|c7c5 d4b5 d6e5 e3c5|e5g3 e2g2 h3g2 g1g2 g3e1
3v4nh|1983|Discovered attack|r4k1n/ppn1q1p1/1bp1P2p/4P2P/3P4/PQ2BN2/1P3PK1/2RR4 b - -|c7d5 d1h1 e7e6 f3h4|d5f4 e3f4 e6b3
2R2DZ|1997|Fork|4qk2/3n1ppp/PnQ1p3/5b2/2BP4/4PN2/1P1K1PPP/R7 b - -|e8b8 a6a7 b6c4 c6c4|b8b2 d2d1 b2a1 d1e2 a1a7
4T6SN|2000|Mate in 1|1r6/4R2p/2pN1kp1/2P2p2/5P2/1r6/b2K2PP/1n2R3 w - -|d2c1 b3c3 c1d1 b8b2|d6e8
9jPZ2|2001|Double check|7k/Q5p1/1p3p1p/3Ppq2/1Prb4/6P1/P4PBP/5RK1 b - -|c4c2 a7a8 h8h7 d5d6|c2f2 h2h4 f2f1
UVySg|2003|Deflection|8/pKP2k2/3n3p/P4p2/2P2Pp1/6P1/7P/4n3 w - -|b7a7 f7e7 a7b8 e7d7|c4c5 d6c8 c5c6 d7c6 b8c8
9woTL|2003|Back-rank mate|7r/pp3k1p/5ppQ/8/3p1P2/3P4/PPP3q1/R2K3R b - -|g2f3 d1e1 h8e8 e1d2|e8e2 d2c1 f3e3 c1b1 e2e1 h1e1 e3e1|Back-rank mate
lbs6i|2011|Smothered mate|1r1q1rk1/5ppp/pp1Np1n1/4P2n/P2Qb3/6R1/BP3PP1/4R1K1 w - -|d4e4 f7f5 e5f6 h5g3|e4e6 g8h8 e6g8 f8g8 d6f7|Smothered mate
oxP1q|2015|Kingside attack|5r1k/2qrp1bp/p3Rnp1/Pp1p4/1P6/8/BBP1QPPP/4R1K1 w - -|e6e7 d7e7 e2e7 c7c2|e7f8 g7f8 b2f6 f8g7 e1e8|Back-rank mate
FJVwe|2027|Trapped piece|r3q1k1/2p1r1p1/p2p2Pp/1p1P4/n2P2Q1/5P2/PP1R1N2/2K4R w - -|f2d3 e7e3 g4f4 e8e7|d3e5 e3c3 b2c3
pfmop|2030|Attraction|8/6pk/4p2p/5r2/P5q1/1PP2pQ1/5P1P/1R5K b - -|g4e4 b1g1 f5g5 g3h3|g5g1 h1g1 e4g6 g1h1 g6b1 h3f1 b1f1|Back-rank mate
Lepqj|2031|Mate in 2|r2r2k1/p4p2/2pp1q2/2P1p1pp/2pPP3/2P2N1K/P1B2P2/R2Q2R1 b - -|g5g4 h3h2 g8h8 f3d2|f6h4 h2g2 h4h3
x9ePv|2034|X-ray|1rb2rk1/p2q1ppp/1p6/2pB1RQ1/3bP3/6P1/P1PB2KP/1R6 b - -|g7g6 b1f1 g8h8 f5f7|d7h3 g2h1 h3f1 f7f1 f8f1 h1g2 f1f2
FKQcw|2040|Hanging piece|r2q1k2/pp3p2/3p3r/3Q3p/2B3pP/6Pn/P1P2PK1/R3R3 b - -|d8f6 e1e2 h6h7 d5b7|f6a1 b7e7 f8g8
WCly4|2041|Mate in 1|8/p2k2p1/1p1Ppq2/1P1pQ2p/P2K1P1P/6P1/8/8 b - -|f6g6 e5e3 g6c2 e3e5|c2d2
bbsy8|2044|In-between move|5rk1/1b2b1p1/1p2pr1p/p1pqB3/P2Pp3/2P1P1P1/1PQ3BP/R4RK1 b - -|f6f5 f1f4 e7g5 g2e4|g5f4 e3f4 d5e4 c2e4 b7e4
cUntx|2049|In-between move|k7/1p1n4/p7/2pq1p1p/2P1pQpP/1P6/P4P1P/4R1K1 b - -|d5d4 f4f5 d7e5 e1e4|e5f3 f5f3 d4a1 g1g2 g4f3
1lo5F|2059|Hanging piece|2r1k3/8/2nq4/2R1p1p1/pp1pP3/3P1N2/PP4r1/1KR3N1 w - -|f3e5 g2g1 c5c6 g1d1|c6c8 e8e7 e5c6 e7e6 c1d1
MwNHc|2074|Skewer|4r2k/3n2p1/7p/8/1NPP1Q2/1P5P/P3qRP1/6K1 b - -|e2e1 g1h2 e1b4 f4f7|e8f8 f7d7 f8f2
VpZEb|2079|Deflection|2krb3/ppp5/4pP2/N5pp/5b2/1BP5/PPK1R3/8 w - -|b3e6 e8d7 e6d7 d8d7|e2e8 d7d8 f6f7 f4d6 a5b7 c8b7 e8d8
bDbFR|2087|Remove the defender|4rbk1/4rpp1/5q1p/p1NpNb2/1pQ2n2/1P2R2P/P4PP1/4R1K1 w - -|c4f4 g7g5 f4g3 f8g7|e5d7 f5d7 c5d7 e7d7 e3e8
w1R2x|2087|Skewer|5rk1/p3n1p1/4p2p/p1B1p3/6P1/2P2r1P/1P2RPK1/R7 b - -|e7g6 c5f8 g6f4 g2f1|f3h3 f1e1 h3h1 e1d2 h1a1
hIRCS|2088|In-between move|3q1rk1/p3bpp1/3Np3/2P1P3/3pBPQ1/Pr1bp1P1/4R2P/R5K1 w - -|e4d3 b3d3 f4f5 e7d6|f5f6 g7g6 c5d6
Ep8df|2099|X-ray|2r5/5pkp/pp1q2p1/3b4/P5Q1/2r4P/3N1PP1/1R3RK1 w - -|g4d4 g7g8 b1b6 c8c6|d2e4 d5e4 d4d6 c6d6 b6d6
bxicH|2243|Mate in 1|r1bk1r2/2qn2Q1/p2b2B1/1p2n3/6PP/2B5/PPP2P2/2KR3R w - -|d1d6 c7d6 h1d1 d6e7|c3a5
j3guJ|2342|Sacrifice|r1b2rk1/4p1bp/p1n2np1/q2p4/1p1P1B2/2PB1N2/PPQN1PP1/2KR3R w - -|d3g6 h7g6 c2g6 b4c3|f4h6 f8f7 f3g5 c3d2 d1d2
riOyd|2456|Hanging piece|1r5k/p6p/2B2r2/3P4/4N3/1p3p2/P4P2/5KR1 w - -|a2b3 b8b3 f1e1 f6c6|d5c6 b3b1 e1d2 b1g1 e4g3 h7h5 c6c7
bLP1X|2558|Sacrifice|2kr2r1/1p1nRQ2/p4p2/3p4/3P4/2N2qP1/PPP2P1P/1R4K1 b - -|g8f8 f7e6 f8h8 c3d5|h8h2 d5b6 c8b8 b6d7 b8a8
w01ie|2721|Fork|5rk1/6p1/ppp1p2p/2b1p1P1/Pq3B2/6P1/1PQ1NPB1/3R2K1 b - -|e5f4 g5h6 f4g3 c2g6|c5f2 g1f1 f2d4 g2f3 f8f3 f1g2 f3f2 g2h3 f2h2
i8tvH|2770|Pin|r1b3k1/pppp1rp1/2nb1q1p/7Q/2B1pP2/2P1B3/PPP3PP/R4RK1 w - -|a1d1 b7b6 d1d5 c8b7|d5f5 g7g6 f5f6 g6h5 c4f7 g8g7 f6d6`,
`U4ood|650|Smothered mate|r4rk1/p2n1pbp/2pN2p1/1p2P1Nq/3P1p2/1Q4P1/PP3P1P/2R2RK1 w - -|g5f7 f4f3 f7h6 g8h8 b3g8 f8g8|h6f7|Smothered mate
SKjOr|741|Smothered mate|6k1/1R3pp1/4p2p/3pN3/3Pn3/r3qP2/P5PP/1R5K b - -|e4f2 h1g1 f2h3 g1h1 e3g1 b1g1|h3f2|Smothered mate
iatHJ|766|Pin|2r4k/5p1p/1p2qPp1/p1r1P3/5Q2/1b1B4/1P4PP/R3R1K1 w - -|f4h6 c8g8 e1e4 c5e5 h6h7 h8h7|e4h4 e5h5 h4h5
5XrMF|786|Double check|r1bqr1k1/pp2bppp/2p2n2/6B1/2Pp4/P2P3P/1P2NPP1/R2QKB1R b KQ -|c8f5 a1b1 d8c7 g5f4 c7f4 e2f4|e7b4
9L9ye|795|Smothered mate|r6k/pp2Q1p1/2p4p/2PpP3/1P1qnP2/P7/6PP/2B2R1K b - -|e4f2 h1g1 f2h3 g1h1 d4g1 f1g1|h3f2|Smothered mate
FgA2F|808|Double check|r1b1rb1k/pp1nn2p/2p1Q1p1/q3p1N1/4P2B/2N5/PPP2PPP/2KR3R w - -|g5f7 h8g7 d1d7 c8d7 h4f6 g7g8|f7h6
y7pF6|811|Double check|rn1qkbnr/1b3pp1/p2pp2p/8/1p1PP3/2N2N2/PP2BPPP/R1BQR1K1 w kq -|c3a4 b7e4 d4d5 e4d5 d1d5 e6d5|e2b5
MIQfs|821|Mate in 2|r1bqr1k1/1p2bppp/p1n2n2/3p4/P7/2Pp1N1P/1PB2PP1/RNBQR1K1 w - -|d1d3 d8c7 c1g5 c8d7 g5f6 e7f6|d3h7 g8f8 h7h8|Back-rank mate
KLSkV|828|X-ray|r3r1k1/2p2ppp/2p2n2/p7/2QP1q2/3B1P2/PP3P1P/R3R1K1 w - -|d3e4 f6e4 f3e4 e8e4 c4c6 a8e8|c6e8 e4e8 e1e8|Back-rank mate
Yjzmx|836|Double check|3r2k1/pp4b1/3Bp2p/4P3/5rN1/5P2/P3n1PK/1R3R2 b - -|h6h5 g4f2 d8d6 e5d6 g7e5 f2d3|f4h4
VIz6w|839|Double check|2b2r1k/1pQ5/p3p3/3pq2P/1Pn3B1/2P2PR1/6PK/8 w - -|c7e7 e5d6 e7g5 c4e5 g5h6 h8g8|g4e6
lbTrD|843|Sacrifice|r3k1nr/pp2bppp/4bq2/2p1N3/3p4/2N5/PPPPQPPP/R1B1R1K1 w kq -|c3b5 e7d8 b5d6 e8f8 e5d7 e6d7|e2e8 d7e8 e1e8|Back-rank mate
1BT3L|847|Sacrifice|rnb3k1/pp1pr1bp/1q4p1/1P4N1/2P1P2P/R2Q4/6P1/5R1K w - -|d3d5 e7e6 a3f3 b6d6 g5e6 d6d5|f3f8 g7f8 f1f8|Back-rank mate
oouK0|854|Sacrifice|r3k2r/2qpnppp/1pb1p3/8/p2NP3/1QN5/PPP2PPP/2KR3R w kq -|d4b5 c6b5 b3b5 a4a3 b2b3 c7c3|b5d7 e8f8 d7d8 a8d8 d1d8|Back-rank mate
cUzyg|859|Remove the defender|r5r1/3pk3/p2q1p1p/1bp1nPpB/4P3/1PpP3P/3B2P1/R2Q1RK1 w - -|d2c3 d6d3 d1d3 b5d3 f1d1 d7d6|c3e5 d6e5 d1d3
npkxs|863|Mate in 2|3r4/1pq2ppk/8/2pr3P/6Q1/P7/5PP1/R3R1K1 w - -|e1e4 b7b5 a1e1 d5d7 g4f5 h7g8|e4e8 d8e8 e1e8|Back-rank mate
3AB4F|865|Remove the defender|5k2/8/1p1p1r1p/r1pP2p1/PpP5/1P3B1P/R4P1K/R7 b - -|f6f3 h2g2 f3b3 a2e2 b3a3 a1a3|b4a3 e2a2 a5a4
KyIgM|867|X-ray|4r1k1/pp6/2n1b3/2Qp2qp/2p2p2/2P5/PPP1BPP1/2R1R1K1 b - -|e6h3 e2f3 e8e1 c1e1 h3g2 c5d5|g5d5 f3d5 g2d5
k4rBf|872|Mate in 2|Qqk4r/6bp/p5n1/8/B2P1n2/8/1PP4p/1KR5 w - -|a8c6 b8c7 c6a8 c7b8 a8a6 c8c7|a6c6 c7d8 c6d7
m4IHN|872|Mate in 1|1kr5/1q6/RQ6/8/7P/8/6p1/6K1 w - -|b6d6 c8c7 d6d8 b7c8 d8d6 b8b7|d6b6
HrusO|875|Deflection|8/5ppk/4p2p/3pq3/P2r4/1P3P1P/2Q3P1/1R5K b - -|g7g6 a4a5 e5e3 c2b2 e3e5 b3b4|d4d1 b1d1 e5b2
CcowP|877|Deflection|6k1/p5pp/1p3r2/2rpp3/3Q4/7P/PKP3P1/8 w - -|d4e5 g8f7 e5h5 f7g8 h5e2 c5c6|e2e8 f6f8 e8c6
FrJKq|879|In-between move|rn1qk2r/p3bppp/1pb2n2/1BPp2B1/8/2N1PN2/PP3PPP/2RQK2R b Kkq -|b6c5 b5c6 b8c6 g5f6 e7f6 d1d5|f6c3 c1c3 d8d5
7g5uQ|880|Discovered attack|8/p3kp2/1p3p2/2nP1R2/4P3/PR5p/2r3rP/5N1K w - -|b3h3 c5e4 f1e3 c2c3 f5f3 g2e2|e3f5 e7d7 f3c3
KnZxB|882|Sacrifice|3r1r1k/1b4pp/pp6/2pnp1q1/2B1Q3/PP2P3/1B3PPP/2RR2K1 b - -|d5e3 d1d8 f8d8 e4b7 e3c4 b3c4|g5c1 b2c1 d8d1|Back-rank mate
FokFN|885|Kingside attack|rn1q1rk1/pp2bpp1/2p2n1p/2Pp4/3P2b1/3B1N2/PPQN1PPP/R1B1K2R w KQ -|h2h4 b8d7 f3g5 f8e8 e1f1 e7f8|d3h7 f6h7 c2h7
YxvBa|889|Kingside attack|r2q1rk1/5p2/p1nbpn1p/1p1p4/3P4/2PB1N2/PP1Q1PPP/R4RK1 w - -|d2h6 f8e8 f3g5 d6f4 d3h7 f6h7|h6h7 g8f8 h7f7
48KBR|893|Discovered attack|r1bq1rk1/5ppp/p3pb1n/1p1p3B/8/2N4Q/PPP2PPP/3RR1K1 w - -|h5e2 d8c7 e2d3 f6c3 b2c3 c7c3|d3h7 g8h7 h3c3
fUHEf|893|Fork|r2q1rk1/p4ppp/n1p3b1/2B5/1p2n1P1/1BP2N1P/PP3P2/RN2QRK1 b - -|a6c5 c3b4 f8e8 b4c5 e4g3 e1c1|g3e2 g1g2 e2c1
MoHDO|896|Mate in 2|2r2rk1/1p4pp/p2Q4/3P1p2/2Pqp1n1/PP4P1/6BP/4RR1K w - -|d6e6 g8h8 f1f5 g4f2 h1g1 f8f5|e6c8 f5f8 c8f8|Back-rank mate
vqoit|896|Pin|4r1k1/2p3pp/p2p1p2/1p1Pn3/4P1q1/2B1Q2P/PPP3P1/5RK1 b - -|g4g6 f1e1 e5c4 e3d4 c4e5 d4a7|e5f3 g1f1 f3e1
sTZAv|897|Attraction|2r3k1/p5pp/2pbp3/3p3r/3P4/2P2pPQ/PP1B1P1P/R5RK b - -|h5h3 a1e1 c8f8 e1e6 f8f5 e6d6|h3h2 h1h2 f5h5
5vO7l|898|Deflection|4r1k1/pppn1ppp/8/3Pr3/4N3/P1N4P/1PP2P2/3RRK2 b - -|d7b6 e4g3 b6c4 e1e5 e8e5 d1e1|c4d2 f1g2 e5e1
n1Mdt|907|Smothered mate|2qr3k/p3p1bp/6p1/2p1N3/1rQ2B2/8/PPP2PPP/1R3RK1 w - -|e5f7 h8g8 f7h6 g8h8 c4g8 d8g8|h6f7|Smothered mate
0rt6a|932|Remove the defender|r3k2r/ppp1nppp/2n5/1B1qP3/6b1/5N2/PPPN1PPP/R2Q1RK1 w kq -|b5c4 d5c5 b2b3 c6e5 c4e2 e8c8|f3e5 c5e5 e2g4
BkCQI|940|Back-rank mate|1r3rk1/4bppp/1q3n2/1p2P1B1/2p5/2Q5/P1P2PPP/3RRBK1 b - -|f6d5 d1d5 e7g5 e5e6 f7e6 d5g5|b6f2 g1h1 f2f1 e1f1 f8f1|Back-rank mate
yTw0I|990|Smothered mate|r2qkb1r/3b1p2/p1np1p1p/2p1pP2/1p2P3/2NP2P1/PPP3BP/R1BQ1RK1 w kq -|c3d5 h6h5 c2c3 a6a5 h2h4 c6e7|d5f6|Smothered mate
yUa5X|1003|Deflection|2kr4/ppp3Qp/3p4/2bP1p2/3np3/7P/PPP1Bq2/1K5R w - -|e2d1 e4e3 c2c3 d4b5 g7e7 f5f4|d1g4 c8b8 e7d8|Back-rank mate
R4xFY|1034|Kingside attack|r3r1kb/pb2pp1p/1q4pB/4Pn2/P1p2Q2/5NP1/1P3PBP/R4RK1 w - -|a4a5 b6b5 f1e1 f5h6 f4h6 a8b8|f3g5 h8g7 h6h7
sT3rA|1061|Mate in 2|r4rk1/p4q1p/2pp2n1/1p4P1/7Q/2N2N2/PPP5/2K4R w - -|h4h6 f7g7 c3e4 f8f3 e4f6 g8h8|h6h7 g7h7 h1h7
EfVVe|1066|Mate in 1|r3r1k1/1p1n2P1/2p5/6p1/pb1Pp3/7Q/qPP2P2/1NKR3R w - -|h3d7 e8e7 d7h3 g8g7 h3h7 g7f6|h1h6
sQQGM|1100|Sacrifice|r1r3k1/5ppp/3Qp3/p2pP3/1p4P1/1P1B4/P1P3q1/1K3R2 w - -|d6e7 g2g4 e7f7 g8h8 f1h1 h7h6|h1h6 g7h6 f7h7
v5Hjp|1107|Discovered attack|3r3r/1k1bNp2/1b1B1n2/4P3/6pp/8/PP2Q1PP/2R2R1K b - -|f6h5 e2e4 b7a7 e7c6 d7c6 e4c6|h5g3 h2g3 h4g3
XWnSg|1109|Skewer|4k2r/p1Rqnppp/Q1n1p3/8/3Pp3/B1P5/P3BPPP/4K2R b Kk -|d7c7 a3e7 e8e7 e2b5 h8b8 a6c6|c7c6 b5c6 b8b1 e1e2 b1h1
QnbrP|1111|Fork|3r1rk1/pbp2p1p/5p2/2p5/8/2P3P1/PP1NPP1P/3R1RK1 b - -|f8e8 e2e3 b7a6 f1e1 d8d3 d2f3|d3d1 e1d1 a6e2 d1d5 e2f3
3c9a9|1112|Smothered mate|r3k2r/1ppq4/1pnppn1p/6p1/3pP3/P1P2N1P/1P3PP1/R1BQR1K1 w kq -|f3d4 e8c8 d1a4 e6e5 d4b5 g5g4|a4a8 c6b8 b5a7|Smothered mate
9Hs7T|1114|Fork|r3k2r/pp3ppp/4pn2/1bQq4/8/5N2/PPP2PPP/R1B1K2R w KQkq -|c1e3 d5c5 e3c5 a8c8 c5a3 c8c2|f3d4 c2c4 d4b5
QYdmQ|1117|Deflection|4r1k1/p3r2p/5R2/2p2Pp1/n1P1b3/1N5P/P5BK/2R5 b - -|e4g2 h2g2 e7e2 g2f3 g8g7 f6a6|e8e3 f3g4 e2g2 g4h5 e3h3
EBXEt|1119|Double check|r3r1k1/2p3p1/p3bp1p/2qp1P2/P1p3n1/2P3N1/1PQ1R1PP/RN5K b - -|e6f5 g3f5 e8e2 c2e2 g4f2 h1g1|f2h3 g1f1 c5g1|Back-rank mate
Hjr0f|1122|Deflection|6nr/2p5/3k3p/1p2p3/7B/2K5/PP5P/4R3 w - -|c3b4 c7c6 e1d1 d6e6 b4c5 g8e7|d1d6 e6f5 h4e7
XPjMo|1125|Trapped piece|2k5/8/pp6/2p1p3/3R4/P4P2/2B3PP/6K1 b - -|e5d4 h2h4 c5c4 h4h5 d4d3 c2d1|c4c3 g1f2 c3c2 d1c2 d3c2
wtedk|1127|Trapped piece|r1b1k1nr/p2p1ppp/1Pp5/8/1n1p4/6P1/P2NPP1P/R3KBNR w KQkq -|a1b1 c6c5 a2a3 b4c2 e1d1 c2a3|b6b7 c8b7 b1b7
YePSa|1128|Double check|r3r1k1/1pp2p1p/p1n2Pp1/8/3P4/2PB3q/P1Q4P/R5RK w - -|g1g3 h3h6 a1g1 e8e3 d3g6 h7g6|g3g6 f7g6 g1g6 g8h7 g6h6
K5jPv|1130|Discovered attack|r4rk1/1bq1bppp/p2ppn2/Pp6/1PnNP3/2NB2Q1/1BP2PPP/R4RK1 w - -|c3d1 c4b2 d1b2 c7c3 e4e5 d6e5|d3h7 f6h7 g3c3
ig9Mj|1132|Smothered mate|r1b2rk1/ppppq1pp/2n2n2/b7/1PP2B2/P1NQ1N2/4PPPP/R3KB1R b KQ -|a5b4 a3b4 c6b4 d3d1 d7d6 f4d2|b4d3|Smothered mate
pNHRK|1134|Back-rank mate|r5k1/6pp/8/3p2q1/p1pP2P1/2P1PQ2/P7/2K3R1 w - -|a2a3 a8b8 c1c2 b8b3 g1f1 g5d8|f3f7 g8h8 f7f8 d8f8 f1f8|Back-rank mate
MGLUv|1134|Discovered attack|r1r3k1/p4ppp/1pp1p3/3q3n/3P4/P1P1PN2/5PPP/R2Q1RK1 w - -|f3e5 h5f6 e5d3 d5c4 d1c2 f6e4|d3e5 c4c3 c2e4
0H2EI|1134|Double check|r3r1qk/pp4p1/2p4p/2Q5/4b2N/8/2B3PP/R6K w - -|c2e4 e8e4 h4g6 h8h7 c5f5 g8e6|g6f8 h7g8 f8e6
eZ3fq|1137|Deflection|8/p3rpk1/1p2r2p/2p2RpP/6P1/1P1P1R2/P1P4K/8 w - -|f3f2 e6e2 h2g3 e7e3 f5f3 e3e7|f3f7 e7f7 f2e2
sVGyD|1140|In-between move|r2r4/p4knp/2pB1p2/4p3/8/3R1P2/PPP4P/2K3R1 w - -|f3f4 e5e4 d3d4 f6f5 d6e5 d8d4|g1g7 f7e6 e5d4
jDq9S|1142|Double check|r1b1k1r1/ppppq1pp/8/Q5N1/4P3/2N5/P4PPP/n4RK1 w q -|f1a1 h7h6 c3d5 e7g5 d5c7 e8d8|c7e6 d8e7 e6g5
vIX7A|1145|Deflection|5r1k/4qp2/1P1p3p/3PpQ2/6Pb/2B4P/5PK1/1R6 b - -|e7b7 f5f3 f7f5 g4f5 f8g8 g2f1|b7a6 f3e2 g8g1 f1g1 a6e2
DnIHV|1146|Pin|1r4k1/6pp/3P4/2B2p2/RP6/8/2r2PPP/5K2 w - -|a4a7 b8e8 g2g3 g7g5 a7c7 g5g4|d6d7 e8d8 c7c8 g8f7 c8d8
nWWmP|1148|Discovered attack|r4b1r/pp4pp/n2Qbk2/6N1/3p4/P7/1PP2PPP/R4RK1 w - -|d6e5 f6e5 f1e1 e5f5 g5e6 a8e8|e6d4 f5f6 e1e8
pOYUU|1149|Trapped piece|r7/1ppk2p1/1p1p3p/4p3/4P3/2PP3r/PP3P2/R5RK w - -|h1g2 h3d3 g2f1 g7g5 g1h1 a8h8|f1e2 d3c3 b2c3
WilyX|1156|Mate in 2|6rk/p1pq1pp1/1p1p3p/4r2P/4Q1R1/3P2P1/PPP5/R5K1 w - -|e4f4 d7e6 a1f1 f7f6 g4g6 e5e1|g6h6 g7h6 f4h6
3MNFO|1159|Skewer|6k1/pbp3pp/1p2p3/8/3PP2q/2QB4/PP4PP/5K2 w - -|c3c7 b7e4 c7c8 g8f7 c8d7 f7f6|d7d8 f6g6 d8h4
cHJiU|1164|Remove the defender|1r1q1rk1/1p1b1ppp/pN1bp3/3P1n2/3Q1P2/4B3/PP2B1PP/R4RK1 w - -|d4c3 f5e3 c3e3 d8e7 a1c1 e6d5|e3e7 d6e7 b6d7
OAdra|1170|Discovered attack|r7/1pq1rpkp/6p1/1Bn1p3/P2P4/2N2PP1/2QP3P/R3K1R1 b Q -|e5d4 e1f2 d4c3 c2c3 g7g8 d2d4|c5e4 f3e4 c7c3
2v2GJ|1171|In-between move|r1b2rk1/2q1bppp/p3pn2/1p2p3/4P3/P2BB1N1/1PP2PPP/R2Q1RK1 w - -|d1e2 c8b7 a1d1 f8d8 g3h5 b7e4|h5f6 e7f6 d3e4
lSKos|1175|Double check|5qk1/3R2r1/4Q3/2p1p1p1/pp2P3/P4P2/1PP3K1/8 b - -|g8h8 e6e5 b4a3 b2a3 c5c4 g2g3|f8f4 e5f4 g5f4 g3f4 g7d7
5k61K|1179|Double check|r1b2r1k/pp3p2/1q3NnP/4P1p1/1b4P1/2N5/PP1Q2B1/R3K2R b KQ -|g6e5 f6d5 b4c3 b2c3 b6e6 d2g5|e5f3 e1f2 f3g5
qsUsP|1185|Double check|4rbk1/r2n1p2/p1BP2p1/2pQBb1p/P7/2N3PP/1q3P1K/R3R3 w - -|a1a2 b2b4 c6d7 a7d7 c3e4 b4e1|e4f6 g8g7 f6e8
3WVFO|1187|Mate in 2|1r3r1k/6q1/R1B4p/4P3/2QP1pp1/2P1b3/6PP/5R1K b - -|b8b2 c6e4 f4f3 g2g3 g7g5 a6g6|b2h2 h1h2 g5h5
4TRDI|1190|Double check|1Q6/2p5/2p5/2k2R2/7P/P2P2P1/8/2rn1K2 b - -|c5d4 b8d8 d4e3 d8e7 e3d2 e7g5|d1e3 f1f2 c1f1
vb0Rm|1200|Mate in 1|2r2k2/p4pq1/1p2p3/4P3/3P4/3Q1R2/6PP/6K1 w - -|d3a3 f8e8 f3g3 g7h6 g3g8 e8d7|a3d6
E7me5|1211|Remove the defender|r3kb1r/1ppq1ppp/p2p1n2/8/3nP3/8/PPP2PPP/RNBQR1K1 w kq -|d1d4 f8e7 c1g5 e8g8 e4e5 d6e5|d4d7 f6d7 g5e7
cB4g3|1219|X-ray|3B1rk1/1q1bbpp1/p1npp2p/1p6/N3P3/PN6/1PPQB1PP/3R1RK1 b - -|f8d8 a4c3 e7g5 d2d6 b7b6 d6c5|g5e3 c5e3 b6e3
nTKVd|1228|Mate in 2|4r3/1Q1k4/2p5/P4p1p/7P/5b2/2P1nP1K/1R6 b - -|d7d6 b7b4 d6e6 b4b6 e8g8 a5a6|g8g2 h2h3 e2f4
GaS4R|1240|Pin|1k5r/pprb1p1p/4p1p1/3pP1B1/1Q6/1R6/q4PPP/5RK1 w - -|g5e7 d7a4 b3b2 a2c4 e7d6 h8c8|b4b7
DkFAb|1245|Deflection|1r3r1k/4ppbP/p2pbn2/8/1q1BP1P1/2N2P2/1PPQB3/1K1R3R w - -|c3d5 f6d5 d4g7 h8g7 h7h8q f8h8|d2g5 g7f8 h1h8|Back-rank mate
0tEcX|1251|Attraction|2r2rk1/pp3ppp/1bq2n2/4B1Q1/1P6/P7/5PPP/3R1RK1 b - -|h7h6 g5g3 f8e8 d1d6 c6b5 e5f6|b5f1 g1f1 c8c1 d6d1 c1d1|Back-rank mate
ngWB8|1251|Deflection|2kr4/pp2qppp/2p5/r7/2B1p3/1PQPP3/PK3PPP/3R2R1 b - -|e7a3 b2c2 b7b5 c4f7 c8c7 d1c1|a3a2 c2d1 d8d3 c3d3 e4d3
xdlig|1257|Deflection|6k1/4p3/p3q1pQ/1p3b2/7P/4P3/3K4/6R1 b - -|e6d5 d2e2 d5e5 g1g2 e5b2 e2f3|f5e4 f3e4 b2g2
axVLP|1259|Mate in 2|r4rk1/p2b1ppp/1p2pn2/4B3/1R1Q4/q3P3/5PPP/4K2R w K -|e5f6 g7f6 d4h4 a3a1 e1e2 a1h1|b4g4 g8h8 h4f6
RWugC|1264|Skewer|4r3/7P/2p5/8/p7/1k6/1n3rP1/KR6 w - -|g2g4 a4a3 g4g5 b3c2 g5g6 a3a2|b1b2 c2d3 b2f2 e8e1 a1a2
nVON7|1267|Smothered mate|r1b1kb1r/1p1p1ppp/p1n1p3/q7/4PB2/P1N5/1PPQ1PPP/2KR1B1R b kq -|b7b5 f4d6 b5b4 a3b4 c6b4 d6f8|a5a1 c3b1 b4a2|Smothered mate
rKlKk|1273|Mate in 1|4r3/p2qr1k1/1p4p1/2p1p1b1/3p4/2N2P1Q/PPP1RP2/1K5R w - -|h3h7 g7f8 h7h8 f8f7 h1h7 f7e6|h8e5
apyPU|1276|Trapped piece|r6r/2pbkp2/p4p2/1P3P2/4P1P1/3B2Kp/P1P4P/R2R4 b - -|d7b5 d3b5 a6b5 d1d5 c7c6 d5c5|a8a3 g3f4 e7d6 c5b5 c6b5
lvwZR|1282|Mate in 1|1r3r2/pp3p1k/2p5/q2p1b1p/3P1P1P/2P5/PQ1KP3/R5R1 w - -|g1g5 f5g6 a1g1 f8g8 f4f5 g6f5|g5h5
39psV|1285|In-between move|r4rk1/p1p1Rpbp/1pq3p1/6B1/6nP/1QP2NP1/PP3PK1/5R2 b - -|a7a5 a2a4 a8e8 f1e1 g4e5 e7e8|c6f3 g2g1 f8e8
KGec3|1287|Skewer|1r4k1/6p1/7p/3R3P/5P2/6P1/1p5K/1Bb5 w - -|d5d7 g8f8 h2h3 b8e8 b1g6 e8e1|d7d8 f8e7 d8e8 e7d6 e8e1
LLTRy|1294|In-between move|4r1k1/5p1p/p2pr1pP/1p1Q4/5B2/2P5/1q3PP1/3R2K1 b - -|b2c3 f4d6 e6e1 g1h2 c3f6 d1e1|f6h4 h2g1 e8e1|Back-rank mate
LCBLW|1300|Attraction|6k1/1p2rpbp/6p1/6P1/4P3/qbP1QP2/3R3P/1K5R w - -|d2d8 g7f8 e3d2 g8g7 d2d4 g7g8|d8f8 g8f8 d4h8|Back-rank mate
eLBAh|1301|Fork|3r4/5p2/5Ppk/p1n5/8/5R2/PP2N2P/2K5 b - -|c5e4 e2c3 d8c8 c1c2 h6g5 c2b3|e4d2 b3a4 d2f3
OBxbF|1308|Deflection|3r2k1/5p1p/6p1/1P3p2/2Q1p3/1P5P/3q1PP1/2R3K1 b - -|e4e3 f2e3 d2e3 g1h1 h7h5 c4c3|d8d1 c1d1 e3c3
Na1yt|1310|Fork|1n6/1bq1r1k1/p2R1pp1/2p5/2P2P2/P1N4P/1P1Q2P1/R2K4 b - -|b7g2 d1c2 g2h3 a1h1 h3f5 c2b3|c7b7 b3a2 b7h1
wLHcT|1314|Deflection|2r5/1p3kpp/4pp2/2B1P3/bPRK4/6P1/6PP/8 b - -|a4b5 c4c3 b5f1 e5f6 g7f6 c5b6|e6e5 d4e3 c8c3
7n6iX|1315|Discovered attack|r5k1/b4ppp/R7/1p2B3/2p1Bn2/P3NP1P/3n1P1K/4R3 b - -|d2e4 f3e4 f4d3 e5c3 d3e1 c3e1|a7b8 h2g2 a8a6
sab48|1320|Fork|r2q2k1/p3p1bp/6p1/1pp5/2nPP1P1/1QP1B3/P3N1PP/3R1K2 b - -|g8h8 e3c1 d8b6 d1d3 c4d6 e4e5|c5c4 b3c2 c4d3
hOSzW|1322|Double check|4r1k1/pp4pp/2pq1p2/8/3P4/P1P3nP/1PQ3PN/3R2K1 b - -|d6e6 h2f3 e6e3 g1h2 e3f4 c2d2|g3f1 h2h1 f1d2
e1sUg|1329|Sacrifice|k3qbnr/2Q2pp1/pp6/1b5p/5B2/8/PP3PPP/R5K1 w - -|c7b6 g8e7 f4e3 e8d7 a1c1 e7d5|c1c8 d7c8 b6a7
gdgVq|1331|Hanging piece|3r2k1/1p3pp1/p2N4/2P2P2/8/P2R4/1r1N1K2/8 b - -|b7b6 c5c6 b2b5 d6b5 d8d3 c6c7|d3d2 f2e3 d2c2 c7c8q c2c8
3Y1lE|1334|Attraction|r7/6k1/p1pq1p2/2pppP1r/2P3bP/2NP2P1/PP3QK1/R4R2 w - -|c4d5 c6d5 a1c1 g4f5 f2e2 a8h8|f1f5 h5f5 e2g4 g7f7 g4f5
a7JT7|1336|Sacrifice|r1bq1rk1/1p4bp/p2p2p1/2p1nnP1/8/1PN1PN1R/PBPP2B1/R2QK3 w Q -|f3e5 g7e5 g2d5 g8g7 d1g4 f5e3|h3h7 g7h7 g4h4 h7g7 h4h6
iU85E|1339|Discovered attack|3q1nk1/2R4p/1p1Bp1p1/pP1pn3/P2P4/8/4BPPP/6K1 w - -|d4e5 f8d7 e2g4 g8f7 c7c6 h7h5|g4e6 f7e6 d6c7 e6e7 c7d8
568Di|1340|Attraction|r6r/pp1k2pq/2P5/8/Q3pp2/4P3/PP3R1P/R6K b - -|b7c6 a1d1 d7c7 d1c1 h7g6 f2f4|h8h2 h1h2 a8h8 f4h4 h8h4
PdUnC|1346|Remove the defender|3r2k1/1R3p2/p4np1/6Bp/2p5/7P/PQ3PPK/3q4 b - -|d1d6 f2f4 c4c3 b2c3 f6e4 c3e5|d6e5 f4e5 e4g5
E5CHu|1349|Sacrifice|k4b1r/pp1r2p1/2p2q2/3pp1nP/N7/1Q2PP2/PPP4B/1K1R3R w - -|f3f4 e5f4 e3f4 g5e4 f4f5 f6h6|a4b6 a7b6 b3a4
Zn7eq|1364|Trapped piece|r1bq1b1k/pp4p1/2np3p/2p4Q/4P3/P2P4/1PP2PPP/R1B2RK1 b - -|c6e5 c1g5 f8e7 g5e7 d8e7 f2f4|c8g4 h5g4 e5g4
yXLbJ|1364|Discovered attack|2kr2r1/pbqnbQ2/7p/1pp1P3/P1pP4/2P5/3BB1PP/R3NRK1 b - -|e7g5 d2g5 g8g5 a4b5 d8g8 f7c4|g5g2 e1g2 g8g2 g1h1 g2e2
Q7gzT|1365|X-ray|r1b2rk1/ppq1ppb1/6pp/2n1p3/2B3n1/1QN2NBP/PP3PP1/3R1RK1 w - -|c3d5 c7d6 b3c3 c5e4 c3b4 e4g3|d5e7 d6e7 b4e7
m0gLC|1370|Trapped piece|r1b1k1nr/pp3pbp/2p1p1p1/4P3/4p3/2N1B3/PPP2PPP/R2qKB1R w KQkq -|a1d1 g7e5 f2f4 e5c3 b2c3 f7f5|e3d4 g8h6 d4h8
j1Ldo|1370|Remove the defender|r2qkb1r/3n1ppb/p3p2p/1p1p4/2pP1BP1/2P4P/PP1NPPB1/R2Q1RK1 b kq -|a6a5 e2e4 d5e4 d2e4 a8c8 f4d6|h7e4 g2e4 f8d6
D30hf|1371|Remove the defender|r5k1/pp4p1/2p1p1qp/2b1pr2/2P3P1/P5QP/1P1N4/R1B1NR1K b - -|f5f1 d2f1 g6e4 e1g2 a8f8 g3e1|e4e1 g2e1 f8f1
WIu3H|1375|Fork|r3rbk1/1bp2ppp/p1n5/1p2p3/5BN1/1BP2N1P/PP3PP1/R2qR1K1 w - -|a1d1 e5f4 e1e8 a8e8 d1d7 f8d6|b3f7 g8f8 f7e8 f8e8 d7g7
Of6U1|1376|Mate in 2|5r1k/pp4pp/3pP1b1/3P4/7q/P1B1Q2P/1P3rB1/6RK w - -|e6e7 f8e8 g1e1 g6f5 h1h2 h7h5|e3h6 h8g8 h6g7
KZxkf|1379|Discovered attack|r4r2/1bp1n1bk/pp1p1n1p/3Ppp1q/PPP5/2N2N1P/2BBQPP1/R3R1K1 w - -|g2g4 h5h3 g4f5 e7f5 e2d3 b7c8|f3g5 h6g5 d3h3
xq1LR|1381|Trapped piece|2rq1rk1/pb2bppp/1pn1pn2/4N3/3P4/P1N1BB1P/1P3PP1/R2Q1RK1 b - -|c6a5 f3b7 a5b7 d1a4 b7d6 a4a7|c8a8 a7a8 d8a8
tjiwr|1383|Trapped piece|r4rk1/pp1n1ppp/4p3/3pP3/5P2/2N5/PqPQ2PP/R4RK1 w - -|a1b1 b2a3 c3b5 a3a2 b5d6 b7b6|b1a1 a2b2 f1b1 b2b1 a1b1
UHLng|1384|Kingside attack|5rk1/pp3qpp/2pr1p2/3np3/4Q3/1P3N2/PBP2PPP/R2R2K1 b - -|f8d8 e4e1 f7g6 c2c4 d5f4 d1d6|g6g2
NqfjI|1392|Back-rank mate|2r3k1/p4ppp/q7/4Q3/8/1r3P2/3R2PP/1K5R w - -|d2b2 b3a3 b2b8 a3d3 h1e1 d3d8|e5e8 d8e8 e1e8 c8e8 b8e8|Back-rank mate
vnOHk|1398|X-ray|1r3k1r/Q2p2b1/p2qp1Bp/3n4/2n4B/2P2N2/P4PPP/R3R1K1 w - -|a1d1 b8b2 a7a8 b2b8 d1d5 e6d5|e1e8 b8e8 a8e8|Back-rank mate
fiq9M|1411|Mate in 2|4r2r/ppk3b1/2np4/5p1p/8/2R1BN2/PPP1QPq1/1K6 w - -|c3c6 b7c6 e2a6 g2f3 a6a7 c7d8|e3b6 d8c8 a7c7
sNDLy|1413|Hanging piece|r3r1k1/2pb1qpp/p7/1p6/5p2/2P1Q3/PP1N2PP/R3R1K1 w - -|e3f3 d7e6 e1e2 e6a2 a1e1 e8e2|f3a8 f7f8 a8f8 g8f8 e1e2
5L9l3|1414|X-ray|B3r1k1/2q2p1b/5p1p/ppb4Q/5P2/1P1P2P1/2PN3P/R4R1K b - -|e8a8 d2e4 c5d4 h5b5 c7c2 b5c4|h7e4 d3e4 c2e4 f1f3 e4f3
bJdpX|1416|Back-rank mate|5rk1/pb3p1p/1p3PpQ/2p3P1/4qB2/4R3/PPP1K2P/5R2 b - -|b7a6 e2e1 e4b4 e1d1 f8d8 d1c1|b4d2 c1b1 d2d1 f1d1 d8d1|Back-rank mate
tWtxh|1420|Pin|1r1r1bk1/5ppp/2q1p3/p2pP3/bPPR4/P3BPQ1/6PP/2R2BK1 b - -|d5c4 d4c4 c6d5 e3c5 a4b3 c4d4|f8c5 b4c5 d5d4
BGFBb|1422|Smothered mate|r2qk1nr/pp1bbpp1/2p1pn1p/3pN2P/3P3B/1BN2Q2/PPP2PP1/R3K2R w KQkq -|c3e2 e8f8 h1h3 d7e8 h3g3 f6e4|e5g6|Smothered mate
2CLgC|1424|Sacrifice|6rk/4q1p1/3R2Qp/1p2p3/1P2P2P/5R2/5PP1/r5K1 w - -|g1h2 e7h4 f3h3 h4f4 h3g3 f4f2|g6h6 g7h6 d6h6
d7EKM|1429|X-ray|3r3k/ppq3pp/2p2p2/5P1Q/2B1b3/7P/PP3PP1/4R1K1 b - -|c7e7 c4e6 e4d5 b2b3 d8d6 h5f7|e7f7 e6f7 d5f7
hTCQP|1429|In-between move|5rk1/1pq1r2p/3p2pb/pB2p3/P4P2/2P1Q1P1/1P5P/3R1RK1 w - -|e3e4 e5f4 e4d5 g8h8 g3f4 h6f4|d5d4 e7e5 f1f4 f8f4 d4f4
bRu6i|1432|Discovered attack|8/5Q2/p5rp/1p2p1rk/1P3P1q/P2P1P1P/5RBK/5R2 b - -|e5f4 d3d4 g5g3 d4d5 h4g5 f1g1|g3h3 g2h3 g5g1
sR1nT|1438|Trapped piece|r5k1/2q3pp/2P2p2/1PRQp3/8/p4P2/P5PP/6K1 b - -|g8f8 d5d7 c7b6 d7d6 f8f7 g1h1|a8d8 d6d8 b6d8 c5c1 d8d2
ZrUHx|1440|Mate in 1|5r1k/p1p3pp/2p5/6q1/4Q3/1BP3Pn/PP4KP/4R3 b - -|h3f4 g2h1 f4h3 e4e8 g5f6 b3f7|f6f3
ViDRF|1441|Kingside attack|r1b2rk1/1p1pqppp/p1n2n2/4p3/4P3/2N5/PPPQ1PPP/R1B1KB1R w KQ -|f1d3 f8d8 e1g1 d7d5 e4d5 f6d5|c3d5 d8d5 d3h7 g8h7 d2d5
GKrYh|1444|Double check|r5k1/1pQ2ppn/p5p1/3q4/4r3/5NRP/PP3PP1/2R3K1 b - -|a8e8 g1f1 e4e2 c7c3 d5b5 f3d4|e2e1|Back-rank mate
ifH2s|1445|Sacrifice|4rrk1/ppp4p/6p1/2P1pb2/qP1PB3/P4Q2/5PPP/RN3RK1 b - -|e5d4 e4f5 f8f5 f3b7 a4c2 b7c7|c2f2 f1f2 e8e1 f2f1 e1f1|Back-rank mate
Hptwc|1446|Deflection|2rqr1k1/pp1b1ppp/2p2b2/3Pp3/4P3/6P1/PP2QPBP/R1BR2K1 w - -|d5c6 c8c6 c1e3 d8c7 g2f1 c6c2|d1d7 c7d7 e2c2
Uxz80|1447|Hanging piece|rnb2rk1/pp3ppp/2pqpn2/3p4/3PP3/3B1N2/PPPN1PPP/R2QR1K1 b - -|d5e4 d2e4 f6e4 d3e4 b8d7 e4h7|g8h7 f3g5 h7g8 d1h5 d7f6
2cHPy|1448|Discovered attack|rnb2r1k/pp4pp/8/7Q/5B2/P2P2PP/BqP1p3/R3K2R w KQ -|f4e5 b2a3 e5g7 h8g7 h5e5 g7g6|a2f7 f8f7 a1a3
OV9o8|1449|Mate in 2|1r4r1/5ppk/5q1p/p3pP2/P1Rn4/1P5Q/2B4P/1K4R1 w - -|g1g6 f7g6 f5g6 h7h8 c4c7 d4c2|h3h6 g7h6 c7h7
ujSZn|1451|Kingside attack|r1b2rk1/2p1qpb1/4p1p1/p5Pn/2B1NB2/4PP2/PP2Q3/2KR3R w - -|e2d3 c8b7 d3c2 a8b8 h1h5 g6h5|e4f6 g7f6 g5f6 e7f6 d1g1
W4oNZ|1454|Deflection|r4r1k/1pq2p1p/2bbpp1n/8/8/P1P2NPP/1B1Q1PB1/R2R2K1 b - -|h6f5 g3g4 c6f3 g2f3 d6h2 g1g2|f5h4 g2f1 h4f3
ICnjA|1457|Remove the defender|8/p4p2/1pp1k1p1/P3P3/2PP4/6P1/2RK4/4r3 b - -|e1g1 a5b6 a7b6 c2b2 b6b5 c4b5|g1g2 d2c3 g2b2 c3b2 c6b5
3pFn8|1464|Sacrifice|r4r1k/1p3p2/p1n2NpP/5n2/5P2/2P2B2/1P5N/2K1R3 w - -|h2g4 a8d8 f3c6 b7c6 g4e5 d8d6|e5f7 f8f7 e1e8 f7f8 e8f8|Back-rank mate
DSZF5|1466|Smothered mate|2kr4/1pp3pp/1pn1pn2/4p3/8/5N1P/1P2NPP1/R5K1 w - -|e2c3 f6d5 c3b5 c6d4 f3e5 d4c6|a1a8 c6b8 b5a7|Smothered mate
XQQjy|1469|Back-rank mate|r1b1rk2/1p1p1ppp/p7/3P4/1b1B4/2N5/PP3PPP/R3R1K1 w - -|e1e8 f8e8 a1e1 e8f8 a2a3 b4c3|d4c5 d7d6 c5d6 f8g8 e1e8|Back-rank mate
0FGp1|1473|Attraction|r3kb1r/pp2p3/2q2p2/3N1bp1/2pP4/4PPp1/PP2B1PP/R1Q1K2R w KQkq -|e2c4 h8h2 h1h2 g3h2 e1f2 b7b5|c4b5 c6b5 d5c7 e8f7 c7b5
4jwWY|1476|Mate in 1|5r1k/3RNpbp/r3p1p1/pn6/2qPPB2/P4PP1/1P3RKP/3Q4 w - -|f2c2 c4a4 f4e5 b5a3 c2c8 a4d1|c8f8|Back-rank mate
N9H7r|1483|Sacrifice|4k2r/pp2b1pp/8/2pQ4/3nRq2/2BP4/PP4PP/6K1 b k -|f4c1 e4e1 c1f4 d5c5 e8g8 c5e7|f4f2 g1h1 f2f1 e1f1 f8f1|Back-rank mate
lq8b5|1484|In-between move|r3r1k1/1pq2p1p/pbp1n1pB/4P3/4Q3/7P/PPB2PP1/3R1RK1 w - -|e4f3 c7e5 f1e1 e6d4 f3c3 d4e2|e1e2 e5c3 e2e8 a8e8 b2c3
n1quL|1487|Fork|r3qrk1/ppp1b1pp/1n2N3/4n3/2P1N3/4B3/PP2Q1PP/3R1RK1 b - -|f8f1 d1f1 e5c4 e6c7 e8c6 e3b6|c6b6 g1h1 b6c7
xOUBw|1488|Attraction|1r4k1/1p3p1p/2pr1q2/p3NR1Q/PnPP4/1P6/7P/3R2K1 b - -|f6h6 h5f7 g8h8 f7c7 b8g8 g1h1|h6h2 h1h2 d6h6 f5h5 h6h5
Hu2DA|1492|Skewer|r2r2k1/1b3ppp/p3p3/2p1P3/RpB1PPP1/4K3/1P5P/5R2 b - -|b7c6 a4a6 a8a6 c4a6 d8d4 a6d3|d4d3 e3d3 c6b5 d3d2 b5f1
cZmgQ|1494|Discovered attack|r5k1/p3q3/1p2p2p/1N2Qp2/4nPp1/6P1/PP4KP/3R4 w - -|b5c7 a8c8 c7d5 c8c2 g2h1 e7d7|d5f6 e4f6 d1d7 c2c1 h1g2
sKEdM|1500|Back-rank mate|2krr3/ppp3pp/8/b1PP1p1n/4N3/P4P2/R3BP1q/3QKR2 w - -|e4d2 d8d5 d1a4 a5d2 a2d2 d5e5|a4d7 c8b8 d7d8 e8d8 d2d8|Back-rank mate
BTSQT|1503|Trapped piece|r3k2r/pp1b2p1/n1n1p3/3pPp1p/3P1P1q/P3B1R1/1P2NKP1/RB1Q4 w kq -|e2g1 e8c8 b2b4 a6c7 b1d3 g7g5|g1f3 g5f4 f3h4
bYtQh|1510|Mate in 1|5nk1/4Rpp1/2p3q1/1p3p2/p4B1Q/P1P2P1P/1P4P1/3r2K1 w - -|g1h2 d1b1 e7e8 b1b2 e8f8 g8f8|h4d8|Back-rank mate
4yyMP|1513|Back-rank mate|4rnk1/3r2pp/1pN5/p1pPP3/PbP5/1P5P/2K1R1P1/3R4 w - -|e5e6 d7d6 d1f1 f8e6 c2d3 e6c7|e2e8 c7e8 c6e7 g8h8 f1f8|Back-rank mate
N3GoA|1521|Discovered attack|6rk/2r5/1p3q2/p1p1p1pp/P1P5/3PpPPP/R3P1R1/1Q4K1 b - -|c7h7 a2b2 h7h6 b1c1 g5g4 c1e3|g4h3 g2h2 g8g3
cVacu|1523|X-ray|1r3k1r/p3ppbp/2QN1np1/2p5/3q1B2/3P4/P1PN1PPP/R3R1K1 w - -|a1b1 b8d8 c6c7 d8e8 c7e7 e8e7|b1b8 f6e8 b8e8 e7e8 e1e8|Back-rank mate
cgQ2Y|1533|Smothered mate|r1bq1rk1/ppp3pp/2p2n2/4N3/1b6/2NP4/PP3PPP/R1BQR1K1 w - -|d1b3 f6d5 c3d5 b4e1 d5f6 g8h8|b3g8 f8g8 e5f7|Smothered mate
qZUXT|1537|Pin|2r3k1/p4ppp/3q4/8/4B3/P1B4K/1PP3PP/R6R b - -|d6h6 h3g3 h6e3 e4f3 c8c6 h2h3|c6g6 g3h2 e3f4 h2g1 f4f3
3HchK|1542|Deflection|5r2/p1q3p1/4kp2/4n2Q/2p4R/2P4P/P5P1/7K w - -|h4e4 c7a5 h5g4 f6f5 g4g6 f8f6|g6e8 e6d6 e4d4 d6c5 e8e5
Cf9vW|1564|Trapped piece|4rrk1/pp1n1pbp/1q2p1p1/8/2pP2n1/1P2BN2/P2N1PPP/2RQ1RK1 w - -|d2c4 b6a6 d1d2 b7b5 c4a5 d7f6|c1c6 a6c8 c6c8
omR0V|1574|Remove the defender|r1b1k1nr/pppp1pNp/2n5/2q5/4P3/5PP1/PPP4P/RN1QKB1R b KQkq -|e8f8 g7f5 d7d5 e4d5 c6b4 f5d4|c5d4 d1d4 b4c2 e1f2 c2d4
qHFl0|1579|X-ray|r5k1/5ppp/2p1pn2/p1Pp4/3q4/3P4/2Q2PPP/R4RK1 b - -|a5a4 a1a3 f6g4 f1a1 g7g6 a3a4|d4a1 a4a1 a8a1 c2b1 a1b1|Back-rank mate
gnC3i|1590|Discovered attack|2k1r3/pp1r2b1/5pp1/1p6/3np3/4N3/PPP2PPB/1K1R3R w - -|c2c3 d4e6 d1d7 c8d7 h1d1 d7c6|d1d6 c6c7 d6e6
mp3xR|1593|Sacrifice|r3r3/6pp/p2k4/3n4/Np6/7P/PP4P1/R3R1K1 w - -|e1d1 e8e5 d1d2 d6c6 a1c1 c6b5|c1c5 b5a4 b2b3 a4a3 c5a5
p4AsU|1598|Skewer|1Q6/p1q5/3k1p2/4n3/2p3B1/4P2P/5P2/5K2 w - -|b8f8 c7e7 f8b8 d6c5 b8b2 e5g4|b2a3 c5d5 a3e7
k7kPi|1602|Pin|6r1/p7/1kpbp3/1p2p1B1/3p4/7P/PPP3P1/2KR4 w - -|h3h4 d6c7 d1e1 b6c5 g5e7 c7d6|e1e5 c5b6 e7d6
JUSBa|1604|X-ray|5rk1/5r1p/1p1q1ppR/2nP4/p1P4Q/8/pB4PP/5RK1 w - -|f1f3 d6e7 f3h3 f6f5 h6h7 e7h4|h7h8 h4h8 h3h8|Back-rank mate
C8Uzt|1605|In-between move|r1b2r2/pp3pk1/1q1p2p1/3Pp1N1/6PP/2PBn3/PP1Q4/2K3RR b - -|e3d5 h4h5 d5f4 h5g6 f8h8 h1h8|b6g1 c1c2 g7h8
pXs0o|1607|Sacrifice|6k1/pp4pp/4p3/2r1P3/5PP1/P3PQ1P/1q1r4/1R2R1K1 b - -|b2a3 b1b7 h7h6 f3e4 c5c8 e4g6|a3e3 e1e3 c8c1 e3e1 c1e1|Back-rank mate
pHb93|1609|Remove the defender|rnbqk3/pp3p1p/4pnr1/2b5/4pQ2/2N5/PPPB1PPP/2KR1BNR b q -|d8d6 f1b5 c8d7 b5d7 b8d7 c3e4|d6f4 d2f4 f6e4
wbN9K|1610|Deflection|r3r1k1/p4ppp/1pp5/2n2q2/8/Q3BP1P/PP3P2/2RR2K1 b - -|f5f3 e3c5 f3f5 c5d6 c6c5 a3d3|e8e1 d1e1 f5d3
1Izj5|1613|Back-rank mate|1k1r4/ppp1bp2/4b3/1q6/1P1pQ2r/P2P4/5PBP/3R1RK1 w - -|e4f3 e6d5 f3g3 f7f5 d1c1 d8g8|g3c7 b8a8 c7c8 g8c8 c1c8|Back-rank mate
gECG3|1614|Double check|r2q1rk1/pbp1b1pp/1p2pP2/8/2P1p3/1P4P1/P1Q1PPBP/R1B1R1K1 b - -|e7f6 a1b1 d8d4 c1b2 d4f2 g1f2|f6d4
RpUld|1618|Trapped piece|r1b2rk1/ppp2ppp/3p1q1n/2b1p1N1/2B1P3/1nPP3P/PP3PP1/RNBQK2R w KQ -|g5f3 b3a1 c1g5 f6g6 h3h4 c8e6|h4h5 g6g5 f3g5
jmFTk|1620|In-between move|r2q1rk1/pb3ppp/1pnbpn2/2p5/3Pp3/2PB1NB1/PPQN1PPP/R3K2R w KQ -|d2e4 f6e4 d3e4 c5d4 c3d4 d6g3|e4h7 g8h8 h2g3
o1Fhm|1623|X-ray|rr4k1/3q1p2/2pPp1p1/2P3Qp/p2P4/1P3R1P/5PP1/5RK1 b - -|a4b3 g5g3 b3b2 f3b3 b8b7 f1b1|a8a1 b3b2 a1b1 b2b1 b7b1
M5fWK|1626|Discovered attack|4rrk1/6pp/2pq1n2/3p4/3PNp2/4PN2/2Q2PPP/1R3RK1 b - -|f6e4 f3e5 f4f3 g2f3 e8e5 d4e5|d6g6 g1h1 e4g3 h2g3 g6c2
JtKkn|1626|Mate in 2|k1r5/pp1R2Q1/4p3/6Pp/3P4/6N1/P4PPK/1q6 b - -|a7a6 g5g6 h5h4 g3h5 c8c1 h2h3|c1h1 h3g4 b1f5
Ju6a0|1628|Skewer|4r1k1/1ppq1ppp/1p1p1b2/3P1N2/8/2PQ3P/PP3PP1/R3K3 w - -|e1f1 g7g6 f5e3 d7e7 a1e1 e7e5|e3c2 e5h2 e1e8
O4X64|1631|Kingside attack|1r1qr1k1/p1p1bpp1/2bp3p/2pn4/4P3/1P1B1Q1P/P1PB1PP1/R4RK1 w - -|e4d5 c6a8 d2h6 e7f6 a1e1 g7h6|e1e8 d8e8 f3f6
5ahuV|1634|Double check|1r3rk1/pp3p2/2n1b2R/3N2p1/8/Q5P1/PP2PqP1/2KR1B2 w - -|a3c3 c6d4 d1d4 b8c8 h6h8 g8h8|d4h4 h8g8 d5e7
7Te3l|1637|Trapped piece|4rr1k/1bp3pp/3b2q1/4p3/2Q5/1P1PB1N1/P1P2PPP/R4RK1 b - -|h7h5 c4h4 d6e7 h4h3 h5h4 g3e4|b7c8 h3c8 e8c8
KEwJn|1639|Attraction|2r5/p3bkpp/4pp2/8/4P3/2P1B3/P4P1P/1R4K1 w - -|e3a7 c8c3 b1b7 f7e8 a2a4 c3a3|b7e7 e8e7 a7c5 e7d7 c5a3
gEE8M|1646|Pin|r3r1k1/3q1ppp/p1p3n1/2bbPpB1/B2p4/3P1N2/2P1Q1PP/R4RK1 w - -|e2f2 g6e5 f3e5 e8e5 f2g3 a8e8|g5f6 g7g6 f6e5
EhMxj|1647|Attraction|8/1p2k3/1p6/4R3/Pn2pP2/2r5/5BK1/8 b - -|e7d6 e5e4 b4d3 f2g3 d3c5 f4f5|c3g3 g2g3 c5e4
d3wzd|1647|Kingside attack|r4rk1/1B3pp1/p3p2p/1p2P2Q/3b1B2/q4N2/P4PPP/2R3K1 b - -|a8d8 b7e4 a3b2 c1f1 d4b6 f4h6|b2f2 f1f2 d8d1 f3e1 d1e1|Back-rank mate
vONAS|1651|Fork|8/6k1/2p2Rp1/p1p3Pp/P1Pp3P/1P5N/n3rP2/3K4 b - -|a2c3 d1c1 e2e1 c1d2 e1h1 h3f4|c3e4 d2d3 e4f6
k31qq|1656|Hanging piece|2r1r1k1/1pP2ppp/5p2/p7/P3q3/7P/1Q3PP1/R1R3K1 b - -|e8e7 b2b6 e4e5 b6b7 e7c7 c1c7|e5a1 g1h2 a1e5 g2g3 e5c7
QC24Q|1661|Smothered mate|2rq2k1/QR3ppp/1Pp1pn2/3p4/3P1P2/4P3/3N2PP/6K1 b - -|f6g4 b7f7 d8h4 f7g7 g8h8 d2f3|h4f2 g1h1 f2f1 f3g1 g4f2|Smothered mate
TkPnv|1666|Smothered mate|r1b2r1k/pp2p1bp/3q2pN/2p1n1P1/3pP2N/1P5P/P1Q2P2/R1B2K1R w - -|f2f4 d4d3 c2c3 e5f3 c3c4 f3h4|c4g8 f8g8 h6f7|Smothered mate
7r6b8|1669|Back-rank mate|b4rk1/5ppp/3q1b2/n2p4/Bp1Q4/5N2/1PP2PPP/2B1R1K1 w - -|d4a7 a5c6 a7b6 f8d8 c1f4 d6f4|b6d8 c6d8 e1e8|Back-rank mate
12pKv|1671|Sacrifice|2r1kbnr/4ppp1/p2p3p/1p1N1q2/1Q5B/5P2/PPP2P1P/2KRR3 w k -|e1e4 g7g5 h4g3 g8f6 b4d6 f6e4|d5c7 c8c7 d6d8|Back-rank mate
nBtZw|1672|Skewer|7k/8/p1b5/b2pr3/6R1/2p1P1P1/5P1P/3R2K1 w - -|d1d4 c3c2 g4h4 h8g7 d4g4 g7f6|h4h6 f6e7 h6c6
haRWA|1675|Sacrifice|r3kb1r/1p2pppp/p4n2/4p2P/2B2P2/2N1B2q/PP2Q3/R2R2K1 w kq -|c4b5 a6b5 c3b5 a8c8 e2d3 e7e6|b5c7 c8c7 d3d8|Back-rank mate
8yml4|1681|Attraction|r5k1/1p3pp1/p2qn3/5Q1P/8/1P3R2/P4PPK/8 w - -|g2g3 d6e7 h5h6 g7g6 f5e5 e7g5|h6h7 g8h7 f3f7 h7h6 e5e6
gcsEk|1683|Remove the defender|r2q1rk1/p2nbppp/1p2p3/2p5/4b1PP/1P3N2/PBP1BP2/R2QK1R1 w Q -|g4g5 d7b8 d1c1 b8c6 c1e3 e4c2|e3c3 c6d4 f3d4 c5d4 c3c2
rcYr9|1689|Fork|1r3rk1/pPq5/2P4p/3p1p2/P2Pn3/6b1/6P1/2RQBR1K w - -|d1h5 f8f6 f1f5 g3e1 h5g4 g8h7|f5f6 e4f6 g4f5 h7g7 c1e1
qbi5t|1690|Smothered mate|r4rk1/1p2n1bp/P2p1n2/3Pp3/P3Pp2/2N2Ppq/4B1NP/R2Q1RBK b - -|f6h5 f1e1 f8f6 e2f1 f6h6 g2f4|g3g2 f4g2 h5g3|Smothered mate
0MjGS|1694|In-between move|rnb4r/ppb1kppp/2p2n2/4p1B1/2B1P3/5N2/PPP1NPPP/2KR3R b - -|h7h6 g5h4 g7g5 h4g3 f6e4 f3e5|e4g3 h2g3 c7e5
9WCUV|1706|Mate in 1|6k1/8/4Q3/p2p1p1p/2pP2b1/2P1P1K1/PP3RN1/3q4 b - -|g8g7 e6d5 d1h1 d5d7 g7g8 g2f4|h5h4
Z7nGf|1707|Discovered attack|r3kb1r/p4ppp/b1p1pn2/8/2p2P2/2P1B3/PP1N1PBP/R2K3R b kq -|f6d5 d1c2 c6c5 d2e4 a6b7 e4c5|d5e3 f2e3 b7g2
Va923|1717|Mate in 2|2r3k1/ppq3p1/5p1r/4b2R/N1P1Q3/8/PP4P1/3R3K w - -|h5h6 g7h6 d1d3 g8f7 e4h7 f7e6|a4c5 c7c5 h7d7
NEsrm|1727|Deflection|3r2k1/1p3ppp/p3b3/8/4Q2n/P1KB2q1/1PPB4/3RR3 b - -|g3c7 d3c4 b7b5 e4h4 e6c4 d2f4|c7a5 b2b4 a5a3
GcQe8|1730|Back-rank mate|6k1/p3q1pp/4pb2/1p2N3/1P1p4/P2P2Q1/2r3PP/5RK1 w - -|e5g4 c2c3 g4h6 g8h8 h6g4 c3a3|g3b8 e7d8 b8d8 f6d8 f1f8|Back-rank mate
tnSXh|1739|Mate in 1|1r3k2/4R2p/b1pP1NpP/p5p1/3b2N1/2p5/P4PP1/6K1 w - -|f6h7 f8g8 d6d7 c3c2 e7e8 g8f7|h7g5
dGx2e|1745|Remove the defender|r1bqr1k1/pppn2pp/8/3PP3/3PQ2P/8/PPP4P/R1B1KB1R b KQ -|c7c6 f1c4 d7f6 d5c6 g8h8 c6b7|f6e4 b7a8q d8h4
XLqYX|1754|Kingside attack|5rk1/2p4p/1p1p1b2/pP3p2/P1PP1Pp1/3BPbPq/2QR3P/5RK1 b - -|f8e8 f1f2 e8e3 d3f1 e3e1 c2f5|e1f1 f2f1 f6d4 f1f2 h3g2
jxph2|1760|Trapped piece|r2qkb1r/1p1n1p1p/p2p1np1/2pP4/P3PB2/2N2Q1P/1P3PP1/R3KB1R b KQkq -|f6h5 f1e2 h5f4 f3f4 f8g7 f4d6|g7e5 d6e5 d7e5
5KCWU|1766|Deflection|2r2rk1/2p2p2/p2p3p/1p2p1p1/3PPn1n/PB2BPKP/1PP2P2/3RR3 b - -|g8h8 d4e5 d6e5 d1d7 f7f5 e3c5|f4h5 g3h2 h4f3
uI4FA|1766|Mate in 1|1r4k1/p5pp/8/b4N2/1n1P4/5N2/bK2BPPP/7R b - -|a2e6 f5e3 b4d3 b2a3 a5b4 a3a4|d3b2
pN1BA|1768|Hanging piece|r2q1rk1/5pp1/p1pbbn1p/1pp1p3/2P1P2B/1P1PQN2/P3NPPP/R4RK1 b - -|a8c8 e2g3 g7g5 f3g5 f6g4 g5e6|d8h4 h2h3 g4e3
bimCj|1784|Mate in 2|6k1/5p2/p1Kr2P1/4rn2/8/P7/8/6RR w - -|c6c7 e5e7 c7c8 d6c6 c8d8 g8f8|g6g7 f5g7 h1h8|Back-rank mate
0X9QO|1787|Pin|8/4n3/R5k1/6p1/P2BPp2/1PP2P2/3r2PK/8 b - -|g6h5 e4e5 e7f5 e5e6 f5h4 e6e7|h4f3 h2h1 d2d1 d4g1 d1g1|Back-rank mate
147yV|1807|Double check|3r1rk1/ppq2pp1/n1p1pbbp/2P5/1P1PB3/P1N3P1/5P1P/R2QR1K1 w - -|e4g6 f7g6 e1e6 f6d4 d1b3 f8f2|e6e8 g8h7 b3g8
jijYf|1810|Pin|r4rk1/5p2/2p4p/pp1ppn1b/3P3q/PBP2P1P/4QBP1/R3R1K1 b - -|h4g5 d4e5 a8e8 f2c5 f5h4 c5f8|h4f3 e2f3 h5f3
xFNfY|1813|X-ray|r5k1/5rp1/2q4p/2p1R2Q/3p4/3P2P1/p4P1P/R5K1 b - -|c6f6 e5e2 c5c4 d3c4 d4d3 e2a2|f6a1 a2a1 a8a1 g1g2 d3d2
POCIL|1818|Smothered mate|3rq1k1/pQp2ppp/8/RP6/3P2n1/2P2N2/5PPP/1NB3K1 b - -|e8e2 b1d2 e2f2 g1h1 f2e2 b7c7|e2d1 d2f1 d1f1 f3g1 g4f2|Smothered mate
lw2Yl|1819|Mate in 2|2b3k1/p1p3bp/1p1P2p1/3Pp3/1P4q1/4B1Nr/P1Q2PK1/R6R b - -|c8f5 c2c7 f5e4 g2f1 h3h1 g3h1|e4d3 f1e1 g4e2
2TXdn|1820|Kingside attack|r1bqr1kb/p2npp1p/2pp1npB/1p6/2BPP3/2N2N1P/PPPQ1PP1/2KR3R w - -|c4b3 b5b4 c3e2 f6e4 d2e3 e4f6|b3f7 g8f7 f3g5 f7g8 e3e6
y5clN|1820|Hanging piece|5rk1/5p2/P5p1/8/1q4pn/8/5PQ1/R4BK1 w - -|g2g3 h4f3 g1g2 f8a8 f1e2 f3h4|g3h4 b4e4 g2f1
deElT|1821|Mate in 1|3n4/1p2pp1p/p2p2p1/P2N1k2/1P3P2/2P1K3/6PP/8 w - -|d5e7 f5e6 e7c8 e6d5 e3d3 d8e6|c8e7
DvuO2|1824|Fork|r3kb1r/pppqpppp/1n3n2/3P4/8/2NP1P2/PPP1N1PP/R1BQK2R b KQkq -|b6d5 e1g1 e7e6 c3d5 f6d5 e2f4|d5f4 c1f4 d7d4 g1h1 d4f4
JFggm|1834|Back-rank mate|1r2Rrk1/6pp/8/4Np2/n2P4/5B2/1q3PPP/6K1 w - -|f3d5 g8h8 e5f7 h8g8 f7h6 g8h8|h6f7 h8g8 f7d8 g8h8 e8f8|Back-rank mate
8CLvz|1835|Skewer|2r2rk1/pb1qpp1p/1p4p1/3P4/3QP3/5B2/P4PPP/2R2RK1 w - -|e4e5 e7e6 c1c8 f8c8 f1d1 e6d5|f3g4 d7c6 g4c8
IYMJ0|1843|Attraction|2kr1b1r/ppp3p1/3p1n2/5RBp/4P3/2NP4/PPP3PP/R5K1 b - -|f8e7 a1f1 d8f8 c3d5 f6d5 e4d5|f8f5 f1f5 g7g6 g5e7 g6f5
eVoAK|1853|Fork|8/1R4pk/7p/1pN1Pp2/1PnP1N2/5P1P/2b2KP1/r7 b - -|a1a2 f2g3 c4e3 e5e6 c2b1 e6e7|e3f1 g3h4 g7g5 h4h5 f1g3
BzvPM|1854|Mate in 1|r6k/1pp2R1P/3p2p1/1P1Pp3/6nQ/p5P1/4q3/6K1 w - -|h4e7 e2e1 g1g2 e1e2 g2h3 g4h6|e7f6
G4SQn|1861|Fork|r3r1nk/1p1q3p/p2p2p1/2pP2Q1/P1P1P3/3B3P/1b2N1P1/1R3RK1 b - -|b2g7 e2f4 e8e5 g5h4 g8e7 f1f3|g6g5 h4g4 d7g4 h3g4 g5f4
fupjc|1862|Attraction|4k1r1/1b4p1/p1n1N2p/1p3P1P/4P3/2BR4/q1P3P1/3QK3 b - -|a2a3 d1g4 a3c1 e1e2 c1c2 c3d2|c2d3 e2d3 c6e5 d3d4 e5g4
6HWtl|1871|Attraction|2r4b/1pkb4/p1n1p1Q1/3pP1N1/1q1P4/2N1P3/PP6/1K1R4 w - -|g5e6 d7e6 g6e6 c7b8 c3d5 b4c4|e6c8 b8c8 d5b6 c8d8 b6c4
ZZgGM|1872|Remove the defender|3R4/2p2pk1/4p1n1/pp1b4/7r/6NP/PP3PP1/4R1K1 w - -|a2a3 a5a4 d8d7 c7c6 g3e4 d5e4|g2g3 g6e5 g3h4 e5d7 e1e4
7z9UU|1873|Sacrifice|8/8/5R2/6pp/P3p2k/7P/1r3PK1/8 w - -|f6e6 b2b4 a4a5 g5g4 h3g4 h4g4|e6e4 b4e4 f2f3 g4f5 f3e4
7E8cZ|1876|Skewer|r4rk1/5p2/p3p1p1/1pP5/6pq/2P2B2/PPQ2P2/2KR4 w - -|f3a8 f8a8 c2e4 a8c8 d1h1 h4f2|e4e5 g8f8 h1h8 f8e7 h8c8
669z7|1878|Back-rank mate|6rk/1p3prp/p1b1p3/8/6qP/P1Q5/1PP5/1K1R1R2 w - -|d1d3 g4h4 f1d1 c6e4 d3d8 e4f5|d8g8 h8g8 c3c8 h4d8 c8d8|Back-rank mate
daqNc|1885|Kingside attack|2b1rrk1/pp4pp/2pR1nq1/4ppn1/1PP5/P1N1PP2/1BQ1B1PP/5R1K b - -|g5f7 d6d2 f6h5 f1d1 g6h6 e3e4|h5g3 h1g1 h6e3
ZnHKA|1889|Deflection|8/8/6n1/R3nkP1/7K/8/8/8 w - -|h4h5 g6f4 h5h6 f4g6 a5b5 f5e6|b5b6 e6f5 b6f6 f5e4 f6g6
f9oaN|1895|Trapped piece|4nr1k/1p3qp1/p3p3/2rpPp1b/8/2PBN1RP/PPQ2PP1/R5K1 b - -|g7g6 g3g5 e8g7 g2g4 f5g4 h3g4|f7f4 g5h5 g6h5
2Htsm|1896|Smothered mate|r1bqr1k1/pp3pp1/2pp1n2/6N1/7Q/P7/1P3PPP/2R2K1R w - -|c1c3 d8e7 c3e3 c8e6 g2g4 d6d5|e3h3 g8f8 h4h8 f6g8 g5h7|Smothered mate
Q7Moh|1896|In-between move|4rrk1/p3bppp/1p4q1/3RN3/4P3/8/PP2QPPP/2R3K1 b - -|g6e6 e5d7 e7b4 e2c4 e8c8 d7f8|c8c4 c1c4 b4f8
zT0wa|1897|In-between move|r5k1/4qr1p/4n1p1/1p1pP1PP/p1pP1pR1/2P5/1P2QKP1/2B4R b - -|e6g5 h5g6 h7g6 g4h4 g5e4 e2e4|e7h4 h1h4 d5e4
Txr0R|1899|Double check|2r2b2/r4kpp/1npn1p2/1p6/p2P1BP1/P1P2B1P/1P1NR3/4R1K1 w - -|f4d6 f8d6 e2e6 a7d7 d2e4 f7e6|e4g5
sXyw0|1904|Sacrifice|r4r1k/pqp3pp/4Qn2/8/4P3/P1N2P2/1P5P/2KR3R b - -|a8b8 d1d2 f6h5 h1g1 h5f4 e6e5|f4d3 d2d3 b7b2 c1d1 b2a1
Ii3Ne|1911|Trapped piece|8/5ppp/4pk2/2Rp4/3P4/P2bPP2/5KPr/8 w - -|c5c3 d3c4 a3a4 h7h5 a4a5 h5h4|f2g1 h2g2 g1g2
iPrAQ|1919|Hanging piece|r4rk1/pp3ppp/2n2b2/q4N2/6Q1/3Pp2P/PP2B1P1/R3K2R w KQ -|b2b4 c6b4 e1g1 f6a1 d3d4 a1d4|g4d4 a5f5 f1f5
v1caR|1921|Discovered attack|5rk1/pp4r1/4bpp1/4P3/1P3KP1/P3RP2/8/1R3B2 b - -|f6e5 f4e5 e6f7 e5d4 f8d8 d4c5|d8d5 c5c4 d5d1
wUEiJ|1926|Discovered attack|2R3k1/pq1n1ppp/1p2pb2/3n4/1P1N4/P3PN1P/1B2QPP1/6K1 b - -|b7c8 e2d2 a7a6 f3e1 d7e5 d4f3|e5c4 d2c2 f6b2
aHHca|1931|Kingside attack|r1b1r1k1/pppp1ppp/2n5/4P2q/2B3n1/2N2N2/PPP2PPP/R2QR1K1 w - -|d1d5 c6e5 f3e5 h5h2 g1f1 g4e5|d5f7 e5f7 e1e8|Back-rank mate
5SlND|1934|Back-rank mate|r5k1/4R1pp/2p2p1r/2Bp3q/P2P4/3b2P1/5PK1/R3Q3 w - -|c5d6 d3e4 f2f3 h5h2 g2f1 e4f3|e1e6 g8h8 e7e8 a8e8 e6e8|Back-rank mate
dhPI2|1936|Remove the defender|6k1/6pp/1ppb4/p2pp1P1/6qP/P3P3/1PP1Nr2/2K2Q2 w - -|f1f2 e5e4 e2d4 d6g3 f2f1 c6c5|d4f5 g4f3 f1f3 e4f3 f5g3
IUkG1|1942|X-ray|r4r2/pbq1bpkp/1p2p3/2p1N3/2B1nP2/1P6/PBPP2PP/R2Q2K1 w - -|e5d7 g7g8 d7f8 g8f8 d1h5 c7f4|a1f1 e4f6 b2f6 f4f6 f1f6
jO1Qu|1948|Remove the defender|r6k/pp5p/3p2nP/4p3/3pP1b1/3P1qP1/PPPQNr2/2K1RB1R w - -|h1g1 a8f8 d2b4 f3e3 b4d2 f2e2|f1e2 g4e2 d2e3 d4e3 e1e2
dQknR|1953|Mate in 2|8/5Rpp/B2Np1k1/3p4/P2n3P/r4rBK/8/8 w - -|f7f3 d4f3 h3g4 f3d2 g3e5 d2e4|h4h5 g6h6 d6f7
K5LGK|1954|Double check|r4rk1/pppnqpb1/3p1n2/3Pp3/2P1P3/2N2pB1/PP1Q1PP1/2KR3R w - -|g2f3 f8e8 d1g1 d7f8 d2g5 f6h7|g5g7 g8g7 g3e5
P8tC7|1956|Discovered attack|1r2r3/3nppk1/b2p2p1/3P3p/2pNR2P/PqN5/1P1Q1PP1/2K1R3 b - -|b3b6 e4e7 e8e7 e1e7 d7c5 e7e2|c5d3 c1b1 b6d4
0Uq8t|1959|Deflection|3r1k2/6p1/p7/5bp1/8/1BP1q3/PP1R2Q1/2K5 w - -|b3d1 g5g4 g2f2 e3g5 d1c2 g4g3|f2f5 g5f5 d2d8 f8e7 c2f5
IdW2l|1966|Mate in 1|2b2rk1/2p4r/3b1p1p/1Q6/3P1P1q/P3R3/6PP/4R1K1 w - -|e3e8 g8g7 e1e3 h4f4 e3g3 g7f7|b5h5
LZ5Ys|1970|Skewer|r4rk1/pp1b2b1/2p3pp/4p3/1qP1Pp2/2N5/PP3PPP/R2Q1RK1 w - -|d1d7 b4c4 f1d1 c4b4 d1c1 b4b2|a1b1 b2a3 b1b7 a3c1 c3d1
Q36Fc|1975|Pin|r3r2k/2R1P1p1/p3Qp2/1p3P2/2nb4/7P/P2B2P1/7K w - -|d2f4 d4e5 f4c1 e5c7 e6f7 h8h7|c1h6 e8e7 f7e7
G3ELw|1977|Sacrifice|4q1k1/1r5p/p2p1bpP/1pp5/4r3/5Q2/PPP3P1/2K2R1R w - -|f3f6 e8e7 f6c3 e7g5 c1b1 b7e7|c3h8 g8h8 f1f8|Back-rank mate
uhejl|1986|Fork|r2qr1k1/3bp3/p6p/2pPQ1p1/p1P2p2/5NB1/P4PPP/1R4K1 w - -|g3h4 g5h4 f3h4 e7e6 h4g6 d8g5|e5h8 g8f7 g6e5 g5e5 h8e5
4ZZhS|1996|X-ray|r3r1k1/1R3ppp/3p1b2/q2P4/2p1PQ2/2P2N2/5PPP/1R4K1 b - -|a5c3 f4d6 a8a1 e4e5 f6e7 d6e7|c3c1 f3e1 c1e1 b1e1 a1e1|Back-rank mate
zFcQm|2001|Mate in 2|6k1/p6p/2p3p1/5p2/1P2pB2/P1R3QP/4qPPK/3r4 b - -|e2f1 g3e3 f1h1 h2g3 d1g1 c3c6|g1g2 g3h4 g2g4
HGxWK|2008|Mate in 2|2k5/pp3BR1/3rP3/5b2/3P4/KP6/4R3/1r6 b - -|d6a6 a3b4 a6b6 b4c5 b1b3 e6e7|b6c6 c5d5 b3b5
Fia5f|2009|Deflection|5k2/p5p1/1p2Bb2/2pP1Pp1/2n1P1K1/P1P1B3/8/8 w - -|e3g5 f6c3 g5f4 c3e5 a3a4 f8e7|d5d6 c4d6 f4e5
yEoWB|2014|Pin|r5k1/4qppp/1pp5/1Q1b4/B7/b3P3/3P1PPP/1R3RK1 w - -|b5b6 a8a4 b6b8 e7f8 b8g3 h7h5|b1b8 a4g4 b8f8 a3f8 g3h3 g4g2 h3g2 d5g2 g1g2
nUY1c|2016|Mate in 1|r6k/p4p2/2p4p/3pn3/5q2/2BB1N1K/PPP2P2/R3QR2 b - -|f4f3 h3h2 f3h5 h2g3 a8g8 g3f4|h5g5
Cox75|2017|Double check|2b5/6k1/pbPp4/p2P2qp/P3ppPr/1R3P1P/1P2B1K1/4Q2R b - -|h5g4 h3g4 h4g4 f3g4 c8g4 e1h4|g4f3 g2f1 g5g2 f1e1 g2e2
grdzw|2017|Sacrifice|rn2k2r/pp1q1pp1/2pP2np/4p1N1/3p2b1/1Q6/PP1PPPBP/R1B1K2R w KQkq -|g5e4 e8g8 h1g1 g4e6 b3a3 g6f4|e4f6 g7f6 g2c6
ojHVu|2023|In-between move|2bqrnnk/2R2Qb1/3p2pp/3P4/4P3/3BBNNP/r4PP1/4R1K1 b - -|c8d7 e3b6 e8e7 f7f4 d7e8 c7e7|d8b6 g3e2 g8e7
IQzsC|2025|X-ray|6k1/5pp1/1p5p/8/4Q3/4P2P/qP2rPP1/5RK1 w - -|e4e8 g8h7 e8b5 e2b2 b5f5 h7g8|f1c1 a2e6 c1c8 e6c8 f5c8
4srmp|2026|Kingside attack|r2q1rk1/1b2bppp/p1n1p3/1pp5/3pPP2/P2P1NQ1/1PP1N1PP/R1B2RK1 w - -|f4f5 e6f5 c1h6 e7f6 e2f4 f5e4|h6g7 f6g7 f4h5 d8f6 h5f6
RTDyl|2040|Deflection|r3r1k1/pb3pbp/2p1p1p1/1p2B1q1/3Pp3/2P1P2Q/PP3PPP/R4RK1 w - -|e5g7 g8g7 f2f4 e4f3 f1f3 c6c5|f3f7 g7f7 h3h7 f7f6 a1f1
Va4fC|2040|Attraction|r4rk1/1p4p1/2p3qp/4R3/p1QP4/P5P1/1B4KP/4R3 b - -|g8h8 c4e6 g6c2 e1e2 c2d1 e2f2|f8f2 g2f2 a8f8 e5f5 d1c2
yCj3q|2047|Hanging piece|2k4r/p1p1q2p/Pp2p3/4N2b/2QP1P2/4P3/1P2KPr1/R1R5 w - -|e2d3 g2f2 e5c6 h5e2 d3e4 f2f4|e3f4 e2c4 c6e7
hPGuP|2049|Pin|4n1k1/4r2p/2p4B/5pPP/p1q5/5P2/1P1R1QK1/8 w - -|d2c2 c4b5 g5g6 f5f4 h6f4 b5h5|c2c5 h5g6 c5g5
8UTZh|2053|Remove the defender|2r2r1k/3p2p1/2b1p2b/p7/1pNPPq2/P2Q1N1P/1P4P1/R3R1K1 b - -|f4g3 c4e5 c6b7 e5d7 c8c2 e1e2|f8f3 d3f3 g3f3 g2f3 c2e2
UxEj9|2054|Hanging piece|3b4/pp4R1/8/1Pp1p3/2P1P2p/5P2/r3BK2/7k w - -|g7b7 h4h3 b7h7 h3h2 h7d7 a2e2|f2e2 h1g2 d7d8 h2h1q d8g8 g2h3 g8h8
KJ53P|2057|Kingside attack|1nbq1rk1/3pbppp/p2P1n2/1p6/2r5/P1NQ2N1/1PP2PPP/R1B2RK1 b - -|f8e8 d6e7 d8e7 c1g5 c8b7 f1e1|e7e1 a1e1 e8e1 g3f1 c4g4
SqZRK|2064|Remove the defender|6Q1/2kq1p2/p3pP1p/PppbP3/1P1b1P2/6Pp/7P/3R1K2 w - -|g8f8 d5c4 f1e1 c7b7 f8e7 b7c6|e7d7 c6d7 b4c5 d7c6 d1d4
nQOZV|2068|Attraction|1r1q1rk1/5pbp/4p1p1/1pRbN3/3P4/4QB2/1P3PPP/4R1K1 b - -|d5f3 e3f3 g7e5 e1e5 d8d4 c5b5|b8b5 e5b5 d4c4 f3c3 c4b5
Nlio3|2070|Fork|rn1qk2r/pp3p2/2p1p2p/3p2p1/2PPn3/P2QPNB1/5PPP/R3K2R w KQkq -|g3e5 f7f6 e5g3 d8a5 f3d2 e4d2|d3g6 e8d7 g6g7 d7c8 g7h8
2vOzk|2077|X-ray|r2qk1nr/p2b1ppp/1p6/4p3/1bP5/4PQ2/P2PB1PP/RNB1K2R w KQkq -|f3g3 d8f6 c1b2 b4d6 h1f1 e5e4|g3g7 f6g7 b2g7
9iuhV|2077|Hanging piece|5r2/3qNpkp/3Pp1p1/p3P3/1p3PQ1/7P/r5PK/3R4 w - -|g4g5 h7h6 g5f6 g7h7 e7g6 f7g6|f6f8 a2g2 h2g2 d7c6 g2g3
MSeWn|2079|Skewer|8/4b3/6k1/1p1p1p2/p2P1B2/2P2P2/P3K3/8 b - -|e7f6 f4e3 g6h5 e2f2 f6d8 f2g3|d8h4 g3f4 h4g5 f4e5 g5e3
jnbRm|2088|X-ray|1k1rr3/pp3ppp/8/3n4/8/5PB1/PP2R1PP/2R3K1 b - -|b8a8 e2d2 d8d7 c1d1 e8d8 g1f2|d5c3 d2d7 c3d1 d7d1 d8d1
XEGiV|2089|Sacrifice|2q1n1k1/p2r2pp/1pn1bp2/2pNp3/Q1P1PP2/4B1P1/PP4BP/5RK1 w - -|a2a3 c6d4 f4e5 f6e5 e3g5 c8b7|a4d7 b7d7 d5e7 d7e7 g5e7
W4lEb|2092|Back-rank mate|2r1b1k1/1pq2pbQ/p3p3/4r3/3n2R1/P2B4/1P3PPP/R5K1 b - -|g8f8 h7g7 f8e7 g4d4 c7c1 a1c1|c8c1 d3f1 c1f1 g1f1 e8b5 d4d3 b5d3 f1g1 e5e1|Back-rank mate
IQfqS|2101|Deflection|2kQ1r2/ppp3p1/8/3pQ2p/3Pn3/4B2P/PPqbK1P1/3R1B1R b - -|c8d8 e5d5 d8c8 d5e6 c8b8 d1d2|f8f2 e3f2 c2d2 e2f3 e4g5
JrPjp|2111|Deflection|2krr3/2p3pp/1p1b1p2/1Q1p4/PP3P2/2P5/3q2PP/R4R1K w - -|a4a5 d2c3 a5b6 c7b6 a1a8 c8b7|b5d5 c3c6 a8a7 b7a7 d5c6
8yXlx|2125|Trapped piece|2r2rk1/N4pp1/p3b2p/2Pp1n2/5B2/2P5/PP3PPP/3RR1K1 b - -|c8a8 a7c6 a8c8 c6a7 c8c5 b2b4|c5c4 f4e5 f8a8 b4b5 a8a7
2jYX5|2130|Double check|r1b5/pppp1kpp/2n5/8/1P6/2P1q3/P2N2PP/R2Q3K w - -|d1f1 f7g8 d2f3 d7d5 a1e1 e3c3|e1e8 g8f7 f3e5 f7e8 f1f7 e8d8 f7f8|Back-rank mate
L26fw|2133|Discovered attack|1r3rk1/3q1p1p/3p2pb/1pn1P3/2p5/2P1NNPb/RP3P1P/2Q1R1KB w - -|e1d1 c5d3 c1d2 d6e5 h1g2 h3g4|e3g4 d7g4 d2h6
tH0Q6|2139|Discovered attack|r1b1r1k1/2p2pp1/6np/p2P4/1pPQNP1q/1P1P3P/1P1B2P1/R4RK1 b - -|a8a6 d4c5 g6e7 a1a5 a6g6 g1h2|g6g2 h2g2 c8h3 g2h1 h3f1
H9rFt|2141|Discovered attack|r3kb1r/pp1n1pp1/2p1pn1p/4N3/3P1B2/2P5/Pq2NPPP/1R1QK2R b Kkq -|b2a2 b1b7 d7e5 d4e5 a2d5 e5f6|d5d1 e1d1 e8c8 d1c2 c8b7 f6g7 f8g7
87Cuo|2143|Sacrifice|3r1n2/6k1/p1QP1pp1/8/1P1q1pN1/7P/6P1/4R1K1 w - -|g1h2 d8d6 e1e7 g7g8 c6b7 d6d7|e7d7 f8d7 b7d7 d4d7 g4f6 g8f7 f6d7
cCNjc|2148|Fork|8/8/p1p1k3/1pP1pb1p/1P2N1p1/P3KP1P/6P1/8 w - -|h3g4 h5g4 f3g4 f5g4 g2g3 e6f5|e4f2 g4h5 g3g4 h5g4 f2g4 f5g4 e3e4
3A4UP|2151|In-between move|2k1rr2/2p5/p3p2p/Pp1p2p1/3P2Q1/2q5/4RPPP/R5K1 w - -|a1e1 f8f4 g4h5 e8f8 h5h6 f4f2|h6e6 c8b7 e2f2
mJc7s|2155|Attraction|5rk1/2q2p1p/4b1p1/2p5/Q1P1B3/P7/1r3PPP/3RR1K1 b - -|c7f4 f2f3 f8b8 a4c6 b2a2 c6c5|a2g2 g1g2 b8b2 e1e2 b2e2
SRlT8|2157|Double check|r6r/1p3p2/1b2qNk1/3pPnp1/3P4/pP1Q1NP1/P3R3/4R1K1 b - -|h8h3 g3g4 h3f3 d3f3 f5d4 f3h3|d4e2 g1f1 e6e5 h3h7 g6f6 h7h6 f6e7 e1e2 b6e3
RJ7Tj|2158|Mate in 1|rqb2k1r/1p1p2pp/p1nNpn2/8/2B5/4PN2/PP4PP/R2Q1RK1 w - -|f3g5 b7b5 d1h5 c6e5 g5h7 h8h7|h5e8|Back-rank mate
kRhIT|2159|Mate in 2|rn1qr1k1/pp3ppp/5n2/8/1bB1p1b1/1PN4P/PBPP1QP1/R3K1NR b KQ -|e4e3 d2e3 f6e4 f2f7 g8h8 h3g4|d8d2 e1f1 e4g3
2hzNO|2160|Mate in 1|1k5R/8/2r3p1/3pP3/pp1n2P1/3B2K1/P1p5/2R5 b - -|b8b7 h8h7 b7b6 d3c2 c6c3 g3f4|d4e6
4KiYz|2162|Smothered mate|Q4b1r/3bkppp/8/1p2P3/3Bn2q/8/PPP2PPP/RN2K2R b KQ -|g7g6 e5e6 d7e6 d4h8 h4f2 e1d1|e6g4 d1c1 f8h6 b1d2 f2d2 c1b1 d2c1 h1c1 e4d2|Smothered mate
AQOhN|2163|Deflection|8/6p1/p1p1kp1p/1p6/3PK3/1P2P2P/1P4P1/8 w - -|b3b4 f6f5 e4f4 g7g6 h3h4 e6d5|h4h5 g6h5 f4f5
gZuuj|2171|Skewer|8/p7/6k1/2pp4/6PP/2r5/P1P2RK1/8 b - -|d5d4 g2f1 c5c4 h4h5 g6g5 f2h2|d4d3 c2d3 c3c1 f1e2 c1c2 e2e3 c2h2
BKUeO|2187|Kingside attack|r4rk1/ppp1qp2/1b1p1n1p/n2Pp3/2B5/3P3P/PPPQ1PPN/R4RK1 w - -|d2h6 a5c4 h6g5 g8h8 h2g4 f8g8|g5h4 f6h7 h4e7
SqJqy|2187|Trapped piece|rnbq1rk1/pp2ppbp/2p3p1/6B1/2pPN3/5N2/PPP1QPPP/2KR3R w - -|h2h4 c8g4 h4h5 d8d5 h1h4 g4h5|g2g4 h5g4 h4g4
tMA2Y|2188|Back-rank mate|r5k1/p3R1pp/1pp2p2/3p2r1/3B2q1/P1P5/2P3PP/R4QK1 w - -|f1f2 c6c5 h2h4 g5f5 f2e3 c5d4|e3e6 g8h8 e7e8 a8e8 e6e8|Back-rank mate
uslBD|2193|Skewer|r4k1r/pp2pBb1/2p1Pp1B/3p4/2nP3P/5q2/P1P2P2/R1Q2KR1 b - -|h8h6 c1h6 f3h3 f1e1 h3c3 e1f1|c3a1 f1e2 a1g1 h6h7 g1g4
WIFAn|2200|Remove the defender|2q2rk1/5pp1/R3pB1p/3pQb2/3P4/2r2P1P/4B1P1/4R1K1 b - -|g7f6 e5f6 f5g6 h3h4 c3e3 h4h5|e3e2 e1e2 c8a6
ZGOvU|2202|Double check|r3k1nr/1p4pp/p1p2q2/2b1p1Bb/2P1P3/2N2NR1/PPP1QP1P/3RK3 b kq -|f6f7 e2d3 g8f6 f3e5 c5f2 e1f2|f6g4 f2g2 f7f2 g2h3 f2h2
fbVjR|2207|Discovered attack|2Rq1rk1/p4ppp/1p1bp3/8/Q2P4/4PB2/PP4PP/4R1K1 b - -|d6h2 g1h1 d8h4 c8f8 g8f8 e1c1|h2f4 h1g1 f4e3 g1f1 h4f2
aZmhW|2210|Pin|5rk1/p1Q2pp1/2p3q1/6r1/1P6/P1P3PP/5P2/3R1R1K b - -|g6h6 h1h2 g5h5 c7d7 f7f5 d1d6|h5h3 h2g2 h3h2 g2f3 h6h5 f3e3 f8e8 d6e6 h5h6
7h4yc|2212|In-between move|r3r2k/p4Qpp/2q1Pp2/3p1PP1/3PnN1P/2p2R2/P1R5/6K1 w - -|g5f6 e4f6 c2g2 e8g8 f3g3 a8f8|g3g7 f8f7 g7g8 f6g8 e6f7
BcCvM|2214|Remove the defender|3q1r1k/pbr2pp1/1p5p/3p4/3b4/P1NB4/2QN1PPP/1R1R2K1 w - -|b1b3 d8f6 d2b1 f8c8 d3f5 d4c3|f5c8 c3e5 c2c7 e5c7 c8b7
vYRLm|2214|In-between move|2b2r1k/rpp3p1/p2p4/3Pp2p/1P4Pn/2P2P1q/P1B1Q2N/R3R2K w - -|e1f1 f8f4 c2e4 h5g4 f3g4 c8g4|f1f4 e5f4 e2g4 h3g4 h2g4
iD3ym|2215|Hanging piece|r2q1r2/6k1/p4n2/1p4Np/3P1npP/1P4Q1/1P3PP1/3RR1K1 b - -|d8d5 g3f4 d5b3 e1e7 g7g6 g5e6|b3d1 g1h2 g4g3 h2g3 d1g4
n7bUQ|2218|Kingside attack|3rrbk1/pbp1q2p/np2p1p1/4n1NP/2PP2R1/P2Q4/1P3PP1/RBB3K1 w - -|d3g3 e5g4 g3g4 c7c5 h5g6 d8d4|g6h7 g8h8 g4h5 f8g7 g5f7 e7f7 h5f7
bsC9Q|2220|Kingside attack|r1bq2k1/pp1n1pp1/2pb1p2/7p/3P1B2/2PB4/PPQ1rPPP/R4RK1 w - -|c2e2 d6f4 e2h5 d7f8 a1e1 d8c7|e1e8 g7g6 e8f8 g8f8 h5h8 f8e7 f1e1 c8e6 h8a8
2Q0iF|2221|Mate in 1|8/3p4/2p1kP2/2P1P1pb/3K2Np/4P3/8/8 w - -|g4f2 g5g4 d4e4 g4g3 f2h3 g3g2|h3g5
mJfY0|2229|Back-rank mate|6k1/5ppp/4r3/4n3/2p1N3/4RP1P/4QP2/q5K1 w - -|g1h2 e6g6 e2e1 a1a7 f3f4 e5d3|e4g5 a7e3 e1e3
c1cqs|2247|Sacrifice|3r4/q5kp/p4b2/4Npp1/1PQP1P2/P5PP/2P5/3R2K1 b - -|h7h5 e5c6 f6d4 g1h2 d4g1 h2h1|a7f2 c4c3 g7h7 d1g1 d8d2 c3d2 f2d2
YDGMV|2247|Skewer|8/8/R7/7P/1r6/1k4P1/p4PK1/8 w - -|h5h6 b4a4 a6b6 b3a3 h6h7 a2a1q|b6b8 a4h4 b8a8 a3b4 a8a1
x80Jx|2250|Double check|5rk1/pp5p/3p2p1/2pN4/3QP1bq/2Kn4/PPP5/R7 w - -|d4c4 f8f3 c2d3 a7a6 a1g1 b7b5|d5f6 g8g7 c4g8 g7f6 g8d8 f6g7 d8h4
TaJ7D|2255|Deflection|4r3/1pp1Pk2/p1p2P1p/3b2K1/P7/2NP4/8/8 w - -|g5f5 d5e6 f5e5 h6h5 c3e4 h5h4|e4g5 f7g6 e5e6 g6g5 f6f7
WjgvE|2256|Discovered attack|5r2/pp3pkn/1qp1pn2/8/7R/8/PPPB2B1/2KR4 w - -|d2h6 g7g8 g2e4 f8d8 d1g1 g8h8|h6g7 h8g8 e4h7 f6h7 g7d4 g8f8 d4b6
sYsBO|2270|Fork|1r3N2/pb3Qpk/4p2p/2p5/6P1/4N2q/PP5P/3R2K1 b - -|b8f8 f7f8 h3e3 f8f2 e3e4 g1f1|b7a6 f1g1 e4g4 f2g2 g4d1
Iv75Z|2274|Skewer|2r2r2/1p1b1q2/p3p1kp/3pBpp1/P2P1P2/4P2P/1PB1Q1P1/5RK1 w - -|c2d3 f8g8 f4g5 h6g5 g2g4 f7h7|g4f5 e6f5 f1f5 d7f5 d3f5 g6f5 e2d3 f5e6 d3h7
6jEMl|2280|X-ray|r1b2rk1/1p2b1pp/p3p3/5p2/Q2N4/3BPn1q/PP1B1P1P/R3K1R1 w Q -|d4f3 h3f3 d3e2 f3d5 e1c1 c8d7|d2c3 e7f6 a4d7 d5d7 d1d7
vS5nu|2288|Attraction|r4k1r/3qpp2/p4b2/2pP3p/1p2QB2/3B4/PPP3P1/1K1R4 w - -|d5d6 a8e8 d3c4 e7d6 e4f3 f6e5|f4e5 e8e5 f3f6 h8g8 f6e5 d6e5 d1d7
NpzId|2303|Sacrifice|4r1rk/2RN2b1/7p/1p1Np1qb/3nQp1n/1P1P1P2/PB4B1/5R1K w - -|f1f2 h4g2 d5f6 g5h4 h1g1 g7f6|e4h7 h8h7 d7f8 h7h8 c7h7
vPICw|2306|Mate in 1|r2r1k2/q2bnpp1/p3pN1B/1p1pP2Q/8/2PB4/PP3bPP/3RR1K1 w - -|g1h1 f2e1 h6g7 f8g7 h5h7 g7f8|h7h6
rrTEc|2307|X-ray|1rbqk2r/p3ppbp/3p2p1/3QP1B1/8/8/PPP2PPP/2KR1B1R b k -|d8b6 b2b3 e8g8 e5d6 e7d6 d5d6|b6a5 g5f6 b8b6 d6e5 a5e5 f6e5 g7e5
o3oeF|2307|Fork|3r2k1/2pr2pp/R7/3Pp3/2Q1P2q/PP6/6PP/2R3K1 b - -|d8f8 c4e2 d7f7 d5d6 h4f4 e2c4|f4e3 g1h1 e3c1 c4c1 f7f1 c1f1 f8f1|Back-rank mate
TQzYF|2310|Fork|r4rk1/1b3pp1/ppq4p/8/2n5/2Q4N/PP3PPP/3RR1K1 w - -|h3f4 g7g5 f4d5 a8d8 d5f6 g8g7|f6e8 g7g6 c3g7 g6f5 g7h7
wMvVo|2318|Pin|8/3k4/8/pKPN2b1/1p2P3/8/8/8 b - -|b4b3 c5c6 d7d6 c6c7 d6d7 b5a5|b3b2 c7c8q d7c8 d5c3 g5d2 a5a4 d2c3
hfeVB|2318|Mate in 2|2B1k2r/3b1p1p/4p1p1/2p1P3/3P4/Q1P5/P3KP1P/q7 w k -|c8d7 e8d7 a3a7 d7c6 a7a6 c6d5|a6b7 d5c4 b7b3
RpM7r|2319|Mate in 2|r2q3r/pk1p3p/3Rp3/2Q5/2P5/8/PP3P2/1K6 w - -|c5b5 b7c8 c4c5 d8c7 c5c6 a8b8|c6d7 c7d7 b5d7
kcowF|2323|X-ray|2kr3r/ppp1q2p/3b2p1/2nPpp2/1PB5/P3Q3/2PB2PP/R4RK1 w - -|g1h1 f5f4 e3f2 c5e4 f2a7 e4d2|a7a8 c8d7 c4b5 c7c6 b5c6 b7c6 a8c6
sWhNP|2325|Double check|6k1/ppp4p/4p1p1/1Bq2n2/8/N1P5/PP1r2PP/4RRK1 w - -|g1h1 d2b2 e1e6 c5a3 b5c4 f5e3|e6g6 g8h8 g6g8|Back-rank mate
ZuKr2|2326|Fork|5r1k/1R4p1/7p/p1p5/8/2Q4P/P4qP1/6K1 w - -|g1h2 f2f6 c3c5 f8d8 c5c7 d8d1|b7b8 h8h7 c7c2 g7g6 b8b7 h7h8 c2d1
gJ1Of|2328|Hanging piece|r2qk2r/4bpp1/pn2pnp1/2Np2B1/1p1P1PP1/7P/PPP1Q1B1/2KR3R b kq -|b6c4 f4f5 g6f5 g4f5 f6d7 f5e6|e7g5 c1b1 d7c5 e6f7 e8f8
U5oK5|2329|Trapped piece|2r2rk1/pp3pbp/2b1p1pB/2p5/3q4/P1NP4/1PP2PPP/R2QR1K1 w - -|d1d2 c5c4 c3e2 d4b2 d3d4 f8d8|h6g7 g8g7 e1b1 b2a1 b1a1
skG3D|2330|Skewer|rn4nr/p5pp/b1PPkp2/2R1p3/4N3/4P3/P1P3PP/3K1B1R w - -|d6d7 b8d7 c6d7 a6f1 c5c8 e6d7|c8a8 f1g2 h1g1 g2e4 g1g7
LdTBO|2337|Attraction|r4rk1/5ppp/4p3/p2p2Q1/2pP1PP1/PqP5/5P1P/3RR1K1 w - -|f4f5 e6f5 g4f5 f7f6 g5g2 b3c3|e1e7 f8f7 e7f7 g8f7 g2d5
dFwXk|2349|Double check|5rk1/1p2bppp/q3pn2/r7/b2N4/1Q3NR1/1P3PPP/3R2K1 w - -|b3c3 a4d1 h2h4 f6e4 g3g7 g8g7|d4e6 g7g6 c3g7 g6f5 f3d4
FD3qE|2354|Mate in 2|1k6/1p5R/p2p4/2bN4/8/P7/r4r1P/2R4K w - -|c1b1 b8a8 d5c7 a8b8 c7e6 c5a3|h7b7 b8c8 b7c7
8uc3B|2355|Remove the defender|2kr3r/1b3pQp/p2qp3/8/5P2/P3pN2/1Pn1B1PP/5R1K w - -|f1c1 b7e4 f3g5 h8g8 g7c3 c8b8|g5e4 d6d5 c3c2 d8c8 e2c4
hBDpq|2358|Trapped piece|r3k2r/pppb2pp/4p3/Q2pPp2/3P4/2P3P1/Pq2PK1P/RN3B1R w kq -|a5a3 b2a1 f1g2 b7b5 e2e3 b5b4|c3b4 c7c5 b1c3 a1c3 a3c3
uTbfL|2363|Back-rank mate|r4rk1/1p1b1ppp/p3p1n1/4q3/2BN4/5RP1/P2Q3P/2R4K w - -|c1f1 a8d8 d2f2 d7a4 f3f7 e5d4|f7f8 g6f8 f2f7 g8h8 f7f8 d8f8 f1f8|Back-rank mate
QH4L1|2366|Discovered attack|r3kb1r/pp3ppp/2n1pn2/3p1q2/3P1P2/2P2N2/PP4PP/RNBQ1RK1 w kq -|f3e5 a8c8 b1d2 f8d6 d2f3 e8g8|g2g4 f6g4 f3h4 f5h5 d1g4 h5g4 e5g4
d2LcF|2368|Deflection|7R/8/5rk1/6r1/2p5/3n1Pq1/3Q2P1/5RK1 w - -|f1b1 f6f3 b1b6 f3f6 h8g8 g6f5|g8g5 g3g5 b6b5 d3e5 b5e5 f5e5 d2g5
I9nnX|2368|In-between move|5rk1/pp2pq1p/2p5/4Q1Pp/1n1P1r2/1P6/P1P5/1K4RR w - -|g5g6 h7g6 h1h5 f4f1 b1b2 f7f6|g1f1 f6e5 f1f8 g8f8 h5e5
nPk43|2371|Hanging piece|3r1rk1/pp2bp1p/4b1pP/q1pp4/2P1n3/3QB3/PPP2PP1/1KNR1B1R w - -|g2g4 e7f6 f1g2 e6g4 f2f3 d5d4|f3g4 d4e3 d3e4 d8d1 h1d1
QBeGs|2393|Attraction|2r4k/6pp/1pPq1p2/p2Pb3/4p3/P1n3P1/5P1P/2RQ1RK1 w - -|d1g4 c8c7 c1c3 e5c3 g4e4 c7e7|c6c7 d6c7 d5d6 e7e4 d6c7 e4c4 f1d1
RZ6Sn|2396|Attraction|1rq2r1k/p2n1ppp/3b4/2p1p1B1/2Bpn3/6QP/PPP2PP1/R3R1K1 w - -|e1e4 c8b7 e4h4 b7b2 a1e1 b2c2|c4d3 e5e4 h4h7 h8h7 g3h4
0jbFz|2397|Mate in 1|8/pB4q1/1pPkb3/3N1p2/3P2p1/P3P1P1/3K1Pr1/2R5 w - -|c6c7 g2f2 d2d3 f2a2 c1c6 d6d5|c6b6
Oa5GX|2459|Sacrifice|3r3k/ppq4p/4np2/2pp4/5r2/1P1B2Q1/P1P5/1K4RR w - -|d3h7 f4f1 g1f1 c7g3 h7f5 h8g8|h1g1 g3g1 f5e6 g8h7 f1g1
zMNiw|2608|Discovered attack|r3r1k1/3n1ppp/2p3b1/1p1q2P1/3PnP2/1P1BBN1P/2Q2PK1/R4R2 b - -|a8c8 a1a7 c6c5 d4c5 d7c5 e3c5|e4g5 f4g5 g6d3 f1d1 d5f3 g2f3 d3c2
gEaSL|2705|Double check|6r1/1b2k1r1/4p2p/p6P/Np1PNP2/P3R1PK/1PP5/4R3 b - -|b7c8 a4c5 b4a3 c5e6 c8e6 h3h4|g7g4 h4h3 g4g3 h3h2 g3e3 e1e3 a3b2
9t6la|2740|Fork|r6r/ppQ1nkp1/3pb3/4P3/4P3/6Pp/Pq6/RN4RK w - -|b1c3 a8c8 a1f1 f7g8 c7d6 b2c3|d6e6 g8h7 f1f4 e7g6 f4f5 c3e5 f5e5
VOfly|2779|Fork|r1b2rk1/1p6/p3p3/3nb1q1/2p2p2/2P2Q1B/PP3PPP/3RR1K1 w - -|d1d5 e6d5 f3d5 g8g7 e1e5 g5f6|h3c8 a8c8 d5d7 f8f7 d7g4 f6g6 e5g5`,
`OhMlr|789|Back-rank mate|3r1rk1/5pp1/pp2B2q/8/1PP5/P1Q3R1/5PPP/2R3K1 b - -|f7e6 g3h3 h6f4 c3e1 f8f7 c1d1 d8d1 e1d1|f4f2 g1h1 f2f1 d1f1 f7f1|Back-rank mate
X7dcF|805|Deflection|8/6p1/4kb1p/1p3p2/8/1P3KPP/P3r1N1/8 w - -|f3e2 g7g5 e2f3 e6e5 g2e3 f5f4 g3f4 g5f4|e3g4 e5d4 g4f6
fITKt|816|Trapped piece|8/8/2p1kb2/p2p3N/p4K2/1P4P1/2P5/8 w - -|b3a4 c6c5 g3g4 c5c4 g4g5 f6c3 g5g6 c3h8|g6g7 h8g7 h5g7
kasMT|820|Smothered mate|3r2k1/pp3p2/2rp3p/2P1n3/4P2p/4qP2/PQ4PP/2RR3K b - -|e5d3 b2b7 d3f2 h1g1 f2h3 g1h1 e3g1 d1g1|h3f2|Smothered mate
JNPDj|831|Pin|4rrk1/pppq4/3p3p/3P4/1P1N3p/P2Q1Pp1/6P1/R5K1 w - -|d4e6 f8f6 d3e4 h4h3 e4g4 g8h7 g4h3 d7f7|e6g5 h7g8 g5f7
OnHo5|832|Double check|r1b2rk1/pppnNpbp/n5p1/4P3/2P2B2/8/PP3PPP/3RKBNR b K -|g8h8 e7c8 d7e5 f4e5 g7e5 c8e7 f8e8 e7d5|e5c3
gkoc5|838|X-ray|3rk2r/Q2n1ppp/3pp3/8/3B1q2/8/PP3PPP/R2R2K1 b k -|e8g8 d4e3 f4f6 d1d6 f6b2 a1d1 b2c2 d6d7|c2d1 d7d1 d8d1|Back-rank mate
3kyAf|840|Discovered attack|5rk1/p2r1pb1/bp1Np2p/4P1pP/8/1B2Q3/Pq3PP1/3RR1K1 w - -|d6c4 a6c4 b3c4 f8d8 d1d7 d8d7 c4d3 b2c3|d3h7 g8h7 e3c3
tek2Y|844|Discovered attack|8/7p/p1kbbpp1/1p2p3/3pP1PP/1P1B1NK1/P2B4/8 b - -|c6b6 h4h5 a6a5 f3h4 g6g5 h4f5 e6f5 e4f5|e5e4 g3f2 e4d3
D89Q4|847|Skewer|r7/2pk2p1/4pp1p/P2p4/3P2P1/3bPP1P/8/R5K1 w - -|g1f2 d7c6 f2e1 c6b5 e1d2 d3c4 a1b1 b5a5|b1a1 a5b5 a1a8
m1mnS|855|Pin|r1b2rk1/pp1n1ppp/8/4p3/2N1n3/5N2/PPP3PP/2KR1B1R w - -|f3e5 d7e5 c4e5 e4f2 f1c4 f2h1 e5f7 f8f7|d1d8|Back-rank mate
h9t3O|859|Mate in 1|r3k3/4b3/p2pNp2/3Pn3/8/5P1B/Pr3Q2/3RR2K b - -|b2f2 e6c7 e8f7 h3e6 f7g6 c7a8 e5f3 e1e3|f2h2
F21yF|860|Fork|6k1/1pn3p1/pBn3p1/3p1p2/8/1NP1KP1P/PP4P1/8 b - -|c7e6 b3d4 g8f7 d4e6 f7e6 e3f4 c6e5 f4e3|e5c4 e3f4 c4b6
5V3cJ|865|Pin|3rr1k1/p4ppp/2q1b3/8/8/1P2B3/P1R2RPP/4Q2K b - -|c6e4 c2e2 e6g4 f2f4 e4e3 e2e3 e8e3 e1g1|d8d1 g1d1 g4d1
5lOpx|868|Mate in 2|r3brk1/pp2b1p1/2p1p2p/2PpP3/3P3q/3B4/PPQB2PP/R4RK1 w - -|f1f8 g8f8 a1f1 f8g8 d2e3 e7g5 e3g5 h4g5|d3h7 g8h8 f1f8|Back-rank mate
apEpy|872|Mate in 1|r2qk1nr/1pp2pQp/p7/4P3/1n3P2/8/PP2K1PP/RN3BNR b kq -|d8d3 e2f2 d3d4 f2e1 d4e3 f1e2 b4d3 e1d1|e3c1|Back-rank mate
M5bjf|875|Kingside attack|r1b2rk1/1pp2ppp/2p2q2/5n2/p7/1B1P4/PPPB1PPP/R2QR1K1 w - -|b3c4 b7b5 d2c3 f6g6 d1f3 f5h4 c4f7 f8f7|e1e8 f7f8 f3f8|Back-rank mate
upuxl|875|Hanging piece|r1b2rk1/ppqnbppp/4p3/3pP3/1P1B1P1P/2P5/PN4P1/R2QKB1R b KQ -|d7b6 f1d3 g7g6 h4h5 c8d7 e1f2 b6c4 g2g3|c4b2 d1b1 b2d3
IYz8z|877|Mate in 2|8/2R5/4ppkp/5p2/n2N1P2/2p1P2P/r5P1/5K2 w - -|g2g4 f5g4 h3g4 e6e5 d4e6 h6h5 c7g7 g6h6|g4g5 f6g5 f4g5
8KoUz|881|Attraction|3rr1k1/p5p1/1p1pR2p/3P1p1B/7P/1Q4PK/1P3q2/1R3b2 w - -|b1f1 f2f1 h3h2 f1f2 h2h3 e8e6 d5e6 g8f8|e6e7 f8e7 b3f7
l1kS4|882|Discovered attack|r2qk2r/ppp1n3/3bp2p/5bp1/1PB1N3/P3PN1P/5PP1/R1BQ1RK1 b kq -|f5e4 c4e6 e4f5 e6f5 e7f5 c1b2 h8g8 d1d5|d6h2 f3h2 d8d5
f2uGr|887|Back-rank mate|r7/1p5p/1kbRppn1/4p3/pBB5/P7/1PP3PP/2K5 b - -|a8e8 c4e6 b6c7 e6f7 e8d8 d6f6 g6f4 f7a2|f4e2 c1b1 d8d1|Back-rank mate
Eg7ty|889|Pin|2r2rk1/ppp2p1p/3q1pn1/3P4/2Q3B1/8/PP3PPP/2R2RK1 b - -|g6e5 c4e2 c8d8 g4h3 g8h8 f1d1 f8g8 e2f1|e5f3 g1h1 d6h2
8IK3F|890|In-between move|r1bqkb1r/pp3ppp/2np1n2/8/3p4/1P2PB2/PBP2PPP/RN1Q1RK1 w kq -|e3d4 d6d5 c2c4 f8e7 b1c3 d5c4 b3c4 d8d4|f3c6 b7c6 d1d4
ssMdc|891|Fork|Nn1q1k1r/p2bbppp/4pn2/8/3PPB2/1Q6/5PPP/R3KBNR b KQ -|b8c6 a8c7 e7b4 e1d1 f6e4 g1h3 e4c3 d1c2|c6d4 c2b2 d4b3
UsKaN|894|Remove the defender|3r4/1n2kp2/p1b1pp1p/1p3q2/8/8/PPB2PPP/R4RK1 w - -|c2f5 e6f5 f1e1 e7f8 a1c1 d8d6 b2b4 d6e6|e1e6 f7e6 c1c6
XTHzE|897|Hanging piece|3rr1k1/2q2p2/3p2p1/2p3P1/P3PP2/2QR2K1/P7/7R b - -|g8f8 h1h8 f8e7 c3f6 e7d7 f6f7 d7c8 h8e8|c7f7 e8d8 c8d8
RWaOi|897|Kingside attack|r2q1rk1/1p1bppb1/p1np2p1/3N3n/4P2P/1P3P2/PBPQ4/1K1R1BNR w - -|b2g7 h5g7 h4h5 e7e6 h5g6 e6d5 h1h8 g8h8|d2h6 h8g8 h6h7
xZVoO|898|Sacrifice|r1bq1r1k/ppp1b1pn/3p2Bp/4P2Q/4NP2/3n3P/PP4P1/R1B3K1 w - -|c1e3 d6e5 f4e5 h7g5 h3h4 g5e4 e3h6 e4g3|h6g7 h8g7 h5h7
0jY9H|906|Sacrifice|r1bq1rk1/1p1p1ppp/p1n5/3Q2b1/8/2N2N2/PP3PPP/R3R1K1 w - -|f3g5 h7h5 c3e4 c6e7 d5d3 e7g6 f2f4 g6f4|e4f6 d8f6 d3h7
JQkWN|966|Fork|r2q1r1k/p5pp/1pn2b2/2p1p3/4PpN1/2P5/PP1BQP2/2K3RR w - -|g4f6 d8f6 e2h5 h7h6 g1g6 f6f7 g6h6 g7h6|h5h6 f7h7 h6h7
YR212|971|Sacrifice|3r1rk1/2qp1ppp/p1b5/1p3P2/8/1PP5/P1B1Q1PP/3R1RK1 b - -|c7b6 g1h1 f8e8 e2h5 e8e5 f1f4 b6b7 d1g1|c6g2 g1g2 e5e1 f4f1 e1f1|Back-rank mate
RjL5p|974|Trapped piece|8/7p/p7/P4k2/3p4/5PKP/1n1B4/8 b - -|b2c4 d2b4 d4d3 g3f2 f5f4 h3h4 h7h5 b4e1|d3d2 e1d2 c4d2
RTbln|987|Mate in 2|1rbq2k1/7p/2p1p1B1/p2pP3/6Q1/2b4P/P1P3P1/R4r1K w - -|a1f1 g8h8 g4h5 b8b7 h5h6 b7g7 g6h7 g7h7|f1f8 d8f8 h6f8|Back-rank mate
2HNpw|1069|Sacrifice|6k1/4rppp/p7/8/q1r1P3/5P2/P1N2Q1P/4R1K1 w - -|c2e3 c4c6 e3d5 e7b7 f2d2 c6c2 d2d4 a4a2|d5e7 b7e7 d4d8 e7e8 d8e8|Back-rank mate
zxzUu|1077|Mate in 2|5r1k/2p1q1pp/1pBp3n/5p2/1PPP4/6PP/2Qn1P2/R2N2K1 b - -|e7e1 g1g2 f5f4 a1a8 f8a8 c6a8 f4f3 a8f3|e1f1 g2h2 d2f3
Q3NAy|1096|Back-rank mate|2r3k1/p4ppp/1q2p3/3p1P2/P1b3P1/1B3Q2/1PP3KP/1R6 w - -|f5e6 f7e6 b3c4 c8c4 b1f1 c4c2 g2h1 b6b8|f3f7 g8h8 f7f8 b8f8 f1f8|Back-rank mate
meH3v|1101|Trapped piece|r3q1k1/pppb1pbp/3p1np1/3P4/8/1PN2B2/PBP2PPP/R2Q2K1 w - -|d1d2 e8e5 a1e1 e5f5 h2h3 h7h5 c3e4 f6e4|f3e4 g7b2 e4f5
TBM5Z|1103|Mate in 1|rnb1k1nr/ppp2ppp/8/4P3/2P1q3/4PQP1/PP1N3P/R3KBNR b KQkq -|e4e5 f1g2 e5b2 d2b3 g8f6 g1e2 c8g4 f3b7|b2e2
IdGKG|1109|Remove the defender|1r2nrk1/3bqpbp/p1Np1np1/B1pPp3/2P5/1P2P1P1/4NPBP/1R2QRK1 b - -|d7c6 d5c6 e8c7 e2c3 e5e4 e1d2 f6e8 g2e4|g7c3 a5c3 e7e4
0AhkX|1109|Pin|5r2/ppq3pk/2p4p/8/2Q5/6r1/PPP3P1/5R1K w - -|f1f8 c7e5 c4g8 h7g6 g8f7 g6h7 f8e8 e5f6|f7g8 h7g6 e8e6
uUe4u|1113|Smothered mate|r2qkb1r/p2bnppp/2n1p3/3pP3/PppP4/2P2N2/1PB2PPP/RNBQ1RK1 w kq -|b2b3 c4b3 c2b3 b4c3 b1c3 c6a5 c3b5 a5b3|b5d6|Smothered mate
pqBlu|1116|Attraction|r5k1/1pN2ppp/p7/2b5/P4P2/2P2QP1/2q3KP/R7 w - -|g2h3 a8c8 a1e1 c8c7 f3d5 c5f8 e1e8 c2g6|e8f8 g8f8 d5d8|Back-rank mate
1Fw7S|1118|X-ray|3rr1k1/pp3ppp/1q3n2/5bN1/N2P3Q/bP2B3/P4PPP/2R1R1K1 b - -|b6b4 c1d1 b7b6 d1d2 f6e4 d2e2 e4g5 e3g5|b4e1 e2e1 e8e1|Back-rank mate
mntek|1120|Skewer|3r4/pp3kpp/2p5/3n1N2/3R4/1P6/5PPP/7K w - -|h2h3 f7f6 g2g4 d8e8 h1g2 d5e7 f5d6 e8f8|d4f4 f6e5 f4f8
8l0Fr|1123|In-between move|2k5/bpp5/p1n2p1r/4p3/1PN1N3/2PP1P2/P4PKP/3R4 b - -|c6e7 g2g3 f6f5 e4c5 e7g6 h2h4 h6h4 c4e5|f5f4 g3g2 g6e5
xdCao|1125|In-between move|r3kbnr/p1pq1ppp/b1p5/3P4/3N4/2N1B3/PPP2PPP/R2QK2R b KQkq -|c6d5 d4f3 g8f6 e3g5 f8e7 g5f6 e7f6 d1d5|f6c3 b2c3 d7d5
KZO2D|1127|Mate in 1|5r2/3Q4/p5pk/4p2p/1P1p1b2/P4B1P/5q2/3R2RK w - -|g1g6 h6g6 d1g1 f4g3 d7e6 g6g5 e6e5 g5h4|e5h5
791dx|1128|Sacrifice|r2r2k1/pb3ppp/1p6/4p1q1/3P1N2/P3QPP1/1P1R3P/R5K1 w - -|d4e5 d8d2 e3d2 g5e5 a1e1 e5g5 d2c3 a8c8|c3c8 b7c8 e1e8|Back-rank mate
lFcJG|1130|Attraction|3r2k1/2Q2ppp/8/8/8/q4N2/2P2PPP/1K2R3 b - -|d8a8 c7e5 a3b4 e5b2 b4f8 e1e3 f8d6 e3b3|d6d1 b2c1 a8a1 b1a1 d1c1
hcLVC|1132|Hanging piece|r3k2r/4bppp/p1n1p3/1p5n/4p3/1BN5/PP3PPP/R1BR2K1 w kq -|c3e4 e8g8 d1d7 a8d8 d7c7 d8c8 c7b7 c6a5|b7e7 a5b3 a2b3
yQsFv|1132|Kingside attack|r1bqk2r/ppp2pp1/2nb4/7p/2Bp2n1/5N1P/PPP2PP1/RNBQR1K1 b kq -|e8f8 f3d4 c6d4 h3g4 h5g4 c1e3 h8h1 g1h1|d8h4 h1g1 h4h2 g1f1 h2h1|Back-rank mate
Lkbzq|1134|Mate in 2|r1bq4/pp3Bbk/1n2N1p1/5p1p/7P/2P5/PPQ2PP1/2K1R2R b - -|d8f6 e6g5 h7h6 c2d2 b6c4 d2f4 c4b2 c1b2|f6c3 b2b1 c3b2
HAdRL|1137|Back-rank mate|2r3k1/1R3ppp/1Bp1p3/2P1P3/1P3PQ1/2r5/2q3PP/3R3K b - -|c8a8 b7a7 a8a7 b6a7 c3d3 d1d3 c2d3 g4f3|d3b1 f3d1 b1d1|Back-rank mate
KbFz4|1138|Discovered attack|r2qr1k1/ppp2ppp/2n5/8/2P3n1/P1BP1NP1/5Q1P/R4RK1 w - -|f2d4 c6d4 f3d4 g4e5 d4f5 e5d3 a1d1 g7g6|f5h6 g8f8 f1f7
vZTNM|1140|Fork|r7/2pkb3/p1Np4/1p1Pp1p1/4Pp2/PB3P1r/1PP5/R5K1 w - -|g1g2 h3h4 a1g1 a6a5 g2f2 a5a4 b3a2 a8a6|c6b8 d7c8 b8a6 c8b7 a6b4
q9t9N|1142|Skewer|7R/8/1P6/2K5/P5r1/6k1/7p/8 b - -|g4h4 h8h4 g3h4 b6b7 h2h1q b7b8q h1c1 c5d6|c1f4 d6c6 f4b8
JB9nb|1142|Sacrifice|1rr3k1/pq3ppp/1n2b3/4Q3/2PR4/5P2/PP2B1PP/1KB4R b - -|b6a4 d4d2 a4c5 h1d1 g7g6 h2h4 e6f5 b1a1|c5b3 a2b3 b7a6 e5a5 a6a5
nt58C|1147|Hanging piece|r2qk2r/3bbppp/p2ppn2/1P1P4/1Q2P3/R1N2N2/1P3PPP/2B1KB1R b Kkq -|a6a5 b4c4 a8c8 c4b3 e8g8 f1d3 e6d5 c3d5|c8c1 b3d1 c1d1
3aQlO|1148|Attraction|1r1qr3/p5kp/2pp1n2/3Qn3/6P1/P6P/BPP2P2/R3R1K1 w - -|d5g2 b8b2 f2f4 e5d3 g4g5 e8e1 a1e1 d3e1|g5f6 g7f6 g2g5
tWBx6|1149|Trapped piece|1r1q1rk1/pP3ppp/5n2/n1p1p3/Q7/4PB1P/PP3PP1/R1B2RK1 b - -|a5b7 a4a7 e5e4 f3e2 d8d5 f1d1 d5c6 c1d2|b8a8 a7a8 f8a8
KkOVe|1156|Skewer|r1b1qrk1/p1p1b1pp/1pnp4/3Q1p2/2P5/4PNP1/PP3PBP/R1B1R1K1 b - -|g8h8 a2a3 c8d7 f3d4 c6d4 d5d4 a8b8 b2b3|e7f6 d4d3 f6a1
ccmzp|1162|Smothered mate|N1b2b1r/pp1k2pp/2n5/q1ppp3/2P1n3/6B1/PP1NPPPP/R2QKB1R b KQ -|c6b4 g3e5 f8d6 e5g7 h8e8 g2g3 e4c3 g7c3|b4d3|Smothered mate
pgRBd|1166|Skewer|5R2/8/1p6/p3b3/P3k1p1/7p/5P2/5K2 w - -|f8g8 e4f5 f1g1 e5d4 g1f1 h3h2 f1g2 d4f2|g8f8 f5e6 f8f2
ydlyJ|1166|Sacrifice|r1b3k1/3p4/pp2p2p/1PP3p1/2P5/3K1QP1/1q3R1P/R7 b - -|b2b3 d3d4 b6c5 d4c5 d7d6 c5b6 a8b8 b6a5|b8b5 c4b5 b3b5
fFPo0|1172|Back-rank mate|r1bqr1k1/pp3ppp/5b2/3B4/3p4/1P1P1Q2/P1P2PPP/R1B2K1R b - -|d8a5 c1b2 a5d2 b2d4 c8e6 d4f6 e6d5 f3d5|d2e2 f1g1 e2e1 a1e1 e8e1|Back-rank mate
Cdt11|1175|Pin|r2nrn1k/p1Q3b1/1p2p3/5P1q/3P4/2PB1N2/PP3P1P/R3R1K1 w - -|f3e5 e6f5 e1e3 d8e6 c7c6 g7e5 c6g2 e5f4|e3h3 h5h3 g2h3
kdlrh|1179|Pin|2r1k2r/5pp1/pqn2n1p/2RN4/Pp1Pp3/1Q2P1PP/1P3P2/4KB1R b Kk -|f6d5 b3d5 e8g8 b2b3 f8d8 d5e4 d8e8 e4c2|c6d4 c5c8 d4c2
usAHs|1186|Mate in 2|2Rq3k/4p2p/5bp1/8/p2Pb3/4B2P/5QP1/3R3K b - -|d8c8 d4d5 h8g7 e3d4 c8d7 d4f6 e7f6 f2d4|d7h3 h1g1 h3g2
Ixmi6|1187|Remove the defender|r1r2bk1/p3npp1/1q2p2p/4P3/3P1P2/1p1Q1N1P/1P4PB/R4RK1 w - -|a1c1 a7a5 g1h1 a5a4 f3d2 e7f5 h2g1 b6a6|d3a6 a8a6 c1c8
itTcj|1192|Deflection|3r3r/ppknqp2/2p5/3pPQpp/3P4/2P2NP1/P4PP1/1R3RK1 w - -|f3g5 h5h4 f5f7 e7g5 e5e6 h4g3 e6d7 d8d7|b1b7 c7b7 f7d7 b7a6 d7c6
1kihr|1194|Smothered mate|r2qkbr1/pp1npp1p/3p3n/5b2/B2P2p1/2NN3P/PPP2PPB/R2Q1RK1 w q -|f1e1 g4h3 g2g3 h6g4 c3d5 a7a6 d1g4 f5g4|d5f6|Smothered mate
3yfZh|1500|Fork|6rk/p2Q1p1p/5P1p/4r2q/8/5R1P/PPP3P1/5RK1 b - -|e5e2 f1f2 e2e1 g1h2 h5e5 g2g3 e1e3 d7f7|e3f3 f2f3 e5e2 h2g1 e2f3
Vc2Nu|1500|Mate in 2|2r3k1/6bp/p1p1R1p1/2p4n/5q2/2N2P2/PPQ2P1P/4R2K b - -|f4f3 h1g1 h5f4 e6e8 c8e8 e1e8 g7f8 c2e4|f4h3 g1f1 f3f2
gE5Pf|1504|Mate in 1|2kr3N/ppp3pp/5q2/Q7/8/3P1R2/PPn3PP/1Nb4K b - -|f6e6 h8f7 e6e2 a5f5 c8b8 f7d8 c2e3 f5f8|e2g2
9r5oN|1504|In-between move|3r2k1/5pp1/pr3n1p/3p2q1/QP1R4/2N1P2P/5PP1/3R2K1 w - -|a4b3 g5e5 c3d5 f6d5 d4d5 d8d5 d1d5 b6b4|d5d8 g8h7 b3b4 e5a1 g1h2
GNrWJ|1510|X-ray|6qk/ppp2rpp/7Q/5b2/3BN3/P6P/1PP3P1/R5K1 w - -|e4g5 f7d7 d4c3 f5c2 a1f1 d7d6 c3g7 g8g7|f1f8 g7f8 h6f8|Back-rank mate
rqTOT|1514|Discovered attack|5rk1/5pp1/p4n1p/1p1p4/4nN1Q/P3PP2/q5PP/1R1R2K1 b - -|e4c3 b1a1 a2b2 d1e1 g7g5 h4h6 g5f4 h6f6|c3e2 e1e2 b2f6
WXF4A|1514|Sacrifice|3r1rk1/ppp1pp1p/6p1/3Pn3/4P1PP/1Pq4B/P1PN4/1R1QK2R b K -|c7c6 d1e2 c3c2 e1g1 c2a2 b1a1 a2c2 f1c1|c2d2 e2d2 e5f3 g1g2 f3d2
Sqlos|1521|Discovered attack|8/2R3k1/4p3/1b2Pr2/5pN1/5P2/6PP/6K1 b - -|g7g6 c7b7 b5c6 b7b6 c6d5 g1f2 g6g5 g2g3|f4g3 h2g3 f5f3 f2e1 g5g4
0CVwF|1523|Mate in 1|r1bk3r/pppp1Bpp/1b6/3N2q1/6n1/1Q4P1/PB3P1P/R4RK1 w - -|h2h4 g5h6 b2c1 h6d6 c1f4 d6f8 b3b6 a7b6|f4c7
KZf1R|1526|Kingside attack|3q3r/p2k2b1/p1p1p3/3pPnp1/PP1P1P1p/2Q5/2P2BPP/R4RK1 b - -|g5g4 b4b5 g4g3 c3c6 d7e7 h2g3 h4g3 f2e1|h8h1 g1h1 d8h8 h1g1 h8h2
frHhp|1530|Remove the defender|4r1k1/1p3pbp/p1nq2p1/3p4/8/1P2PN1P/P1R1QPP1/5RK1 b - -|d5d4 e3e4 d4d3 e2d2 e8e4 f1d1 e4e2 d2d3|d6d3 d1d3 e2c2
qn4KF|1539|X-ray|1R2Qrk1/5ppp/4p3/8/8/N1P2PPK/P2q3P/8 b - -|d2h6 h3g2 h6d2 g2f1 d2c1 f1e2 c1a3 e2d2|a3d6 d2c2 d6b8 e8b8 f8b8
tWOfo|1540|Skewer|r4rk1/1pp1qppp/p1b5/8/1P6/P1Q1P3/1BP2PPP/R4RK1 b - -|f7f6 a1d1 a8d8 c3e1 e7e6 d1d8 f8d8 e1e2|c6b5 c2c4 b5c4 e2c2 c4f1
rx9tq|1546|Kingside attack|2kr3r/pp2bpp1/2p1pn2/5q2/2PP4/1Q2B1P1/PP3PB1/R4RK1 b - -|f5h5 f1d1 f6g4 d4d5 g4e3 b3e3 b7b6 d5e6|d8d1 a1d1 h5d1
6pyWF|1548|Mate in 2|1k6/3q4/RPp5/6p1/3Np3/3nPpPK/5P2/8 w - -|g3g4 d3f2 h3g3 f2g4 a6a7 d7c8 a7c7 g4e3|d4c6 b8a8 c7a7
gXH0b|1551|Back-rank mate|1r4k1/p4p1p/2B2bp1/2p5/P1P5/1P6/4rPPP/3R1RK1 b - -|b8b3 d1d7 b3b4 c6b5 h7h5 d7a7 e2f2 f1f2|b4b1 f2f1 f6d4 g1h1 b1f1|Back-rank mate
98TKd|1552|Trapped piece|1N6/r5pp/P1k2p2/R3p3/3p4/3P4/4PP1P/5K2 b - -|c6b6 a5a1 b6c7 a1b1 g7g5 f2f3 h7h5 b1b7|a7b7 a6b7 c7b8
6BWso|1554|Attraction|4r3/2Q2pk1/pp3bp1/3b3p/P3q3/BB5P/5PP1/2R3K1 w - -|b3d5 e4d5 c7b6 e8e6 b6b4 f6e7 b4c3 d5e5|c3e5 e6e5 a3b2 f7f6 b2e5
DzMvL|1559|Double check|r1b1kb1r/ppp2ppp/2n5/4Q3/8/2N5/PPP2PPP/R1B1KB1R b KQkq -|c6e5 c1f4 f8d6 f4g3 e8g8 c3b5 f8e8 b5d6|e5f3 e1d1 e8e1|Back-rank mate
BmCm6|1563|Smothered mate|Q7/5ppk/3q1n1p/2rp4/8/5N2/PP3PPP/3R2K1 b - -|d6b6 b2b3 c5c2 d1f1 c2f2 f1f2 f6e4 a8d5|b6f2 g1h1 f2f1 f3g1 e4f2|Smothered mate
lAwS6|1564|Fork|k6r/pp2bp1p/2p1p2B/3r1p2/3P1P2/2PR1QP1/qPK4P/4R3 w - -|d3d1 h8d8 d1a1 a2c4 h6g7 a7a6 h2h4 c6c5|b2b3 c4b5 c3c4 b5b6 c4d5
OVmYy|1569|Pin|2rq1rk1/5pb1/6p1/p6p/1pbp1P1P/1P4P1/P4BB1/2RQ2K1 w - -|b3c4 d8d7 d1d3 d7a4 c1c2 f8e8 g2d5 a4a3|d3g6 c8c7 f2d4 a3e3 d4e3
2K5lH|1570|In-between move|4r1k1/pp1q1ppp/4bn2/3p4/3p1P2/4n1N1/PP1BBRPP/2R1Q2K b - -|f6g4 e2g4 e6g4 e1g1 h7h5 h2h3 h5h4 h3g4|h4g3 f2f3 d7g4 f3g3 g4g3
EzNgv|1580|Pin|r2q2rk/2p4p/p7/2P2Q2/3P1bn1/P7/6PP/R4RK1 w - -|f1f4 g4h6 f5e5 g8g7 a1f1 d8g5 f4f8 a8f8|f1f8 h6g8 f8g8 h8g8 e5e8|Back-rank mate
r1Xqa|1581|Remove the defender|r3k2r/pp2nppp/8/2b5/2pnPB2/2N2B1P/PPP3P1/R4R1K w kq -|a1c1 e8g8 f4e3 a7a6 f1d1 a8d8 c3d5 d4e6|e3c5 e6c5 d5e7
UlJB0|1585|Sacrifice|bknr2r1/p7/1pq1p3/3pPp2/1b1P1Bp1/8/2NNQPP1/2R3K1 w - -|e2d1 b4d2 d1d2 g8h8 c2b4 c6d7 d2c3 d7h7|b4a6 b8b7 c3c6 b7a6 c1a1
899Z8|1586|Deflection|r2r1k2/ppq3pp/4Qn2/2b5/3B4/2P5/PP3PPP/R3R1K1 w - -|d4f6 g7f6 e6f6 f8g8 e1e5 c5f8 a1e1 d8d6|e5g5 f8g7 g5g7 c7g7 f6d6
6DWgy|1595|Mate in 1|r1q2rk1/4pp2/3p2pp/1NpP4/4P1P1/1P3R1P/P2QN3/b5K1 w - -|d2h6 a8a2 b5c3 a2c2 e2f4 c2c3 f4g6 c3f3|g6e7
J6aPI|1599|Double check|3r2k1/pp1b2p1/5n2/8/4p3/4K2P/PP3PP1/R6R b - -|d7a4 b2b3 d8d3 e3f4 a4c6 a1d1 f6d5 f4e4|d3d1 h1d1 d5c3 e4d3 c3d1
J7ah2|1602|Trapped piece|rnbq1rk1/1p4bp/2p2np1/p2Ppp2/8/P1NPP1P1/1P2NPBP/1RBQ1RK1 b - -|c6d5 d1b3 c8e6 b3b7 a8a6 f2f4 a6b6 b7a7|b8c6 a7b6 d8b6
2oMfG|1605|Hanging piece|r4rk1/p5p1/1p2p2p/3p3Q/2B5/P7/2PB1qPP/R3R2K b - -|f2d2 c4d3 f8f6 e1f1 a8f8 h2h4 d2c3 f1f6|c3a1 f6f1 f8f1 d3f1 a1f1
7WHvI|1613|Skewer|r3k2r/1ppb1pp1/5n2/p2pq2p/P7/2PBP1P1/1PQN1PP1/R3K2R w KQkq -|d2f3 e5d6 f3d4 f6g4 d3f5 d7f5 c2f5 g7g6|f5g4 h5g4 h1h8 e8d7 h8a8
GKQEo|1614|Kingside attack|rn1q1rk1/pb1pb1pp/1p6/2pP4/P3n3/3B1N2/1P3PPP/R1BQK2R w KQ -|d3e4 b8a6 e1g1 a6b4 d1e2 e7d6 c1g5 b7a6|e4h7 g8h7 e2e4 h7g8 g5d8
9Wj1X|1622|Mate in 1|3r1b2/p3k1p1/1pp2n2/4p3/7Q/2PP1q2/PP3P1P/RNB1K1R1 b Q -|f3d3 c1d2 e7f7 b1a3 f6e4 a1d1 e4d2 g1g3|d3f1|Back-rank mate
wa77e|1622|Skewer|3r1k2/R6K/6R1/5b1p/8/8/8/8 w - -|h7h6 f5g6 h6g6 d8d5 g6f6 f8e8 f6e6 d5d8|a7h7 e8f8 h7h8 f8g7 h8d8
6550a|1630|Attraction|r1r5/1b4kp/1pn1pnp1/3pN3/5PP1/N3P3/KQ5P/3R1B1R b - -|c6e5 g4g5 f6e4 b2e5 g7g8 e5e6 g8h8 d1d5|b7d5 e6d5 e4c3 a2b2 c3d5
SaUIC|1630|Deflection|Qnk2r2/1p4p1/6pp/4q1P1/1Brp4/P1P5/1P1R4/2KR4 b - -|f8d8 c1b1 e5e4 b1a2 d4d3 a8a7 e4d5 d2d3|c4d4 c3c4 d5c4 d3b3 d4d1
FjJHF|1633|Fork|2r2rk1/p5p1/1p3nRp/8/3R3P/2N5/PPP2PP1/2K5 b - -|g8h7 g6g3 f6h5 g3d3 f8f2 g2g4 h5f4 d3g3|c8c3 g3c3 f4e2 c1d1 e2d4
4r2qw|1638|Sacrifice|4k3/4bp2/8/p5P1/3Pp3/4P3/2K2B2/8 w - -|f2h4 e8d7 c2b3 d7e6 b3c4 a5a4 d4d5 e6e5|g5g6 e7h4 g6g7
xatp0|1639|Smothered mate|r5k1/pp1b1ppp/3p1b2/8/3P4/NBP1q3/PP4PP/R4Q1K w - -|a1e1 e3h6 a3c4 f6h4 e1e4 d6d5 c4d6 d5e4|f1f7 g8h8 f7g8 a8g8 d6f7|Smothered mate
V1xBm|1650|Back-rank mate|4rrk1/p2p1pp1/1pn4B/2p1qP2/6Q1/2P5/P1B1N2P/2KR3b w - -|d1g1 h1e4 h6g7 e5f5 g4g3 e4c2 g7f8 g8f8|g3d6 e8e7 d6h6 f8e8 g1g8|Back-rank mate
K7f91|1658|Discovered attack|4r1k1/ppp1rpp1/2n3qp/3p4/3P1QPP/2Pb1P2/PP2BK2/4R1NR w - -|h1h2 c6a5 h4h5 g6h7 g4g5 h6g5 f4g5 a5c4|e2d3 h7d3 e1e7 e8e7 g5e7
s1eXY|1662|Remove the defender|r1b1k1nr/4ppbp/pqp3p1/2ppP3/8/1N1PBN2/PPP2PPP/R2QK2R b KQkq -|d5d4 e3d2 c8g4 d2a5 b6b5 a2a4 b5b8 b3c5|g4f3 d1f3 b8e5 e1d1 e5c5
nzSKP|1667|Pin|4r1k1/pp4pp/2p5/3q1r1b/3Pnp2/BP3N1P/P1P3P1/R2Q1RK1 w - -|d1d3 h5f3 f1f3 e4g3 g1h2 d5e4 d3c4 e4e6|a1e1 g8f7 e1e6
LVMMI|1675|Smothered mate|8/5pkp/4pnp1/1P5q/8/1Q3N2/1Pr2PPP/R5K1 b - -|c2e2 b5b6 f6g4 b6b7 h5c5 a1f1 e2f2 f1f2|c5f2 g1h1 f2f1 f3g1 g4f2|Smothered mate
VXqJP|1678|Hanging piece|r2q1rk1/1pp1bppp/p1n1b1n1/3pp3/B3P3/2PP1N2/PP3PPP/R1BQRNK1 b - -|b7b5 a4b3 f7f5 f1e3 f5f4 e3d5 c6a5 d5f6|f8f6 b3e6 f6e6
niMhu|1685|Hanging piece|r1bq1rk1/pp3ppp/2n2n2/1B1p4/1b1p4/2N1PN2/PPQ2PPP/R1B2RK1 w - -|e3d4 f8e8 c1g5 c8g4 f3e5 c6d4 g5f6 d8f6|e5g4 d4c2 g4f6
rDygA|1697|Trapped piece|b1rr4/4bk1p/p3pp2/N2n2p1/Pp2B3/1P2P3/1B3PPP/2RRK3 b - -|f6f5 e4d3 d5f6 f2f3 c8c1 b2c1 d8d6 d3c4|d6d1 e1d1 e7d8 c4a6 d8a5
CWCKB|1700|X-ray|r2qr1k1/1ppbbpp1/p1B2n1p/3p4/3P3B/2N2N2/PPPQ1PPP/R3R1K1 b - -|d7c6 h4g3 f6e4 c3e4 d5e4 f3e5 e7g5 g3f4|e8e5 d4e5 d8d2 f4d2 g5d2
JqmJW|1701|Mate in 1|r1b2rk1/pppq1p2/3p1b2/4p3/2BnP3/2N1R3/PPP2PPP/R2Q2K1 w - -|d1h5 c7c6 e3g3 f6g7 g3h3 f8e8 a1e1 d7g4|h5f7
thkSV|1702|Hanging piece|4r1k1/1q3r1p/1P3Pp1/2Rb4/3B4/2Q3PB/4P2P/6K1 b - -|e8e2 c5c8 f7f8 c8c7 b7a6 f6f7 d5f7 c7f7|f8f7 c3c8 a6c8
iRZfb|1703|Smothered mate|r1bq1rk1/1pnpppb1/6p1/p3P2p/1n3B1P/1QNB1N2/PPP2PP1/2KR3R w - -|d3g6 c7e6 f3g5 e6f4 g5f7 d8c7 f7h6 g8h8|b3g8 f8g8 h6f7|Smothered mate
vO5GD|1707|Mate in 2|5q1k/1pb1r1pP/p2p2Q1/4p3/2P5/BP2R3/P5P1/7K b - -|e7f7 a3b2 f7f1 h1h2 d6d5 c4d5 e5e4 h2h3|f1h1 h3g4 f8f4
ppqii|1710|Kingside attack|r2qk2r/p2b4/1p1Bp3/1P1pPppp/3P3b/2NB1Q2/2P2P2/R4R1K b kq -|g5g4 f3g2 h4g5 c3d5 e6d5 g2d5 g5f4 e5e6|d8h4 h1g1 h4h2
TWZ5E|1711|In-between move|r1b2rk1/1q1p2bp/2nQppp1/8/ppN1PP2/5NB1/PPPR2PP/2KR4 b - -|b4b3 c2b3 a4b3 a2a3 a8a4 d6c5 b7a7 c5a7|a4c4 c1b1 c6a7
yzVmC|1717|Sacrifice|r6k/p4rp1/1p3n1p/2p2Q2/8/5P2/PBP1q2P/K2R2R1 w - -|f5g6 a8f8 d1d6 e2h2 b2f6 g7f6 d6d1 f7h7|g6f6 f8f6 d1d8 f6f8 d8f8|Back-rank mate
gvHAg|1717|Trapped piece|3k2nr/ppp2pRp/4p1b1/8/2P5/2B4B/PP3P1P/4K3 b - -|g8e7 c3f6 h8f8 h3e6 d8e8 f2f4 h7h5 f6e7|e8e7 f4f5 e7f6 f5g6 f6g7
Gv47Y|1720|Back-rank mate|8/Q2R1ppk/2p2r1p/1r6/4P3/P7/1q3PPP/3R2K1 b - -|c6c5 f2f3 b2e2 d7d2 e2e3 g1h1 b5b1 a7d7|e3e1 d1e1 b1e1|Back-rank mate
e9GEh|1727|Fork|3q1rk1/5p2/p2N2np/1p1b2p1/8/P1r3B1/5PPP/1BR1R1K1 w - -|c1c3 d8a5 e1c1 b5b4 a3b4 a5b4 d6f5 g8h7|g3d6 b4c3 c1c3
uLFN3|1731|Smothered mate|r2q1rk1/1b1p2bp/pp2p1p1/2p2nN1/P1BnNP2/3P4/1PP2RPP/R1B1Q1K1 w - -|c2c3 d4c6 e4d6 a8a7 g5e6 d7e6 e1e6 g8h8|e6g8 f8g8 d6f7|Smothered mate
g5QN6|1735|Double check|r3q1k1/pp3ppp/1np2n2/5PR1/2QP4/2N1rN1P/PP2B3/2K3R1 w - -|g5g7 g8f8 c4c5 e3e7 f3g5 f8g7 e2d1 e7e1|g5e6 g7h8 g1e1
ziYOb|1735|Smothered mate|rnb1k2r/2qp1pp1/p3pn2/1p5p/1b1NPP2/2NB4/PPPB2PP/R2Q1R1K b kq -|b4c5 d4b3 c5a7 f4f5 f6g4 d2f4 c7b6 f5e6|b6g1 f1g1 g4f2|Smothered mate
e9C7B|1736|Hanging piece|5rk1/pp3ppp/2n1pn2/1Bq4b/8/2N2N1P/PPP1QPP1/3r1RK1 w - -|f1d1 c6e5 g2g4 f6g4 h3g4 h5g4 c3e4 g4f3|e4c5 f3e2 b5e2
R44ER|1736|Sacrifice|r4rk1/ppp2ppp/2n1bq2/3n4/3PN3/1B3N2/PP3PPP/R2QR1K1 b - -|f6g6 e4c5 d5f4 g2g3 f4h3 g1g2 e6g4 d1d3|h3f4 g3f4 g4f5 f3g5 f5d3
Gy9Hw|1738|Deflection|4r1k1/ppr3b1/5p1p/3b2P1/3P4/5N2/P2RBPP1/4R1K1 b - -|f6g5 g1f1 g5g4 f3e5 g7e5 d4e5 e8e5 e2g4|d5g2 f1g2 e5e1
EliFk|1738|Back-rank mate|5rk1/4rppp/p6q/1p6/8/1PP4P/6Q1/3RR1K1 w - -|e1e7 h6b6 g1h1 b6c5 d1d7 c5c3 e7f7 f8f7|d7d8 f7f8 g2d5 g8h8 d8f8|Back-rank mate
Brx4F|1739|Skewer|r3k2r/ppp5/2n1pp1p/3p2p1/3Pq3/2P1PNPP/PP1Q2P1/2KR3R b kq -|e4g6 g3g4 a7a5 d2e2 a8a6 h1f1 c6b4 c3b4|a6c6 c1d2 c6c2 d2e1 c2e2
3vnz4|1745|Skewer|8/5pkp/6p1/R7/1p2P3/1r3PPP/6K1/8 b - -|b3b2 g2f1 b4b3 a5b5 b2b1 f1f2 b3b2 h3h4|b1h1 b5b2 h1h2 f2e3 h2b2
UBpza|1755|Discovered attack|5rk1/3Q1np1/p3Bq1p/1pp1r3/8/P1PP3P/2P2P1K/R4R2 w - -|e6d5 e5e2 h2g2 e2c2 c3c4 b5c4 d3c4 c2d2|d5f7 f6f7 d7d2 f7f3 g2h2
S5rqI|1761|X-ray|r4rk1/pp3p1p/1np1bqp1/4b3/3NP3/1PN2PP1/P2R2BP/3Q1RK1 b - -|f8d8 c3e2 b6c4 b3c4 e6c4 f1f2 f6d6 d4b3|c4b3 d2d6 b3d1 d6d1 d8d1
sSc2k|1763|Trapped piece|r4r1k/p1n5/1p1b1p1Q/2n1p3/2P1b2P/2B4R/PP3PP1/RN2K3 b Q -|e4h7 h3g3 f8f7 b1d2 c7e6 e1f1 e6f4 a1e1|d6f8 h6f6 f7f6
0XKJS|1766|Mate in 2|8/pp5P/1npk4/3p1Q2/3qp3/8/N7/1K5R b - -|d4h8 f5f4 d6c5 f4f7 b6c4 h1h2 e4e3 f7g8|c4a3 b1c1 h8a1|Back-rank mate
E72ii|1770|Remove the defender|6k1/5pp1/2rRnq1p/p7/2P5/1P4BP/P4PP1/2Q3K1 b - -|c6d6 g3d6 f6d4 d6g3 e6g5 c4c5 g5e4 c1e3|d4e3 f2e3 e4g3
GpnL1|1771|Fork|6k1/2pp1pp1/2p4p/4r3/8/r1bP4/3Q1PPP/2R3K1 w - -|d2f4 e5e1 c1e1 c3e1 g2g3 a3d3 f4c7 d3d2|c7b8 g8h7 b8b1 g7g6 b1e1
y03BE|1773|Discovered attack|1r5k/2p3p1/8/2R5/p2PB3/5P2/1r3P1P/5K2 w - -|c5a5 b2b4 e4c6 b4d4 c6a4 b8b1 f1g2 b1a1|a5a8 h8h7 a4c2 h7h6 a8a1
QPFCS|1787|Skewer|r6r/3n4/1bpk1p2/1p1p2pp/p2P4/P4N1P/BPPN1PP1/2KR3R b - -|b6a5 b2b4 a4b3 d2b3 a5c3 b3c5 a8a3 d1d3|a3a2 d3c3 a2a1 c1b2 a1h1
BjMbI|1795|Attraction|3rr1k1/pp5p/2p2p2/P2n4/2NP1Pp1/3Q4/1P3PBP/4R1K1 b - -|e8e1 g2f1 d5f4 d3f5 d8d4 f5g4 g8f7 g4c8|e1f1 g1f1 d4d1|Back-rank mate
HST2U|1796|Back-rank mate|5rk1/pp3pp1/3r3p/4pq2/1P6/P3P2N/4QPRP/2R1K3 b - -|f8d8 e2g4 f5f6 h3g1 e5e4 g1e2 f6b2 g4e4|b2d2 e1f1 d2d1 c1d1 d6d1|Back-rank mate
m8u6a|1798|Double check|rn1q1bnr/pp3Qp1/2pkp2p/4Nb2/2B5/8/PPPP1PPP/R1B1K2R w KQ -|d2d4 d8e7 f7h5 g8f6 h5d1 b8d7 c1f4 g7g5|e5f7
DMAxc|1799|Pin|r3q1k1/1b3pp1/5n1p/p3p3/1b1B4/2NQ3P/PPP2PP1/3RR1K1 b - -|a8d8 e1e5 e8c6 f2f3 b4d6 e5a5 d6c7 a5f5|d8d4 d3d4 c7b6
5civw|1816|In-between move|rn2r1k1/pp4b1/3p2pp/2pP4/2B1p2q/7P/PP3P1P/R1BQ1R1K b - -|h4h3 d1e2 b8d7 c1f4 g7b2 e2b2 d7e5 f4e5|h3f3 h1g1 e8e5 b2e5 d6e5
kvhuN|1817|Hanging piece|r1bq1rk1/ppp1bppp/5n2/4n3/2Bp4/2P5/PP3PPP/RNBQR1K1 w - -|e1e5 d4c3 b1c3 e7d6 e5e1 a7a6 c1g5 d6h2|g1h2 f6g4 d1g4 c8g4 g5d8
EGDEG|1821|Mate in 1|r1b2rk1/1p2b2P/p4n2/2P1p1q1/1P1B4/P2B4/2Q1N1P1/R3K2R b KQ -|g8h8 d4c3 f6g4 c3d2 g4e3 c2c3 g5h4 h1h4|f8f1|Back-rank mate
xtN7F|1822|Remove the defender|5rk1/r3qp1p/1Np3p1/p1P1n3/1p2Q3/1P5P/P4PP1/2RR2K1 b - -|f7f5 e4d4 f8e8 d4d6 e7g5 g1h1 g5f4 b6c4|a7d7 c4e5 d7d6 c5d6 f4e5
9upqh|1824|Deflection|8/4N3/7p/4ppnP/4k2K/4P3/8/8 w - -|e7g8 g5f3 h4g3 e4e3 g8h6 f5f4 g3g4 e5e4|h6f5 e3d3 g4f4 e4e3 f5e3
cYG23|1824|Smothered mate|r2qr1k1/p1p2p1p/3p1b2/2n2N2/2P2P2/6p1/P4P2/1R1Q1RK1 w - -|d1h5 g3g2 f5h6 g8g7 h5f7 g7h8 f1e1 f6g7|f7g8 e8g8 h6f7|Smothered mate
92R7r|1836|Mate in 1|8/p1R1Q3/3r2pp/1P2p2k/3p1p1n/q2B1P2/6P1/6K1 w - -|e7e5 g6g5 e5e8 h4g6 e8c8 a3a1 g1h2 a1e1|c8g4
3kZPk|1844|Attraction|8/1pp2p2/1b1k4/5p1p/2P1rP2/1pB1pKPP/P3R3/8 w - -|a2b3 c7c6 g3g4 h5g4 h3g4 d6e6 e2h2 b6c7|g4f5 e6f5 h2h5
BTwOf|1854|Skewer|5bk1/5p2/6pp/3Qp3/3qP2P/4NKP1/5P2/8 b - -|d4a1 e3c4 f8g7 d5d8 g8h7 d8d5 f7f5 e4f5|a1h1 f3e2 h1d5
MLU5Z|1856|Pin|8/5pk1/3p2p1/1p1Pb2p/4N3/5QP1/1Pq1RP2/r4BK1 b - -|c2b2 e4g5 f7f6 g5e6 g7h6 f3e3 g6g5 e6d8|b2b1 e2e1 b1e1 e3e1 a1e1
DVAFY|1864|Double check|b5rk/2RR2pp/1p5q/p7/P2Q1pP1/5P2/4P1KP/8 b - -|h6g6 d7d6 g6g5 d6b6 h7h5 h2h3 h5g4 b6b5|g4f3 g2f1 g5g2 f1e1 g2e2
DxgrH|1865|Fork|3r1r2/ppp2pk1/2n1p1pp/3n2N1/2B5/2P4R/PP4PP/5RK1 w - -|f1f7 f8f7 g5e6 g7h7 e6g5 h7g8 h3h6 c6e7|h6h8 g8h8 g5f7 h8g7 f7d8
xzrWS|1871|Deflection|r3qrk1/1p2ppb1/p1bp2p1/3N3P/4P3/4B3/PPP1Q3/2KR2R1 b - -|c6d5 e4d5 e8b5 c2c4 a8c8 b2b3 b5b4 h5g6|b4c3 e2c2 c3e3
6ONUm|1871|Discovered attack|4r1k1/5pp1/2Q4p/2P3qP/5n2/6N1/5PPK/3R4 b - -|e8e6 c6a8 g8h7 a8f3 g5h4 h2g1 e6f6 d1d4|f4h3 g2h3 h4d4 f3e4 d4e4
T4xMg|1878|Mate in 2|3r4/1kp2p1p/p4p2/Qp1p4/5P2/1KP5/PP2q1PP/R4R2 b - -|e2c4 b3a3 c4c5 a5b4 c5b6 b4d4 c7c5 d4f2|b6a5 a3b3 a5a4
CHcCJ|1890|Pin|r4kr1/pp2pp1p/5np1/7q/Q1P5/5N2/P4PPP/R3R1K1 w - -|e1e5 h5g4 a1e1 e7e6 a4b4 f8g7 b4b7 g4c4|f3g5 g8f8 g5e6
Ze0Wj|1901|In-between move|r5k1/p3rp2/2pqn1p1/3p2Pp/B2P1N1P/2N2PK1/P2Q4/1R6 w - -|b1b3 a8f8 c3e2 f7f6 g3h3 f6g5 f4g6 e6d4|g6e7 d6e7 e2d4
1upVB|1905|Mate in 2|r1b1r1k1/pp1n2p1/2p2pNp/3p4/3P1P2/2PBq3/P5PP/2RQ1R1K w - -|f1e1 e3e1 d1e1 e8e1 c1e1 f6f5 d3f5 d7b6|e1e8 g8f7 e8f8
nkE6K|1906|Remove the defender|3rr1k1/3R1ppp/pp6/2b5/4BP2/4PK2/PP5P/R7 w - -|a1d1 d8c8 a2a3 a6a5 d1d5 g7g6 f4f5 e8e7|d5c5 c8c5 d7e7
qK4y9|1909|Double check|5rk1/p3q1pn/2p1pr2/3p3p/3B1P1Q/2NP3P/PPP4K/R5R1 b - -|h7g5 f4g5 e7d6 h4g3 f6f4 a1f1 h5h4 g3e1|f4f2 h2h1 f2h2
bSF5I|1913|Kingside attack|r2q1nk1/pb2Rp1p/1p2pPp1/1N5r/1P5Q/P3P3/5PP1/5RK1 w - -|h4f4 b7a6 b5d6 a6f1 d6f7 d8d1 f7h6 h5h6|f6f7 g8h8 f4e5
weQT0|1914|Kingside attack|r4rk1/pp4bp/2pPpnp1/7P/2BB1Q2/8/q4PP1/2R1R1K1 b - -|f6d5 f4g4 a2d2 c1d1 d2f4 g4e6 g8h8 h5g6|g7d4 e6h3 d4f2
MqxKu|1916|X-ray|3r3r/1k3pb1/1p2b1pp/p1p5/4P3/1q1PBN1P/2R1Q1P1/3R2K1 w - -|d3d4 c5d4 f3d4 d8d6 c2b2 b3a4 b2d2 h8d8|d4e6 d6d2 e6d8 d2d8 d1d8
QOrAt|1919|In-between move|8/8/bp2kppp/p1n1p3/2PrP1PP/P3NP2/4K3/1BR5 b - -|c5b3 c1c3 b3d2 b1a2 e6d6 c3c2 d2c4 e3c4|d6c5 e2f2 a6c4 a2c4 d4c4
MXCwq|1924|Discovered attack|r1b1r1k1/1p4bp/1qpp2p1/p1n2p2/2PNnN2/PP2P3/4BPPP/BR1Q1RK1 w - -|b3b4 a5b4 a3b4 c5a4 f2f3 e4c3 d1b3 g7d4|c4c5 c8e6 f4e6
VuDP4|1932|X-ray|2r3k1/2q2ppp/p3p3/1p6/5b1P/P7/1PPNQ1P1/1K3R1R b - -|c7c2 b1a2 f4d2 f1f2 c8d8 h1d1 b5b4 e2d2|b4b3 a2a1 c2d1 d2d1 d8d1|Back-rank mate
zNSJQ|1932|Mate in 1|r1b1kb1r/6pp/p1p5/4R3/8/7N/PPP3PP/RNBK4 b kq -|f8e7 h3f4 e8g8 c2c3 c8g4 d1c2 a8d8 f4e6|g4d1
bzCJe|1932|Fork|8/p2k4/1pp1p1N1/3p4/7q/1B6/PPP2P2/1K1R4 b - -|h4h5 d1g1 d7d6 f2f4 c6c5 c2c3 h5h2 g1e1|h2g3 e1d1 g3g6
gkJ1P|1933|Mate in 1|7Q/8/1q1p2p1/1P1P2kp/2P2p2/1N2p2P/5bP1/5K2 w - -|b3d4 b6a5 d4f3 g5f5 h8f8 f5e4 f8f6 a5a2|f6g6
A5LYE|1937|Attraction|2r2r1k/2qnR1bp/p1NQ2p1/2nP1p2/2p5/2N3BP/PP3PP1/3R2K1 b - -|c7d6 g3d6 g7f6 e7e1 f8e8 g1f1 h8g7 c6d4|e8e1 f1e1 c5d3 d1d3 c4d3
PZKXs|1938|Skewer|3r4/6pk/2R1Q3/q4pP1/8/pP5P/P5PK/2r5 w - -|g5g6 h7h6 e6e3 h6h5 g2g4 f5g4 h3g4 h5h4|e3h3 h4g5 h3h5 g5f4 h5a5
UKzjV|1939|Trapped piece|Q1bq1rk1/3pbppp/p7/1p2P3/2B5/2P5/PP3PPP/R1B2RK1 b - -|b5c4 c1f4 d8c7 a1d1 c8b7 a8a7 e7c5 e5e6|c7c6 a7b7 c6b7
w0iGP|1939|Kingside attack|Q1b2rk1/4qppp/p2pp3/8/3n1PP1/1B5R/P1P4N/5RK1 b - -|c8b7 a8a7 d4e2 g1f2 e2f4 h3e3 e7h4 f2g1|f4e2 e3e2 h4g3 e2g2 g3g2
b614D|1950|In-between move|2kr1b1r/ppp2ppp/2n2n2/3P3q/2PNp1b1/2N4P/PP2BPP1/R1BQK2R b KQ -|g4e2 d4e2 c6b4 e1g1 c7c6 a2a3 b4d3 c3e4|d3c1 a1c1 f6e4
rGBc0|1950|Hanging piece|rn1q2k1/pbpn3p/1p1p2p1/3P4/1P1bPr2/3B4/P2N1PPP/1R1Q1RK1 w - -|d2f3 d4g7 d1d2 g7h6 f3d4 d8f6 d4e6 f4f2|d2h6 f2f1 b1f1
82YAk|1954|Remove the defender|2r1r1k1/p2nqpbp/Qp2p1p1/2pn4/3P4/PP2PN1P/1B1N1PP1/2R2RK1 b - -|c8c7 c1c2 e8c8 f1c1 d7b8 a6e2 c5d4 f3d4|c7c2 c1c2 c8c2 d4c2 g7b2
UNCUo|1962|Deflection|5rk1/1p5p/p2p4/2pP4/P2b2nq/2N4P/1PPBQ1P1/R6K b - -|g4f2 h1h2 f2h3 e2e6 g8h8 e6h3 h4f2 c3e4|d4e5 e4g3 f2d2
5D4Nn|1963|X-ray|1r3k1r/2pRqpb1/p1B2npp/1p2p1B1/4P3/5Q2/PPP2PPP/R5K1 b - -|e7e6 g5f6 g7f6 a1d1 f8g7 d7c7 b8d8 c7d7|e6c6 d1d6 c6d6 d7d6 d8d6
DXxg7|1971|Double check|r2qk2r/pQ1n1ppp/3ppn2/6N1/8/3b4/PPP2PPP/R1B1K2R w KQkq -|c2d3 h7h6 g5e4 d6d5 e4d6 e8e7 b7b4 a8b8|d6f5 e7e8 f5g7
d86oA|1975|Trapped piece|r1b1kb1r/pp2qppp/2p2n2/3p2B1/3pP3/1B1P1Q2/PPP2PPP/RN2K2R b KQkq -|c8g4 f3f4 h7h5 b1d2 e7e6 g5f6 g7f6 h2h3|f8d6 f4d6 e6d6
Uhsqc|1981|Fork|1r1r3k/pp2n1q1/3N1pnp/3p4/3P4/2PBQ1PP/PP3P2/4R1K1 w - -|d6f5 e7f5 d3f5 d8e8 e3e8 b8e8 e1e8 h8h7|e8d8 g7c7 d8d7 c7d7 f5d7
e0as0|1983|Sacrifice|8/pp3p1k/n6p/2pPpN2/P1P1P3/5p1P/1r6/R6K w - -|a1f1 b2b4 f5e3 b4a4 f1f3 a4a3 d5d6 a3d3|e3d5 d3f3 d6d7
b374U|1984|Deflection|3r4/5kp1/1R1P3p/p4p2/4p3/6PP/P4P2/6K1 b - -|f7e6 b6a6 d8d6 a6a5 g7g5 g1g2 h6h5 f2f3|d6d2 g2f1 e4f3
xbXTI|1986|Sacrifice|r4rk1/pppn1pp1/5q1p/3p4/3P3P/5N1R/PPPQ1P2/2KR4 w - -|d1g1 c7c5 h3g3 c5d4 f3d4 g7g6 d2h6 f6d4|g3g6 f7g6 h6g6 d4g7 g6g7
9Wz6P|1992|Back-rank mate|r3r2k/p1p2Qpp/1p6/4P3/3Pp3/B1P1q1Pb/P4R1P/R5K1 w - -|a3e7 e3c3 a1d1 e4e3 f2e2 h3g4 d1f1 g4e2|e7f8 e8f8 f7f8 a8f8 f1f8|Back-rank mate
rYq94|1996|Attraction|3rb3/2p3pk/p1p3rp/2P1PpP1/2B1pP2/4P3/PP1qQKP1/R6R b - -|d2b4 h1d1 d8d1 a1d1 h6g5 d1d8 g5f4 d8e8|g6g2 f2g2 f4f3 g2f2 f3e2
1r534|1998|Double check|rnbkr3/ppp3pp/7n/5p2/1b2N3/2NB4/PPP2PPP/R1B1K2R w KQ -|c1g5 d8d7 e1c1 f5e4 d3e4 d7e6 h1e1 b4c3|e4d5 e6f5 e1e8
8sDOd|2001|Mate in 1|r2q1b1r/p3k1p1/2n1P2p/3p1P1B/2p1p3/2P5/P5PP/R1BQ1RK1 w - -|c1a3 e7f6 d1g4 f8a3 g4g6 f6e5 g6g7 d8f6|g7g3
rKBuM|2008|Pin|8/R4pk1/R3b3/6pp/5K1P/8/8/6r1 w - -|f4e5 g5g4 e5d6 g1e1 d6e7 g7g6 e7f8 g6f6|a7f7 f6e5 a6e6 e5e6 f7e7 e6f5 e7e1
HdVfC|2015|Remove the defender|1r4k1/1r1bppbp/3p1np1/3P4/1P2P3/P1NBBP2/4N1PP/1R4K1 b - -|b8a8 a3a4 d7a4 b1a1 b7b4 d3b5 a8b8 a1a4|b8b5 c3b5 b4a4
ifqFo|2015|Hanging piece|2rr1bk1/pp3ppp/2n5/5Pq1/8/1P5P/PB2PPB1/2R1QRK1 b - -|f8b4 b2c3 b4a3 c1d1 g5f5 e2e3 f5c2 d1d2|c2c3 d2d8 c6d8
0zobg|2021|Skewer|4Q2k/1p3qp1/p6p/8/2PP4/P5PP/1P2R1K1/3r4 b - -|f7e8 e2e8 h8h7 d4d5 d1d2 g2f3 d2b2 f3e4|b2e2 e4f5 e2e8 d5d6 h7g8
KVHuu|2026|Trapped piece|4r1k1/6p1/4p2p/5p2/2PPq3/4PpPP/5P2/R2Q2K1 b - -|e6e5 d4d5 e4c4 d1f3 e8f8 d5d6 e5e4 f3f4|c4c3 a1d1 g7g5 f4f5 f8f5 d6d7 f5f8 d7d8q f8d8
eGM40|2027|In-between move|4rrk1/pp3pbp/3p4/2p1q3/8/NBPQ4/PP3BPP/R5K1 b - -|e5e2 d3g3 e2b2 a1f1 b2c3 g3d6 e8d8 b3f7|g8h8 d6c5 f8f7 c5c3 g7c3
E6Xew|2031|Trapped piece|r2N4/pb1npkbQ/1p4p1/2p1P3/2P2rP1/8/PP1NKP2/R1B5 b - -|a8d8 d2f1 f4g4 c1h6 g4e4 f1e3 d8g8 a1g1|d7f8 e5e6 e4e6 h7g8 f7g8
9agWv|2049|Pin|r3k2r/ppp1qp1p/1b1pbp1B/8/P7/5P2/1PP1BPPP/R2Q1RK1 b kq -|a7a5 c2c3 e8c8 b2b4 h8g8 f1e1 f6f5 h6f4|e7h4 g2g3 h4f4
sXAay|2054|Mate in 2|r3r1k1/2p2p1p/p3q1p1/1pb1P3/2n2B1Q/2P5/PPB3PP/3R1R1K w - -|f4g5 e6e5 g5f6 e5e2 c2b3 c4e3 b3f7 g8f7|h4h7 f7e6 h7d7
Kk49t|2055|Pin|r4rk1/ppqb1pbp/2np2p1/2p1p2n/4P3/2PPN1PP/PPQ2PBK/R1B2RN1 b - -|c6e7 f2f4 e5f4 g3f4 h5f4 f1f4 g7e5 e3d5|e7d5 e4d5 g6g5
Iaeah|2063|Discovered attack|1k2r1r1/1q6/3bP2p/np1N1B2/p1p3Pp/P1P2R1K/1P2Q3/3R4 b - -|d6g3 d5f6 e8e6 e2e6 b7f3 e6g8 b8a7 d1d7|g3c7 h3h4 f3h1
5kmj3|2065|Skewer|8/q3p3/4b3/2p1kpQB/P2bp3/6P1/1P3P2/2B1K3 w - -|g3g4 a7a5 c1d2 a5a4 g4f5 e6f5 h5g4 e7e6|d2f4 e5d5 g5d8 d5c4 g4e2 c4b3 e2d1 b3a2 d1a4
Fvahf|2069|Sacrifice|1k1q4/pp4p1/2p5/4Q1Pn/6RP/5P2/PP1r4/1K5R b - -|b8a8 h1c1 d8d3 b1a1 a7a6 e5e8 a8a7 e8h5|d3c2 c1c2 d2d1 c2c1 d1c1|Back-rank mate
joyMv|2083|Back-rank mate|2r2rk1/pb3ppp/1q1Pp3/2nn4/2P1Q3/1P4P1/1B3PBP/R3R1K1 w - -|e4g4 f7f6 c4d5 c5d3 g4e6 g8h8 b2f6 f8f6|e6c8 b7c8 e1e8 f6f8 e8f8|Back-rank mate
LwoX6|2084|Hanging piece|1r2r1k1/2p3pp/2Q1Nnq1/p3R3/1P1R4/P6P/6P1/6K1 w - -|e5g5 g6b1 g1h2 g7g6 g5g6 h7g6 d4d7 f6g4|h3g4 b1e1 d7g7 g8h8 g7h7
rekHm|2098|Smothered mate|2rqkb1r/3b1ppp/p2pp3/1pp1n1Pn/8/PBN1P1QP/1PPP1P2/R1B1K1NR w KQk -|g3h4 g7g6 f2f4 e5c6 c3e4 c5c4 b3a2 c6e7|e4d6|Smothered mate
6ZJx1|2104|Attraction|q4rk1/6pp/p2p4/1p1Npp2/4P2b/P1P2P1b/1P3P1P/R2QR2K b - -|f5e4 f3e4 f8f2 d1h5 g7g5 e1e3 a8f8 a1g1|h3g2 g1g2 f2f1 g2g1 f1g1 h1g1 f8f2 g1h1 f2f1|Back-rank mate
Sw0wq|2104|Mate in 1|5rk1/3nq1p1/b1p1Q2p/p1p1P1N1/P1PpKP2/3P2N1/1r5P/R6R b - -|e7e6 g5e6 f8e8 e6c7 d7f6 e4f5 g8f7 c7e8|g7g6
MppKC|2118|Deflection|1r3rk1/pb3p2/2p1p1p1/8/2B3Q1/8/PqP2P1P/4RRK1 w - -|c4d3 b2f6 e1e3 g8g7 e3f3 f6e5 f3e3 e5d6|d3g6 f7g6 e3e6 d6e6 g4e6
U0CUL|2123|Kingside attack|r4r1k/pp6/2np3p/6p1/3P4/2P5/PP1N1qB1/R2QR2K b - -|f8f4 d2f3 a8f8 e1f1 f2g3 h1g1 g5g4 f3h2|f4f2 f1f2 f8f2 d1f1 f2f1
rWpVV|2128|Back-rank mate|5rk1/5ppp/5n2/5b2/4qP2/2Q1P3/PP6/2KR1R2 w - -|d1d4 e4b1 c1d2 b1f1 c3c7 f1f2 d2c1 f8c8|c7c8 f5c8 d4d8 f6e8 d8e8|Back-rank mate
ePEdB|2130|Mate in 1|8/4k2p/2P2p2/4pP2/pPp3PP/4K3/8/8 w - -|g4g5 a4a3 g5f6 e7f6 c6c7 a3a2 c7c8q a2a1q|c8f8
wF2tg|2131|Pin|r7/pb1k3p/3p2p1/1p3pB1/3Nn3/4Q1P1/PP4KP/R7 b - -|a8e8 g2h3 h7h6 g5h6 e8h8 d4b5 g6g5 e3d4|e4f2 d4f2 h8h6
hdjpc|2136|Mate in 1|n2q4/4b1rp/p2pk1p1/4pp2/8/4RN1P/PP3KP1/R2Q4 w - -|d1b3 e6f6 g2g4 f5f4 g4g5 f6f5 f3d4 e5d4|b3d5
spo6w|2137|Back-rank mate|r1q3k1/4Bpp1/p4nbp/3r4/P7/1Q2P3/5PPP/R3K2R b - -|a8b8 b3a2 c8c3 e1f1 b8b2 e7f6 d5d2 a2b2|c3d3 f1g1 d2d1 a1d1 d3d1|Back-rank mate
ke1dL|2149|Fork|1B6/pQ3p1k/2p1q1pb/3p3p/3P4/1P3P1P/6PK/8 b - -|a7a5 b8c7 e6d7 b7b6 h6e3 c7e5 f7f6 e5f6|d7d6 f6e5 d6e5 d4e5 e3b6
tuNpw|2151|Double check|3r4/np3pk1/p1b1pN2/2PqPp1p/P1R2PrP/1P1p2P1/3Q1B1K/6R1 b - -|d5f3 f6h5 g7g6 h5f6 d8h8 c4c3 c6e4 d2e3|h8h4 g3h4 g4g2 h2h1 g2g1 h1g1 f3h1|Back-rank mate
qBokC|2151|Attraction|5rk1/p3r2p/1p3nq1/2pp2N1/3P2PQ/2P2P2/PP6/4R2K w - -|e1e7 c5d4 c3d4 g6b1 h1h2 b1b2 h2g3 b2d4|e7g7 g8g7 g5e6 g7h8 e6d4
umWbc|2152|Trapped piece|4rqk1/1p4p1/p3P2p/2p2p2/1nP5/1PQ2N1P/5PP1/4R1K1 w - -|e6e7 e8e7 e1e7 f8e7 f3e5 b4a2 c3b2 a2c1|f2f4 c1d3 e5d3 e7e3 d3f2
U25fs|2155|Attraction|6k1/p1r2p1p/1p1q4/8/7P/P4Q2/5PP1/5RK1 w - -|h4h5 d6e5 f3a8 g8g7 a8b8 e5e7 f1d1 c7d7|h5h6 g7h6 b8f4 h6g7 f4g4
Xd0nW|2158|Mate in 2|5rk1/p1p5/1p4pp/1BbP2qn/5p2/2B2Q2/PP4PP/4R1K1 w - -|g1f1 g5h4 d5d6 c5d6 f3d5 g8h7 e1e8 h4g5|d5f7 h5g7 f7g7
bXtXt|2162|Skewer|3r1rk1/pq4pp/5b2/2p1Nb2/5P2/1P1PQ3/PB5P/4RRK1 b - -|f8e8 e3c5 f5h3 f1f2 b7a6 f2e2 f6e5 e2e5|a6g6 g1f2 g6g2 f2e3 g2b2
OPUVM|2163|Hanging piece|rnb1r1k1/1p2qppp/p3p3/3pP3/8/2PB3P/PP1N1PP1/R2Q1RK1 b - -|e7c7 f2f4 b7b6 g1h1 c8b7 d2f3 b8d7 d3h7|g8h7 f3g5 h7g8 d1h5 d7f8
GkfHM|2166|X-ray|r1bq1r1k/1pp3bB/8/3pP1N1/p5PP/P1P5/1PQ1R1K1/4R3 w - -|c2g6 c8g4 h7g8 g4f5 g6h5 h8g8 e5e6 d8f6|e6e7 f8e8 e2e6 f5g6 h5g6 f6g6 e6g6
YOX8b|2173|Discovered attack|r3rk2/pp3p2/4pQp1/2ppP2p/3P3P/1Pq5/P4PP1/1B2R1K1 w - -|f6h8 f8e7 h8f6 e7d7 e1d1 e8e7 d4c5 a8c8|d1d5 e6d5 e5e6 e7e6 f6c3
DI08p|2177|Double check|2rq1rk1/pp2bppp/3ppn2/8/2P1PP2/2NQB2P/PP3P2/1K1R3R w - -|h1g1 d8c7 e3d4 c7c4 d3g3 f6h5 g3g7 h5g7|g1g7 g8h8 g7g8 h8g8 d1g1 e7g5 g1g5
XTuCj|2178|In-between move|3q1rk1/3p1pb1/r2Np1pp/p2nP3/1p1PN3/1P2P3/P5PP/2RQ1RK1 w - -|c1c8 d8h4 c8f8 g7f8 f1f7 f8d6 e4d6 a6d6|d1f1 h4d8 e5d6
ma8iF|2179|Hanging piece|5b2/p6p/1p2kp2/1P2pN2/P3K1P1/8/7P/8 w - -|h2h3 f8e7 f5g7 e6d6 e4f5 d6c5 f5e6 e5e4|e6e7 e4e3 g7e6 c5d5 e6f4
QLM7B|2180|Deflection|5rk1/5p2/5Q1p/p7/2P1qP2/1P5P/P7/R4RK1 b - -|g8h7 g1h2 e4e2 h2g3 f8g8 g3h4 e2g2 f1g1|g8g4 h4h5 g2h3 f6h4 g4h4
AJD0n|2185|Deflection|3rr2k/pp2bQpp/2p1p3/q3N2P/3P4/P1Nn4/1PP2PP1/3R2K1 w - -|h5h6 e7f6 h6g7 f6g7 d1d3 g7e5 d4e5 a5e5|d3d7 d8d7 f7e8 h8g7 e8d7
T5jz9|2187|Pin|r2q1rk1/1p3pp1/p2p3p/3Bn3/P3PR2/1P5P/6PN/Q5K1 w - -|h2g4 a8b8 g4e5 d6e5 a1e5 d8b6 g1h1 b6e3|f4f7 f8f7 e5b8 g8h7 d5f7
YCUWP|2189|Mate in 2|r1b4r/pp2ppkp/2np2p1/4P3/5Pn1/2N1B3/PqPQ2PP/3B1RK1 w - -|d1g4 c8g4 e5d6 e7d6 f4f5 g4f5 f1f5 g6f5|e3h6 g7f6 d2d6
mSqjE|2195|Discovered attack|1rb2rk1/5ppp/pb2pq2/1p1n4/3N4/PN2P3/1P2BPPP/2RQ1RK1 b - -|c8b7 b3c5 b6c5 c1c5 f6g6 e2f3 f8d8 d4c6|b7c6 c5c6 d5e3 f2e3 d8d1
t8owd|2198|Fork|rn1qk2r/1b2b1pp/p3p3/1ppnp3/4N3/5N2/PPP1BPPP/R1BQ1RK1 w kq -|f3e5 e8g8 e2h5 d5f6 h5f7 f8f7 e5f7 g8f7|d1d8 e7d8 e4d6 f7e7 d6b7
o87AV|2215|Skewer|5rk1/p6p/1p2p1p1/3nPp2/1P3P2/P1NQ2P1/r6P/3R2K1 b - -|a2a3 d1c1 f8c8 d3b5 d5c3 b5d7 c3e2 g1f1|c8c1 f1e2 a3a2 e2e3 c1c3 e3d4 a2d2 d4c3 d2d7
eo5Qq|2220|Trapped piece|r3k2r/p1pb1ppp/2p5/2bpP3/3Nn3/2P3Pq/PP3P1P/RNBQ1RK1 w kq -|b1d2 e4g5 f2f4 g5e6 d2f3 h7h5 g1h1 h5h4|f3g1 h3f1 d1f1
RaCgU|2221|Back-rank mate|2kr2r1/pp2np1Q/2p5/8/B2p4/6PP/qP1B1P2/n2KR3 w - -|e1e7 a2a4 d1e2 d4d3 e2e1 a1c2 e1f1 d8e8|h7f5 c8b8 f5e5 b8a8 e7e8 g8e8 e5e8|Back-rank mate
ZuRmd|2224|Sacrifice|2r3k1/5B1p/5RpB/qb6/pb1pP3/3P2N1/2r3PP/1R1Q2K1 b - -|g8h8 d1f3 c2c1 b1c1 c8c1 g1f2 b4e1 f2g1|e1f2 g1f2 a5e1
oWuID|2229|X-ray|3q1rk1/5ppp/4pb2/rPP5/2pP4/p4N2/5PPP/1R1QR1K1 w - -|b5b6 d8d5 b6b7 f8b8 d1d2 a5a7 d2f4 a7b7|f4b8 b7b8 b1b8 f6d8 c5c6
UiINp|2231|Remove the defender|r4rk1/ppp1qpp1/3b1n1p/4n3/6bB/3BPN1P/PPPN1PP1/R2Q1RK1 b - -|g4e6 f3e5 d6e5 c2c3 a8d8 d1c2 e7d6 d2c4|e5h2 g1h1 d6d3 c2d3 d8d3 h1h2 e6c4
XE66S|2243|Smothered mate|r2q1rk1/ppp1p1bp/5nb1/P1P1p3/3pN3/3B4/1P2QPP1/R1B1K2R w KQ -|d3c4 g8h8 e4g5 d4d3 e2e5 f6g4 e5e6 d8d4|e6g8 f8g8 h1h7 g6h7 g5f7|Smothered mate
3peVI|2247|Smothered mate|r2q2rk/1pp2p1n/p1n2b2/5N2/1P2NPQ1/P4R2/6PP/6K1 w - -|g4h5 f6g7 e4g5 d8d1 g1f2 d1c2 f2g3 c2f5|h5h7 f5h7 g5f7|Smothered mate
tBVHR|2248|Double check|2r2k2/R6R/1p3pn1/8/1B2N1P1/Pr2b2P/8/5K2 b - -|f8e8 h3h4 c8c1 f1e2 c1c2 e2f3 g6e5 f3g3|e3f4 g3f4 b3f3
lWDLk|2251|Remove the defender|r3k2r/1p1bn1bp/pqn1ppp1/3pP3/3P4/2NBBN1P/PP1Q1PP1/R4RK1 b kq -|f6e5 d4e5 b6c7 e3f4 e8g8 f1e1 c7b6 c3a4|b6b4 d2b4 c6b4 a4c5 f8f4
7tJnD|2255|Mate in 2|2rqkb1R/1p1n1p2/p5p1/2np2P1/3Q1B2/4PP2/PPP1N3/2K5 w - -|f4d6 c5e6 d4d5 d8g5 d5b7 g5e3 c1b1 e3e2|h8f8 e6f8 b7c8|Back-rank mate
hEg53|2256|In-between move|r4rk1/2p2pp1/1n2pqp1/5P2/3P2P1/Pp1B3P/1P2Q3/1K1R3R b - -|g6g5 f5e6 f6e6 e2f3 e6d5 d3e4 d5c4 e4a8|c4c2 b1a1 f8a8 f3a8 b6a8
6WOst|2260|Kingside attack|r4rk1/p1p3pp/2N1b3/2P4q/3PP3/N1Q3Rp/PP5P/R5K1 b - -|h5e2 d4d5 e6g4 c6e7 g8h8 e7f5 f8f7 f5h6|e2f2 g1h1 g4f3 c3f3 f7f3
MK90l|2265|Skewer|4r1k1/5pp1/3b1n1p/p1p3q1/PpPpPP2/1P1B2PP/4R1Q1/2N3K1 b - -|d6f4 g3f4 g5f4 e2e1 e8e5 e1f1 f4e3 g1h1|e5g5 g2f3 g5g1 h1h2 e3f3 f1f3 g1c1
8K5fl|2273|Hanging piece|8/7p/1p1kbp2/5pP1/1P1KnP1P/4R3/8/8 b - -|e6d5 e3a3 e4d2 h4h5 f6g5 f4g5 d2f3 a3f3|d5f3 g5g6 h7h6
pc1Ez|2279|X-ray|1rk4r/Rb2qn1p/1B1p4/2P1pp2/5p2/4p3/2P1BQPP/1R4K1 w - -|f2e1 h8g8 e2f3 e5e4 c5c6 e4f3 c6b7 b8b7|e1c3 e7c7 c3c7 b7c7 a7c7
CXlA6|2283|Sacrifice|5r1k/3n3p/p1p4p/1p1pP2P/3P4/1P3rN1/PKP5/6RR b - -|f3f4 c2c3 f4f2 b2a3 a6a5 e5e6 d7b6 e6e7|b5b4 c3b4 b6c4 b3c4 f8f3 a3a4 f2a2
B8oTW|2287|Pin|1k1r3r/pppq2pp/3b4/4n3/1P2Q3/P1N1P2P/2P2PP1/R1B2RK1 b - -|d8e8 e4d5 h8f8 c1b2 e5g6 a1d1 e8e5 d5b3|e5g5 f2f4 d7h3
hYB68|2287|Sacrifice|2R5/1r5p/p5pk/5p2/P3p3/3q3P/6P1/Q6K w - -|a1c1 h6h5 g2g4 f5g4 c8c5 h5h4 c1g5 h4g3|g5g4 g3f2 c5c2 d3c2 g4g2 f2e3 g2c2
JBDs8|2293|In-between move|r2qr1k1/1p3bpp/pn1b1p2/2pPn3/7B/1PN2N1P/P3BPP1/2RQR1K1 b - -|d8c7 f3e5 d6e5 e2f3 a8d8 c3e4 e5d4 e4c5|e8e1 d1e1 d4c5 b3b4 c5b4
1kabK|2303|Fork|r4rk1/pp3ppp/2pbpnb1/q2n2N1/3P4/1BP3N1/PP2QPPP/R1B1R1K1 b - -|a8e8 g5e4 f6e4 g3e4 d6e7 c1d2 a5c7 e2g4|f7f5 g4g3 f5e4 b3d5 e7d6
ISOMe|2307|Mate in 2|r4k2/p4r2/2nN1bR1/4q3/1pQ1P3/5P2/1PP5/1NKR4 b - -|e5b2 c1d2 f6c3 d2e2 b2c2 b1d2 c6d4 e2e3|c2d2 d1d2 f7f3
yItNj|2323|In-between move|r4rk1/1pq1bp1p/p2pb1p1/4n3/1P6/P2QPN2/1BB2PPP/R4RK1 w - -|f3e5 d6e5 a1c1 e6f5 e3e4 f5e6 d3g3 f7f6|c2b3 c7b6 g3e3 b6e3 b3e6 g8g7 f2e3
jzcdw|2327|Remove the defender|3qr1k1/1bb2pp1/1r2n2p/2N5/3P4/P1QB3P/1P2NPP1/3R1RK1 b - -|e6c5 d4c5 d8g5 e2g3 c7e5 f1e1 b6e6 c3d2|e5g3 f2g3 g5d2 d1d2 e6e1
vtx8B|2342|Pin|1k1r3r/2p1n1pp/1p1p1p2/pQ1P4/6P1/1P2B3/1PP2P1q/2KRR3 b - -|e7c8 c1d2 h2g2 d1a1 c8a7 b5c4 h8e8 a1a5|e8e3 e1e3 b6a5
zU4Zu|2353|Pin|2kr3r/pppb1pp1/2n1p3/6q1/3P2N1/2P2B1P/P4PP1/R2QR1K1 b - -|e6e5 g4e5 c6e5 e1e5 g5g6 f3g4 f7f5 g4f3|h8h3 f3b7 c8b7 a1b1 b7a8 d1b3 d7c6 d4d5 d8h8
FUvh4|2359|Trapped piece|r2qk2r/ppp2ppp/2n1b3/8/2p1Q3/3P1N2/PPP2KPP/RNB4R b kq -|c4d3 h1d1 d8f6 f2g1 e8c8 d1d3 h8e8 c1g5|f6b2 d3d8 e8d8 g5d8 b2a1
hIeVS|2374|Hanging piece|8/8/2Bn4/p1p2p1k/P1Pp1K2/3P4/8/8 w - -|c6f3 h5h4 f4e5 h4g3 f3e2 g3f2 e2d1 f2e3|e5d6 e3d3 d6c5 d3e4 c5b5
P0kHr|2395|Deflection|8/1p6/3k1p2/1p4p1/3PPK2/PP6/8/8 w - -|f4f5 d6e7 a3a4 b5a4 b3a4 b7b6 d4d5 e7f7|e4e5 f6e5 f5g5 e5e4 g5f4 e4e3 f4e3
2jzHy|2399|Back-rank mate|3r1rk1/p2Q1ppp/8/q7/1P6/3N4/PP3PPP/RNB1K2R b KQ -|a5a6 b4b5 a6a5 c1d2 a5a4 d7f5 f8e8 e1f1|a4d1 d3e1 d1e2 f1g1 e2e1 d2e1 e8e1|Back-rank mate
9ba9O|2400|X-ray|2kr1b1r/ppp1qppp/5n2/3P1b2/Q1P5/4BN2/PP2BPPP/nN3K1R w - -|a4a7 a1c2 c4c5 c2e3 f2e3 f5b1 a7a8 c8d7|e2b5 c7c6 b5c6 b7c6 a8c6
FqpJw|2401|Remove the defender|8/R2n4/1p1k2p1/3Nb2p/4Pp2/2P5/PP1K2PP/8 b - -|g6g5 b2b4 g5g4 a2a4 h5h4 h2h3 f4f3 d5e3|f3g2 e3g2 g4h3
8rDOX|2402|Discovered attack|8/3q1p1k/p2P2p1/7p/1PP5/7P/6PK/4R3 w - -|c4c5 h7g7 e1e7 d7d8 e7a7 g7f6 a7a6 f6e6|d6d7 e6e7 a6d6
MpCQ1|2405|Skewer|1r2r1k1/3q1p1p/5bp1/pp3b2/2pPp3/B1P3P1/1R1Q1PBP/4R2K w - -|h1g1 f6g7 d2f4 d7d5 a3d6 b8b7 g3g4 f5g4|e1e4 e8e4 g2e4 d5e6 e4b7
tvhbu|2407|Attraction|3r2k1/p4ppp/bp2pq2/2bnN3/5P2/PQ2P1P1/1P1B3P/3R2K1 w - -|e5g4 f6g6 g4e5 g6e4 e5g4 a6b7 d2c3 d5e3|d1d8 c5f8 d8f8 g8f8 b3b4 f8e8 b4e4 b7e4 g4e3
ldqix|2408|Discovered attack|r5r1/pbpqk3/1p1p1p2/3Pp2p/4P1N1/2Q2PB1/PPP3n1/1K1R1R2 w - -|f1g1 h5g4 g1g2 g4f3 c3f3 d7g4 d1f1 b7a6|f3f6 e7d7 g3h4 d7c8 g2g4
GGo9M|2409|Double check|r1bq3r/pp1npk2/2p2bpp/8/3PpN1P/2N5/PPP2PP1/R2QK2R w KQ -|c3e4 d8b6 d4d5 c6d5 d1d5 f7g7 f4e6 g7h7|e6g5 h6g5 d5f7 h7h6 h4g5
89va7|2410|Kingside attack|2kr4/ppp1qp1p/2b5/3p1n2/8/1P2bN1P/P1P1Q1PB/RN3R1K b - -|d5d4 b1d2 d8g8 a1e1 e7d7 f3e5 g8g2 e2g2|f5g3 h2g3 d7h3 g3h2 c6g2
ipWVI|2411|Fork|4r1k1/pb1nq1bp/1p1p2p1/2pP1pPP/2P5/2N1rN2/PPQ1B3/2K1R2R b - -|d7e5 f3h4 e5c4 h5g6 e3c3 g6h7 g8h7 b2c3|e7g5 c1b1 c4a3 b1b2 a3c2
y3inV|2412|X-ray|r2q2k1/p2n3p/3N2p1/3Pb3/1PQ1pB2/7P/P4PP1/6K1 w - -|c4e4 e5f4 e4e6 g8g7 e6f7 g7h6 f7f4 g6g5|f4f7 d8f6 d6f5 f6f5 f7f5
cUBup|2413|Deflection|3r3k/6p1/p4q2/4p3/1p2B3/1P2P1P1/Q4P1P/6K1 w - -|g1g2 d8d7 a2c2 d7f7 c2c8 f7f8 c8h3 h8g8|e4h7 g8f7 h3d7 f6e7 h7g6 f7g6 d7e7
V7S2a|2423|Attraction|6k1/5p1p/6p1/Q3p1K1/3b3P/6P1/6r1/8 w - -|a5d8 g8g7 d8f6 g7g8 h4h5 g2g3 g5h4 g3e3|f6d8 g8g7 h5h6 g7h6 d8f8
0LZhu|2431|Remove the defender|r5k1/ppq3pp/2nbpr2/3p1pN1/3P4/2P4P/PP1BbPP1/R2QR1K1 w - -|e1e2 f6g6 d1c2 a8e8 a1e1 c7e7 c3c4 g6g5|e2e6 e7e6 e1e6 e8e6 c4d5
j0sFK|2447|Mate in 2|rn2kb1r/ppq2ppp/2pp4/3Pp1B1/2P1b3/5N1P/PP2BPP1/R2QK2R w KQkq -|e2d3 e4f3 d1f3 c6d5 f3d5 b8d7 e1g1 h7h6|d5e6 f8e7 e6e7
6gpD8|2451|Kingside attack|r1bq1rk1/1p3ppp/p1n1pn2/2ppP3/8/1P1BP3/PBPN1PPP/R2Q1RK1 b - -|f6d7 f2f4 f7f6 d1g4 f6e5 g4e6 g8h8 f4e5|f8f1 a1f1 d7e5 e6e5 c6e5
2ecm6|2453|X-ray|1rbq2k1/p1p2pb1/1p1prP2/7p/4P2Q/2BB4/PPP3PP/4R1K1 w - -|h4h5 g7f6 e4e5 f6e5 h5h7 g8f8 e1f1 e6f6|h7h8 f8e7 h8f6 e5f6 c3f6
pcpMh|2455|In-between move|6k1/ppq2pp1/2pr4/3nb1Bp/2Q5/2P3PP/PP3PB1/4R1K1 b - -|d6d7 f2f4 e5f6 e1e8 g8h7 c4e4 g7g6 e4d5|c7b6 g1h2 c6d5 g5f6 b6f6
rv0fT|2456|X-ray|3rr3/p5pp/1pk1p3/3np3/8/1B6/PPPR1PPP/3R2K1 b - -|b6b5 a2a4 a7a6 f2f3 e8e7 g1f2 e7d7 f3f4|d5c3 d2d7 c3d1 d7d1 d8d1
LkEad|2458|X-ray|r3r1k1/ppp2p1p/1n4p1/4n3/4Pq2/PBP3R1/1BP1QP1P/6RK w - -|c3c4 a8d8 c4c5 d8d2 e2b5 c7c6 b5b4 f4f2|g3g2 e5f3 b4d2 f2d2 g2d2 f3d2 c5b6
MW9PK|2459|Double check|rnbr2k1/1p1qppbp/pN1p2p1/4n3/1P1NP3/1B2B3/P1PQ1PPP/R4RK1 b - -|d7g4 b6a8 b8c6 h2h3 g4e4 f1e1 c8h3 g2h3|c6d4 e3d4 e5f3 g1g2 f3e1
GYaPV|2462|Trapped piece|8/pppk2pp/3p4/8/3P1n2/P1PR4/1P1BrPPP/6K1 w - -|g1f1 f4d3 f1e2 d3b2 f2f4 b2c4 e2d3 c4a3|d2c1 a3b5 c3c4 b5d4 d3d4
lh0sA|2468|Trapped piece|r1b2r2/1pR5/1p3kp1/4p3/8/1B3R2/PP3PP1/6K1 b - -|c8f5 c7b7 a8b8 b7b8 f8b8 g2g4 e5e4 f3f4|f6g5 g4f5 g6f5 f4e4 f5e4
qNRrz|2470|X-ray|3k4/1R1n1p2/3qpr2/1P1p4/3P1N2/4P1QB/2r2P1K/8 w - -|b7a7 c2b2 a7a6 d6c7 a6a8 d8e7 g3g8 f6f4|a8e8 e7d6 e8e6 f7e6 g8e6
HlhAg|2471|Hanging piece|8/2R2p2/r1p1k1p1/1p3pp1/1P1P2P1/2P1PK1P/8/8 b - -|e6f6 e3e4 f5f4 e4e5 f6e6 f3e4 f7f6 c7c6|a6c6 d4d5 e6e7 d5c6 f6e5
kESDA|2472|Sacrifice|2krr3/1p3ppp/2pq1nb1/p7/3P2P1/2RpP2P/3Q1PB1/1R4K1 w - -|c3b3 d8d7 d2a5 d3d2 g2c6 g6b1 a5a8 c8c7|b3b7 c7c6 b7b8 d7b7 a8b7
OwWc8|2473|Fork|2r1rq2/p2n1ppk/bpp4p/3pPN2/1b1P2Q1/1PN3P1/P4PBP/2R1R1K1 w - -|f5g7 f8g7 g4d7 c6c5 g2d5 c5d4 c3e4 b4e1|e4f6 h7h8 f6e8 g7e5 c1c8 e1f2 g1g2
UVX5u|2474|Deflection|2r1brk1/ppq2pp1/2n1p2p/3pP3/2p3P1/2P1PNPP/PPB5/R2Q1R1K w - -|g4g5 h6g5 f3g5 g7g6 d1g4 c7e5 f1f3 g8g7|c2g6 f7g6 g5e6 e5e6 g4e6 f8f3 e6c8
BWPJZ|2476|Fork|8/r1p2p1k/pp1q1n2/3prP2/P7/1QPP4/1P1b2PP/3R1RK1 w - -|d1d2 c7c5 b3d1 d6c6 d1f3 c5c4 d3c4 c6c4|f3h3 h7g7 h3g3 c4g4 g3e5
FmEmt|2476|Attraction|2k4r/ppqn2Rb/2p5/3P3Q/P1N1p2P/1P2P2B/7b/R4K2 b - -|h2e5 g7h7 h8f8 f1e2 e5a1 h7d7 c7h2 e2e1|h2g1 e1d2 f8f2 h5e2 f2e2 d2e2 g1h2
wkBR7|2477|Sacrifice|1b3rk1/1R3ppp/2Q5/2P5/1pB5/q3P1P1/5P1P/6K1 b - -|h7h5 c4f7 g8h8 f7h5 b4b3 c6g6 b8e5 h5g4|a3c1 g1g2 f8f2 g2f2 c1c2 g6c2 b3c2
2UZDX|2478|Mate in 2|8/kp4p1/3Qp3/p5P1/7p/P2P3P/KPn5/2q5 w - -|d6c5 b7b6 c5c7 a7a6 c7c8 a6b5 a3a4 b5a4|b2b3 a4b5 c8c4
IEV6T|2478|Pin|r4rk1/1p1nqppp/p1b5/2bpPp2/3N4/4BN2/PPP3PP/R2Q1R1K w - -|d4f5 e7e6 e3c5 d7c5 f3d4 e6e5 d1g4 c5e4|d4c6 b7c6 f5h6 g8h8 h6f7 f8f7 f1f7
LJ03p|2480|Skewer|3r2k1/pp3pp1/3q3p/8/P3Q3/7P/4R1PK/8 w - -|h2h1 d6d1 e2e1 d1d7 e1f1 g8f8 e4h7 d7a4|f1e1 f7f5 h7h8 f8f7 h8d8
srdqV|2485|Mate in 1|rn1q1r2/p3kp1R/1p2p1P1/3b2b1/3Q4/P1N1P3/1P3PP1/R3K3 w Q -|e1c1 b8c6 d4g4 g5f6 e3e4 f6c3 e4d5 c6e5|g4e6
t0Wgc|2485|Deflection|7k/q1p3p1/2pbQ2P/4p3/1P1PP2P/P7/1B2b2R/5r1K w - -|h1g2 e5d4 h6g7 h8g7 e6e8 d6h2 h4h5 f1f8|h5h6 g7h6 e8f8
dmewz|2485|Double check|r1bq3r/1pp1nk2/p1n1p2B/3pb3/8/2NB4/PPPQ1PPP/R4RK1 w - -|d2g5 d8g8 g5h5 e7g6 f2f4 e5g7 f4f5 h8h6|f5e6 f7e7 h5g5
YJbEq|2488|Discovered attack|3r1nk1/ppq2pp1/2p1rn1p/4N3/2PP1N2/1P4P1/P1Q3PP/3R1RK1 b - -|e6d6 f4e2 f8e6 f1f4 g7g5 f4f6 e6d4 f6f7|d4c2 f7c7 d6d1
TqdbS|2491|Skewer|r1b2rk1/p3qpb1/1np3p1/1p2p1N1/4Pn2/2NBBP2/PPPQ4/2KR3R w - -|d1g1 c8e6 e3f4 e5f4 h1h8 g7h8 d2h2 f7f6|g1h1 f6g5 h2h8 g8f7 h1h7 f7e8 h7e7
ucBO8|2507|Trapped piece|r2q1rk1/p3ppbp/1p1p2p1/3P4/Q1b1P3/2Nn1P2/PP1B2PP/R3R1K1 w - -|a4c4 d3e1 a1e1 d8c8 c4b3 c8c5 g1f1 g7d4|c3e2 a7a5 e1c1 a5a4 b3d3 d4b2 c1c5
sGjUM|2511|Skewer|rq4k1/1b2bpp1/p3p1np/B2rP3/4N3/1P2QN1P/P4PP1/2RR2K1 b - -|g6e5 d1d5 e5f3 e3f3 b7d5 f3e3 b8e5 f2f3|e7g5 e3c3 e5c3 c1c3 d5e4 f3e4 g5d2 c3c4 d2a5
Q2lhP|2513|Hanging piece|r4rk1/1b3ppp/pqnpp3/1p6/4PPn1/PPNB1N1P/2PKQ1P1/R4R2 b - -|g4f6 e4e5 d6e5 f4e5 f6d5 c3d5 e6d5 d3h7|g8h7 f3g5 h7g8 e2h5 b6d4 d2c1 d4a1 c1d2 a1d4
AngO0|2516|Attraction|r4nk1/pp2r1p1/1qb1pp2/3p3Q/3P1P2/2P2R2/PP4PP/R1B3K1 w - -|f3h3 g7g6 h5h8 g8f7 f4f5 e6f5 c1h6 b6d8|h6f8 d8f8 h3h7 f7e8 h8f8 e8f8 h7h8
nuHzm|2516|Discovered attack|rn1q1r2/pp4bk/2p3p1/5b1p/3PBN1P/6P1/PP5K/R1BQ1R2 w - -|d1c2 d8d7 f4h5 f5e4 c2e4 f8f1 h5g7 h7g7|c1h6 g7h6 a1f1 b8a6 f1f6 d7e8 f6e6
yyAB6|2520|Skewer|8/p4ppk/1p1b3p/3Q4/1P1P4/P3B2P/4KPP1/7q b - -|d6h2 d5f7 h1g2 f7f3 g2g6 f3b7 g6c2 e2f3|c2d1 f3e4 d1b1 e4d5 b1h1 d5c4 h1b7
TQGiq|2521|Remove the defender|r3r1k1/7p/1q1p2p1/1ppP1b2/1Pn1N3/5PN1/2Q2BPP/R5K1 w - -|a1b1 c4a3 c2b2 a3b1 e4f6 g8f7 f6h7 b6a6|b2f6 f7g8 g3f5 a6a1 f6g6 g8h8 f2d4 a1d4 f5d4
qYy8k|2522|Hanging piece|8/6p1/pp6/4k2p/2P5/1P2KN2/5P2/8 b - -|e5f5 f3d4 f5g4 d4e6 h5h4 e6g7 h4h3 g7f5|g4f5 e3f3 a6a5 f3g3 f5e4 g3h3 e4f3 h3h4 f3f2
xOnht|2525|Trapped piece|1br2rk1/p4pp1/1p2pn2/3b3p/1P1Q1Pq1/P3PN2/1B2B1PP/2R2RK1 w - -|d4d1 h5h4 b2f6 g7f6 d1e1 h4h3 g2g3 g8g7|c1c8 f8c8 f3h4 g4f5 h4f5
ZseNv|2528|Deflection|3kr3/p1q1n2R/Pp2R2Q/2p1Pp2/2Pp1P2/3P1B2/1P5P/7K b - -|c7d7 f3d5 d7a4 h6h5 a4a1 h1g2 e8g8 g2f2|a1g1 f2e2 g1e3 e2d1 e3d3 d1c1 g8g1 h5d1 g1d1|Back-rank mate
g63Js|2528|Mate in 2|1k1n3r/1p3pbp/3p2pn/1P6/5P2/4BQ2/1q2BKPP/2R5 w - -|f3d5 h6g4 f2g1 g4e3 d5d6 b8a7 c1c8 d8e6|b5b6 b2b6 d6b8
WgCFR|2528|Sacrifice|r2k3r/1p3ppp/p7/4P3/BP3P2/B1b1K3/b5PP/6R1 w - -|g1c1 a8c8 c1d1 d8e7 b4b5 e7e6 d1d6 e6f5|a4c2 f5g4 c2d1 g4h4 d6h6 g7h6 a3e7 f7f6 e7f6
5IPqg|2532|Double check|r2qr1k1/ppp2ppp/2np4/2nN4/2B2P2/1P3R1P/P1pB2P1/Q5K1 w - -|d2c3 c5e6 f4f5 e6g5 f3g3 f7f6 c3f6 g7f6|d5e7 g8g7 g3g5 g7h8 a1f6
8PASJ|2534|Discovered attack|8/1R4bp/p4kp1/5b2/P4PP1/2nP3P/2r5/Q6K b - -|f5d3 g4g5 f6f5 b7g7 d3e4 h1g1 c3e2 g1h2|e2d4 h2g1 d4f3 g1f1 e4d3
cF0kn|2549|Discovered attack|q6k/pb3Qp1/2p4p/3pp3/8/1B1Pb3/PPP3PP/5R1K b - -|e3f4 g2g3 f4e3 f7c7 c6c5 f1f7 b7c6 h2h3|d5d4 h1h2 c6h1 b3d5 h1d5
NbafM|2553|Mate in 2|1qr1k3/6r1/2p5/p1Bp1pPp/1pnPp3/7Q/2P5/2K2R2 w - -|h3h5 e8d7 f1f5 c8g8 h5h6 g7g6 f5f7 d7e6|h6h3 e6f7 h3d7
9pWd5|2555|Skewer|r1b2rk1/ppp2pp1/4pq1p/8/7R/4P3/PPPKQP2/6R1 w - -|h4f4 f8d8 d2c1 f6e7 e2h5 e6e5 h5h6 g7g6|g1h1 f7f5 h6h8 g8f7 h1h7 f7e6 h7e7
Jhw0q|2556|Pin|1r2k2r/p1p1n2p/p2pN2P/3Ppp2/8/1PN1Q3/1qPK4/7R w - -|e3a7 b8b3 a7c7 e5e4 e6g7 e8f7 g7f5 e4e3|d2d1 b2a1 d1e2 a1h1 c7e7
9Og4m|2556|Attraction|r1b1k2r/pppq1pp1/2np1n2/2b1p1Bp/2B1P3/2PP1N1P/PP1N1PP1/R2Q1RK1 b kq -|f6h7 g5h4 g7g5 f3g5 h7g5 h4g5 h8g8 g5h4|g8g2 g1g2 d7h3 g2g1 c8g4
guC07|2564|Sacrifice|3q1k1r/4b1p1/2Q2n1p/1p1n1N1P/3P4/8/1PP2PP1/r1B1R1K1 w - -|c6b5 f8f7 c2c4 d5c7 b5b3 h8e8 b3g3 e7f8|f5h6 g7h6 g3g6
JZkSZ|2567|Sacrifice|8/8/6P1/2pkp2R/1p1p3P/1P1P3K/2P5/6r1 b - -|g1g6 h5g5 g6h6 h3g4 d5e6 h4h5 e6f6 g5g6|h6g6 h5g6 e5e4 d3e4 c5c4 b3c4 d4d3
nwIhg|2570|Back-rank mate|r5k1/ppb3pp/3qpr2/8/2pPQ3/2P1P2R/PP1B2PP/R5K1 b - -|h7h6 e4g4 e6e5 d4e5 d6e5 e3e4 a8f8 d2h6|e5h2 h3h2 c7b6 h6e3 b6e3 g1h1 f6f1 a1f1 f8f1|Back-rank mate
khr0F|2586|Attraction|1r2r1k1/q4p2/1n2P1p1/3n2p1/p1pRN2Q/1pP4P/1P4P1/R5K1 w - -|e6f7 a7f7 e4g5 f7g7 a1f1 a4a3 f1f7 a3b2|f7g7 g8g7 h4h7 g7f6 h7f7 f6e5 f7g6 b2b1q g6b1
nbsfy|2595|Pin|1r4k1/p2p2b1/1q1Npr2/n6Q/2p1BP2/2P4P/P7/R1B3K1 w - -|g1h2 b6d6 c1e3 b8b2 h2h1 a5c6 a1g1 f6f7|e4h7 g8f8 e3c5 d6e7 c5e7
2WyCZ|2599|Skewer|3r1r1k/p4Npp/1p4n1/2pB2q1/4P3/1Q3P2/PP4PP/R4RK1 b - -|f8f7 d5f7 g6f4 f1f2 f4h3 g1f1 h3f2 f1f2|d8d2 f2e1 d2g2
wekrX|2599|Sacrifice|5rk1/1b4pp/2q4r/Rp6/1PpP1p2/N1P1p2P/6P1/3BRQK1 b - -|c6g6 d1f3 b7c8 a5b5 c8h3 a3c4 g6g3 f3d5|h3e6 d5e6 g8h8 c4e3 g3h2 g1f2 f4e3
NNGfb|2603|Mate in 2|r2q1b1r/1b1k1p2/p2p1Pp1/1p4P1/P1p5/2P1B3/1PB3PP/RN1Q2K1 w - -|a4a5 d6d5 d1g4 d7c6 e3b6 d8d7 g4d4 f8d6|d4c4 d6c5 c4c5
dJKJU|2606|Sacrifice|r1b2rk1/3nb1pp/p1pp4/q3ppPP/1p1PP3/5N2/PPPQBP2/1NKR3R w - f6|e4f5 f8f5 e2d3 f5f3 h5h6 e5d4 h6g7 e7g5|d3h7 g8g7 d1g1 g7f6 g1g5 a5g5 h1h6 g5h6 d2h6
XR9eJ|2607|Deflection|2rq1rk1/pp4bp/4p3/1B1pP1pn/8/1P2Q3/PB3PPP/2R1R1K1 b - -|d8e7 b2d4 a7a6 b5e2 h5f4 d4c5 c8c5 c1c5|d5d4 e3d4 f4e2 e1e2 f8d8
dq5gv|2618|In-between move|2q2r2/1p1rnpbk/2P1b1pp/8/3NP3/2P3PP/1B2QPB1/3R1RK1 b - -|b7c6 d4e6 f7e6 e4e5 f8d8 c3c4 c8c7 f2f4|d7d1 f1d1 c7b6 c4c5 d8d1 e2d1 b6b2
CmrrK|2625|Hanging piece|8/5pkp/5bp1/1p6/6NP/1Pn1NPPK/1r6/7R w - -|g4f6 g7f6 h1c1 b2b3 c1c3 b3c3 e3d5 f6e5|d5c3 b5b4 c3a2 b4b3 a2c1 b3b2 c1d3 e5d4 d3b2
g3H5g|2630|Deflection|q1r4k/6p1/4Qp1p/3p4/3B4/5P2/6KP/4R3 b - -|c8c2 g2g3 a8b8 f3f4 b8b3 e1e3 b3b1 d4f6|b1g1 g3h4 g1h2 e6h3 h2f4
sLCq9|2635|In-between move|r2qk2r/1b2bppp/2n2n2/1B6/2Q2P2/5N2/PPP3PP/R1B1K2R b KQkq -|e8g8 b5c6 b7c6 c4c6 d8a5 c1d2 a5h5 e1g1|f8c8 c6b7 h5c5 g1h1 c8b8
16h41|2641|Discovered attack|r5k1/1b3ppp/pqn1p3/1p6/1bp1PP2/2B2NP1/P1P3BP/3Q1R1K w - -|c3g7 g8g7 f3e5 c6e5 f4e5 b6e3 d1g4 g7f8|g4e6 f8g8 f1f7 a8f8 f7f3
OKvEN|2642|Trapped piece|1r1qk2r/pQp1npbp/2Bpp1p1/4P3/3P1P2/7P/PPP3P1/RNB1K2R b KQk -|e8f8 b7a6 b8b6 a6a7 b6c6 e5d6 c6d6 c1e3|e7f5 e3f2 g7d4 f2d4 f5d4 e1g1 d4c2 b1c3 c2a1
vQf4h|2643|Attraction|r1r2k2/4bppp/1q2bN2/4p1P1/1p6/1P1B1P2/P2Q3P/1K1R2R1 w - -|f6h7 f8e8 d3e4 a8a7 h7f6 g7f6 g5g6 f7g6|e4g6 e6f7 g6f7 e8f7 d2d5 f7e8 g1g7
tTh6B|2657|Hanging piece|r2q1rk1/p2pnpbp/b1p1p1p1/8/2P1P3/2N5/PP1BBPPP/2RQK2R w K -|b2b3 a8b8 h2h4 d7d5 e4d5 c6d5 c4d5 e7d5|e2a6 d5c3 c1c3
cULS7|2659|Double check|5rrk/p7/1p6/2p3P1/2Pp2Q1/3q2N1/PP3PK1/R7 w - -|a1h1 h8g7 g4h5 d3g6 h5g4 g6c6 g2g1 f8e8|h1h6 e8e1 g1h2 c6h6 g5h6
byTow|2659|Discovered attack|3q4/6RK/8/5pP1/3P2k1/8/p6r/8 w - -|h7g6 d8d6 g6f7 h2e2 f7g8 e2e8 g8h7 d6f6|g5f6 g4f4 g7a7 f4e4 a7a2
ZiGIE|2660|Trapped piece|6k1/p1r2p1p/1pP3p1/2p5/7P/3P2P1/Pb3PB1/4R1K1 w - -|e1e8 g8g7 e8d8 b2f6 d8d7 f6e5 g2d5 g7f6|d3d4 c5d4 f2f4 e5f4 g3f4 c7d7 c6d7
VQxgY|2663|Pin|r7/pp1brpkp/1n3np1/q7/3N3Q/1BN4P/PP3PP1/2R2RK1 b - -|a5h5 h4f4 a8e8 c1d1 e7e5 g1h2 e5g5 d4f3|g5g4 f4d6 g4g2
jIGBi|2672|Remove the defender|r4rk1/ppp2pbp/2q3p1/3b3n/3P4/P1P2P1P/1PB3P1/RNBQR1K1 b - -|h5g3 c1f4 g3h5 f4h2 f8e8 b1d2 g7h6 c2b3|e8e1 d1e1 a8e8 e1d1 h6d2 d1d2 d5b3
ACvx8|2679|Deflection|2n5/2B3K1/1pp5/p4kp1/P1P2P2/2P5/8/8 w - -|f4g5 f5g5 g7f7 g5f5 f7e8 f5e4 e8d7 e4d3|c4c5 b6c5 c7a5
s28FY|2680|Pin|3b1r2/1b1q2k1/p2p1pp1/1p1P4/3QR3/P6P/1P4PK/3R4 w - -|e4e6 f8f7 d1d3 b7c8 d3g3 d7c7 d4e4 c8e6|e4g6 g7f8 g6g8 f8e7 g3e3 c7c4 e3e6 e7d7 g8f7
ILnQX|2682|Trapped piece|r4k1r/p1q2pp1/1p2p3/1Bn4p/P3PB2/2P3PP/1PQ3K1/4n1R1 w - -|g1e1 c7b7 b2b4 c5d7 f4d6 f8g8 c2d3 h8h6|b5a6 b7c6 b4b5 d7c5 b5c6
t8Mv7|2686|Pin|5rk1/1p3pp1/p2qbb1p/3pN2Q/3P1P2/nPrB4/P5PP/R3R1K1 w - -|e1e3 a3c2 e3g3 c3d3 e5d3 c2a1 h5h6 a1c2|h6f6 g7g6 g3h3 e6h3 f6d6
KfYVB|2687|Kingside attack|r1b2r1k/ppq2p1p/2p2b1N/3p3Q/8/2NP3P/PP3PP1/R4RK1 w - -|a1e1 f6g7 e1e3 c8e6 f1e1 d5d4 e3g3 d4c3|g3g7 c7f4 g2g3 f4f6 g7h7
yQ253|2694|Hanging piece|8/8/8/R4pp1/P7/5PkP/1r4P1/5K2 b - -|b2b1 f1e2 b1b2 e2d3 b2g2 a5f5 g3h3 f5g5|g2g5 d3c4 h3g3 c4b4 g3f4
QHABD|2708|Double check|2kr3r/1ppb2p1/pb3p1n/7p/7P/1BN3B1/PP3PP1/R3RK2 w - -|a1c1 d7c6 b3a4 c6a4 c3a4 b6a5 e1e7 h6f5|c1c7 a5c7 e7c7 c8b8 c7c8 b8a7 g3b8 a7a8 a4b6
pMQM7|2742|Attraction|7r/5k1P/1pb2qpQ/p2p1p2/8/PP6/2B1RPK1/8 w - -|g2g3 d5d4 f2f4 c6e4 c2e4 f5e4 e2e4 f6f5|e4e7 f7e7 h6g7 e7e6 g7h8 f5d3 g3h4 g6g5 h4h5
V09Ib|2757|Deflection|r3k2r/ppp2ppp/8/4p3/3nN3/3P4/PP2QPqP/3RKR2 w kq -|e2h5 d4f3 e1e2 f3h2 d1c1 h2f1 c1c7 g2g6|h5e5 g6e6 e5g7 h8f8 e2f1`
].map(t=>t.split("\n").map(l=>{const [id,r,theme,fen,lead,sol,mate]=l.split("|");return{id,r:+r,theme,mate,fen:fen+" 0 1",lead:lead.split(" "),sol:sol.split(" ")}}));
