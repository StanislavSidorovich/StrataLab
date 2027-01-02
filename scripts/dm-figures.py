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
    # two pictures read together
    'pair-scatter-plane': {'age_high': 'bottom', 'orders_high': 'top'},  # som-06 + vis-09
    'pair-tree-rects': {'leaf_q_rectangle': 3},                          # sup-04: Visits >= 6 and Spend < 40
    'pair-segment-maps': {'A': 'best', 'B': 'new', 'C': 'lapsed', 'most_records': 'B'},  # som-06 + rfm-01
    'pair-kmeans-runs': {'unfinished': 'Run B'},                         # kmeans-01
    'pair-dendrograms': {'cut': 4, 'clusters': (2, 4)},                  # hier-01: Tree A and Tree B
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


def train_som(X, side=10, iters=6000, seed=2, start=None, reach=4.0):
    rng = np.random.default_rng(seed)
    W = X[rng.choice(len(X), side * side, replace=False)].reshape(side, side, -1).copy() if start is None else start.copy()
    gy, gx = np.mgrid[0:side, 0:side]
    for t in range(iters):
        f = t / iters
        sigma, lr = reach * (0.6 / reach) ** f, 0.5 * (0.01 / 0.5) ** f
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
    # high = dark, the convention of the course: the bank's captions and options say "dark ridges, light areas"
    im = a1.imshow(U, cmap='magma_r', origin='upper'); a1.set_title('U-matrix'); colour_check('som-umatrix-hits', im)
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
        im = ax.imshow(W[..., j], cmap='viridis_r', origin='upper'); ax.set_title(f'Component plane: x{j + 1}'); colour_check('som-planes', im)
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


# --------------------------------------------------------------------------- two pictures read together
# Panels are stacked (or in a 2-column grid): side by side they are unreadable on a phone.
PAIR_RC = {'font.size': 13}


def boxed(ax):
    ax.set_xticks([]); ax.set_yticks([])
    for sp in ax.spines.values(): sp.set_visible(True)


def nearest(X, C):
    return ((X[:, None, :] - C[None]) ** 2).sum(-1).argmin(1)


def fig_pair_scatter_plane():
    rng = np.random.default_rng(3)
    age = rng.uniform(20, 65, 160)
    orders = 14 - 0.22 * (age - 20) + rng.normal(0, .8, 160)
    X = np.c_[age, orders]; mu, sd = X.mean(0), X.std(0)
    # linear start (rows along the main direction of the data), so the planes change from top to bottom
    g = np.linspace(-1, 1, 8)
    start = g[:, None, None] * np.array([1.4, -1.4]) + g[None, :, None] * np.array([.2, .2])
    W = train_som((X - mu) / sd, side=8, seed=4, start=start, reach=1.5) * sd + mu
    with plt.rc_context(PAIR_RC):
        fig, (a1, a2) = plt.subplots(2, 1, figsize=(4.6, 6.4), gridspec_kw=dict(height_ratios=[1, 1.15]))
        a1.scatter(age, orders, s=20, color=BLUE, edgecolor='white', linewidth=.4); a1.set_title('Scatter plot of the customers')
        a1.set_xlabel('Age (years)'); a1.set_ylabel('Orders per month'); a1.grid(alpha=.2)
        im = a2.imshow(W[..., 0], cmap='viridis_r', origin='upper'); a2.set_title('SOM component plane: Age'); colour_check('pair-scatter-plane', im)
        fig.colorbar(im, ax=a2, fraction=.046, pad=.04); boxed(a2)
        fig.tight_layout(h_pad=1.6); save(fig, 'pair-scatter-plane')
    r = float(np.corrcoef(age, orders)[0, 1]); planes = float(np.corrcoef(W[..., 0].ravel(), W[..., 1].ravel())[0, 1])
    half = lambda P: dict(top=P[:3].mean(), bottom=P[-3:].mean(), left=P[:, :3].mean(), right=P[:, -3:].mean())
    a, o = half(W[..., 0]), half(W[..., 1])
    key = ANSWER_KEY['pair-scatter-plane']
    check(r < -0.9 and planes < -0.9, f'age and orders must be clearly opposite: r={r:.2f}, planes {planes:.2f}')
    check(max(a, key=a.get) == key['age_high'] and max(o, key=o.get) == key['orders_high'], f'age {a} orders {o}')
    spread = a[key['age_high']] - a[key['orders_high']]
    check(spread > 15 and abs(a['left'] - a['right']) < spread / 2, f'the Age plane must run up and down, not sideways: {a}')
    return dict(r=round(r, 2), plane_r=round(planes, 2), age={k: round(float(v), 1) for k, v in a.items()})


def fig_pair_tree_rects():
    rng = np.random.default_rng(12)
    P = rng.uniform((0, 0), (12, 80), (90, 2))
    v, sp = 6.0, 40.0
    # rectangle numbers as drawn: 1 top left, 2 bottom left, 3 bottom right, 4 top right
    rects = {1: ((0, v), (sp, 80)), 2: ((0, v), (0, sp)), 3: ((v, 12), (0, sp)), 4: ((v, 12), (sp, 80))}
    def leaf(visits, spend):
        if visits < v:
            return 'R' if spend < sp else 'S'
        return 'Q' if spend < sp else 'T'
    with plt.rc_context(PAIR_RC):
        fig, (a1, a2) = plt.subplots(2, 1, figsize=(4.6, 6.2), gridspec_kw=dict(height_ratios=[.85, 1.15]))
        a1.axis('off'); a1.set_xlim(0, 8); a1.set_ylim(0, 5); a1.set_title('Decision tree')
        box = dict(boxstyle='round,pad=.35', fc='#cfe3f3', ec=BLUE)
        end = dict(boxstyle='round,pad=.35', fc='white', ec='#111827')
        for (x0, y0), (x1, y1), word in (((4, 4.4), (2, 2.5), 'yes'), ((4, 4.4), (6, 2.5), 'no'), ((2, 2.5), (1, .5), 'yes'),
                                         ((2, 2.5), (3, .5), 'no'), ((6, 2.5), (5, .5), 'yes'), ((6, 2.5), (7, .5), 'no')):
            a1.plot([x0, x1], [y0, y1], color=GREY, lw=1.2, zorder=0)
            a1.text((x0 + x1) / 2, (y0 + y1) / 2, word, ha='center', va='center', fontsize=12, bbox=dict(fc='white', ec='none', pad=1))
        a1.text(4, 4.4, 'Visits < 6 ?', ha='center', va='center', bbox=box)
        a1.text(2, 2.5, 'Spend < 40 ?', ha='center', va='center', bbox=box)
        a1.text(6, 2.5, 'Spend < 40 ?', ha='center', va='center', bbox=box)
        for x, name in ((1, 'R'), (3, 'S'), (5, 'Q'), (7, 'T')):
            a1.text(x, .5, f'leaf {name}', ha='center', va='center', fontsize=12, bbox=end)
        a2.scatter(P[:, 0], P[:, 1], s=16, color=GREY)
        a2.axvline(v, color='black', lw=1.6); a2.axhline(sp, color='black', lw=1.6)
        for n, ((x0, x1), (y0, y1)) in rects.items():
            a2.text((x0 + x1) / 2, (y0 + y1) / 2, str(n), ha='center', va='center', fontsize=22, fontweight='bold', color=BLUE,
                    bbox=dict(boxstyle='circle,pad=.2', fc='white', ec=BLUE))
        a2.set_xlim(0, 12); a2.set_ylim(0, 80); a2.set_xticks([0, 3, 6, 9, 12]); a2.set_yticks([0, 20, 40, 60, 80])
        a2.set_xlabel('Visits per month'); a2.set_ylabel('Spend per visit (EUR)'); a2.set_title('The same customers, four rectangles')
        fig.tight_layout(h_pad=1.2); save(fig, 'pair-tree-rects')
    hit = [n for n, ((x0, x1), (y0, y1)) in rects.items() if leaf((x0 + x1) / 2, (y0 + y1) / 2) == 'Q']
    check(hit == [ANSWER_KEY['pair-tree-rects']['leaf_q_rectangle']], f'leaf Q is rectangle {hit}')
    return dict(leaf_Q=hit[0])


def fig_pair_segment_maps():
    rng = np.random.default_rng(41)
    # recency (days since last order), frequency (orders per year), monetary (EUR per year)
    groups = dict(new=((20, 3, 150), (6, 1, 40), 170), best=((30, 28, 2200), (9, 3, 220), 80), lapsed=((260, 24, 1700), (30, 3, 200), 60))
    X = np.vstack([rng.normal(m, d, (n, 3)) for m, d, n in groups.values()])
    who = np.concatenate([[g] * n for g, (_, _, n) in groups.items()])
    mu, sd = X.mean(0), X.std(0)
    Z = (X - mu) / sd
    Wz = train_som(Z, side=10, seed=6); U = umatrix(Wz); W = Wz * sd + mu; s = W.shape[0]
    bmu = ((Z[:, None, None, :] - Wz[None]) ** 2).sum(-1).reshape(len(X), -1).argmin(1)
    hits = np.bincount(bmu, minlength=s * s).reshape(s, s)
    lab, n = ndimage.label(U < np.percentile(U, 60))
    regions = sorted((i for i in range(1, n + 1) if (lab == i).sum() >= 6), key=lambda i: ndimage.center_of_mass(lab == i))
    check(len(regions) == 3, f'three valleys wanted, sizes {np.bincount(lab.ravel())[1:]}')
    # the group most records of a region belong to, A B C from the top of the map down
    name, count = {}, {}
    for letter, i in zip('ABC', regions):
        inside = who[np.isin(bmu, np.flatnonzero(lab.ravel() == i))]
        values, c = np.unique(inside, return_counts=True)
        check(c.max() / c.sum() > .95, f'region {letter} mixes groups: {dict(zip(values, c))}')
        name[letter], count[letter] = str(values[c.argmax()]), int(c.sum())
    with plt.rc_context(PAIR_RC):
        fig, axes = plt.subplots(3, 2, figsize=(5.4, 6.8))
        def letters(ax):
            for letter, i in zip('ABC', regions):
                y, x = ndimage.center_of_mass(lab == i)
                ax.text(x, y, letter, ha='center', va='center', fontweight='bold', fontsize=15, bbox=dict(boxstyle='circle,pad=.15', fc='white', ec='black'))
        im = axes[0, 0].imshow(U, cmap='magma_r'); axes[0, 0].set_title('U-matrix'); colour_check('pair-segment-maps', im)
        fig.colorbar(im, ax=axes[0, 0], fraction=.046, pad=.04); letters(axes[0, 0]); boxed(axes[0, 0])
        h = hits.ravel(); ys, xs = np.mgrid[0:s, 0:s]
        a = axes[0, 1]
        a.scatter(xs.ravel()[h > 0], ys.ravel()[h > 0], s=6 + h[h > 0] * 9, color=BLUE, alpha=.85, edgecolor='white', linewidth=.5)
        a.set_xlim(-.7, s - .3); a.set_ylim(s - .3, -.7); a.set_aspect('equal'); a.set_title('Hit map'); boxed(a)
        for j, (ax, title) in enumerate(zip(axes.ravel()[2:], ('Recency (days)', 'Frequency (orders)', 'Monetary (EUR)'))):
            im = ax.imshow(W[..., j], cmap='magma_r'); ax.set_title(title); colour_check('pair-segment-maps', im)
            fig.colorbar(im, ax=ax, fraction=.046, pad=.04); letters(ax); boxed(ax)
        axes[2, 1].axis('off')
        axes[2, 1].text(.5, .55, 'Dot size =\nnumber of customers\non that unit', ha='center', va='center', fontsize=12)
        fig.tight_layout(h_pad=1.0, w_pad=.8); save(fig, 'pair-segment-maps')
    # what the planes show in each region
    mean = {letter: W[lab == i].mean(0) for letter, i in zip('ABC', regions)}
    key = ANSWER_KEY['pair-segment-maps']
    check({k: name[k] for k in 'ABC'} == {k: key[k] for k in 'ABC'}, f'regions are {name}')
    seg = {v: mean[k] for k, v in name.items()}
    check(seg['lapsed'][0] > 180 and seg['lapsed'][1] > 18 and seg['lapsed'][2] > 1300, seg['lapsed'])
    check(seg['new'][0] < 60 and seg['new'][1] < 8 and seg['new'][2] < 500, seg['new'])
    check(seg['best'][0] < 70 and seg['best'][1] > 20 and seg['best'][2] > 1600, seg['best'])
    dots = {letter: int(hits[lab == i].sum()) for letter, i in zip('ABC', regions)}
    check(max(dots, key=dots.get) == key['most_records'] and dots[key['most_records']] > 1.5 * sorted(dots.values())[-2], f'records per region {dots}')
    return dict(regions=name, records=dots, means={k: np.round(v).tolist() for k, v in mean.items()})


def fig_pair_kmeans_runs():
    X = blobs2d(21, [(0, 0), (6, 0), (3, 5.2)], 30, .65)
    def lloyd(C, steps):
        C = np.array(C, float)
        for _ in range(steps):
            L = nearest(X, C)
            C = np.array([X[L == k].mean(0) for k in range(3)])
        return C, nearest(X, C)
    # Run A: finished, but in a poor optimum (one group cut in two, two groups under one centroid)
    CA, LA = lloyd([(-.8, 0), (.8, 0), (4.5, 2.6)], 30)
    # Run B: groups almost found, centroids still short of the middle of their points
    CB = np.array([(1.6, .9), (4.9, 1.3), (3.0, 3.6)]); LB = nearest(X, CB)
    with plt.rc_context(PAIR_RC):
        fig, axes = plt.subplots(2, 1, figsize=(4.6, 5.4), sharex=True, sharey=True)
        for ax, (title, C, L) in zip(axes, (('Run A', CA, LA), ('Run B', CB, LB))):
            for k, (col, mark) in enumerate(((BLUE, 'o'), (ORANGE, 's'), (GREEN, '^'))):
                ax.scatter(*X[L == k].T, s=18, color=col, marker=mark)
            ax.scatter(*C.T, s=170, marker='X', color='black', edgecolor='white', linewidth=1.5, zorder=3)
            ax.set_title(title); boxed(ax)
        fig.tight_layout(h_pad=1.0); save(fig, 'pair-kmeans-runs')
    off = lambda C, L: [float(np.linalg.norm(X[L == k].mean(0) - C[k])) for k in range(3)]
    sse = lambda C, L: float(((X - C[L]) ** 2).sum())
    best = KMeans(3, n_init=10, random_state=0).fit(X).inertia_
    check(all(len(set(L)) == 3 for L in (LA, LB)), 'no empty cluster')
    check(max(off(CA, LA)) < 1e-6, f'Run A must be converged {off(CA, LA)}')
    check(min(off(CB, LB)) > .7, f'every centroid of Run B must be visibly off {off(CB, LB)}')
    check(sse(CA, LA) > 1.5 * best, f'Run A must be a clearly poor optimum {sse(CA, LA):.0f} vs {best:.0f}')
    return dict(off_B=np.round(off(CB, LB), 2).tolist(), sse_A=round(sse(CA, LA)), sse_best=round(best))


def fig_pair_dendrograms():
    XB = blobs2d(9, [(0, 0), (14, 0), (0, 15), (15, 14)], 3, .8)
    # Tree A: the same shape of data at a quarter of the scale
    XA = blobs2d(9, [(0, 0), (14, 0), (0, 15), (15, 14)], 3, .8) * .22
    h = ANSWER_KEY['pair-dendrograms']['cut']
    n = []
    with plt.rc_context(PAIR_RC):
        fig, axes = plt.subplots(2, 1, figsize=(4.8, 5.8))
        for ax, name, X in zip(axes, ('Tree A', 'Tree B'), (XA, XB)):
            Z = linkage(X, 'complete')
            dendrogram(Z, ax=ax, color_threshold=0, above_threshold_color=BLUE, no_labels=True)
            ax.set_title(name); ax.set_ylabel('merge distance'); ax.spines['bottom'].set_visible(True)
            n.append(len(set(fcluster(Z, h, 'distance'))))
            check(not any(abs(x - h) < .05 * Z[:, 2].max() for x in Z[:, 2]), f'{name}: {h} sits near a merge height')
        fig.tight_layout(h_pad=1.5); save(fig, 'pair-dendrograms')
    check(tuple(n) == ANSWER_KEY['pair-dendrograms']['clusters'], f'clusters at {h}: {n}')
    return dict(clusters=n, top=[round(float(linkage(X, 'complete')[-1, 2]), 1) for X in (XA, XB)])


# =========================================================================== study-card figures (`card-*`, src/data/dmCards)
# A card shows its own picture, never a question's: these are separate drawings with the answers written on them. Each one asserts
# the facts its caption and "Notice" line state. Small (at most 5.8 in wide) so that the labels stay readable on a phone.
def bare(ax, title=None):
    ax.set_xticks([]); ax.set_yticks([])
    for sp in ax.spines.values(): sp.set_visible(True); sp.set_color('#9ca3af')
    if title: ax.set_title(title, fontsize=12)


MARKS = [(BLUE, 'o'), (ORANGE, 's'), (GREEN, '^')]  # shape as well as colour


def scatter_groups(ax, X, labels, s=26):
    for k in sorted(set(labels)):
        pts = X[labels == k]
        if k < 0:
            ax.scatter(pts[:, 0], pts[:, 1], s=s, marker='x', color=GREY, linewidth=1.5)
        else:
            colour, mark = MARKS[k % 3]
            ax.scatter(pts[:, 0], pts[:, 1], s=s, marker=mark, color=colour, edgecolor='white', linewidth=.4)


def centres(ax, C):
    for (x, y), (colour, _) in zip(C, MARKS):
        ax.scatter(x, y, s=190, marker='X', color=colour, edgecolor='black', linewidth=1.4, zorder=5)


def fig_card_kmeans_steps():
    X = blobs2d(3, [(0, 0), (4.5, .5), (2, 4)], 14, .75)
    C0 = np.array([(-1.5, 2.5), (-.5, 3.0), (0.0, 4.0)])  # a poor start: all three centres on one side
    nearest = lambda C: ((X[:, None] - C[None]) ** 2).sum(-1).argmin(1)
    sse = lambda C, l: float(((X - C[l]) ** 2).sum())
    l0 = nearest(C0); C1 = np.array([X[l0 == k].mean(0) for k in range(3)]); l1 = nearest(C1)
    fig, axes = plt.subplots(1, 3, figsize=(5.8, 2.4), sharex=True, sharey=True)
    for ax, lab, C, title in zip(axes, (l0, l0, l1), (C0, C1, C1), ('1. Assign', '2. Move centres', '3. Assign again')):
        scatter_groups(ax, X, lab, 20); centres(ax, C); bare(ax, title)
    for (a, b) in zip(C0, C1):
        axes[1].annotate('', xy=b, xytext=a, arrowprops=dict(arrowstyle='->', color='black', lw=1.3), zorder=4)
    fig.tight_layout(); save(fig, 'card-kmeans-steps')
    moved = int((l0 != l1).sum())
    check(moved >= 5 and min(np.bincount(l0, minlength=3)) >= 8, f'the third panel must show points changing cluster, moved {moved}')
    check(sse(C0, l0) > sse(C1, l0) > sse(C1, l1), 'both half-steps must lower SSE')
    return dict(moved=moved, sse=[round(sse(C0, l0)), round(sse(C1, l0)), round(sse(C1, l1))])


def fig_card_dendro_cut():
    names = list('ABCDEF')
    X = np.array([(1.0, 1.0), (1.6, 1.3), (5.0, 1.2), (5.3, 2.1), (3.0, 5.2), (4.3, 5.6)])
    Z = linkage(X, 'single')
    h = 2.2
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(5.8, 2.8))
    lab = fcluster(Z, h, 'distance') - 1
    scatter_groups(a1, X, lab, 60)
    for n, p in zip(names, X): a1.annotate(n, p, xytext=(5, 5), textcoords='offset points', fontweight='bold')
    bare(a1, 'The points'); a1.set_xlim(.3, 6.2); a1.set_ylim(.3, 6.4)
    dendrogram(Z, ax=a2, labels=names, color_threshold=0, above_threshold_color=BLUE)
    a2.axhline(h, color=RED, ls='--', lw=2); a2.text(a2.get_xlim()[1] * .99, h + .1, 'cut', color=RED, ha='right', fontweight='bold')
    a2.set_ylabel('merge distance'); a2.set_title('Dendrogram', fontsize=12); a2.set_ylim(0, Z[:, 2].max() * 1.12)
    fig.tight_layout(); save(fig, 'card-dendro-cut')
    n = len(set(lab))
    check(n == 3 and lab[0] == lab[1] and lab[2] == lab[3] and lab[4] == lab[5], f'the cut must leave AB, CD, EF: {lab}')
    check(set(Z[0, :2].astype(int)) == {0, 1}, 'A and B merge first')
    return dict(clusters=n, heights=np.round(Z[:, 2], 2).tolist())


def fig_card_linkage():
    A = np.array([(0, .4), (.3, 2.0), (1.4, 1.1)]); B = np.array([(4.0, 1.4), (5.2, .2), (5.5, 2.3)])
    D = np.linalg.norm(A[:, None] - B[None], axis=-1)
    fig, axes = plt.subplots(1, 3, figsize=(5.8, 2.3), sharex=True, sharey=True)
    for ax, title in zip(axes, ('Single: closest pair', 'Complete: farthest pair', 'Average: all pairs')):
        ax.scatter(A[:, 0], A[:, 1], s=40, color=BLUE, zorder=3); ax.scatter(B[:, 0], B[:, 1], s=40, color=ORANGE, marker='s', zorder=3)
        bare(ax); ax.set_title(title, fontsize=10.5); ax.set_xlim(-.6, 6.1); ax.set_ylim(-.5, 3.1)
    pick = lambda flat: np.unravel_index(flat, D.shape)
    for ax, (i, j), v in ((axes[0], pick(D.argmin()), D.min()), (axes[1], pick(D.argmax()), D.max())):
        ax.plot(*zip(A[i], B[j]), color=RED, lw=2.2); ax.text(2.75, 2.65, f'd = {v:.1f}', ha='center', color=RED, fontweight='bold')
    for i in range(3):
        for j in range(3): axes[2].plot(*zip(A[i], B[j]), color=GREY, lw=.8)
    axes[2].text(2.75, 2.65, f'mean = {D.mean():.1f}', ha='center', color=RED, fontweight='bold')
    fig.tight_layout(); save(fig, 'card-linkage')
    check(D.min() + .5 < D.mean() < D.max() - .5, (D.min(), D.mean(), D.max()))
    return dict(single=round(float(D.min()), 1), complete=round(float(D.max()), 1), average=round(float(D.mean()), 1))


def fig_card_dbscan_types():
    eps, minpts = 1.0, 4
    X = np.array([(2.0, 2.0), (2.5, 2.3), (2.4, 1.6), (1.6, 2.5), (1.5, 1.7), (3.3, 2.0), (4.15, 2.1), (6.0, 3.6)])
    db = DBSCAN(eps=eps, min_samples=minpts).fit(X)
    nb = (np.linalg.norm(X[:, None] - X[None], axis=-1) <= eps).sum(1)
    core = set(db.core_sample_indices_.tolist())
    picked = {'core': 5, 'border': 6, 'noise': 7}  # the core point shown is the one whose circle holds the border point
    kind_of = lambda i: 'core' if i in core else 'noise' if db.labels_[i] == -1 else 'border'
    fig, ax = plt.subplots(figsize=(5.4, 3.4))
    for i, p in enumerate(X):
        ax.scatter(*p, s=55, zorder=3, **{'core': dict(color=BLUE), 'border': dict(color=ORANGE, marker='s'), 'noise': dict(color=GREY, marker='X')}[kind_of(i)])
    colours = {'core': BLUE, 'border': ORANGE, 'noise': GREY}
    for kind, i in picked.items():
        ax.add_patch(Circle(X[i], eps, fill=False, ls='--' if kind != 'border' else ':', lw=2.0 if kind == 'core' else 1.6, color=colours[kind]))
        text = {'core': f'core: {nb[i]} points', 'border': f'border: only {nb[i]}', 'noise': f'noise: only {nb[i]}'}[kind]
        below = kind == 'border'  # its circle overlaps the core one: its name goes under it
        ax.annotate(text, X[i] + (0, -eps - .14 if below else eps), ha='center', va='top' if below else 'bottom', fontweight='bold', fontsize=11.5, color='#8a5d00' if below else 'black')
    ax.set_aspect('equal'); ax.set_xlim(.2, 7.3); ax.set_ylim(.15, 5.1); bare(ax)
    ax.text(.02, .03, f'dashed circle: radius ε;  MinPts = {minpts} (the point counts)', transform=ax.transAxes, fontsize=10, color=GREY)
    fig.tight_layout(); save(fig, 'card-dbscan-types')
    kinds = {k: kind_of(i) for k, i in picked.items()}
    check(kinds == {k: k for k in picked}, (kinds, nb.tolist()))
    check(picked['core'] in core and np.linalg.norm(X[picked['border']] - X[picked['core']]) <= eps, 'the border point must lie inside the drawn core circle')
    return dict(points_in_circle={k: int(nb[i]) for k, i in picked.items()})


def fig_card_dbscan_eps():
    X = np.vstack([blobs2d(4, [(0, 0), (4, 0)], 25, .55), [(2, 2.6), (6.3, 2.2)]])
    fig, axes = plt.subplots(1, 3, figsize=(5.8, 2.2), sharex=True, sharey=True)
    seen = []
    for ax, (eps, title) in zip(axes, ((.3, 'ε too small'), (.8, 'ε that fits'), (2.8, 'ε too large'))):
        lab = DBSCAN(eps=eps, min_samples=4).fit(X).labels_
        scatter_groups(ax, X, lab, 16); bare(ax, title)
        seen.append((len(set(lab.tolist()) - {-1}), int((lab == -1).sum())))
    fig.tight_layout(); save(fig, 'card-dbscan-eps')
    check(seen[0][1] > 10 and seen[1][0] == 2 and seen[1][1] <= 3 and seen[2] == (1, 0), seen)
    return dict(clusters_noise=seen)


def fig_card_elbow():
    X, _ = make_blobs(n_samples=240, centers=[(0, 0), (8, 0), (0, 8), (8, 8)], cluster_std=1.1, random_state=1)
    ks = np.arange(1, 9)
    sse = np.array([KMeans(int(k), n_init=10, random_state=0).fit(X).inertia_ for k in ks])
    fig, ax = plt.subplots(figsize=(5.2, 3.0))
    ax.plot(ks, sse, 'o-', color=BLUE, lw=2)
    ax.scatter(4, sse[3], s=260, facecolor='none', edgecolor=RED, linewidth=2.2, zorder=3)
    ax.annotate('elbow: k = 4', (4, sse[3]), xytext=(4.6, sse[0] * .42), arrowprops=dict(arrowstyle='->', color=RED), color=RED, fontweight='bold')
    ax.text(2.0, sse[0] * .8, 'big drops', color=GREY); ax.text(5.6, sse[0] * .15, 'almost flat', color=GREY)
    ax.set_xlabel('k (number of clusters)'); ax.set_ylabel('SSE'); ax.set_xticks(ks); ax.set_yticks([]); ax.grid(alpha=.25)
    fig.tight_layout(); save(fig, 'card-elbow')
    drops = sse[:-1] - sse[1:]
    check(int(np.argmax(drops[:-1] / drops[1:])) + 2 == 4 and (np.diff(sse) < 0).all(), drops)
    return dict(drops=np.round(drops).tolist())


def fig_card_silhouette():
    own = np.array([(1.0, 1.0), (1.3, 2.2), (2.2, 1.4)]); other = np.array([(5.6, 1.8), (6.2, 3.0), (6.6, 1.2)])
    i = np.array([2.3, 2.6])
    a = np.linalg.norm(own - i, axis=1).mean(); b = np.linalg.norm(other - i, axis=1).mean(); sil = (b - a) / max(a, b)
    fig, ax = plt.subplots(figsize=(5.4, 3.0))
    for p in own: ax.plot(*zip(i, p), color=BLUE, lw=1.4)
    for p in other: ax.plot(*zip(i, p), color=ORANGE, lw=1.2, ls='--')
    ax.scatter(own[:, 0], own[:, 1], s=55, color=BLUE, zorder=3); ax.scatter(other[:, 0], other[:, 1], s=55, color=ORANGE, marker='s', zorder=3)
    ax.scatter(*i, s=130, color=RED, edgecolor='black', zorder=4); ax.annotate('point i', i, xytext=(-8, 10), textcoords='offset points', fontweight='bold', color=RED)
    ax.text(.4, .15, f'a = {a:.1f}: mean distance\nin its own cluster', color=BLUE, fontsize=11)
    ax.text(5.2, 3.35, f'b = {b:.1f}: mean distance\nto the nearest other one', color='#8a5d00', fontsize=11, ha='center')
    ax.set_title(f's = (b − a) / max(a, b) = {sil:.2f}', fontsize=12)
    ax.set_xlim(.1, 7.1); ax.set_ylim(0, 4.0); ax.set_aspect('equal'); bare(ax)
    fig.tight_layout(); save(fig, 'card-silhouette')
    check(.45 < sil < .85 and a < b, (a, b, sil))
    return dict(a=round(float(a), 2), b=round(float(b), 2), s=round(float(sil), 2))


def fig_card_scaling():
    rng = np.random.default_rng(6)
    age = rng.uniform(20, 70, 30); income = rng.uniform(1000, 5000, 30)
    raw = np.c_[age, income]
    mm = (raw - raw.min(0)) / (raw.max(0) - raw.min(0))
    z = (raw - raw.mean(0)) / raw.std(0, ddof=1)
    fig, axes = plt.subplots(1, 3, figsize=(5.8, 2.6))
    for ax, data, title in zip(axes, (raw, mm, z), ('Raw, one unit', 'Min-Max', 'Z-score')):
        ax.scatter(data[:, 0], data[:, 1], s=18, color=BLUE, edgecolor='white', linewidth=.3)
        ax.set_title(title, fontsize=12); ax.set_xlabel('age'); ax.tick_params(labelsize=9)
    axes[0].set_ylabel('income, EUR')
    lim = (0, 5200)
    axes[0].set_xlim(*lim); axes[0].set_ylim(*lim); axes[0].set_xticks([0, 5000]); axes[0].set_yticks([0, 2500, 5000])
    axes[1].set_xlim(-.05, 1.05); axes[1].set_ylim(-.05, 1.05); axes[1].set_xticks([0, 1]); axes[1].set_yticks([0, 1])
    axes[2].set_xlim(-2.4, 2.4); axes[2].set_ylim(-2.4, 2.4); axes[2].set_xticks([-2, 0, 2]); axes[2].set_yticks([-2, 0, 2])
    for ax in axes: ax.set_box_aspect(1)
    fig.tight_layout(); save(fig, 'card-scaling')
    check(np.ptp(age) / lim[1] < .02, 'in raw units age must take almost no width')
    check(np.allclose(mm.min(0), 0) and np.allclose(mm.max(0), 1) and np.allclose(z.mean(0), 0) and np.abs(z).max() < 2.4, 'scaled ranges')
    return dict(age_share_of_axis=round(float(np.ptp(age) / lim[1]), 3))


def fig_card_box_fences():
    vals = [2, 4, 6, 8, 10, 12, 30]  # the card's own example (quartiles: medians of the halves)
    half = len(vals) // 2
    q1, med, q3 = float(np.median(vals[:half])), float(np.median(vals)), float(np.median(vals[-half:]))
    lo, hi = q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)
    inside = [v for v in vals if lo <= v <= hi]; out = [v for v in vals if not lo <= v <= hi]
    fig, ax = plt.subplots(figsize=(5.6, 2.5))
    ax.bxp([dict(med=med, q1=q1, q3=q3, whislo=min(inside), whishi=max(inside), fliers=out)], positions=[1], widths=.5, vert=False, patch_artist=True,
           boxprops=dict(facecolor='#cfe3f3', edgecolor=BLUE), medianprops=dict(color=RED, lw=2), flierprops=dict(marker='o', markerfacecolor=ORANGE, markeredgecolor='black', markersize=9))
    for x, name in ((lo, f'lower fence {lo:g}'), (hi, f'upper fence {hi:g}')):
        ax.axvline(x, color=GREY, ls='--', lw=1.4); ax.text(x + .4, 1.5, name, color=GREY, fontsize=11)
    for x, name in ((q1, 'Q1'), (med, 'median'), (q3, 'Q3')):
        ax.text(x, .62, f'{name}\n{x:g}', ha='center', va='top', fontsize=10.5)
    ax.annotate('outlier: 30', (30, 1), xytext=(30, 1.22), ha='center', fontweight='bold')
    ax.set_xlim(-11, 35); ax.set_ylim(.05, 1.75); ax.set_yticks([]); ax.spines['left'].set_visible(False)
    fig.tight_layout(); save(fig, 'card-box-fences')
    check((q1, med, q3, lo, hi, out) == (4, 8, 12, -8, 24, [30]), (q1, med, q3, lo, hi, out))
    return dict(q1=q1, q3=q3, fences=[lo, hi], outliers=out)


def fig_card_mean_median():
    vals = [4, 2, 10, 4, 20]  # the card's own example
    mean, med = float(np.mean(vals)), float(np.median(vals)); mode = max(set(vals), key=vals.count)
    fig, ax = plt.subplots(figsize=(5.6, 2.4))
    seen: dict[int, int] = {}
    for v in vals:
        seen[v] = seen.get(v, 0) + 1
        ax.scatter(v, seen[v], s=110, color=BLUE, zorder=3)
    ax.axvline(med, color=GREEN, lw=2.4); ax.text(med + .3, 2.65, f'median = mode = {med:g}', color='#00664b', fontweight='bold')
    ax.axvline(mean, color=RED, lw=2.4, ls='--'); ax.text(mean + .3, 2.2, f'mean = {mean:g}', color=RED, fontweight='bold')
    ax.annotate('one large value\npulls the mean right', (20, 1.05), xytext=(16.5, 1.55), ha='center', arrowprops=dict(arrowstyle='->'), fontsize=11)
    ax.set_xlim(0, 22); ax.set_ylim(.5, 3); ax.set_yticks([]); ax.spines['left'].set_visible(False); ax.set_xticks([0, 2, 4, 8, 10, 20])
    fig.tight_layout(); save(fig, 'card-mean-median')
    check((mean, med, mode) == (8, 4, 4), (mean, med, mode))
    return dict(mean=mean, median=med, mode=mode)


def fig_card_corr_matrix():
    names = ['Y (target)', 'X1', 'X2']
    M = np.array([[1, .85, .70], [.85, 1, .92], [.70, .92, 1]])  # the card's own example
    fig, ax = plt.subplots(figsize=(4.6, 3.6))
    im = ax.imshow(M, cmap='RdBu_r', vmin=-1, vmax=1); colour_check('card-corr-matrix', im)
    ax.set_xticks(range(3)); ax.set_xticklabels(names); ax.set_yticks(range(3)); ax.set_yticklabels(names)
    for i in range(3):
        for j in range(3): ax.text(j, i, f'{M[i, j]:.2f}', ha='center', va='center', color='white' if M[i, j] > .6 else 'black', fontweight='bold')
    for corner in ((1.5, .5), (.5, 1.5)): ax.add_patch(plt.Rectangle(corner, 1, 1, fill=False, lw=3.5, ec='black'))
    fig.colorbar(im, ax=ax, fraction=.046, pad=.03, label='Pearson r')
    for sp in ax.spines.values(): sp.set_visible(True)
    ax.set_title('Black frame: the redundant pair', fontsize=11.5)
    fig.tight_layout(); save(fig, 'card-corr-matrix')
    check(np.linalg.eigvalsh(M).min() >= 0, 'the three correlations must be possible together')
    check(M[1, 2] > .8 and M[0, 1] > M[0, 2], 'X1 and X2 redundant, X1 the more relevant one')
    return dict(pair=float(M[1, 2]), keep='X1')


def fig_card_pearson():
    x = np.linspace(-3, 3, 31); noise = np.random.default_rng(14).normal(0, 1, 31)
    sets = [('rising line', x + .6 * noise), ('falling, noisy', -x + 1.6 * noise), ('U-shape', x ** 2)]
    fig, axes = plt.subplots(1, 3, figsize=(5.8, 2.3))
    rs = []
    for ax, (title, y) in zip(axes, sets):
        r = float(np.corrcoef(x, y)[0, 1]); rs.append(r)
        ax.scatter(x, y, s=14, color=BLUE); bare(ax, f'r = {r:.2f}' if abs(r) > .005 else 'r = 0.00'); ax.set_xlabel(title)
    fig.tight_layout(); save(fig, 'card-pearson')
    check(rs[0] > .9 and -.85 < rs[1] < -.5 and abs(rs[2]) < .005, rs)
    return dict(r=[round(v, 2) for v in rs])


def fig_card_spearman():
    x = np.arange(1, 11); y = np.exp(.8 * x)
    rank = lambda v: v.argsort().argsort() + 1
    r = float(np.corrcoef(x, y)[0, 1]); rho = float(spearmanr(x, y)[0])
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(5.6, 2.7))
    a1.scatter(x, y, s=26, color=BLUE); bare(a1, f'Raw values: r = {r:.2f}'); a1.set_xlabel('x'); a1.set_ylabel('y')
    a2.scatter(rank(x), rank(y), s=26, color=ORANGE); bare(a2, f'Ranks: ρ = {rho:.2f}'); a2.set_xlabel('rank of x'); a2.set_ylabel('rank of y')
    fig.tight_layout(); save(fig, 'card-spearman')
    check(r < .8 and abs(rho - 1) < 1e-9, (r, rho))
    return dict(pearson=round(r, 2), spearman=round(rho, 2))


def fig_card_lie_factor():
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(5.6, 3.0), sharey=True)
    for ax, heights, title in ((a1, (2.0, 5.0), 'As drawn: 2 → 5 cm'), (a2, (2.0, 3.0), 'Honest: 2 → 3 cm')):
        ax.bar(['100', '150'], heights, color=[BLUE, ORANGE], width=.6); ax.set_title(title, fontsize=11.5)
        ax.set_yticks([]); ax.spines['left'].set_visible(False); ax.set_xlabel('sales')
    a1.text(.5, 5.35, 'Lie Factor = 150% / 50% = 3', ha='center', color=RED, fontweight='bold', fontsize=11)
    a2.text(.5, 5.35, 'Lie Factor = 1', ha='center', color=RED, fontweight='bold', fontsize=11)
    a1.set_ylim(0, 5.9)
    fig.tight_layout(); save(fig, 'card-lie-factor')
    lf = ((5 - 2) / 2) / ((150 - 100) / 100)
    check(lf == 3 and ((3 - 2) / 2) / ((150 - 100) / 100) == 1, lf)
    return dict(lie_factor=lf)


def fig_card_distance():
    P, Q = np.array([1, 2]), np.array([4, 6])  # the card's own example
    fig, ax = plt.subplots(figsize=(4.6, 3.4))
    ax.plot(*zip(P, Q), color=RED, lw=2.4); ax.plot([P[0], Q[0], Q[0]], [P[1], P[1], Q[1]], color=BLUE, lw=2.4, ls='--')
    ax.scatter(*zip(P, Q), s=80, color='black', zorder=3)
    ax.annotate('P (1, 2)', P, xytext=(-8, -16), textcoords='offset points', ha='center'); ax.annotate('Q (4, 6)', Q, xytext=(0, 9), textcoords='offset points', ha='center')
    ax.text(2.25, 4.3, 'Euclidean: 5', color=RED, fontweight='bold', ha='right')
    ax.text(2.5, 1.55, '3', color=BLUE, fontweight='bold', ha='center'); ax.text(4.15, 4.0, '4', color=BLUE, fontweight='bold')
    ax.text(4.5, 2.7, 'Manhattan:\n3 + 4 = 7', color=BLUE, fontweight='bold', va='center')
    ax.set_xlim(0, 6.3); ax.set_ylim(1, 6.8); ax.set_aspect('equal'); bare(ax)
    fig.tight_layout(); save(fig, 'card-distance')
    check(np.linalg.norm(Q - P) == 5 and np.abs(Q - P).sum() == 7, 'distances')
    return dict(euclidean=5, manhattan=7)


def fig_card_confusion():
    tables = [('Always says "no fraud"', 990, 0, 10, 0), ('A real model', 970, 20, 3, 7)]  # TN, FP, FN, TP of 1000
    fig, axes = plt.subplots(1, 2, figsize=(5.8, 3.0))
    facts = []
    for ax, (title, tn, fp, fn, tp) in zip(axes, tables):
        cells = [[('TN', tn, True), ('FP', fp, False)], [('FN', fn, False), ('TP', tp, True)]]
        for i, row in enumerate(cells):
            for j, (name, n, good) in enumerate(row):
                ax.add_patch(plt.Rectangle((j, 1 - i), 1, 1, fc='#d7efe4' if good else '#fbe3b5', ec='white', lw=3))
                ax.text(j + .5, 1.5 - i, f'{name}\n{n}', ha='center', va='center', fontsize=12)
        acc, rec = (tn + tp) / 1000, tp / (tp + fn); facts.append((acc, rec))
        ax.set_xlim(0, 2); ax.set_ylim(0, 2); ax.set_aspect('equal'); ax.set_title(title, fontsize=11.5)
        ax.set_xticks([.5, 1.5]); ax.set_xticklabels(['said no', 'said fraud'], fontsize=10); ax.set_yticks([1.5, .5]); ax.set_yticklabels(['no', 'fraud'], fontsize=10, rotation=90, va='center')
        ax.tick_params(length=0)
        for sp in ax.spines.values(): sp.set_visible(False)
        ax.set_xlabel(f'accuracy {acc:.1%}, recall {rec:.0%}', fontweight='bold', fontsize=11)
    axes[0].set_ylabel('really')
    fig.tight_layout(); save(fig, 'card-confusion')
    check(facts[0][0] > facts[1][0] and facts[0][1] == 0 and facts[1][1] == .7, facts)
    return dict(accuracy_recall=facts)


def fig_card_basket():
    baskets = [('Diapers', 'Beer', 'Milk'), ('Diapers', 'Beer'), ('Diapers', 'Bread'), ('Bread',), ('Milk', 'Bread')]
    items = ['Diapers', 'Beer', 'Milk', 'Bread']
    fig, ax = plt.subplots(figsize=(5.4, 3.5)); ax.axis('off')
    for j, name in enumerate(items): ax.text(1.6 + j, 6.0, name, ha='center', fontweight='bold')
    n_x = sum('Diapers' in b for b in baskets); n_xy = sum({'Diapers', 'Beer'} <= set(b) for b in baskets)
    for i, b in enumerate(baskets):
        y = 5.3 - i * .75
        if {'Diapers', 'Beer'} <= set(b): ax.add_patch(plt.Rectangle((0, y - .33), 5.1, .66, fc='#cfe3f3', ec='none'))
        ax.text(.1, y, f'basket {i + 1}', va='center')
        for j, name in enumerate(items): ax.text(1.6 + j, y, '●' if name in b else '·', ha='center', va='center', fontsize=15, color=BLUE if name in b else GREY)
    ax.text(0, 1.15, f'support(Diapers → Beer) = both / all baskets = {n_xy} / {len(baskets)} = {n_xy / len(baskets):.0%}', fontsize=11)
    ax.text(0, .5, f'confidence(Diapers → Beer) = both / with Diapers = {n_xy} / {n_x} = {n_xy / n_x:.0%}', fontsize=11)
    n_y = sum('Beer' in b for b in baskets)
    ax.text(0, -.15, f'confidence(Beer → Diapers) = both / with Beer = {n_xy} / {n_y} = {n_xy / n_y:.0%}', fontsize=11)
    ax.set_xlim(0, 5.6); ax.set_ylim(-.45, 6.4)
    fig.tight_layout(); save(fig, 'card-basket')
    check((n_xy, n_x, n_y, len(baskets)) == (2, 3, 2, 5), (n_xy, n_x, n_y))
    return dict(support=n_xy / len(baskets), confidence=round(n_xy / n_x, 2))


def fig_card_apriori():
    items = ['Beer', 'Diapers', 'Milk']
    pos = {'B': (0, 2), 'D': (2, 2), 'M': (4, 2), 'BD': (0, 1), 'BM': (2, 1), 'DM': (4, 1), 'BDM': (2, 0)}
    label = {k: '{' + ', '.join(n for n in items if n[0] in k) + '}' for k in pos}
    infrequent = 'BD'
    fig, ax = plt.subplots(figsize=(5.8, 2.9)); ax.axis('off')
    for a in pos:
        for b in pos:
            if len(b) == len(a) + 1 and set(a) <= set(b):
                ax.plot(*zip(pos[a], pos[b]), color=GREY, lw=.9, zorder=1)
    states = {}
    looks = {'kept': ('#cfe3f3', BLUE, 1.2, '-'), 'infrequent': ('#fbe3b5', RED, 2.2, '-'), 'pruned': ('#e5e7eb', GREY, 2.2, '--')}
    for k, p in pos.items():
        state = 'infrequent' if k == infrequent else 'pruned' if set(infrequent) < set(k) else 'kept'
        states[k] = state
        fc, ec, lw, ls = looks[state]
        ax.text(*p, label[k], ha='center', va='center', bbox=dict(boxstyle='round,pad=.45', fc=fc, ec=ec, lw=lw, ls=ls), fontsize=11, zorder=3)
    ax.text(0, .55, 'infrequent', ha='center', color=RED, fontweight='bold')
    ax.text(3.3, 0, 'never counted', va='center', color=GREY, fontweight='bold')
    ax.set_xlim(-1, 5.2); ax.set_ylim(-.35, 2.35)
    fig.tight_layout(); save(fig, 'card-apriori')
    check([k for k, v in states.items() if v == 'pruned'] == ['BDM'], states)
    return states


def fig_card_rfm_grid():
    seg = [('Champions', (5, 5), (4, 5)), ('Loyal customers', (3, 4), (4, 5)), ('Potential loyalists', (4, 5), (2, 3)),
           ('New', (5, 5), (1, 1)), ('Promising', (4, 4), (1, 1)), ('Need\nattention', (3, 3), (3, 3)),
           ('About to\nsleep', (3, 3), (1, 2)), ("Can't lose\nthem", (1, 2), (5, 5)), ('At risk', (1, 2), (3, 4)), ('Hibernating', (1, 2), (1, 2))]
    fills = ['#9fd8c1', '#cbeadd', '#cfe3f3', '#e4f0fa', '#e4f0fa', '#fdf0cf', '#fdf0cf', '#f4b6a6', '#f9d3c8', '#e5e7eb']
    fig, ax = plt.subplots(figsize=(6.0, 4.6))
    owner: dict[tuple[int, int], str] = {}
    for (name, (r0, r1), (f0, f1)), fc in zip(seg, fills):
        ax.add_patch(plt.Rectangle((r0 - .5, f0 - .5), r1 - r0 + 1, f1 - f0 + 1, fc=fc, ec='white', lw=3))
        ax.text((r0 + r1) / 2, (f0 + f1) / 2, name, ha='center', va='center', fontsize=9.5)
        for r in range(r0, r1 + 1):
            for f in range(f0, f1 + 1):
                check((r, f) not in owner, f'cell {(r, f)} is in {owner.get((r, f))} and {name}')
                owner[(r, f)] = name
    ax.set_xlim(.5, 5.5); ax.set_ylim(.5, 5.5); ax.set_aspect('equal'); ax.tick_params(length=0)
    ax.set_xticks(range(1, 6)); ax.set_yticks(range(1, 6)); ax.set_xlabel('R score (5 = bought recently)'); ax.set_ylabel('F score (5 = buys often)')
    for sp in ax.spines.values(): sp.set_visible(False)
    fig.tight_layout(); save(fig, 'card-rfm-grid')
    check(len(owner) == 25, f'{len(owner)} of 25 cells named')
    check(owner[(5, 2)] == 'Potential loyalists' and owner[(5, 1)] == 'New' and owner[(1, 5)] == owner[(2, 5)] == "Can't lose\nthem" and owner[(5, 4)] == 'Champions', "the card's own examples")
    return dict(segments=len(seg))


def fig_card_som_update():
    grid = np.array([[(i, j) for i in range(4)] for j in range(4)], float)
    x = np.array([2.6, 2.5])
    d = np.linalg.norm(grid - x, axis=-1); by, bx = np.unravel_index(d.argmin(), d.shape)
    gy, gx = np.mgrid[0:4, 0:4]
    h = np.exp(-((gy - by) ** 2 + (gx - bx) ** 2) / (2 * .8 ** 2)); h[h < .1] = 0
    new = grid + .6 * h[..., None] * (x - grid)
    fig, axes = plt.subplots(1, 2, figsize=(5.8, 3.1), sharex=True, sharey=True)
    for ax, W, title in zip(axes, (grid, new), ('1. Find the BMU', '2. Pull it and neighbours')):
        for k in range(4): ax.plot(W[k, :, 0], W[k, :, 1], color=GREY, lw=1); ax.plot(W[:, k, 0], W[:, k, 1], color=GREY, lw=1)
        ax.scatter(W[..., 0].ravel(), W[..., 1].ravel(), s=36, color=BLUE, zorder=3)
        ax.scatter(*x, s=190, marker='*', color=ORANGE, edgecolor='black', zorder=5); bare(ax, title); ax.set_aspect('equal')
    axes[0].scatter(*grid[by, bx], s=150, facecolor='none', edgecolor=RED, linewidth=2.4, zorder=4)
    axes[0].annotate('BMU', grid[by, bx], xytext=(10, -22), textcoords='offset points', color=RED, fontweight='bold')
    axes[0].annotate('input x', x, xytext=(8, 8), textcoords='offset points', fontweight='bold')
    for a, b in zip(grid[h > 0], new[h > 0]):
        axes[1].annotate('', xy=b, xytext=a, arrowprops=dict(arrowstyle='->', color=RED, lw=1.2), zorder=4)
    fig.tight_layout(); save(fig, 'card-som-update')
    moved = np.linalg.norm(new - grid, axis=-1)
    check(moved[by, bx] > 0 and (moved == 0).sum() >= 6 and (moved > 0).sum() >= 4, moved.round(2))
    return dict(bmu=[int(by), int(bx)], moved=int((moved > 0).sum()), still=int((moved == 0).sum()))


def fig_card_som_topology():
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(5.4, 2.9))
    counts = []
    for ax, hexa, title in ((a1, False, 'Square: 4 neighbours'), (a2, True, 'Hexagonal: 6 neighbours')):
        P = np.array([(i + (.5 if hexa and j % 2 else 0), j * (np.sqrt(3) / 2 if hexa else 1)) for j in range(5) for i in range(5)])
        c = P[12]
        d = np.linalg.norm(P - c, axis=1); near = (d > 0) & (d < 1.01)
        for p in P[near]: ax.plot(*zip(c, p), color=ORANGE, lw=2.2, zorder=1)
        ax.scatter(P[:, 0], P[:, 1], s=80, color='#cbd5e1', zorder=2)
        ax.scatter(P[near, 0], P[near, 1], s=110, color=ORANGE, zorder=3); ax.scatter(*c, s=140, color=RED, edgecolor='black', zorder=4)
        bare(ax, title); ax.set_aspect('equal'); ax.set_xlim(-.6, 5.0); ax.set_ylim(-.6, 4.6)
        counts.append(int(near.sum()))
    fig.tight_layout(); save(fig, 'card-som-topology')
    check(counts == [4, 6], counts)
    return dict(neighbours=counts)


def fig_card_umatrix():
    rng = np.random.default_rng(19)
    X = np.vstack([c + rng.normal(0, .45, (150, 3)) for c in ((-2, -2, 0), (2, 2, 1))])
    U = umatrix(train_som(X, side=8, iters=5000, seed=4))
    fig, ax = plt.subplots(figsize=(4.8, 3.6))
    im = ax.imshow(U, cmap='magma_r', origin='upper'); colour_check('card-umatrix', im)
    fig.colorbar(im, ax=ax, fraction=.046, pad=.03, label='distance to neighbours')
    low = U < np.percentile(U, 60)
    lab, n = ndimage.label(low)
    big = sorted(range(1, n + 1), key=lambda k: -(lab == k).sum())[:2]
    for name, k in zip(('cluster 1', 'cluster 2'), big):
        yy, xx = np.nonzero(lab == k)
        ax.text(xx.mean(), yy.mean(), name, ha='center', va='center', color='black', fontweight='bold')
    bare(ax, 'Dark ridge = the border')
    fig.tight_layout(); save(fig, 'card-umatrix')
    sizes = sorted(np.bincount(lab.ravel())[1:], reverse=True)
    check(n == 2 and sizes[1] >= 8, f'two valleys expected: {n} {sizes}')
    return dict(valleys=n, sizes=[int(v) for v in sizes])


def fig_card_knn():
    P = {'P1': ((1, 1), 'A'), 'P2': ((2, 1), 'A'), 'P3': ((4, 4), 'B'), 'P4': ((5, 4), 'B')}  # the card's own example
    Q = np.array([2, 2])
    d = {k: float(np.linalg.norm(np.array(p) - Q)) for k, (p, _) in P.items()}
    near = sorted(d, key=d.get)
    fig, ax = plt.subplots(figsize=(5.4, 3.5))
    for k, style in ((1, '-'), (3, '--')):
        r = d[near[k - 1]] + .06
        ax.add_patch(Circle(Q, r, fill=False, ls=style, lw=1.8, color=RED))
        ax.text(Q[0], Q[1] + r + .08, f'k = {k}', ha='center', color=RED, fontweight='bold')
    for name, (p, cls) in P.items():
        ax.scatter(*p, s=80, color=BLUE if cls == 'A' else ORANGE, marker='o' if cls == 'A' else 's', zorder=3)
        left = name in ('P1', 'P3')
        ax.annotate(f'{name} ({cls}), {d[name]:.1f}', p, xytext=(-9 if left else 9, -16), textcoords='offset points', ha='right' if left else 'left', fontsize=10.5)
    ax.scatter(*Q, s=170, marker='*', color=GREEN, edgecolor='black', zorder=4); ax.annotate('Q', Q, xytext=(-18, 2), textcoords='offset points', fontweight='bold')
    ax.set_xlim(-1.4, 7.4); ax.set_ylim(-1.0, 5.3); ax.set_aspect('equal'); bare(ax)
    fig.tight_layout(); save(fig, 'card-knn')
    votes = [P[k][1] for k in near[:3]]
    check(near[:3] == ['P2', 'P1', 'P3'] and votes.count('A') == 2, (near, d))
    return dict(nearest=near[:3], votes=votes)


def fig_card_apriori_join():
    l2 = ['AB', 'AC', 'AD', 'BC', 'BD']  # the card's own example
    joined = [a + b[1] for i, a in enumerate(l2) for b in l2[i + 1:] if a[0] == b[0]]
    missing = {c: [p for p in (c[0] + c[1], c[0] + c[2], c[1] + c[2]) if p not in l2] for c in joined}
    kept = [c for c in joined if not missing[c]]
    fig, ax = plt.subplots(figsize=(5.8, 2.9)); ax.axis('off')
    box = lambda x, y, text, fc, ec, ls='-': ax.text(x, y, text, ha='center', va='center', fontsize=12, bbox=dict(boxstyle='round,pad=.38', fc=fc, ec=ec, ls=ls, lw=1.5))
    for x, title in ((0, 'L2: frequent pairs'), (2.3, 'Join'), (4.6, 'Prune: C3')):
        ax.text(x, 4.75, title, ha='center', fontweight='bold')
    for i, c in enumerate(l2): box(0, 4 - i, '{' + ', '.join(c) + '}', '#cfe3f3', BLUE)
    for i, c in enumerate(joined):
        y = 3.6 - i * 1.07
        box(2.3, y, '{' + ', '.join(c) + '}', '#cfe3f3', BLUE)
        if missing[c]:
            box(4.6, y, '{' + ', '.join(c) + '}', '#e5e7eb', GREY, '--')
            ax.plot([4.14, 5.06], [y, y], color=RED, lw=2, zorder=5)
            ax.text(4.6, y - .47, f'{{{", ".join(missing[c][0])}}} not in L2', ha='center', va='center', color=RED, fontsize=9.5)
        else:
            box(4.6, y, '{' + ', '.join(c) + '}', '#cbeadd', GREEN)
    for x in (1.15, 3.45): ax.annotate('', xy=(x + .35, 2), xytext=(x - .35, 2), arrowprops=dict(arrowstyle='->', color=GREY, lw=2))
    ax.set_xlim(-.9, 5.6); ax.set_ylim(-.4, 5.0)
    fig.tight_layout(); save(fig, 'card-apriori-join')
    check(joined == ['ABC', 'ABD', 'ACD', 'BCD'] and kept == ['ABC', 'ABD'] and missing['ACD'] == ['CD'] == missing['BCD'], (joined, missing))
    return dict(joined=joined, kept=kept)


def fig_card_fuzzy():
    rng = np.random.default_rng(8)
    C = np.array([(0.0, 0.0), (5.0, 0.0)])
    p = np.array([5 / (1 + np.sqrt(7 / 3)), 0.0])  # where the fuzzy weights (m = 2) are 0.7 and 0.3
    d = np.linalg.norm(C - p, axis=1); u = (1 / d ** 2) / (1 / d ** 2).sum()
    clouds = [c + rng.normal(0, .8, (40, 2)) for c in C]
    fig, axes = plt.subplots(1, 2, figsize=(5.8, 2.6), sharex=True, sharey=True)
    for ax, title, label in zip(axes, ('K-Means: one cluster', 'Fuzzy C-Means: shares'), ('(1, 0)', f'({u[0]:.1f}, {u[1]:.1f})')):
        for pts, colour, marker in zip(clouds, (BLUE, ORANGE), ('o', 's')):
            ax.scatter(pts[:, 0], pts[:, 1], s=16, color=colour, marker=marker, alpha=.55)
        for c, colour, name in zip(C, (BLUE, ORANGE), ('cluster 1', 'cluster 2')):
            ax.scatter(*c, s=170, marker='X', color=colour, edgecolor='black', zorder=4)
            ax.text(c[0], -2.45, name, ha='center', fontsize=10.5)
        ax.scatter(*p, s=170, marker='*', color=GREEN, edgecolor='black', zorder=5)
        ax.text(p[0], 2.1, label, ha='center', fontweight='bold', fontsize=12.5)
        ax.annotate('', xy=(p[0], .25), xytext=(p[0], 1.75), arrowprops=dict(arrowstyle='->', color='black', lw=1.1))
        bare(ax, title); ax.set_aspect('equal'); ax.set_xlim(-2.2, 7.2); ax.set_ylim(-2.8, 3.1)
    fig.tight_layout(); save(fig, 'card-fuzzy')
    check(np.allclose(u, (.7, .3)) and d[0] < d[1], (u, d))
    return dict(weights=u.round(2).tolist())


def fig_card_gmm_shapes():
    rng = np.random.default_rng(9)
    a = np.radians(66)
    turn = np.array([(np.cos(a), -np.sin(a)), (np.sin(a), np.cos(a))])
    X = (rng.normal(0, 1, (20, 2)) * (1.7, .45)) @ turn.T
    X -= X.mean(0)
    S = np.cov(X.T, bias=True)  # what each covariance type keeps of the same data
    shapes = {'spherical': np.eye(2) * np.trace(S) / 2, 'diag': np.diag(np.diag(S)), 'full': S}
    fig, axes = plt.subplots(1, 3, figsize=(5.8, 2.6), sharex=True, sharey=True)
    t = np.linspace(0, 2 * np.pi, 120); circle = np.c_[np.cos(t), np.sin(t)]
    area = {}
    for ax, (name, cov) in zip(axes, shapes.items()):
        val, vec = np.linalg.eigh(cov)
        e = 2 * (circle * np.sqrt(val)) @ vec.T
        ax.fill(e[:, 0], e[:, 1], color='#cfe3f3', zorder=1); ax.plot(e[:, 0], e[:, 1], color=BLUE, lw=1.8, zorder=2)
        ax.scatter(X[:, 0], X[:, 1], s=20, color='#111827', zorder=3)
        bare(ax, name); ax.set_aspect('equal'); ax.set_xlim(-3.4, 3.4); ax.set_ylim(-3.8, 3.8)
        area[name] = float(np.sqrt(np.linalg.det(cov)))
    fig.tight_layout(); save(fig, 'card-gmm-shapes')
    check(S[1, 1] > 1.5 * S[0, 0] and S[0, 1] > 0 and area['full'] < .7 * area['diag'] <= .7 * area['spherical'], (S.round(2), area))
    return {k: round(v, 2) for k, v in area.items()}


def fig_card_tree_split():
    yes = np.array([(.6, 1.0), (1.1, 2.6), (1.7, 1.7), (2.2, 3.3), (4.1, 3.0), (5.0, 1.2)])
    no = np.array([(3.6, 1.4), (4.4, .7), (5.3, 2.4), (5.6, 3.4)])
    cut = 3.0
    def entropy(n_yes, n_no):
        return float(-sum(q * np.log2(q) for q in (n_yes / (n_yes + n_no), n_no / (n_yes + n_no)) if q)) + 0.0
    left = (int((yes[:, 0] < cut).sum()), int((no[:, 0] < cut).sum()))
    right = (len(yes) - left[0], len(no) - left[1])
    H = [entropy(len(yes), len(no)), entropy(*left), entropy(*right)]
    gain = H[0] - (sum(left) * H[1] + sum(right) * H[2]) / 10
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(5.8, 2.9), gridspec_kw=dict(width_ratios=[1.15, 1]))
    a1.axis('off'); a1.set_xlim(0, 4); a1.set_ylim(0, 3)
    node = lambda x, y, counts, h: a1.text(x, y, f'{counts[0]} Yes, {counts[1]} No\nH = {abs(h):.3g}', ha='center', va='center', fontsize=10.5, bbox=dict(boxstyle='round,pad=.4', fc='#cfe3f3', ec=BLUE))
    for x in (1.0, 3.0): a1.plot([2, x], [2.4, .7], color=GREY, lw=1.2, zorder=0)
    node(2, 2.5, (len(yes), len(no)), H[0]); node(1.0, .6, left, H[1]); node(3.0, .6, right, H[2])
    a1.text(1.3, 1.6, 'x < 3', ha='right', fontsize=10.5); a1.text(2.7, 1.6, 'x >= 3', ha='left', fontsize=10.5)
    a2.axvspan(0, cut, color='#cbeadd'); a2.axvline(cut, color='black', lw=1.8)
    a2.scatter(yes[:, 0], yes[:, 1], s=55, color=BLUE, label='Yes', zorder=3)
    a2.scatter(no[:, 0], no[:, 1], s=55, color=ORANGE, marker='s', label='No', zorder=3)
    a2.set_xlim(0, 6); a2.set_ylim(0, 4); a2.set_xticks([cut]); a2.set_yticks([]); a2.set_xlabel('x')
    a2.legend(loc='lower center', bbox_to_anchor=(.5, 1.0), ncol=2, frameon=False, fontsize=10.5)
    fig.tight_layout(); save(fig, 'card-tree-split')
    check((left, right) == ((4, 0), (2, 4)) and [round(h, 3) for h in H] == [.971, 0, .918] and round(gain, 3) == .42, (left, right, H, gain))
    return dict(entropy=[round(h, 3) for h in H], gain=round(gain, 3))


FIGURES = [fig_knn_panels, fig_knn_curve, fig_som_umatrix_hits, fig_som_planes, fig_scatter_outlier, fig_corr_panels, fig_corr_leverage,
           fig_box_outliers, fig_corr_heatmap, fig_chart_choices, fig_pie_eight, fig_truncated_bars, fig_dendro_cut, fig_dendro_gap,
           fig_elbow_silhouette, fig_silhouette_split, fig_dbscan_types, fig_cluster_profile,
           fig_pair_scatter_plane, fig_pair_tree_rects, fig_pair_segment_maps, fig_pair_kmeans_runs, fig_pair_dendrograms,
           fig_card_kmeans_steps, fig_card_dendro_cut, fig_card_linkage, fig_card_dbscan_types, fig_card_dbscan_eps, fig_card_elbow,
           fig_card_silhouette, fig_card_scaling, fig_card_box_fences, fig_card_mean_median, fig_card_corr_matrix, fig_card_pearson,
           fig_card_spearman, fig_card_lie_factor, fig_card_distance, fig_card_confusion, fig_card_basket, fig_card_apriori,
           fig_card_rfm_grid, fig_card_som_update, fig_card_som_topology, fig_card_umatrix, fig_card_knn,
           fig_card_apriori_join, fig_card_fuzzy, fig_card_gmm_shapes, fig_card_tree_split]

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
