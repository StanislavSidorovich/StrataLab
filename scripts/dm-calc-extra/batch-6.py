# Batch 6: calc questions on HDBSCAN, evaluation measures, k-distance plot, new points, semi-supervised learning,
# batch SOM, spectral clustering, clustering choice, visual outputs, missing values, RFM segments and rule checks.
# Numbers are copied from the question stems; each line ends OK or MISMATCH.
import math
import numpy as np


def line(q, what, computed, expected):
    if isinstance(computed, float):
        ok = abs(computed - expected) < 1e-9
        computed = round(computed, 4)
    else:
        ok = computed == expected
    print(f"{q} | {what} | {computed} | {expected} | {'OK' if ok else 'MISMATCH'}")


# density
line('dm-dbscan-03-002', 'k = minPts - 1, minPts = 2 x 5', 2 * 5 - 1, 9)
kd = [0.42, 0.46, 0.49, 0.51, 0.55, 0.58, 0.60, 1.25, 1.60, 2.05]
gap = max(range(9), key=lambda i: kd[i + 1] - kd[i])
line('dm-dbscan-03-003', '0.90 lies in the widest gap', kd[gap] < 0.90 < kd[gap + 1], True)
line('dm-hdbscan-01-002', 'mutual reachability', max(1.4, 2.6, 1.9), 2.6)
line('dm-hdbscan-01-003', 'children beat parent', 0.95 + 0.85 > 1.40, True)
line('dm-hdbscan-01-003', 'membership', 0.60 / 0.80, 0.75)
line('dm-hdbscan-01-004', 'stability', (0.40 - 0.20) + 4 * (0.70 - 0.20), 2.2)

# evaluation
line('dm-eval-05-002', 'CH', (120 / 2) / (36 / 9), 15.0)
x = [np.array([2, 4, 4, 6]), np.array([10, 12, 12, 14])]
mean = np.concatenate(x).mean()
between = sum(len(c) * (c.mean() - mean) ** 2 for c in x)
within = sum(((c - c.mean()) ** 2).sum() for c in x)
line('dm-eval-05-004', 'CH', float((between / 1) / (within / 6)), 48.0)
line('dm-eval-06-002', 'DB', (0.8 + 1.2) / math.dist((1, 2), (4, 6)), 0.4)
R = {(1, 2): 0.6, (1, 3): 0.2, (2, 3): 0.3}
line('dm-eval-06-003', 'DB', sum(max(v for p, v in R.items() if i in p) for i in (1, 2, 3)) / 3, 0.5)


def validity(spars, sep):
    return (sep - spars) / max(sep, spars)


line('dm-eval-07-002', 'DBCV', 10 / 20 * validity(1.5, 6.0) + 6 / 20 * validity(3.0, 6.0), 0.525)
line('dm-eval-07-004', 'V(C)', validity(4.0, 2.0), -0.5)
pairs = lambda v: sum(math.comb(int(n), 2) for n in v)


def ari(index, a, b, total):
    expected = a * b / total
    return (index - expected) / ((a + b) / 2 - expected)


T = np.array([[5, 1], [0, 3]])
line('dm-eval-08-002', 'ARI', round(ari(pairs(T.ravel()), pairs(T.sum(1)), pairs(T.sum(0)), math.comb(9, 2)), 2), 0.56)
line('dm-eval-08-004', 'ARI', ari(3, 12, 12, 36), -0.125)
k3, k4 = [0.94, 0.90, 0.86, 0.92, 0.88], [0.92, 0.62, 0.74, 0.88, 0.64]
line('dm-eval-09-002', 'mean K=3', float(np.mean(k3)), 0.9)
line('dm-eval-09-002', 'mean K=4', float(np.mean(k4)), 0.76)
line('dm-eval-09-002', 'share K=4 below 0.80', sum(v < 0.8 for v in k4) / 5, 0.6)
line('dm-eval-10-002', 'X better on all three', 0.58 > 0.42 and 410 > 355 and 0.68 < 0.95, True)

# new points, semi- and self-supervised
core = {'P1': ((3.0, 2.0), 1), 'P3': ((5.6, 2.8), 2)}
line('dm-sup-04-002', 'core points within eps', [c for p, c in core.values() if math.dist(p, (5.0, 2.0)) <= 1.5], [2])
line('dm-sup-04-003', 'tree rule', 'C' if 95 > 120 else ('B' if 6 > 4 else 'A'), 'B')
spread = np.mean([(1, 0), (1, 0), (0, 1)], axis=0)
line('dm-sup-05-002', 'churn share', round(float(spread[0]), 2), 0.67)
p = dict(A=0.95, B=0.72, C=0.04, D=0.58)
line('dm-sup-05-003', 'confidence >= 0.90', [k for k, v in p.items() if max(v, 1 - v) >= 0.90], ['A', 'C'])
line('dm-sup-06-004', 'labels used to pre-train', 0, 0)

# batch SOM
line('dm-som-08-002', 'weight of one feature', 0.5 ** 2, 0.25)
line('dm-som-08-002', 'weight of four', 4 * 0.5 ** 2, 1.0)
U = {'U1': (1.5, 3.0, -1.0), 'U2': (2.0, -0.5, 0.0), 'U3': (0.0, 0.0, -1.0)}
bmu = min(U, key=lambda u: (U[u][0] - 2.0) ** 2 + (U[u][2] + 1.0) ** 2)
line('dm-som-08-003', 'BMU', bmu, 'U1')
line('dm-som-08-003', 'estimate', U[bmu][1], 3.0)
line('dm-som-08-004', 'share of A', 2 ** 2 / (2 ** 2 + 1 + 1), 4 / 6)
line('dm-som-09-001', 'units 5 x sqrt(n)', 5 * math.sqrt(900), 150.0)
line('dm-som-09-003', 'units', 5 * math.sqrt(100), 50.0)
line('dm-som-09-003', 'side ratio', math.sqrt(9.0 / 1.0), 3.0)
munits, ratio = 5 * math.sqrt(1600), math.sqrt(4.5 / 2.0)
short = round(math.sqrt(munits / ratio * 0.866))
line('dm-som-09-004', 'grid', (short, round(munits / short)), (11, 18))
line('dm-som-10-003', 'w1', (1.0 * (2 + 6) + 0.5 * 10) / (1.0 * 2 + 0.5), 5.2)

# spectral clustering
P = [(0, 0), (0, 3), (4, 0), (4, 3)]
line('dm-spect-01-002', 'edges', sum(math.dist(a, b) < 3.5 for i, a in enumerate(P) for b in P[i + 1:]), 2)
line('dm-spect-01-003', 'w', round(math.exp(-0.5 * 2 ** 2), 2), 0.14)
W = np.array([[0, 1, 1, 0], [1, 0, 1, 0], [1, 1, 0, 1], [0, 0, 1, 0]])
line('dm-spect-02-002', 'row C of D - W', (np.diag(W.sum(1)) - W)[2].tolist(), [-1, -1, 3, -1])
E = [(0, 1, 2), (1, 2, 1), (2, 3, 2)]
cut = lambda v: sum(w * (v[i] - v[j]) ** 2 for i, j, w in E)
line('dm-spect-02-003', 'x cost', cut((1, 1, -1, -1)), 4)
line('dm-spect-02-003', 'y cost', cut((1, -1, -1, -1)), 8)

# clustering choice, outputs, data checks
line('dm-clust-10-003', 'pairs', math.comb(2000, 2), 1999000)
line('dm-clust-10-003', 'one k-means pass', 2000 * 4, 8000)


def sse_and_gap(groups):
    means = [sum(g) / len(g) for g in groups]
    sse = sum((v - m) ** 2 for g, m in zip(groups, means) for v in g)
    return sse, min(abs(a - b) for i, a in enumerate(means) for b in means[i + 1:])


line('dm-clust-10-004', 'SSE and gap, k=2', sse_and_gap([[2, 4], [10, 12]]), (4.0, 8.0))
line('dm-clust-10-004', 'SSE and gap, k=3', sse_and_gap([[2], [4], [10, 12]]), (2.0, 2.0))
S = {'S2': (0.18, 0.10), 'S3': (2.40, 0.91)}
line('dm-vis-15-004', 'typical in cluster 2', min(S, key=lambda s: S[s][0]), 'S2')
line('dm-vis-15-004', 'review first', max({'S1': 0.12, 'S2': 0.10, 'S3': 0.91, 'S4': 0.45}.items(), key=lambda t: t[1])[0], 'S3')
bills = [40, 50, 60, 50]
line('dm-prep-15-003', 'mean shift', float(np.mean(bills + [999]) - np.mean(bills)), 189.8)
line('dm-prep-15-003', 'median with sentinel', float(np.median(bills + [999])), 50.0)


def segment(r, f):
    if r == 5 and f >= 4:
        return 'Champions'
    if r in (3, 4) and f >= 4:
        return 'Loyal Customers'
    if r >= 4 and f in (2, 3):
        return 'Potential Loyalists'
    if r == 5 and f == 1:
        return 'New Customers'
    if r == 4 and f == 1:
        return 'Promising'
    if r == 3 and f == 3:
        return 'Need Attention'
    if r == 3:
        return 'About to sleep'
    if f == 5:
        return "Can't lose them"
    return 'At risk' if f >= 3 else 'Hibernating'


line('dm-rfm-05-001', '(4, 1)', segment(4, 1), 'Promising')
line('dm-rfm-05-002', 'four readers', [segment(*s) for s in [(5, 5), (3, 4), (3, 2), (1, 3)]],
     ['Champions', 'Loyal Customers', 'About to sleep', 'At risk'])
C = dict(C1=(5, 2), C2=(4, 5), C3=(3, 3), C4=(5, 1), C5=(2, 5))
line('dm-rfm-05-004', 'loyal and new', [k for k, v in C.items() if segment(*v) in ('Loyal Customers', 'New Customers')], ['C2', 'C4'])
line('dm-assoc-09-002', 'support %', 8 / 20000 * 100, 0.04)
line('dm-assoc-09-002', 'confidence', 8 / 10, 0.8)
line('dm-assoc-09-002', 'lift', round((8 / 10) / (20 / 20000), 6), 800.0)
rules = {'R1': (5.0, 4.2, 'trivial'), 'R2': (6.0, 2.6, ''), 'R3': (0.08, 40, ''), 'R4': (12.0, 0.9, '')}
line('dm-assoc-09-004', 'not trivial, enough support, lift > 1',
     [k for k, (s, lift, note) in rules.items() if note != 'trivial' and s >= 1 and lift > 1], ['R2'])
