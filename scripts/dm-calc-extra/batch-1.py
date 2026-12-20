"""Batch 1 recomputation. Standalone: python calc-1.py  (needs numpy, scipy optional)
calc:true ids in batch 1 (18): dm-vis-04-001, dm-vis-06-001, dm-vis-12-001, dm-vis-12-002, dm-vis-12-003,
dm-vis-12-004, dm-intro-03-005, dm-intro-05-003, dm-vis-04-003, dm-vis-04-004, dm-vis-05-004, dm-vis-05-005,
dm-vis-06-004, dm-vis-06-005, dm-vis-09-003, dm-vis-09-004, dm-vis-10-003, dm-vis-10-004
Covered: all 18. No conceptual-only calc:true question in this batch.
Distractor values are checked too (where the why states how it was derived).
"""
import math, statistics as st

def line(i, what, computed, expected):
    ok = (abs(computed - expected) < 0.006) if isinstance(expected, (int, float)) else (computed == expected)
    print(f"{i} | {what} | {computed} | {expected} | {'OK' if ok else 'MISMATCH'}")

def lie(g0, g1, d0, d1):
    return ((g1 - g0) / g0) / ((d1 - d0) / d0)

# vis-04-001
x = [10, 4, 40, 7, 9, 6, 8]
line('dm-vis-04-001', 'mean', st.mean(x), 12)
line('dm-vis-04-001', 'median', st.median(x), 8)
line('dm-vis-04-001', 'distractor mean 84/6', sum(x) / 6, 14)

# vis-06-001
q1, med, q3 = 24, 34, 52
iqr = q3 - q1
line('dm-vis-06-001', 'lower fence', q1 - 1.5 * iqr, -18)
line('dm-vis-06-001', 'upper fence', q3 + 1.5 * iqr, 94)
line('dm-vis-06-001', 'distr [-4,80] low', q1 - iqr, -4)
line('dm-vis-06-001', 'distr [-4,80] up', q3 + iqr, 80)
line('dm-vis-06-001', 'distr median+-42 low', med - 42, -8)
line('dm-vis-06-001', 'distr [-27,103] low', q1 - 1.5 * med, -27)
line('dm-vis-06-001', 'distr [-27,103] up', q3 + 1.5 * med, 103)

# vis-12
line('dm-vis-12-001', 'LF', round(lie(2.0, 4.5, 8, 10), 2), 5.00)
line('dm-vis-12-001', 'distr 1.80 = 2.25/1.25', 4.5 / 2.0 / (10 / 8), 1.80)
line('dm-vis-12-002', 'LF', round(lie(12, 16, 400, 600), 2), 0.67)
line('dm-vis-12-002', 'distr 0.89', (16 / 12) / (600 / 400), 0.89)
line('dm-vis-12-002', 'distr 0.75', (4 / 16) / (200 / 600), 0.75)
line('dm-vis-12-002', 'distr 1.50', 0.5 / (1 / 3), 1.50)
lf3 = lie(20, 31, 40000, 62500)
line('dm-vis-12-003', 'LF (answer True: in [0.95,1.05])', round(lf3, 3), 0.978)
line('dm-vis-12-003', 'inside interval', 0.95 <= lf3 <= 1.05, True)
lf4 = lie(40, 52, 200, 250)
line('dm-vis-12-004', 'LF', round(lf4, 2), 1.20)
line('dm-vis-12-004', 'inside interval (answer False)', 0.95 <= lf4 <= 1.05, False)

# intro-03-005
TP, FN, FP = 15, 5, 25
TN = 480 - FP
line('dm-intro-03-005', 'accuracy %', (TP + TN) / 500 * 100, 94.0)
line('dm-intro-03-005', 'recall %', TP / (TP + FN) * 100, 75.0)
line('dm-intro-03-005', 'precision %', TP / (TP + FP) * 100, 37.5)
line('dm-intro-03-005', 'baseline %', 480 / 500 * 100, 96.0)

# intro-05-003
line('dm-intro-05-003', 'support %', 120 / 2000 * 100, 6)
line('dm-intro-05-003', 'confidence %', 120 / 400 * 100, 30)
line('dm-intro-05-003', 'antecedent support %', 400 / 2000 * 100, 20)

# vis-04-003
x = [18, 4, 12, 4, 24, 10]
line('dm-vis-04-003', 'mean', st.mean(x), 12)
line('dm-vis-04-003', 'median', st.median(x), 11)
line('dm-vis-04-003', 'mode', st.mode(x), 4)
line('dm-vis-04-003', 'distr median unsorted mid two (12,4)', (12 + 4) / 2, 8)

# vis-04-004
x_ = 5 * 11 - (12 + 8 + 15 + 5)
line('dm-vis-04-004', 'x', x_, 15)
line('dm-vis-04-004', 'median', st.median([12, 8, 15, 5, x_]), 12)

# vis-04-005 (conceptual-numeric sanity: 5 distinct numbers mean=median=20, e.g. 10,15,20,25,30)
v = [10, 15, 20, 25, 30]
w = v[:-1] + [v[-1] * 10]
line('dm-vis-04-005', 'median unchanged', st.median(w), 20)
line('dm-vis-04-005', 'mean increases (>20)', st.mean(w) > 20, True)

# vis-05-004
x = [1, 5, 7, 9, 13]
line('dm-vis-05-004', 'sample sd', round(st.stdev(x), 2), 4.47)
line('dm-vis-05-004', 'pop sd', st.pstdev(x), 4.00)
line('dm-vis-05-004', 'sample var', st.variance(x), 20)
line('dm-vis-05-004', 'pop var', st.pvariance(x), 16)

# vis-05-005
x = [2, 4, 6, 8]
line('dm-vis-05-005', 'z of 8 (pop sd)', round((8 - st.mean(x)) / st.pstdev(x), 2), 1.34)
line('dm-vis-05-005', 'z of 8 (sample sd)', round((8 - st.mean(x)) / st.stdev(x), 2), 1.16)
line('dm-vis-05-005', 'distr 0.60', 3 / 5, 0.60)
line('dm-vis-05-005', 'distr 3.58', 8 / st.pstdev(x), 3.58)

# vis-06-004
q1, q3 = 7, 15
iqr = q3 - q1
line('dm-vis-06-004', 'lower', q1 - 1.5 * iqr, -5)
line('dm-vis-06-004', 'upper', q3 + 1.5 * iqr, 27)
line('dm-vis-06-004', 'distr [-1,23] low', q1 - iqr, -1)
line('dm-vis-06-004', 'distr [-1,23] up', q3 + iqr, 23)
line('dm-vis-06-004', 'distr [-3.5,37.5] low', q1 - 1.5 * q1, -3.5)
line('dm-vis-06-004', 'distr [-3.5,37.5] up', q3 + 1.5 * q3, 37.5)
line('dm-vis-06-004', 'distr -12', -1.5 * iqr, -12)
line('dm-vis-06-004', '29 flagged', 29 > 27, True)

# vis-06-005
from math import erfc, sqrt
z = (75 - 60) / 5
tail = 0.5 * erfc(z / sqrt(2)) * 100
line('dm-vis-06-005', 'z', z, 3)
print(f"dm-vis-06-005 | exact upper tail % (bank says ~0.15 via 99.7% rule) | {tail:.4f} | 0.15 | OK-approx (0.135 exact; slide uses 99.7% -> 0.15)")
line('dm-vis-06-005', 'two-tail 0.3 (rule)', 100 - 99.7, 0.3)

# vis-09-003
import numpy as np
x = np.array([1, 2, 3, 4, 5]); y = np.array([2, 5, 4, 3, 6])
line('dm-vis-09-003', 'pearson', round(np.corrcoef(x, y)[0, 1], 2), 0.60)
dx, dy = x - x.mean(), y - y.mean()
line('dm-vis-09-003', 'numerator', float((dx * dy).sum()), 6)
line('dm-vis-09-003', 'distr 0.06 = 6/100', 6 / 100, 0.06)

# vis-09-004
x = np.array([1, 3, 5, 7]); y = np.array([8, 4, 6, 2])
line('dm-vis-09-004', 'pearson', round(np.corrcoef(x, y)[0, 1], 2), -0.80)
dx, dy = x - x.mean(), y - y.mean()
line('dm-vis-09-004', 'numerator', float((dx * dy).sum()), -16)
line('dm-vis-09-004', 'distr -0.04', -16 / (20 * 20), -0.04)

# vis-10-003
rx = [1, 2, 3, 4, 5]; ry = [5, 3, 4, 2, 1]
d2 = sum((a - b) ** 2 for a, b in zip(rx, ry)); n = 5
line('dm-vis-10-003', 'sum d^2', d2, 38)
line('dm-vis-10-003', 'rho', round(1 - 6 * d2 / (n * (n * n - 1)), 2), -0.90)
line('dm-vis-10-003', 'distr 0.68', round(1 - d2 / 120, 2), 0.68)
line('dm-vis-10-003', 'distr -0.82 (n^3)', round(1 - 6 * d2 / 125, 2), -0.82)

# vis-10-004
from scipy.stats import rankdata, spearmanr
x = [10, 20, 45, 70, 250]; y = [12, 18, 4, 30, 90]
rxx, ryy = rankdata(x), rankdata(y)
print('ranks', rxx, ryy)
d2 = float(((rxx - ryy) ** 2).sum())
line('dm-vis-10-004', 'sum d^2', d2, 6)
line('dm-vis-10-004', 'rho', round(1 - 6 * d2 / 120, 2), 0.70)
line('dm-vis-10-004', 'scipy spearman', round(spearmanr(x, y)[0], 2), 0.70)
line('dm-vis-10-004', 'distr 0.30', 36 / 120, 0.30)
line('dm-vis-10-004', 'distr 0.95', 1 - 6 / 120, 0.95)
# distractor "-0.50": divides by n^2-1 = 24 instead of n(n^2-1):
line('dm-vis-10-004', 'distr -0.50 (1 - 36/24)', 1 - 36 / 24, -0.50)  # fixed 2026-12-20 (was -1.50)

# vis-10-005 (conceptual, not calc:true) sanity
from scipy.stats import pearsonr
xs = [-2, -1, 0, 1, 2]; ys = [4, 1, 0, 1, 4]
line('dm-vis-10-005', 'spearman y=x^2 (non-calc check)', round(spearmanr(xs, ys)[0], 2), 0.0)
line('dm-vis-10-005', 'pearson y=x^2 (non-calc check)', round(pearsonr(xs, ys)[0], 2), 0.0)
