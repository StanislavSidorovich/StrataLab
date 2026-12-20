"""Figures of the Data Mining exam bank (src/data/examBanks/dm-figures.bank.json): our own synthetic data, fixed seeds.

Run (from the lab folder; any Python with numpy, scipy, matplotlib and scikit-learn works, the research venv has them):
    ../research/exam-bank/out/dm-code/.venv/Scripts/python.exe scripts/dm-figures.py        (Windows)
    python scripts/dm-figures.py [figure-name ...]
It writes public/figures/dm/*.svg (commit them) and prints the facts each picture shows. Every fact the answer key of a
question depends on is asserted below (ANSWER_KEY), so if a library update or a changed seed moves a picture away from the
key, the script stops. To add a figure: write a function `fig_<name>() -> facts`, assert what the question needs, call
`save(fig, '<name>')`, add it to FIGURES and its key to ANSWER_KEY, then reference `figures/dm/<name>.svg` from a
question's `figure` in the bank. Never trace a past exam's figure: data and layout are ours.
A figure with a colour scale (imshow with a colormap) is declared in scripts/dm-figures-colours.json: which colormap, and
which end the texts may call high (bright/dark, red/blue). colour_check() asserts the drawn colormap matches, and
npm run bank:check fails when a question's text pairs a colour with the opposite meaning (src/core/figureColours.ts).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Circle
from scipy import ndimage
from scipy.cluster.hierarchy import dendrogram, fcluster, linkage
from scipy.stats import spearmanr
from sklearn.cluster import DBSCAN, KMeans
from sklearn.datasets import make_blobs, make_moons
from sklearn.metrics import silhouette_samples, silhouette_score
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier

OUT = Path(__file__).resolve().parent.parent / 'public' / 'figures' / 'dm'
# RED is a plain red (the texts say "red point P", "dashed red line"); Okabe-Ito vermilion read as orange next to ORANGE
BLUE, ORANGE, GREEN, RED, GREY = '#0072B2', '#E69F00', '#009E73', '#D62728', '#6b7280'
COLOUR_TEXT = json.loads((Path(__file__).resolve().parent / 'dm-figures-colours.json').read_text(encoding='utf-8'))['figures']
COLOUR_CHECKED: set[str] = set()

plt.rcParams.update({
    'svg.fonttype': 'none', 'svg.hashsalt': 'quaera-dm', 'font.family': 'sans-serif', 'font.size': 12,
    'axes.titlesize': 13, 'axes.titleweight': 'bold', 'axes.spines.top': False, 'axes.spines.right': False,
    'figure.facecolor': 'white', 'axes.facecolor': 'white', 'savefig.facecolor': 'white',
})

# What each question of the bank relies on (topic in the comment). Asserted below, figure by figure.
ANSWER_KEY = {
    'knn-panels': {'k_of_panel': {'A': 15, 'B': 1, 'C': 120}},          # sup-03: A smooth curve, B ragged with islands (k=1), C almost straight (k=120)
    'knn-curve': {'best_k_band': (6, 20)},                               # sup-03: test accuracy peaks for k between 6 and 20
    'som-umatrix-hits': {'clusters': 3},                                 # som-06: three valleys; empty nodes sit on ridges
    'som-planes': {'negative': ('x1', 'x2'), 'unrelated': 'x3'},         # som-06: x1 and x2 planes are mirror images
    'scatter-outlier': {'outlier_label': 'P', 'clusters': 3},            # clust-02
    'corr-panels': {'A': 'r about -0.85', 'B': 'U-shape, r about 0', 'C': 'no relation', 'D': 'r about +0.9'},  # vis-09
    'corr-leverage': {'with_r_min': 0.6, 'without_r_max': 0.3},          # vis-09 / prep-07
    'box-outliers': {'n_outliers': 3},                                   # vis-06
    'corr-heatmap': {'strongest_negative': ('Returns', 'Rating'), 'strongest_positive': ('Spend', 'Visits')},  # vis-08
    'chart-choices': {'A': 'bar', 'B': 'scatter', 'C': 'line', 'D': 'pie'},  # vis-11
    'pie-eight': {'slices': 8, 'max_spread_pts': 5},                     # vis-11
    'truncated-bars': {'axis_min': 96.0},                                # vis-12
    'dendro-cut': {'clusters_at_cut': 3},                                # hier-01
    'dendro-gap': {'clusters_by_largest_gap': 4},                        # hier-02
    'elbow-silhouette': {'elbow_k': 3, 'best_silhouette_k': 3, 'lowest_sse_k': 9},  # kmeans-03 / eval-03
    'silhouette-split': {'split_pair': (1, 3)},                          # eval-03: clusters 1 and 3 are one real group cut in two
    'dbscan-types': {'A': 'core', 'B': 'border', 'C': 'noise'},          # dbscan-01
    'cluster-profile': {'best': 'Cluster 2', 'lapsed': 'Cluster 3', 'new': 'Cluster 1'},  # clust-07
}


def save(fig, name: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT / f'{name}.svg', format='svg', metadata={'Date': None, 'Creator': 'Quaera dm-figures.py'}, bbox_inches='tight', pad_inches=0.12)
    plt.close(fig)


def check(cond, msg) -> None:
    if not cond:
        raise AssertionError(msg)


def luminance(rgba) -> float:
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgba[:3]]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def colour_check(name: str, mappable) -> None:
    """The colormap a figure draws with must be the declared one, and its high end must look the way the texts say."""
    decl = COLOUR_TEXT.get(name)
    check(decl is not None, f'{name} draws a colour scale but has no entry in dm-figures-colours.json')
    cmap = mappable.cmap  # a property in every matplotlib version (get_cmap() is on its way out)
    check(cmap.name == decl['cmap'], f"{name}: drawn with {cmap.name}, declared {decl['cmap']}")
    lo, hi = cmap(0.0), cmap(1.0)
    if decl['scale'] == 'sequential':
        brighter = 'bright' if luminance(hi) > luminance(lo) else 'dark'
        check(abs(luminance(hi) - luminance(lo)) > 0.3, f'{name}: the two ends of {cmap.name} are too alike in lightness')
        check(brighter == decl['high'], f"{name}: {cmap.name} draws high values {brighter}, the texts say {decl['high']} = high")
    else:
        hue = lambda c: 'red' if c[0] > c[2] + 0.2 else 'blue' if c[2] > c[0] + 0.2 else '?'
        check((hue(hi), hue(lo)) == (decl['high'], decl['low']), f"{name}: {cmap.name} draws high {hue(hi)} and low {hue(lo)}, declared {decl['high']} / {decl['low']}")
    COLOUR_CHECKED.add(name)


def boundary_grid(clf, xlim, ylim, n=150):
    xx, yy = np.meshgrid(np.linspace(*xlim, n), np.linspace(*ylim, n))
    return clf.predict(np.c_[xx.ravel(), yy.ravel()]).reshape(xx.shape)


def moons_data():
    X, y = make_moons(n_samples=320, noise=0.36, random_state=11)
    return train_test_split(X, y, test_size=0.5, random_state=3, stratify=y)


# --------------------------------------------------------------------------- k-NN
def fig_knn_panels():
    Xtr, Xte, ytr, yte = moons_data()
    ks = ANSWER_KEY['knn-panels']['k_of_panel']
    xlim, ylim = (Xtr[:, 0].min() - .4, Xtr[:, 0].max() + .4), (Xtr[:, 1].min() - .4, Xtr[:, 1].max() + .4)
    fig, axes = plt.subplots(1, 3, figsize=(7.4, 2.7), sharex=True, sharey=True)
    facts, edges = {}, {}
    for ax, (name, k) in zip(axes, ks.items()):
        clf = KNeighborsClassifier(n_neighbors=k).fit(Xtr, ytr)
        g = boundary_grid(clf, xlim, ylim)
        ax.imshow(g, origin='lower', extent=(*xlim, *ylim), cmap=matplotlib.colors.ListedColormap(['#cfe3f3', '#fbe3b5']), aspect='auto', interpolation='nearest')
        ax.scatter(Xtr[:, 0], Xtr[:, 1], c=np.where(ytr == 1, ORANGE, BLUE), s=16, edgecolor='white', linewidth=.4)
        ax.set_title(name)
        ax.set_xticks([]); ax.set_yticks([])
        edges[name] = int((g[:, 1:] != g[:, :-1]).sum() + (g[1:] != g[:-1]).sum())
        facts[name] = dict(k=k, train=clf.score(Xtr, ytr), test=clf.score(Xte, yte), edge=edges[name], classes=len(np.unique(g)))
    fig.tight_layout()
    save(fig, 'knn-panels')
    check(facts['B']['train'] == 1.0, 'k=1 must fit the training set perfectly')
    check(edges['B'] > edges['A'] > edges['C'], f'boundary length must fall with k: {edges}')
    check(facts['A']['test'] > facts['B']['test'] and facts['A']['test'] > facts['C']['test'], f'k=15 must generalise best: {facts}')
    check(facts['B']['train'] - facts['B']['test'] > facts['A']['train'] - facts['A']['test'], 'k=1 must have the biggest train-test gap')
    check(facts['C']['train'] < facts['A']['train'] - 0.03, 'k=120 must underfit even the training set')
    # the texts: B has several small islands, A one or two tiny spots, C none; C is a broad split (not one region): each class keeps a big share
    for name, k in ks.items():
        g = boundary_grid(KNeighborsClassifier(n_neighbors=k).fit(Xtr, ytr), xlim, ylim)
        facts[name]['islands'] = int(sum(ndimage.label(g == c)[1] - 1 for c in (0, 1))); facts[name]['share_orange'] = round(float(g.mean()), 2)
    isl = {n: facts[n]['islands'] for n in facts}
    check(isl['B'] >= 5 and isl['B'] >= 3 * isl['A'] and isl['A'] <= 2 and isl['C'] == 0, f'islands {isl}')
    check(0.3 < facts['C']['share_orange'] < 0.7, 'panel C must still show two broad regions')
    return facts


def fig_knn_curve():
    Xtr, Xte, ytr, yte = moons_data()
    ks = list(range(1, 160, 2))
    tr, te = [], []
    for k in ks:
        clf = KNeighborsClassifier(n_neighbors=k).fit(Xtr, ytr)
        tr.append(clf.score(Xtr, ytr)); te.append(clf.score(Xte, yte))
    fig, ax = plt.subplots(figsize=(5.6, 3.4))
    ax.plot(ks, tr, color=BLUE, lw=2.2, label='training accuracy')
    ax.plot(ks, te, color=ORANGE, lw=2.2, label='test accuracy')
    ax.set_xscale('log'); ax.set_xlabel('k (number of neighbours)'); ax.set_ylabel('accuracy')
    ax.set_xticks([1, 3, 10, 30, 100, 159]); ax.set_xticklabels(['1', '3', '10', '30', '100', '159'])
    ax.set_ylim(0.4, 1.02); ax.grid(alpha=.25); ax.legend(loc='lower left', frameon=False)
    fig.tight_layout(); save(fig, 'knn-curve')
    best = ks[int(np.argmax(te))]
    lo, hi = ANSWER_KEY['knn-curve']['best_k_band']
    check(tr[0] == 1.0, 'training accuracy at k=1 must be 1')
    check(lo <= best <= hi, f'best test k {best} outside {lo}-{hi}')
    check(max(te) - te[0] > 0.04 and max(te) - te[-1] > 0.1, 'test accuracy must be clearly lower at both ends')
    check(tr[-1] < tr[0] - 0.15, 'training accuracy must fall for big k')
    return dict(best_k=best, best_test=max(te), test_k1=te[0], test_kmax=te[-1], train_kmax=tr[-1])


# --------------------------------------------------------------------------- SOM (own small implementation)
def som_data():
    rng = np.random.default_rng(5)
    centres = np.array([[2.2, -2.2, 0.0], [-2.2, 2.2, 0.0], [0.0, 0.0, 3.2]])
    return np.vstack([c + rng.normal(0, .55, (100, 3)) for c in centres])


def train_som(X, side=10, iters=6000, seed=2):
    rng = np.random.default_rng(seed)
    W = X[rng.choice(len(X), side * side, replace=False)].reshape(side, side, -1).copy()
    gy, gx = np.mgrid[0:side, 0:side]
    for t in range(iters):
        f = t / iters
        sigma, lr = 4.0 * (0.6 / 4.0) ** f, 0.5 * (0.01 / 0.5) ** f
        x = X[rng.integers(len(X))]
        d = ((W - x) ** 2).sum(-1)
        by, bx = np.unravel_index(np.argmin(d), d.shape)
        h = np.exp(-((gy - by) ** 2 + (gx - bx) ** 2) / (2 * sigma ** 2))
        W += lr * h[..., None] * (x - W)
    return W


def umatrix(W):
    s = W.shape[0]
    U = np.zeros((s, s))
    for i in range(s):
        for j in range(s):
            ds = [np.linalg.norm(W[i, j] - W[a, b]) for a, b in ((i - 1, j), (i + 1, j), (i, j - 1), (i, j + 1)) if 0 <= a < s and 0 <= b < s]
            U[i, j] = np.mean(ds)
    return U


def fig_som_umatrix_hits():
    X = som_data(); W = train_som(X); U = umatrix(W); s = W.shape[0]
    d = ((X[:, None, None, :] - W[None]) ** 2).sum(-1).reshape(len(X), -1)
    hits = np.bincount(d.argmin(1), minlength=s * s).reshape(s, s)
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(7.4, 3.5))
    # high = bright: the bank's captions and options say "bright ridges, dark valleys" (magma_r once drew it the other way round)
    im = a1.imshow(U, cmap='magma', origin='upper'); a1.set_title('U-matrix'); colour_check('som-umatrix-hits', im)
    cb = fig.colorbar(im, ax=a1, fraction=.046, pad=.03); cb.set_label('distance to neighbouring nodes')
    ys, xs = np.mgrid[0:s, 0:s]
    h = hits.ravel(); xf, yf = xs.ravel(), ys.ravel()
    a2.scatter(xf[h > 0], yf[h > 0], s=14 + h[h > 0] * 9, color=BLUE, edgecolor='white', linewidth=.8, alpha=.9)
    a2.scatter(xf[h == 0], yf[h == 0], marker='x', s=30, color=GREY, linewidth=1.3)
    a2.set_xlim(-.7, s - .3); a2.set_ylim(s - .3, -.7); a2.set_aspect('equal'); a2.set_title('Hits map')
    for a in (a1, a2):
        a.set_xticks([]); a.set_yticks([])
        for sp in a.spines.values(): sp.set_visible(True)
    fig.tight_layout(); save(fig, 'som-umatrix-hits')
    low = U < np.percentile(U, 55)
    lab, n = ndimage.label(low)
    sizes = sorted(np.bincount(lab.ravel())[1:], reverse=True)
    check(n == ANSWER_KEY['som-umatrix-hits']['clusters'] and sizes[2] >= 8, f'U-matrix must show 3 valleys, found {n} {sizes}')
    zero = hits == 0
    check(zero.sum() >= 8, f'need empty nodes, have {zero.sum()}')
    check(U[zero].mean() > U[~zero].mean() * 1.15, 'empty nodes must lie on ridges (higher U)')
    return dict(valleys=n, sizes=sizes, empty=int(zero.sum()), U_empty=float(U[zero].mean()), U_hit=float(U[~zero].mean()), max_hits=int(hits.max()))


def fig_som_planes():
    X = som_data(); W = train_som(X)
    fig, axes = plt.subplots(1, 3, figsize=(7.4, 2.7))
    for j, ax in enumerate(axes):
        im = ax.imshow(W[..., j], cmap='viridis', origin='upper'); ax.set_title(f'Component plane: x{j + 1}'); colour_check('som-planes', im)
        fig.colorbar(im, ax=ax, fraction=.046, pad=.03)
        ax.set_xticks([]); ax.set_yticks([])
        for sp in ax.spines.values(): sp.set_visible(True)
    fig.tight_layout(); save(fig, 'som-planes')
    c = np.corrcoef(W.reshape(-1, 3).T)
    check(c[0, 1] < -0.85, f'x1 and x2 planes must be mirror images, r={c[0, 1]:.2f}')
    check(abs(c[0, 2]) < 0.5 and abs(c[1, 2]) < 0.5, f'x3 plane must differ from the pair: {c}')
    return dict(r12=c[0, 1], r13=c[0, 2], r23=c[1, 2])


# --------------------------------------------------------------------------- scatter plots
def fig_scatter_outlier():
    X, y = make_blobs(n_samples=120, centers=[(-3, -1), (0, 3), (3, -1)], cluster_std=0.65, random_state=4)
    P = np.array([9.0, 6.5])
    fig, ax = plt.subplots(figsize=(5.6, 3.8))
    ax.scatter(X[:, 0], X[:, 1], s=26, color=BLUE, edgecolor='white', linewidth=.4)
    ax.scatter(*P, s=70, color=RED, edgecolor='black', zorder=3); ax.annotate('P', P, xytext=(-18, -4), textcoords='offset points', fontweight='bold', color=RED)
    ax.set_xlabel('feature 1'); ax.set_ylabel('feature 2'); ax.grid(alpha=.2)
    fig.tight_layout(); save(fig, 'scatter-outlier')
    cents = np.array([X[y == k].mean(0) for k in range(3)])
    rad = max(np.linalg.norm(X[y == k] - cents[k], axis=1).max() for k in range(3))
    dP = np.linalg.norm(cents - P, axis=1).min()
    check(dP > 4 * rad, f'P must be far from every cluster: {dP:.1f} vs {rad:.1f}')
    km = KMeans(3, n_init=10, random_state=0).fit(X)
    check(len(set(km.labels_)) == 3 and silhouette_score(X, km.labels_) > 0.6, 'three clear clusters among the ordinary points')
    return dict(dist_P=dP, radius=rad)


def fig_corr_panels():
    rng = np.random.default_rng(8); n = 90
    x = rng.uniform(-2, 2, n)
    sets = {
        'A': (x, -0.85 * x + rng.normal(0, .45, n)),
        'B': (x, x ** 2 + rng.normal(0, .25, n)),
        'C': (x, rng.normal(0, 1.2, n)),
        'D': (x, 0.9 * x + rng.normal(0, .5, n)),
    }
    fig, axes = plt.subplots(1, 4, figsize=(7.4, 2.5), sharex=True)
    rs = {}
    for ax, (k, (a, b)) in zip(axes, sets.items()):
        ax.scatter(a, b, s=14, color=BLUE, edgecolor='white', linewidth=.3); ax.set_title(k); ax.set_xticks([]); ax.set_yticks([])
        for sp in ('left', 'bottom'): ax.spines[sp].set_visible(True)
        rs[k] = float(np.corrcoef(a, b)[0, 1])
    fig.tight_layout(); save(fig, 'corr-panels')
    check(rs['A'] < -0.75, rs); check(abs(rs['B']) < 0.12, rs); check(abs(rs['C']) < 0.15, rs); check(rs['D'] > 0.8, rs)
    a, b = sets['B']; res = b - np.polyval(np.polyfit(a, b, 2), a)
    check(1 - res.var() / b.var() > 0.9, 'panel B must follow a clear curve')
    return rs


def fig_corr_leverage():
    rng = np.random.default_rng(21)
    x = rng.normal(0, 1, 30); y = rng.normal(0, 1, 30)
    X = np.r_[x, 9.0]; Y = np.r_[y, 9.0]
    fig, ax = plt.subplots(figsize=(5.4, 3.7))
    ax.scatter(x, y, s=28, color=BLUE, edgecolor='white', linewidth=.4); ax.scatter(9, 9, s=70, color=RED, edgecolor='black')
    ax.set_xlabel('x'); ax.set_ylabel('y'); ax.grid(alpha=.2)
    fig.tight_layout(); save(fig, 'corr-leverage')
    r_with, r_wo, sp = np.corrcoef(X, Y)[0, 1], np.corrcoef(x, y)[0, 1], spearmanr(X, Y)[0]
    k = ANSWER_KEY['corr-leverage']
    check(r_with > k['with_r_min'] and abs(r_wo) < k['without_r_max'] and abs(sp) < 0.4, (r_with, r_wo, sp))
    return dict(pearson_with=r_with, pearson_without=r_wo, spearman_with=sp)


def fig_box_outliers():
    rng = np.random.default_rng(15)
    v = np.r_[rng.normal(50, 6, 60), [78, 83, 20]]
    q1, q3 = np.percentile(v, [25, 75]); iqr = q3 - q1
    out = int(((v < q1 - 1.5 * iqr) | (v > q3 + 1.5 * iqr)).sum())
    fig, ax = plt.subplots(figsize=(6.0, 2.6))
    ax.boxplot(v, vert=False, whis=1.5, patch_artist=True, boxprops=dict(facecolor='#cfe3f3', color=BLUE), medianprops=dict(color=RED, lw=2),
               flierprops=dict(marker='o', markerfacecolor=ORANGE, markeredgecolor='black', markersize=7))
    ax.set_yticks([]); ax.set_xlabel('delivery time (minutes)'); ax.grid(axis='x', alpha=.25)
    fig.tight_layout(); save(fig, 'box-outliers')
    check(out == ANSWER_KEY['box-outliers']['n_outliers'], f'{out} points beyond the whiskers')
    return dict(q1=q1, q3=q3, outliers=out)


def fig_corr_heatmap():
    rng = np.random.default_rng(12); n = 400
    spend = rng.normal(0, 1, n); visits = 0.85 * spend + rng.normal(0, .5, n)
    returns = rng.normal(0, 1, n); rating = -0.7 * returns + rng.normal(0, .7, n)
    age = rng.normal(0, 1, n); income = 0.35 * age + 0.2 * spend + rng.normal(0, .9, n)
    names = ['Spend', 'Visits', 'Returns', 'Rating', 'Age', 'Income']
    M = np.corrcoef(np.c_[spend, visits, returns, rating, age, income].T)
    fig, ax = plt.subplots(figsize=(5.8, 5.0))
    im = ax.imshow(M, cmap='RdBu_r', vmin=-1, vmax=1); colour_check('corr-heatmap', im)
    ax.set_xticks(range(6)); ax.set_xticklabels(names, rotation=40, ha='right'); ax.set_yticks(range(6)); ax.set_yticklabels(names)
    for i in range(6):
        for j in range(6):
            ax.text(j, i, f'{M[i, j]:.2f}', ha='center', va='center', fontsize=10, color='white' if abs(M[i, j]) > .6 else 'black')
    fig.colorbar(im, ax=ax, fraction=.046, pad=.03, label='Pearson r')
    for sp in ax.spines.values(): sp.set_visible(True)
    fig.tight_layout(); save(fig, 'corr-heatmap')
    off = sorted((M[i, j], names[i], names[j]) for i in range(6) for j in range(i + 1, 6))
    lo, hi = off[0], off[-1]
    check({lo[1], lo[2]} == set(ANSWER_KEY['corr-heatmap']['strongest_negative']), lo)
    check({hi[1], hi[2]} == set(ANSWER_KEY['corr-heatmap']['strongest_positive']), hi)
    check(lo[0] < -0.5 and hi[0] > 0.75 and off[1][0] > -0.3 and off[-2][0] < 0.5, off)
    return dict(lowest=lo, highest=hi, next_low=off[1], next_high=off[-2])


# --------------------------------------------------------------------------- which chart
def fig_chart_choices():
    rng = np.random.default_rng(3)
    fig, axes = plt.subplots(1, 4, figsize=(7.4, 2.5))
    t = np.arange(36)
    a, b, c, d = axes
    a.bar(['Q1', 'Q2', 'Q3', 'Q4'], [34, 51, 27, 44], color=BLUE); a.set_title('A')
    xs = rng.uniform(0, 10, 60); b.scatter(xs, 2 * xs + rng.normal(0, 3, 60), s=14, color=BLUE); b.set_title('B')
    c.plot(t, 20 + 0.6 * t + 4 * np.sin(t / 2) + rng.normal(0, 1, 36), color=BLUE, lw=2); c.set_title('C')
    d.pie([30, 25, 25, 20], colors=[BLUE, ORANGE, GREEN, '#CC79A7'], wedgeprops=dict(edgecolor='white')); d.set_title('D')
    for ax in (a, b, c): ax.set_xticks([]); ax.set_yticks([])
    fig.tight_layout(); save(fig, 'chart-choices')
    kinds = {'A': 'bar', 'B': 'scatter', 'C': 'line', 'D': 'pie'}
    check(kinds == ANSWER_KEY['chart-choices'], kinds)
    check(len(a.patches) == 4 and len(b.collections) == 1 and len(c.lines) == 1 and len(d.patches) == 4, 'each panel draws its own chart type')
    return kinds


def fig_pie_eight():
    names = ['North', 'South', 'East', 'West', 'Centre', 'Coast', 'Islands', 'Online']
    share = np.array([14, 13, 13, 12.5, 12.5, 12, 11.5, 11.5]); share = share / share.sum() * 100
    cols = ['#0072B2', '#E69F00', '#009E73', '#D55E00', '#CC79A7', '#56B4E9', '#F0E442', '#999999']
    fig, ax = plt.subplots(figsize=(6.0, 3.6))
    w, _ = ax.pie(share, colors=cols, wedgeprops=dict(edgecolor='white'), startangle=90)
    ax.legend(w, names, loc='center left', bbox_to_anchor=(1.0, .5), frameon=False); ax.set_title('Share of sales by region')
    fig.tight_layout(); save(fig, 'pie-eight')
    k = ANSWER_KEY['pie-eight']
    check(len(share) == k['slices'] and share.max() - share.min() < k['max_spread_pts'], share)
    return dict(spread=share.max() - share.min())


def fig_truncated_bars():
    vals = {'Old site': 96.5, 'New site': 98.2}
    fig, ax = plt.subplots(figsize=(5.0, 3.6))
    ax.bar(list(vals), list(vals.values()), color=[BLUE, ORANGE], width=.55)
    ax.set_ylim(96, 98.5); ax.set_ylabel('Orders delivered on time (%)'); ax.set_title('Delivery reliability')
    fig.tight_layout(); save(fig, 'truncated-bars')
    lo = ANSWER_KEY['truncated-bars']['axis_min']
    seen = (98.2 - lo) / (96.5 - lo); real = 98.2 / 96.5
    check(seen > 4 and real < 1.02, (seen, real))
    return dict(looks_times_taller=seen, real_ratio=real)


# --------------------------------------------------------------------------- hierarchical
def blobs2d(seed, centres, n_each, std):
    rng = np.random.default_rng(seed)
    return np.vstack([c + rng.normal(0, std, (n_each, 2)) for c in centres])


def fig_dendro_cut():
    X = blobs2d(6, [(0, 0), (1.6, .3), (6, 5), (9, 0.5)], 3, 0.32)
    Z = linkage(X, 'ward')
    h = 6.0
    fig, ax = plt.subplots(figsize=(6.4, 3.6))
    dendrogram(Z, ax=ax, color_threshold=0, above_threshold_color=BLUE, labels=[chr(65 + i) for i in range(len(X))])
    ax.axhline(h, color=RED, ls='--', lw=2); ax.text(ax.get_xlim()[1] * .01, h + .3, 'cut here', color=RED, fontweight='bold')
    ax.set_ylabel('merge distance (Ward)'); ax.spines['bottom'].set_visible(True)
    fig.tight_layout(); save(fig, 'dendro-cut')
    n = len(set(fcluster(Z, h, 'distance')))
    check(n == ANSWER_KEY['dendro-cut']['clusters_at_cut'], f'{n} clusters at cut')
    hs = Z[:, 2]
    check(not any(abs(x - h) < 0.35 for x in hs), f'cut must not sit near a merge height {sorted(hs)[-6:]}')
    return dict(clusters=n, top_heights=np.round(sorted(hs)[-5:], 2).tolist())


def fig_dendro_gap():
    X = blobs2d(9, [(0, 0), (8, 0), (0, 8.5), (8.5, 8)], 5, 0.4)
    Z = linkage(X, 'complete')
    fig, ax = plt.subplots(figsize=(6.4, 3.6))
    dendrogram(Z, ax=ax, color_threshold=0, above_threshold_color=BLUE, no_labels=True)
    ax.set_ylabel('merge distance (complete linkage)'); ax.set_xlabel('observations'); ax.spines['bottom'].set_visible(True)
    fig.tight_layout(); save(fig, 'dendro-gap')
    hs = Z[:, 2]; gaps = np.diff(hs); i = int(np.argmax(gaps)); k = len(X) - (i + 1)
    check(k == ANSWER_KEY['dendro-gap']['clusters_by_largest_gap'], f'largest gap leaves {k} clusters')
    check(gaps[i] > 1.8 * np.sort(gaps)[-2], 'the largest gap must clearly stand out')
    return dict(k=k, gap=gaps[i], next_gap=np.sort(gaps)[-2])


# --------------------------------------------------------------------------- k choice
def fig_elbow_silhouette():
    X, _ = make_blobs(n_samples=300, centers=[(0, 0), (6, 1), (3, 6)], cluster_std=0.9, random_state=7)
    ks = list(range(1, 10)); sse, sil = [], []
    for k in ks:
        km = KMeans(k, n_init=10, random_state=0).fit(X); sse.append(km.inertia_)
        sil.append(silhouette_score(X, km.labels_) if k > 1 else np.nan)
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(7.4, 3.2))
    a1.plot(ks, sse, 'o-', color=BLUE, lw=2); a1.set_xlabel('k'); a1.set_ylabel('SSE'); a1.set_title('A: SSE'); a1.grid(alpha=.25)
    a2.plot(ks[1:], sil[1:], 'o-', color=ORANGE, lw=2); a2.set_xlabel('k'); a2.set_ylabel('average silhouette'); a2.set_title('B: Silhouette'); a2.grid(alpha=.25)
    for a in (a1, a2): a.set_xticks(ks)
    fig.tight_layout(); save(fig, 'elbow-silhouette')
    sse = np.array(sse); drops = sse[:-1] - sse[1:]
    elbow = int(np.argmax(drops[:-1] / drops[1:])) + 2  # the biggest bend: drop into k over drop out of k
    best = ks[1:][int(np.argmax(sil[1:]))]
    key = ANSWER_KEY['elbow-silhouette']
    check(elbow == key['elbow_k'] and best == key['best_silhouette_k'] and ks[int(np.argmin(sse))] == key['lowest_sse_k'], (elbow, best))
    check(sil[2] > 0.6 and sil[2] - max(sil[3:]) > 0.1, sil)
    return dict(elbow=elbow, best_sil=best, sil_at_best=round(sil[2], 2), sse=np.round(sse).tolist())


def fig_silhouette_split():
    X, _ = make_blobs(n_samples=300, centers=[(0, 0), (7, 0), (0, 7), (7, 7)], cluster_std=0.9, random_state=2)
    best = None
    for rs in range(60):
        km = KMeans(5, n_init=1, random_state=rs).fit(X)
        s = silhouette_samples(X, km.labels_)
        means = np.array([s[km.labels_ == k].mean() for k in range(5)])
        low = np.argsort(means)[:2]
        if np.linalg.norm(km.cluster_centers_[low[0]] - km.cluster_centers_[low[1]]) < 4 and means[low].max() < 0.5 and np.sort(means)[2] > 0.6:
            best = (km, s, means, rs); break
    check(best is not None, 'no suitable k=5 fit')
    km, s, means, rs = best
    # relabel so the two halves of the split group get the labels in the key (1 and 3), the others 0, 2, 4
    low = sorted(np.argsort(means)[:2]); others = [k for k in range(5) if k not in low]
    new = {low[0]: 1, low[1]: 3, others[0]: 0, others[1]: 2, others[2]: 4}
    labels = np.array([new[l] for l in km.labels_])
    fig, ax = plt.subplots(figsize=(5.8, 4.2))
    y0 = 0; cols = [BLUE, ORANGE, GREEN, '#CC79A7', '#56B4E9']
    for k in range(5):
        v = np.sort(s[labels == k]); ax.fill_betweenx(np.arange(y0, y0 + len(v)), 0, v, color=cols[k], alpha=.85)
        ax.text(-0.05, y0 + len(v) / 2, str(k), va='center', ha='right', fontweight='bold'); y0 += len(v) + 8
    ax.axvline(s.mean(), color=RED, ls='--', lw=1.6); ax.text(s.mean(), 1.01, 'average', color=RED, ha='center', va='bottom', fontsize=11, transform=ax.get_xaxis_transform())
    ax.set_xlim(-0.2, 1.0); ax.set_yticks([]); ax.set_xlabel('silhouette coefficient'); ax.set_ylabel('cluster'); ax.spines['left'].set_visible(False)
    fig.tight_layout(); save(fig, 'silhouette-split')
    m = {k: s[labels == k].mean() for k in range(5)}
    pair = tuple(sorted(sorted(m, key=m.get)[:2]))
    check(pair == ANSWER_KEY['silhouette-split']['split_pair'], (pair, m))
    return dict(seed=rs, means={k: round(float(v), 2) for k, v in m.items()}, overall=round(float(s.mean()), 2))


# --------------------------------------------------------------------------- DBSCAN
def fig_dbscan_types():
    eps, minpts = 0.55, 4
    chosen = None
    for seed in range(400):
        rng = np.random.default_rng(seed)
        X = np.vstack([rng.normal([0, 0], 0.45, (28, 2)), rng.uniform([-3, -2.5], [3.2, 2.5], (5, 2))])
        db = DBSCAN(eps=eps, min_samples=minpts).fit(X)
        D = np.linalg.norm(X[:, None] - X[None], axis=-1)
        nb = (D <= eps).sum(1)
        core = set(db.core_sample_indices_)
        border = [i for i in range(len(X)) if i not in core and db.labels_[i] != -1]
        noisy = [i for i in range(len(X)) if db.labels_[i] == -1]
        clear = lambda i: np.abs(D[i] - eps).min() > 0.05  # no point sits on a circle
        cand = [(a, b, c) for a in core for b in border for c in noisy
                if nb[a] in (6, 7) and nb[b] == 3 and nb[c] == 1 and eps * 0.5 < D[a, b] < eps * 0.95 and D[a, c] > 3 * eps and D[b, c] > 3 * eps
                and clear(a) and clear(b) and clear(c)]
        if cand:
            chosen = (seed, X, cand[0], nb, db, core); break
    check(chosen is not None, 'no suitable DBSCAN picture')
    seed, X, (a, b, c), nb, db, core = chosen
    fig, ax = plt.subplots(figsize=(5.8, 4.2))
    ax.scatter(X[:, 0], X[:, 1], s=34, color=BLUE, edgecolor='white', linewidth=.5, zorder=2)
    for idx, name in ((a, 'A'), (b, 'B'), (c, 'C')):
        ax.add_patch(Circle(X[idx], eps, fill=False, ls='--', lw=1.6, color=RED, zorder=3))
        ax.scatter(*X[idx], s=60, color=RED, edgecolor='black', zorder=4)
        ax.annotate(name, X[idx], xytext=(7, 7) if name != 'B' else (-20, -17), textcoords='offset points', fontweight='bold', color=RED, fontsize=14)
    ax.set_aspect('equal'); ax.set_xlim(-3.2, 3.5); ax.set_ylim(-2.8, 2.8); ax.set_xticks([]); ax.set_yticks([])
    for sp in ax.spines.values(): sp.set_visible(True)
    ax.text(0.02, 0.03, 'dashed circle: radius ε', transform=ax.transAxes, fontsize=10.5, color=GREY)
    fig.tight_layout(); save(fig, 'dbscan-types')
    kind = {name: ('core' if idx in core else 'noise' if db.labels_[idx] == -1 else 'border') for idx, name in ((a, 'A'), (b, 'B'), (c, 'C'))}
    check(kind == ANSWER_KEY['dbscan-types'], kind)
    return dict(seed=seed, points_in_circle={'A': int(nb[a]), 'B': int(nb[b]), 'C': int(nb[c])}, eps=eps, minpts=minpts)


# --------------------------------------------------------------------------- cluster profiles
def fig_cluster_profile():
    rng = np.random.default_rng(31)
    # recency (days since last order), frequency (orders per year), monetary (EUR per year); new, lapsed and best customers
    groups = [(20, 3, 120, 80), (240, 24, 1700, 120), (35, 30, 2100, 150)]
    X = np.vstack([np.c_[rng.normal(rec, rec * .25, n), rng.normal(fr, 2.2 if fr < 20 else 3.5, n).clip(1), rng.normal(mon, mon * .15, n)] for rec, fr, mon, n in groups])
    Z = (X - X.mean(0)) / X.std(0)
    cent = KMeans(3, n_init=10, random_state=0).fit(Z).cluster_centers_
    best = int(np.argmax(cent[:, 2] - cent[:, 0])); lapsed = int(np.argmax(cent[:, 0])); new = ({0, 1, 2} - {best, lapsed}).pop()
    label = {new: 'Cluster 1', best: 'Cluster 2', lapsed: 'Cluster 3'}
    order = sorted(label, key=lambda k: label[k])
    feats = ['Recency\n(days since last order)', 'Frequency\n(orders per year)', 'Monetary\n(spend per year)']
    fig, ax = plt.subplots(figsize=(6.6, 3.8)); w = 0.26; cols = [BLUE, ORANGE, GREEN]
    for i, k in enumerate(order):
        ax.bar(np.arange(3) + (i - 1) * w, cent[k], w, label=label[k], color=cols[i])
    ax.axhline(0, color='black', lw=.8); ax.set_xticks(range(3)); ax.set_xticklabels(feats, fontsize=11)
    ax.set_ylabel('cluster mean, z-score'); ax.legend(frameon=False, loc='upper center', ncol=3, bbox_to_anchor=(.5, 1.14)); ax.grid(axis='y', alpha=.25)
    fig.tight_layout(); save(fig, 'cluster-profile')
    key = ANSWER_KEY['cluster-profile']
    c = {label[k]: cent[k] for k in label}
    check(label[best] == key['best'] and label[lapsed] == key['lapsed'] and label[new] == key['new'], label)
    check(c['Cluster 2'][0] < -0.4 and c['Cluster 2'][1] > 0.4 and c['Cluster 2'][2] > 0.4, c['Cluster 2'])
    check(c['Cluster 3'][0] > 1.0 and c['Cluster 3'][2] > 0.1 and c['Cluster 3'][1] > 0.1, c['Cluster 3'])
    check(c['Cluster 1'][1] < -0.5 and c['Cluster 1'][2] < -0.5 and c['Cluster 1'][0] < 0, c['Cluster 1'])
    return {k: np.round(v, 2).tolist() for k, v in c.items()}


FIGURES = [fig_knn_panels, fig_knn_curve, fig_som_umatrix_hits, fig_som_planes, fig_scatter_outlier, fig_corr_panels, fig_corr_leverage,
           fig_box_outliers, fig_corr_heatmap, fig_chart_choices, fig_pie_eight, fig_truncated_bars, fig_dendro_cut, fig_dendro_gap,
           fig_elbow_silhouette, fig_silhouette_split, fig_dbscan_types, fig_cluster_profile]

if __name__ == '__main__':
    only = set(sys.argv[1:])
    unknown = set(COLOUR_TEXT) - {f.__name__[4:].replace('_', '-') for f in FIGURES}
    check(not unknown, f'dm-figures-colours.json names figures this script does not make: {unknown}')
    failed = 0
    for f in FIGURES:
        name = f.__name__[4:].replace('_', '-')
        if only and name not in only:
            continue
        try:
            print(f'{name}: {f()}')
            check(name not in COLOUR_TEXT or name in COLOUR_CHECKED, f'{name} is declared in dm-figures-colours.json but never ran colour_check')
        except AssertionError as e:
            failed += 1
            print(f'FAIL {name}: {e}')
    print('ok: every asserted fact matches the answer key' if not failed else f'{failed} figure(s) failed')
    sys.exit(1 if failed else 0)
