"""Batch 3 calc re-check. calc:true ids (22), all covered:
dm-rfm-01-001, dm-rfm-01-002, dm-rfm-02-001, dm-rfm-03-001, dm-rfm-03-002, dm-rfm-03-006,
dm-assoc-002, -003, -005, -006, -007, -008, -010, -011,
dm-assoc-02-005, -02-006, -04-013, -05-015, -05-016, -06-016, -06-017, -07-018
No conceptual-only calc:true item (all have arithmetic).
Also re-verified the table totals of calc:false essay dm-rfm-03-007 at the end.
"""
from fractions import Fraction as F
import math

def line(i, what, got, exp):
    ok = "OK" if (abs(got - exp) < 1e-9 if isinstance(got, (int, float)) and isinstance(exp, (int, float)) else got == exp) else "MISMATCH"
    print(f"{i} | {what} | {got} | {exp} | {ok}")

def r2(x):  # round half up to 2 dp
    return math.floor(x * 100 + 0.5 + 1e-9) / 100

# rfm-01-001
line("dm-rfm-01-001", "Leverage C", r2((42000 / 100000) / (120 / 1000)), 3.50)
# rfm-01-002 (BER = cost / margin; definition not in slides, standard)
line("dm-rfm-01-002", "BER", 1.5 / 25.0, 0.06)

# rfm-02-001
rec = {"C1": 4, "C2": 18, "C3": 9, "C4": 42, "C5": 27}
frq = {"C1": 14, "C2": 9, "C3": 22, "C4": 5, "C5": 11}
mon = {"C1": 290, "C2": 980, "C3": 610, "C4": 150, "C5": 420}
def score(d, best_high):
    order = sorted(d, key=lambda k: d[k], reverse=not best_high)  # first = worst
    # best gets 5
    order = sorted(d, key=lambda k: d[k], reverse=best_high)       # first = best
    return {k: 5 - i for i, k in enumerate(order)}
R = score(rec, False); Fq = score(frq, True); M = score(mon, True)
line("dm-rfm-02-001", "RFM avg C1", r2((R["C1"] + Fq["C1"] + M["C1"]) / 3), 3.67)
print("   R,F,M of C1 =", R["C1"], Fq["C1"], M["C1"])

# rfm-03-001
mat = {"New": [0, 600, 300, 100], "Low": [400, 1100, 400, 100], "Medium": [200, 300, 1200, 300], "High": [100, 50, 250, 1600]}
tot = {k: sum(v) for k, v in mat.items()}
line("dm-rfm-03-001", "High row total", tot["High"], 2000)
line("dm-rfm-03-001", "retention High", 1600 / tot["High"], 0.80)
line("dm-rfm-03-001", "churn High", 100 / tot["High"], 0.05)
cols = [sum(mat[k][j] for k in mat) for j in range(4)]
line("dm-rfm-03-001", "col totals", cols, [700, 2050, 2150, 2100])
line("dm-rfm-03-001", "grand", sum(tot.values()), 7000)
line("dm-rfm-03-001", "distractor 1600/2100", round(1600 / 2100 * 100, 1), 76.2)
line("dm-rfm-03-001", "distractor 100/700", round(100 / 700 * 100, 1), 14.3)
line("dm-rfm-03-001", "distractor 1600/7000", round(1600 / 7000 * 100, 1), 22.9)

# rfm-03-002
m2 = {"New": [0, 420, 180, 50], "Basic": [310, 840, 210, 40], "Pro": [140, 160, 950, 150], "Ent": [90, 30, 190, 1090]}
rt = {k: sum(v) for k, v in m2.items()}
ct = [sum(m2[k][j] for k in m2) for j in range(4)]
line("dm-rfm-03-002", "row totals", [rt[k] for k in m2], [650, 1400, 1400, 1400])
line("dm-rfm-03-002", "col totals", ct, [540, 1450, 1530, 1330])
line("dm-rfm-03-002", "net base", rt["New"] - ct[0], 110)
ent_in = 50 + 40 + 150; ent_out = 90 + 30 + 190
line("dm-rfm-03-002", "Enterprise net", ent_in - ent_out, -70)
line("dm-rfm-03-002", "Ent net via totals", ct[3] - rt["Ent"], -70)
line("dm-rfm-03-002", "distractor -40", 50 - 90, -40)

# rfm-03-006
m3 = {"New": [0, 280, 120, 40], "Low": [200, 620, 150, 30], "Mid": [110, 140, 670, 80], "Top": [50, 20, 130, 800]}
rt3 = {k: sum(v) for k, v in m3.items()}
ct3 = [sum(m3[k][j] for k in m3) for j in range(4)]
line("dm-rfm-03-006", "row totals", [rt3[k] for k in m3], [440, 1000, 1000, 1000])
line("dm-rfm-03-006", "col totals", ct3, [360, 1060, 1070, 950])
line("dm-rfm-03-006", "Top retention", 800 / 1000, 0.80)
line("dm-rfm-03-006", "Top net", (40 + 30 + 80) - (50 + 20 + 130), -50)
line("dm-rfm-03-006", "claim True?", True, True)

# assoc-002
T = [{"Novel","Pen"},{"Pen","Map"},{"Novel","Pen","Mug"},{"Novel","Map"},{"Novel","Pen","Map"},{"Pen","Mug"},{"Map","Mug"},{"Novel","Mug"},{"Pen","Map","Mug"},{"Novel","Pen"}]
def cnt(T, s): return sum(1 for t in T if set(s) <= t)
line("dm-assoc-002", "Support(Novel->Map)", cnt(T, {"Novel","Map"}) / 10, 0.20)
line("dm-assoc-002", "distr Conf(Map->Novel)", cnt(T, {"Novel","Map"}) / cnt(T, {"Map"}), 0.40)
line("dm-assoc-002", "distr Sup(Map)", cnt(T, {"Map"}) / 10, 0.50)
line("dm-assoc-002", "distr Sup(Novel)", cnt(T, {"Novel"}) / 10, 0.60)

# assoc-003
T = [{"Leash","Treats"},{"Collar","Bowl"},{"Leash","Bowl","Treats"},{"Leash","Collar"},{"Treats","Toy"},{"Leash","Treats","Toy"},{"Bowl","Toy"},{"Collar","Treats"}]
line("dm-assoc-003", "Support(Leash->Treats)", cnt(T, {"Leash","Treats"}) / 8, 0.375)
line("dm-assoc-003", "Conf (the 0.75)", cnt(T, {"Leash","Treats"}) / cnt(T, {"Leash"}), 0.75)
line("dm-assoc-003", "answer false (0.375 != 0.75)", cnt(T, {"Leash","Treats"}) / 8 == 0.75, False)

# assoc-005
line("dm-assoc-005", "Conf Router->Cable", 24000 / 120000, 0.20)
line("dm-assoc-005", "distr 6%", 24000 / 400000, 0.06)
line("dm-assoc-005", "distr 15%", 60000 / 400000, 0.15)
line("dm-assoc-005", "distr 40%", 24000 / 60000, 0.40)
# assoc-006
line("dm-assoc-006", "Conf", 18000 / 50000, 0.36)
line("dm-assoc-006", "distr .24", 18000 / 75000, 0.24)
line("dm-assoc-006", "distr .09", 18000 / 200000, 0.09)
line("dm-assoc-006", "distr .25", 50000 / 200000, 0.25)
# assoc-007
T = [{"Racket","Balls","Grip"},{"Racket","Shoes"},{"Racket","Balls","Bag"},{"Balls","Grip"},{"Racket","Balls","Grip","Bag"},{"Racket","Shoes"},{"Racket","Balls"},{"Shoes","Bag"},{"Racket","Balls","Grip"},{"Balls","Shoes"}]
line("dm-assoc-007", "Conf({R,B}->G)", cnt(T, {"Racket","Balls","Grip"}) / cnt(T, {"Racket","Balls"}), 0.60)
line("dm-assoc-007", "distr .30", cnt(T, {"Racket","Balls","Grip"}) / 10, 0.30)
line("dm-assoc-007", "distr .75", cnt(T, {"Racket","Balls","Grip"}) / cnt(T, {"Grip"}), 0.75)
line("dm-assoc-007", "distr .50", cnt(T, {"Racket","Balls"}) / 10, 0.50)
# assoc-008
T = [{"Notebook","Pen"},{"Folder","Marker"},{"Notebook","Pen","Folder"},{"Notebook","Marker"},{"Pen","Folder"},{"Notebook","Pen","Marker"},{"Notebook","Folder"},{"Pen","Marker"}]
line("dm-assoc-008", "Conf(Notebook->Pen)", cnt(T, {"Notebook","Pen"}) / cnt(T, {"Notebook"}), 0.60)
# assoc-010
line("dm-assoc-010", "ExpConf", 1250 / 5000, 0.25)
line("dm-assoc-010", "Conf", 500 / 1000, 0.50)
line("dm-assoc-010", "Lift", (500 / 1000) / (1250 / 5000), 2.00)
line("dm-assoc-010", "distr lift 2.5", 0.5 / 0.2, 2.5)
# assoc-011
line("dm-assoc-011", "Lift", 0.12 / (0.50 * 0.30), 0.80)
line("dm-assoc-011", "distr 1.25", 0.15 / 0.12, 1.25)
line("dm-assoc-011", "distr .24", 0.12 / 0.5, 0.24)
line("dm-assoc-011", "distr .40", 0.12 / 0.3, 0.40)

# assoc-02-005
line("dm-assoc-02-005", "Support", 64 / 800, 0.08)
line("dm-assoc-02-005", "distr .32/.25/.40", [64/200, 200/800, 64/160], [0.32, 0.25, 0.40])
# assoc-02-006
line("dm-assoc-02-006", "n", 120 + 80 + 50 + 250, 500)
line("dm-assoc-02-006", "Support", 50 / 500, 0.10)
line("dm-assoc-02-006", "distr .29,.20,.34", [r2(50/170), 50/250, 170/500], [0.29, 0.20, 0.34])
# assoc-04-013
c = 270 / 500; e = 1200 / 2000
line("dm-assoc-04-013", "Conf", c, 0.54)
line("dm-assoc-04-013", "ExpConf(Pastry)", e, 0.60)
line("dm-assoc-04-013", "Lift", r2(c / e), 0.90)
line("dm-assoc-04-013", "distr 2.16", r2(c / (500 / 2000)), 2.16)
line("dm-assoc-04-013", "distr 0.38", r2((270 / 1200) / e), 0.38)
line("dm-assoc-04-013", "distr 1.11", r2(e / c), 1.11)
# assoc-05-015
n = 200
for name, fa, fab, ok in [("A->B", 40, 28, False), ("C->D", 80, 48, False), ("E->F", 50, 36, True), ("G->H", 60, 24, False)]:
    valid = fab / n >= 0.15 and fab / fa >= 0.65
    line("dm-assoc-05-015", f"{name} sup={fab/n:.3f} conf={fab/fa:.3f} valid", valid, ok)
# assoc-05-016
n = 250
need = max(math.ceil(0.12 * n - 1e-9), math.ceil(0.75 * 45 - 1e-9))
line("dm-assoc-05-016", "min count", need, 34)
line("dm-assoc-05-016", "33 fails conf", 33 / 45 >= 0.75, False)
line("dm-assoc-05-016", "30 conf", r2(30 / 45), 0.67)
# assoc-06-016
line("dm-assoc-06-016", "max support", r2(min(90, 140, 72) / 400), 0.18)
line("dm-assoc-06-016", "distr .23/.35/.25", [r2(90/400), r2(140/400), r2((90+140+72)/3/400)], [0.23, 0.35, 0.25])
# assoc-06-017
line("dm-assoc-06-017", "min frq(Bread,Butter)", round(0.18 * 500), 90)
# assoc-07-018
T = [{"A","B","C"},{"A","B","C"},{"A","B","C","D"},{"A","B","D"},{"B","D"},{"A","D"}]
items = "ABCD"
L2 = {frozenset(p) for p in __import__("itertools").combinations(items, 2) if cnt(T, p) >= 3}
line("dm-assoc-07-018", "L2 equals stem", sorted(map(sorted, L2)), sorted(map(sorted, [["A","B"],["A","C"],["A","D"],["B","C"],["B","D"]])))
cands = set()
L2s = sorted(sorted(x) for x in L2)
for a in L2s:
    for b in L2s:
        if a[0] == b[0] and a[1] < b[1]:
            cands.add(frozenset(a + [b[1]]))
C3 = {c for c in cands if all(frozenset(s) in L2 for s in __import__("itertools").combinations(sorted(c), 2))}
line("dm-assoc-07-018", "|C3| (after prune)", len(C3), 2)
L3 = {c for c in C3 if cnt(T, c) >= 3}
line("dm-assoc-07-018", "|L3|", len(L3), 1)

# rfm-03-007 (calc:false essay, numbers verified anyway)
rows = {"New": [0,4200,1900,900], "<Q2": [3400,5600,2100,400], "mid": [1600,2200,7400,1800], "top": [700,500,2600,11700]}
rts = {k: sum(v) for k, v in rows.items()}
cts = [sum(rows[k][j] for k in rows) for j in range(4)]
line("dm-rfm-03-007", "row totals", [rts[k] for k in rows], [7000, 11500, 13000, 15500])
line("dm-rfm-03-007", "col totals", cts, [5700, 12500, 14000, 14800])
line("dm-rfm-03-007", "net base", 7000 - 5700, 1300)
line("dm-rfm-03-007", "top retention %", round(11700 / 15500 * 100, 1), 75.5)
line("dm-rfm-03-007", "top net", 14800 - 15500, -700)
line("dm-rfm-03-007", "low churn %", round(3400 / 11500 * 100, 1), 29.6)
line("dm-rfm-03-007", "m %", round(700 / 15500 * 100, 1), 4.5)
