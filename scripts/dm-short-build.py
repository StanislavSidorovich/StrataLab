"""Writes "Theory in short" of the Data Mining course: src/data/dmShort/chapters.json (texts) and figures/*.svg.

    python scripts/dm-short-build.py

The texts and numbers were checked against the course slides; every number on a picture is computed here and asserted.
The figures are styled by src/ui/dmShortFigure.css and shown by src/ui/DmShortFigure.tsx. Don't edit the output by hand."""
import html, json, math, pathlib, random

OUT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'data' / 'dmShort'
CHAPTERS = {}


# ---------- SVG helpers
def T(x, y, s, cls='', anchor='middle'):
    return f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}" class="{cls}">{s}</text>'
def circ(x, y, cls, r=8):
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" class="{cls}"/>'
def sq(x, y, cls, h=7.5):
    return f'<rect x="{x-h:.1f}" y="{y-h:.1f}" width="{2*h}" height="{2*h}" class="{cls}"/>'
def rect(x, y, w, h, cls, rx=6, extra=''):
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" class="{cls}" {extra}/>'
def line(x1, y1, x2, y2, cls):
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" class="{cls}"/>'
def arrow(x1, y1, x2, y2, gap=0):
    a = math.atan2(y2 - y1, x2 - x1)
    ex, ey = x2 - gap * math.cos(a), y2 - gap * math.sin(a)
    p = lambda d, w: f'{ex - d*math.cos(a) - w*math.sin(a):.1f} {ey - d*math.sin(a) + w*math.cos(a):.1f}'
    return line(x1, y1, ex - 6*math.cos(a), ey - 6*math.sin(a), 'move') + f'<path d="M{ex:.1f} {ey:.1f}L{p(8,4.5)}L{p(8,-4.5)}z" class="head"/>'
def star(x, y, cls, R=12, r=5.2):
    pts = ' '.join(f'{x + (r if i % 2 else R)*math.cos(math.pi*(i/5 - .5)):.1f},{y + (r if i % 2 else R)*math.sin(math.pi*(i/5 - .5)):.1f}' for i in range(10))
    return f'<polygon points="{pts}" class="{cls}"/>'


def svg(name, h, label, body, y=0, x=0, w=400):
    """A figure file; `y` crops a panel out of a taller drawing. Returns the mark the page puts the file in place of."""
    (OUT / 'figures' / f'{name}.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" role="img" aria-label="{label}">{body}</svg>\n', encoding='utf-8', newline='\n')
    return f'<!--fig:{name}-->'


def box(cls, *parts):
    return f'<div class="{cls}">' + ''.join(parts) + '</div>'


def split(*parts):
    return box('th-split', *parts)


def dl(items, cls=''):
    return f'<dl class="{cls}">' + ''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in items) + '</dl>'


# ---------- one chapter: the same tabs in every one (four ideas, one per figure, mix-ups, a task, the rest)
# An idea is a text, or (text, figure mark) to stand the figure beside it. `mix_intro`: a line (and a scheme) above the
# mix-ups table. `reminder`: what to remember, beside the task. A chapter without them looks as before.
def page(cid, title, minutes, ideas, figures, mix, question, answer, also, links, mix_intro=None, reminder=None, extra=None, pick=None):
    if any(isinstance(i, tuple) for i in ideas[0]):
        items = [i if isinstance(i, tuple) else (i, '') for i in ideas[0]]
        ideas_html = '<ol class="ideas ideas-fig">' + ''.join(f'<li><div class="th-idea"><div>{t}</div>{f}</div></li>' for t, f in items) + '</ol>'
    else:
        ideas_html = '<ol class="ideas">' + ''.join(f'<li>{i}</li>' for i in ideas[0]) + '</ol>'
    CHAPTERS[cid] = {
        'id': cid, 'title': title, 'minutes': minutes,
        'ideas': split(ideas_html, ideas[1]) if ideas[1] else ideas_html,
        'topics': [{'id': i, 'label': label, 'title': t, 'html': h} for i, label, t, h in figures],
        'mix': [{'a': a, 'x': x, 'b': b, 'y': y} for a, x, b, y in mix],
        'question': question, 'answer': answer,
        'also': [{'term': t, 'text': d} for t, d in also],
        'links': [{'topic': t, 'name': n} for t, n in links],
    }
    if mix_intro: CHAPTERS[cid]['mixIntro'] = mix_intro
    if reminder: CHAPTERS[cid]['reminder'] = reminder
    if extra: CHAPTERS[cid]['extra'] = extra
    if pick: CHAPTERS[cid]['pick'] = pick


def parts(lead, items):
    """A task or an answer in several parts: the question on its own line, then a), b), c) each on its own."""
    return (f'<p>{lead}</p>' if lead else '') + '<ol class="th-parts">' + ''.join(f'<li>{i}</li>' for i in items) + '</ol>'


def pick(lead, items, options, help=None):
    """The same task answered by choosing: `items` are (text,) for a part to solve on paper, or (text, right, why) for a
    part with choices; `options` is [(group name, [option, ...])], or one such list per part. `right` is one option per
    group, a tuple when more than one is accepted."""
    out = []
    for k, item in enumerate(items):
        if len(item) == 1:
            out.append({'text': item[0]})
            continue
        text, right, why = item
        groups = options[k] if isinstance(options, dict) else options
        right = right if isinstance(right, list) else [right]
        assert len(right) == len(groups)
        gs = []
        for (name, opts), r in zip(groups, right):
            r = list(r) if isinstance(r, tuple) else [r]
            assert r and all(x in opts for x in r), (name, r)
            gs.append({'name': name, 'options': opts, 'right': r})
        out.append({'text': text, 'why': why, 'groups': gs})
    d = {'lead': lead, 'parts': out}
    if help: d['help'] = {'label': help[0], 'html': help[1]}
    return d


def phases(items):
    """A strip of the steps of a process: (name, note, pair) where pair is '', 'a' or 'b' (the two that are compared)."""
    lis = []
    for i, (n, t, p) in enumerate(items):
        cls = f' class="pair-{p}"' if p else ''
        lis.append(f'<li{cls}><b>{i + 1}. {n}</b><span>{t}</span></li>')
    return '<ol class="th-strip">' + ''.join(lis) + '</ol>'


def skew(x0, y0, w, h, right=True):
    """A skewed curve (lognormal) on a baseline, and where its mode, median and mean stand."""
    s, top = .8, 3.6
    pdf = lambda x: math.exp(-math.log(x)**2/(2*s*s))/x if x > 0 else 0
    mode, median, mean = math.exp(-s*s), 1.0, math.exp(s*s/2)
    assert mode < median < mean
    px = lambda x: x0 + (x if right else top - x)*w/top
    peak = pdf(mode)
    py = lambda x: y0 - pdf(x)/peak*h
    pts = ' '.join(f'{px(k*top/90):.1f},{py(k*top/90):.1f}' for k in range(91))
    o = [line(x0, y0, x0 + w, y0, 'axis'), f'<polyline points="{pts}" class="curve"/>']
    at = {'mode': mode, 'median': median, 'mean': mean}
    o += [line(px(v), y0, px(v), py(v), {'mode': 'm-mode', 'median': 'm-median', 'mean': 'm-mean'}[k]) for k, v in at.items()]
    return o, {k: px(v) for k, v in at.items()}


def node(x, y, w, h, *rows):
    """A box with one or two centred lines."""
    ys = [y + h/2 + 5] if len(rows) == 1 else [y + h/2 - 3, y + h/2 + 13]
    return rect(x, y, w, h, 'node') + ''.join(T(x + w/2, yy, r, 't b' if k == 0 else 't') for k, (r, yy) in enumerate(zip(rows, ys)))


def clust_reminder():
    """Two k-means steps on other points, the silhouette and the two linkages."""
    X = [4, 6, 13, 17]
    A, B = 4, 6
    g = [0 if abs(x - A) <= abs(x - B) else 1 for x in X]
    nb = sum(x for x, gi in zip(X, g) if gi) / g.count(1)
    assert g == [0, 1, 1, 1] and nb == 12 and (4 - 1)/4 == .75
    fx = lambda v: 20 + (v - 3)*21
    o = []
    for k, (title, cb) in enumerate((('1. Assign: join the nearest centre', B), ('2. Move: B to the mean, 12', nb))):
        y = 4 + 62*k
        o += [T(4, y + 12, title, 'b', 'start'), line(10, y + 30, 330, y + 30, 'axis')]
        o += [circ(fx(x), y + 30, 'ga', 6) if gi == 0 else sq(fx(x), y + 30, 'gb', 5) for x, gi in zip(X, g)]
        o += [star(fx(A), y + 46, 'cena', 9, 4), star(fx(cb), y + 46, 'cenb', 9, 4), T(fx(A) - 12, y + 52, 'A', 'b', 'end'), T(fx(cb) + 12, y + 52, 'B', 'b', 'start')]
    fig = svg('clust-remind', 132, 'Points 4, 6, 13 and 17 with centres 4 and 6: first each point joins the nearest centre, then centre B moves to 12', ''.join(o), w=340)
    return card('three rules', ['k-means: assign to the nearest centre, move each centre to the mean, repeat.', 's = (b \u2212 a) / max(a, b)',
                                'Single linkage: nearest pair. Complete: farthest pair.'],
                'a = 1, b = 4: s = 3 / 4 = 0.75. One k-means round, centres 4 and 6:', fig)


# ====================================================================== Clustering
def clust_extra():
    """Spectral steps, the cluster scores side by side, and one calculation each for ARI and HDBSCAN."""
    steps = phases([('Graph', 'link near neighbours, a weight on each link', ''),
                    ('Laplacian L = D \u2212 W', 'W: the link weights; D: their sum for each point', ''),
                    ('Eigenvectors', 'take those of the K smallest eigenvalues: one new column each', ''),
                    ('k-means', 'cluster the rows of these new columns', '')])
    scores = [('Calinski-Harabasz', 'spread between clusters / spread inside them', 'higher', 'favours round clusters; fast, uses only the centres'),
              ('Davies-Bouldin', 'for each cluster its worst neighbour: both spreads / gap between centres', 'lower, from 0', 'fails on rings (same centre)'),
              ('DBCV (Density-Based Clustering Validation)', 'gap between clusters against the widest gap inside one', 'higher, \u22121 to 1', 'for any shape; noise points lower it'),
              ('ARI (Adjusted Rand Index)', 'pairs of cases grouped alike by the clusters and by known labels', 'higher, at most 1; 0 = chance', 'needs known labels; renaming clusters changes nothing')]
    table = ('<table class="th-scores"><thead><tr><th>Score</th><th>What it compares</th><th>Better</th><th>Watch out</th></tr></thead><tbody>'
             + ''.join(f'<tr><th scope="row">{n}</th><td data-h="Compares">{w}</td><td data-h="Better">{b}</td><td data-h="Watch out">{x}</td></tr>' for n, w, b, x in scores)
             + '</tbody></table>')
    # ARI: 6 cases, known labels in the rows, clusters in the columns
    cells = ((3, 0), (1, 2))
    pairs = lambda m: m*(m - 1)//2
    n = sum(map(sum, cells))
    index = sum(pairs(c) for r in cells for c in r)
    a, b = sum(pairs(sum(r)) for r in cells), sum(pairs(sum(c)) for c in zip(*cells))
    e, top = a*b/pairs(n), (a + b)/2
    ari = (index - e)/(top - e)
    assert (n, index, a, b, pairs(n), e, top, round(ari, 2)) == (6, 4, 6, 7, 15, 2.8, 6.5, .32)
    ari_html = ('<div><h3 class="th-h3">ARI, by hand</h3><p>pairs(m) = m(m \u2212 1) / 2. <b>ARI = (index \u2212 E) / (max \u2212 E)</b>: index = pairs summed over the cells, '
                'A and B = over the row and the column totals, E = A \u00d7 B / pairs(n), max = (A + B) / 2.</p>'
                + data_table(('6 cases', 'cluster 1', 'cluster 2', 'total'), [('label yes', 3, 0, 3), ('label no', 1, 2, 3), ('total', 4, 2, 6)])
                + f'<p>index = 3 + 0 + 0 + 1 = 4; A = 3 + 3 = 6; B = 6 + 1 = 7; E = 6 \u00d7 7 / 15 = 2.8; max = 6.5.<br>ARI = (4 \u2212 2.8) / (6.5 \u2212 2.8) = <b>{ari:.2f}</b>.</p></div>')
    # HDBSCAN: points on a line, k = 3, the point itself counted
    xs = (1, 2, 4, 9)
    core = lambda x: sorted(abs(x - y) for y in xs)[2]
    mr = max(core(2), core(4), abs(2 - 4))
    stab = sum(v - .1 for v in (.2, .4, .5))
    assert (core(2), core(4), mr, round(stab, 1), .2/.5) == (2, 3, 3, .8, .4)
    hdb = ('<div><h3 class="th-h3">HDBSCAN, by hand</h3><p><b>core(x)</b> = distance to the k-th nearest point, x itself counted. <b>Mutual reachability</b> = max(core(x), core(y), d(x, y)). '
           'Density <b>\u03bb = 1 / distance</b>.</p>'
           f'<p>Points 1, 2, 4, 9 on a line, k = 3: core(2) = 2, core(4) = 3, d = 2, so they are <b>{mr}</b> apart and join at \u03bb = 1 / 3.</p>'
           '<p><b>Stability</b> = sum over the points of (\u03bb where it leaves \u2212 \u03bb where the cluster is born). Born at 0.1, points leave at 0.2, 0.4, 0.5: 0.1 + 0.3 + 0.4 = <b>0.8</b>. '
           'Two child clusters replace the parent only if their stabilities add up to more.</p>'
           '<p><b>Membership strength</b> = \u03bb where the point leaves / largest \u03bb of its cluster: 0.2 / 0.5 = <b>0.4</b>.</p></div>')
    return ('<h2 class="th-h">Spectral clustering</h2>' + steps
            + '<p>It finds rings and other connected shapes: the Laplacian measures the weight of the links a split cuts. You choose K. The <i>normalised</i> Laplacian balances dense and sparse groups.</p>'
            + '<h2 class="th-h">Cluster scores</h2>' + table + split(ari_html, hdb))


def clustering():
    X, start = [1, 3, 8, 10], [1, 3]
    def step(c):
        g = [min((0, 1), key=lambda i: abs(x - c[i])) for x in X]
        return g, [sum(x for x, gi in zip(X, g) if gi == i) / g.count(i) for i in (0, 1)]
    g1, c1 = step(start); g2, c2 = step(c1); g3, c3 = step(c2)
    assert (g1, c1, g2, c2) == ([0, 1, 1, 1], [1, 7], [0, 0, 1, 1], [2, 9]) and (g3, c3) == (g2, c2)
    fx = lambda v: 30 + (v - 1) * 37.8
    H = 170

    def frame(k, title, subs, groups, cents, moved=None, hi=None):
        y0 = k * H
        o = [T(8, y0 + 16, title, 'h', 'start')] + [T(8, y0 + 35 + 18*i, s, 's', 'start') for i, s in enumerate(subs)]
        ly = y0 + 96
        o.append(line(14, ly, 386, ly, 'axis'))
        o += [line(fx(v), ly - 3, fx(v), ly + 3, 'axis') for v in range(1, 11)]
        for x, g in zip(X, groups):
            if x == hi: o.append(circ(fx(x), ly, 'halo', 12))
            o.append(circ(fx(x), ly, 'ga') if g == 0 else sq(fx(x), ly, 'gb'))
            o.append(T(fx(x), ly - (17 if x == hi else 15), x, 'n'))
        for i, c in enumerate(cents):
            x, ab = fx(c), 'ab'[i]
            if moved and moved[i] != c:
                o.append(arrow(fx(moved[i]), ly + 24, x, ly + 24, 13))
            o.append(star(x, ly + 24, 'cen' + ab))
            o.append(T(x, ly + 52, f'centre {"AB"[i]}', 't' + ab) + T(x, ly + 67, f'= {c:g}', 't' + ab))
        return ''.join(o)

    frames = [
        frame(0, '1. Assign', ['A centre = the mean of the points in its group.', 'To start, guess two: 1 and 3. Join the nearest.'], g1, start),
        frame(1, '2. Move', ['Centre B goes to the mean of its group:', '(3 + 8 + 10) / 3 = 7.'], g1, c1, moved=start),
        frame(2, '3. Assign again: 3 changes group', ['From 3: distance 2 to centre A (1),', 'distance 4 to centre B (7).'], g2, c1, hi=3),
        frame(3, '4. Move again, then stop', ['Means are 2 and 9.', 'The next assign changes nothing.'], g2, c2, moved=c1)]
    cents = [start, c1, c1, c2]
    kmsvg = box('th-grid th-two', *[svg(f'clust-kmeans-{k + 1}', H, f'k-means step {k + 1} on the points 1, 3, 8 and 10: centre A = {cents[k][0]:g}, centre B = {cents[k][1]:g}', f, y=k*H) for k, f in enumerate(frames)])

    # DBSCAN
    EPS, MINPTS = 1.0, 4
    P = {'a': (1.62, 1.55), 'b': (1.90, 1.10), 'c': (1.92, 1.97), 'P': (2.45, 1.55), 'B': (3.30, 1.72), 'N': (4.15, 1.62)}
    nb = {k: [m for m in P if math.dist(P[k], P[m]) <= EPS] for k in P}
    core = [k for k in P if len(nb[k]) >= MINPTS]
    kind = {k: 'core' if k in core else ('border' if any(m in core for m in nb[k]) else 'noise') for k in P}
    assert all(abs(math.dist(P[i], P[j]) - EPS) >= 0.1 for i in P for j in P if i < j)
    assert [kind[k] for k in 'abcPBN'] == ['core']*4 + ['border', 'noise']
    assert [len(nb[k]) for k in 'PBN'] == [5, 3, 2]
    S = 88
    px = lambda x: (x - 1.25)*S + 24
    py = lambda y: (2.72 - y)*S + 22
    o = [circ(px(P[k][0]), py(P[k][1]), cls, EPS*S) for k, cls in (('P', 'r-core'), ('B', 'r-border'), ('N', 'r-noise'))]
    x, y, ang = px(P['P'][0]), py(P['P'][1]), math.radians(100)
    ex, ey = x + EPS*S*math.cos(ang), y - EPS*S*math.sin(ang)
    o.append(line(x, y, ex, ey, 'radius') + T(ex + 4, ey - 6, 'eps', 'n', 'start'))
    def cross(x, y, h=7):
        return f'<path d="M{x-h:.1f} {y-h:.1f}l{2*h} {2*h}M{x+h:.1f} {y-h:.1f}l{-2*h} {2*h}" class="p-noise"/>'
    for k in P:
        x, y = px(P[k][0]), py(P[k][1])
        o.append(circ(x, y, 'p-core') if kind[k] == 'core' else circ(x, y, 'p-border') if kind[k] == 'border' else cross(x, y))
    off = {'a': (-16, 5), 'b': (0, 25), 'c': (0, -14), 'P': (2, 28), 'B': (2, 28), 'N': (6, 28)}
    for k, (dx, dy) in off.items():
        o.append(T(px(P[k][0]) + dx, py(P[k][1]) + dy, f'{k}: {len(nb[k])}' if k in 'PBN' else len(nb[k]), 'n'))
    ly = int(py(P['B'][1]) + EPS*S + 8) + 16
    assert px(P['N'][0]) + EPS*S < 399
    o.append(circ(22, ly, 'p-core', 7) + T(34, ly + 5, 'core point', 's', 'start') + circ(148, ly, 'p-border', 7) + T(160, ly + 5, 'border point', 's', 'start')
             + cross(288, ly, 6) + T(302, ly + 5, 'noise point', 's', 'start'))
    o.append(T(14, ly + 30, 'Big circles = radius eps around P, B and N.', 's', 'start'))
    o.append(T(14, ly + 50, 'Number = points inside eps, itself included. minPts = 4', 's', 'start'))
    dbsvg = svg('clust-dbscan', ly + 60, 'DBSCAN: P is a core point with 5 points within eps, B is a border point with 3, N is noise with 2', ''.join(o))

    # three definitions of a cluster
    o = []
    for x, t, s in ((66, 'Around a centre', 'k-means'), (200, 'Branch of a tree', 'hierarchical'), (334, 'Dense region', 'DBSCAN')):
        o.append(T(x, 92, t, 'h3') + T(x, 110, s, 's'))
    o += [circ(66 + dx, dy, 'ga', 5) for dx, dy in ((-32, 26), (-15, 48), (-36, 52), (-13, 22))]
    o += [sq(66 + dx, dy, 'gb', 4.5) for dx, dy in ((15, 30), (43, 48), (16, 50), (42, 24))]
    for x, cls in ((43, 'a'), (95, 'b')):
        o.append(star(x, 38, 'cen' + cls, 10, 4.3) + T(x, 70, 'centre', 't t' + cls))
    o.append('<path d="M160 70V50H176V70M168 50V30H196M224 70V42H240V70M232 42V30H196M196 30V12" class="tree"/>' + line(150, 38, 250, 38, 'cut') + T(262, 42, 'cut', 't'))
    o += [circ(334 - 42*math.cos(math.radians(k*18)), 62 - 48*math.sin(math.radians(k*18)), 'ga', 4.5) for k in range(11)]
    o += [sq(314 + k*10, 56 + (0 if k in (0, 4) else 6), 'gb', 4) for k in range(5)]
    o.append(cross(334, 27, 4.5) + T(334, 45, 'noise', 't'))
    ways = svg('clust-ways', 116, 'Three ways to define a cluster', ''.join(o))

    # one small figure beside each of the four ideas (the third is the three definitions above)
    left = ((14, 20), (36, 44), (20, 62), (50, 24))
    right = ((96, 56), (116, 30), (124, 64), (100, 22))
    o = [circ(x, y, 'node', 6) for x, y in left + right]
    o += [arrow(150, 42, 178, 42)]
    o += [circ(188 + x, y, 'ga', 6) for x, y in left] + [sq(188 + x, y, 'gb', 5) for x, y in right]
    o += [T(70, 90, 'no labels', 's'), T(258, 90, 'two groups', 's')]
    i1 = mini('clust-idea-groups', 96, 'Unlabelled points on the left, the same points split into two groups on the right', ''.join(o))
    assert math.dist((0, 0), (3, 4)) == 5 and 3 + 4 == 7
    o = [line(50, 90, 140, 10, 'tree'), '<path d="M50 90H140V10" class="cut" style="fill:none"/>', circ(50, 90, 'ga', 6), circ(140, 10, 'gb', 6),
         T(95, 108, '3', ''), T(150, 56, '4', '', 'start'), T(4, 30, 'Euclidean 5', 'b', 'start'), T(170, 40, 'Manhattan', 'b', 'start'), T(170, 60, '3 + 4 = 7', '', 'start')]
    i2 = mini('clust-idea-distance', 114, 'Between two points 3 apart across and 4 apart up: the straight line is 5, the steps along the axes are 7', ''.join(o))
    rnd = random.Random(7)
    pts = [(rnd.uniform(10, 310), rnd.uniform(8, 68)) for _ in range(30)]
    c = [pts[0], pts[1]]
    for _ in range(30):
        g = [min((0, 1), key=lambda i: math.dist(q, c[i])) for q in pts]
        c = [(sum(q[0] for q, gi in zip(pts, g) if gi == i)/g.count(i), sum(q[1] for q, gi in zip(pts, g) if gi == i)/g.count(i)) for i in (0, 1)]
    assert min(g.count(0), g.count(1)) >= 8
    o = [circ(x, y, 'ga', 5) if gi == 0 else sq(x, y, 'gb', 4) for (x, y), gi in zip(pts, g)]
    o.append(T(4, 92, 'random points: k-means still finds 2 groups', 's', 'start'))
    i4 = mini('clust-idea-random', 98, 'Random points that k-means still splits into two groups', ''.join(o))

    # the elbow, the silhouette, the two linkages: small pictures in the mix-ups
    sse = [90, 40, 18, 15, 13]
    fx = lambda k: 30 + (k - 1)*52
    fy = lambda v: 56 - v*.5
    o = [line(20, 58, 250, 58, 'axis'), '<polyline points="' + ' '.join(f'{fx(k+1)},{fy(v):.1f}' for k, v in enumerate(sse)) + '" class="tree"/>']
    o += [circ(fx(k + 1), fy(v), 'ga', 4) for k, v in enumerate(sse)] + [circ(fx(3), fy(sse[2]), 'halo', 10), T(fx(3) + 6, fy(sse[2]) - 14, 'bend: k = 3', 'b', 'start')]
    o += [T(fx(k), 72, k, 't') for k in range(1, 6)] + [T(4, 12, 'SSE', 't b', 'start'), T(254, 72, 'k', 't', 'end')]
    elbow = pic('clust-elbow', 76, 'SSE falls as k grows: steeply up to k = 3, then slowly. The bend is at k = 3', ''.join(o))
    own, other, me = ((28, 10), (30, 46), (62, 48)), ((192, 8), (226, 28), (196, 48)), (62, 22)
    o = [line(*me, *q, 'tree') for q in own] + [line(*me, *q, 'cut') for q in other] + [circ(*q, 'ga', 6) for q in own] + [sq(*q, 'gb', 5) for q in other]
    o += [circ(*me, 'ga', 7), circ(*me, 'halo', 11), T(4, 72, 'a: solid lines, own cluster', 's', 'start'), T(4, 88, 'b: dashed, nearest other one', 's', 'start')]
    silh = pic('clust-silhouette', 94, 'One circled point with solid lines to its own cluster, which make a, and dashed lines to the nearest other cluster, which make b', ''.join(o))
    ca, cb = (30, 72), (168, 236)
    assert min(y - x for x in ca for y in cb) == 96 and max(y - x for x in ca for y in cb) == 206
    links = []
    for name, x1, x2, words in (('single', ca[1], cb[0], 'nearest pair'), ('complete', ca[0], cb[1], 'farthest pair')):
        o = [line(x1, 22, x2, 22, 'tree'), line(x1, 22, x1, 30, 'sep'), line(x2, 22, x2, 30, 'sep')]
        o += [circ(x, 32, 'ga', 6) for x in ca] + [sq(x, 32, 'gb', 5) for x in cb] + [T((x1 + x2)/2, 15, words, 'b')]
        links.append(pic(f'clust-link-{name}', 42, f'Two clusters; {name} linkage measures the {words}', ''.join(o)))

    # two silhouette plots: one bar per point, one band per cluster
    plots = []
    good = ((.8, .75, .7, .6), (.82, .72, .66, .55), (.78, .7, .62, .5))
    bad = ((.8, .75, .7, .6), (.45, .3, .1, -.15), (.4, .25, .05, -.1))
    for name, bands, label in (('good', good, 'three bands, all long'), ('bad', bad, 'one long band and two short ones with values below zero')):
        x0 = 76
        o = [line(x0, 2, x0, 92, 'axis'), T(x0, 106, '0', 't'), line(x0 + 150, 2, x0 + 150, 92, 'sep'), T(x0 + 150, 106, '1', 't'), T(x0 + 75, 106, 'silhouette', 't')]
        for k, vals in enumerate(bands):
            y = 4 + 31*k
            o.append(T(4, y + 15, f'cluster {k + 1}', 't', 'start'))
            o += [rect(x0 + min(v, 0)*150, y + 6*i, abs(v)*150, 5, ('proto', 'count', 'proto')[k], 0) for i, v in enumerate(vals)]
        plots.append(pic(f'clust-silplot-{name}', 110, f'Silhouette plot: {label}', ''.join(o)))

    page('clust', 'Clustering', 12,
         ([("<b>Clustering groups similar cases without labels.</b> Nobody says what the right group is (this is <i>unsupervised</i> learning). Classification learns from known labels.", i1),
           ("<b>The distance decides what \"similar\" means.</b> Euclidean is the straight line, Manhattan adds the steps along each axis. Scale the variables first, or the one with the largest numbers wins.", i2),
           ("<b>\"Cluster\" has more than one definition.</b> k-means needs the number of clusters k in advance, a tree lets you cut it later, DBSCAN needs no k and can leave points out as noise.", ways),
           ("<b>A good score is not the truth.</b> Algorithms find groups even in random data. Check that they are stable (they come back on a new sample) and that you can describe and use them.", i4)], box('th-pics th-wide', pic_dendrogram())),
         [('kmeans', 'k-means', 'k-means, step by step',
           '<p>Choose k and the starting <i>centroids</i> (the centre of a group, the mean of its points). Then repeat <b>assign</b> and <b>move</b> until nothing changes. '
           'Here k = 2: circles are group A, squares group B, a star in the group\'s colour under the line marks its centre.</p>\n' + kmsvg +
           '\n<p class="note">It aims at a small <b>SSE</b> (Sum of Squared Errors: the squared distances from the points to their own centroid). Another start can give another result, outliers pull the centres, and it expects round groups.</p>'
           '\n<p class="note">With Euclidean distance every step lowers SSE or keeps it. Where k-means stops depends on the start and need not be the best solution: try several starts.</p>'),
          ('dbscan', 'DBSCAN', 'DBSCAN: core, border, noise',
           '<p><b>DBSCAN</b> (Density-Based Spatial Clustering of Applications with Noise) counts the points within a radius <b>eps</b> of each point. <b>minPts</b> is the count that makes a place dense.</p>\n' + split(dbsvg,
           '<div><ul>\n<li><b>Core:</b> at least minPts points within eps (P has 5).</li>\n<li><b>Border:</b> fewer, but inside the circle of a core point (B has 3, P is within eps).</li>\n<li><b>Noise:</b> neither. N is next to B, but B is not core.</li>\n</ul>\n<p>Core points within eps of each other form one cluster; border points join it.</p></div>') + box('th-pics th-wide', pic_moons()))],
         [('Elbow', 'Plot SSE against k, take the bend. The smallest SSE is not the best k.' + elbow,
           'Silhouette', '(b \u2212 a) / max(a, b): a = mean distance to own cluster, b = to the nearest other. \u22121 to 1, higher is better.' + silh),
          ('k-means', 'Needs k first. Fast, points can change group. New cases go to the nearest centroid.',
           'Hierarchical', 'Builds a tree (dendrogram), cut at any height. A merge is never undone; no place for new cases.'),
          ('Single linkage', '<i>Linkage</i> = the distance between two clusters. Single: the two <b>nearest</b> points.' + links[0],
           'Complete linkage', 'The two <b>farthest</b> points. (Average: all pairs. <b>Ward</b>: smallest growth of the spread inside clusters.)' + links[1]),
          ('k-means', 'Every point gets a cluster. Round clusters.', 'DBSCAN', 'Any shape, noise is allowed, no k. One eps cannot fit very different densities.'),
          ('Good silhouette plot', 'Bars are long: the points sit well in their own cluster.' + plots[0],
           'Warning sign', 'Short bars, some below 0: one group split, or two real groups close. Check before lowering k.' + plots[1])],
         parts('New numbers.', ['Points <b>2, 5, 10, 12</b>, starting centres <b>2</b> and <b>5</b>. Where do the k-means centres end?',
                                'A point has a = <b>2</b> and b = <b>5</b>. What is its silhouette?',
                                'Clusters {1, 3} and {8, 10} on a line. What is their distance by single and by complete linkage?']),
         parts('', ['Groups {2} and {5, 10, 12} \u2192 centres 2 and 9. Point 5 is now nearer to 2: groups {2, 5} and {10, 12}. Nothing changes after that: the answer is <b>3.5 and 11</b>.',
                    '(5 \u2212 2) / 5 = <b>0.6</b>.', 'Single: 8 \u2212 3 = <b>5</b>. Complete: 10 \u2212 1 = <b>9</b>.']),
         [('k-means++', 'Spreads the starting centres: a point far from the chosen ones is more likely to be next.'),
          ('K-medoids, k-mode', 'The centre is a real point (less sensitive to outliers); modes replace means for categories.'),
          ('Choosing eps', "Start with minPts = 2 × number of variables. Sort each point's distance to its (minPts − 1)-th nearest other point; take eps at the bend."),
          ('HDBSCAN (Hierarchical DBSCAN)', 'No eps: keeps the clusters that stay stable over many density levels (calculation above).'),
          ('Fuzzy c-means, Gaussian mixture', 'Soft clusters: each point gets a degree or a probability for every cluster. For a mixture, the lowest BIC (Bayesian Information Criterion) picks the number.'),
          ('Resampling stability', 'Cluster redrawn samples (bootstrap) and compare with the full result by ARI; one cluster by Jaccard (shared / all). Slow; a wrong K can be stable.')],
         [('kmeans-01', 'K-means and SSE'), ('kmeans-03', 'Choosing k and k-means++'), ('hier-01', 'Hierarchical clustering and the dendrogram'), ('hier-02', 'Linkage criteria and Ward'),
          ('dbscan-01', 'DBSCAN: core, border, noise'), ('dbscan-02', 'DBSCAN: eps and minPts'), ('eval-03', 'Silhouette score'), ('clust-04', 'Distances'),
          ('kmeans-02', 'K-medoids and k-mode'), ('clust-08', 'Fuzzy c-means'), ('clust-09', 'Gaussian mixtures'), ('eval-04', 'BIC'),
          ('spect-01', 'Spectral clustering'), ('hdbscan-01', 'HDBSCAN'), ('dbscan-03', 'The k-distance plot'),
          ('eval-05', 'Calinski-Harabasz'), ('eval-06', 'Davies-Bouldin'), ('eval-07', 'DBCV'), ('eval-08', 'Adjusted Rand Index')],
         mix_intro='<p>Pairs that are easy to confuse, and what tells them apart. A <b>silhouette plot</b> draws one bar per point, its silhouette, and the bars of one cluster form a band: thickness = size of the cluster, length = score.</p>',
         reminder=clust_reminder(), extra=clust_extra())


# ====================================================================== Association rules
def association():
    N, nx, ny, both = 100, 40, 50, 30
    sup, conf, exp = both/N, both/nx, ny/N
    lift = conf/exp
    assert (sup, conf, exp, lift) == (.3, .75, .5, 1.5)

    R = 44
    def venn(y0, mode):
        """mode: which part is counted (orange) and out of what (blue, dashed)."""
        cx, cy, dx = 90, y0 + 62, 52
        a, b = (cx, cy), (cx + dx, cy)
        o = [rect(14, y0 + 8, 212, 108, 'whole' if mode in ('sup', 'exp') else 'box')]
        if mode == 'conf': o.append(circ(*a, 'whole', R))
        h = math.sqrt(R*R - (dx/2)**2)
        lens = f'M{cx+dx/2} {cy-h:.1f}A{R} {R} 0 0 1 {cx+dx/2} {cy+h:.1f}A{R} {R} 0 0 1 {cx+dx/2} {cy-h:.1f}Z'
        if mode in ('sup', 'conf'): o.append(f'<path d="{lens}" class="count"/>')
        if mode == 'exp': o.append(circ(*b, 'count', R))
        o += [circ(*a, 'set', R), circ(*b, 'set', R)]
        o += [T(cx - 22, cy + 5, nx - both, 'n'), T(cx + dx/2, cy + 5, both, 'n'), T(cx + dx + 22, cy + 5, ny - both, 'n'),
              T(206, y0 + 108, N - nx - ny + both, 'n'), T(20, y0 + 24, 'bread', 't b', 'start'), T(178, y0 + 24, 'butter', 't b', 'start')]
        return ''.join(o)
    def side(y0, lines):
        return ''.join(T(236, y0 + 24 + 19*i, s, c, 'start') for i, (s, c) in enumerate(lines))

    H, y = 140, 64
    head = (T(8, 16, 'All 100 baskets (the big frame)', 'h', 'start')
            + T(8, 36, 'bread: 40, butter: 50, both: 30', 's', 'start')
            + sq(16, 52, 'count', 6) + T(28, 57, 'orange = what is counted', 't', 'start')
            + sq(212, 52, 'whole', 6) + T(224, 57, 'blue dashed = out of', 't', 'start'))
    venns = [venn(y, 'sup') + side(y, [('Support', 'h'), ('both / all', 't'), ('30 / 100', 't'), ('= 30%', 'b')]),
             venn(y + H, 'conf') + side(y + H, [('Confidence', 'h'), ('both / bread', 't'), ('30 / 40', 't'), ('= 75%', 'b')]),
             venn(y + 2*H, 'exp') + side(y + 2*H, [('Expected', 'h'), ('confidence', 'h'), ('butter / all', 't'), ('50 / 100 = 50%', 'b')])]
    z = y + 3*H
    lift_svg = (T(8, z + 16, 'Lift = confidence / expected confidence', 'h', 'start')
                + T(8, z + 40, '75% / 50% = 1.5: with bread in the basket,', '', 'start')
                + T(8, z + 60, 'butter is 1.5 times as likely as usual.', '', 'start'))
    measures = (box('th-grid th-three', svg('assoc-frame', 64, 'All 100 baskets: bread 40, butter 50, both 30', head),
                    svg('assoc-lift', 72, 'Lift = 75% / 50% = 1.5', lift_svg, y=z),
                    '<p class="note">Lift above 1: together more often than by chance. Equal to 1: independent. Below 1: less often than by chance.</p>')
                + box('th-grid th-three', *[svg(f'assoc-{n}', 130, label, v, y=y + i*H, x=8, w=360) for i, (n, label, v) in enumerate(zip(
                    ('support', 'confidence', 'expected'), ('Support: 30 of 100 baskets = 30%', 'Confidence: 30 of 40 bread baskets = 75%', 'Expected confidence: 50 of 100 baskets = 50%'), venns))]))

    # Apriori: join and prune
    L2 = ['AC', 'AD', 'CD', 'CE']
    joined = [p + q[-1] for i, p in enumerate(L2) for q in L2[i+1:] if p[:-1] == q[:-1]]
    missing = {c: [c[:i] + c[i+1:] for i in range(3) if c[:i] + c[i+1:] not in L2] for c in joined}
    assert joined == ['ACD', 'CDE'] and missing == {'ACD': [], 'CDE': ['DE']}
    o = [T(8, 16, 'L2: the frequent pairs (found by counting)', 'h', 'start')]
    xs = [52, 150, 250, 348]
    for x, s in zip(xs, L2):
        o.append(rect(x - 30, 30, 60, 32, 'node') + T(x, 52, s))
    for i, j, x in ((0, 1, 101), (2, 3, 299)):
        o += [arrow(xs[i], 62, x - 12, 130, 2), arrow(xs[j], 62, x + 12, 130, 2)]
    o.append(T(200, 90, 'join pairs with', 's') + T(200, 108, 'the same first letter', 's'))
    o.append(rect(61, 132, 80, 34, 'node') + T(101, 155, 'ACD', 'b') + rect(259, 132, 80, 34, 'gone') + T(299, 155, 'CDE') + line(268, 149, 330, 149, 'strike'))
    o.append(T(101, 188, 'keep: AC, AD, CD', 't') + T(101, 205, 'are all in L2', 't') + T(299, 188, 'prune: DE is', 't') + T(299, 205, 'not in L2', 't'))
    o.append(T(8, 236, 'C3 = the candidates left: {ACD}.', '', 'start') + T(8, 256, 'Only now scan the data and count ACD.', '', 'start'))
    apriori = svg('assoc-apriori', 266, 'From the frequent pairs AC, AD, CD, CE: join gives ACD and CDE, CDE is pruned because DE is not frequent', ''.join(o))

    # Try it
    n2, coffee, sugar, cs = 200, 80, 100, 30
    q_sup, q_conf, q_exp = cs/n2, cs/coffee, sugar/n2
    q_lift = q_conf/q_exp
    assert (q_sup, q_conf, q_exp, q_lift, cs/sugar) == (.15, .375, .5, .75, .3)
    r_n, r_x, r_y, r_b = 50, 20, 10, 8
    assert (r_b/r_n, r_b/r_x, r_y/r_n, (r_b/r_x)/(r_y/r_n)) == (.16, .4, .2, 2)

    # one small figure beside each of the four ideas
    head_row = ('basket', 'bread', 'butter', 'milk')
    o = [T(x, 14, v, 'b') for x, v in zip((36, 122, 200, 276), head_row)] + [line(4, 20, 316, 20, 'axis')]
    for k, row in enumerate(((1, 1, 0), (1, 0, 1), (0, 1, 0))):
        y = 38 + 18*k
        o += [T(36, y, k + 1)] + [T(x, y, v, 'b' if v else 't') for x, v in zip((122, 200, 276), row)]
    o.append(T(4, 92, '1 = in the basket, 0 = not', 's', 'start'))
    i1 = mini('assoc-idea-yesno', 96, 'Three baskets and three items, each written as 1 for in the basket and 0 for not', ''.join(o))
    # ten baskets on other numbers than the tab: tea 5, lemon 4, both 3
    tea, lemon = set(range(5)), {2, 3, 4, 7}
    assert (len(tea), len(lemon), len(tea & lemon)) == (5, 4, 3) and round((3/5)/(4/10), 2) == 1.5
    o = []
    for row, (name, have) in enumerate((('tea', tea), ('lemon', lemon))):
        y = 12 + 22*row
        o.append(T(4, y + 5, name, '', 'start'))
        o += [circ(72 + 26*k, y, 'gb' if k in tea & lemon else 'ga', 8) if k in have else circ(72 + 26*k, y, 'node', 8) for k in range(10)]
    o += [T(4, 62, '10 baskets: support 3/10 = 30%', '', 'start'), T(4, 80, 'confidence 3/5 = 60% (of tea)', '', 'start'),
          T(4, 98, 'lift 60% / 40% = 1.5 (lemon: 40%)', 'b', 'start')]
    i2 = mini('assoc-idea-three', 104, 'Ten baskets: tea in five, lemon in four, both in three. Support 30%, confidence of tea to lemon 60%, lift 1.5', ''.join(o))
    o = (box_text(2, 4, 90, 46, 'All', 'itemsets') + arrow(92, 27, 110, 27) + box_text(110, 4, 100, 46, 'Frequent', '\u2265 minsup') + arrow(210, 27, 228, 27)
         + box_text(228, 4, 90, 46, 'Rules', '\u2265 minconf'))
    i3 = mini('assoc-idea-steps', 54, 'First keep the itemsets with support of at least minsup, then the rules with confidence of at least minconf', o)
    o = [box_text(x, 2, 60, 24, v) for x, v in ((20, 'A'), (130, 'B'), (240, 'C'))]
    o += [line(50, 26, 75, 42, 'link'), line(160, 26, 80, 42, 'link'), rect(25, 42, 100, 24, 'node'), T(75, 59, 'A, B: rare', 'b'), T(136, 59, 'below minsup', 's', 'start'),
          line(75, 66, 160, 80, 'link'), rect(100, 80, 120, 24, 'gone'), T(160, 97, 'A, B, C'), line(108, 92, 212, 92, 'strike'), T(232, 97, 'not counted', '', 'start')]
    i4 = mini('assoc-idea-skip', 108, 'The pair A, B is rare, so the triple A, B, C is rare too and is not counted', ''.join(o))

    # why a high confidence can mean nothing
    o = []
    for k, (name, share) in enumerate((('confidence', 80), ('butter in all', 90))):
        y = 4 + 24*k
        o += [T(4, y + 13, name, '', 'start'), rect(104, y, share*1.2, 16, 'case' if k else 'proto', 2), T(108 + share*1.2, y + 13, f'{share}%', 'b', 'start')]
    assert round(80/90, 2) == .89
    o.append(T(4, 66, 'lift = 80 / 90 = 0.89: nothing gained', 's', 'start'))
    liftpic = pic('assoc-high-conf', 72, 'Confidence 80% while butter is in 90% of all baskets: lift 0.89', ''.join(o))

    page('assoc', 'Association rules', 6,
         ([("<b>A rule X → Y says: baskets with X tend to have Y too.</b> Only yes or no counts (the item is there or not). Quantity and price are ignored.", i1),
           ("<b>One number is not enough.</b> Support: how often X and Y come together. Confidence: how often Y comes when X is there. Lift: is that more than Y gets anyway?", i2),
           ("<b>Mining has two steps.</b> First find the <i>frequent</i> itemsets (groups of items with support of at least <i>minsup</i>, the minimum you set). Then keep the rules with confidence of at least <i>minconf</i> (the minimum confidence). Every correct algorithm finds the same rules.", i3),
           ("<b>Apriori skips hopeless groups.</b> If a group of items is not frequent, no larger group that contains it is frequent, so it is never counted.", i4)], ''),
         [('measures', 'Lift', 'Support, confidence, lift', '<p>One shop, 100 baskets, one rule: <b>bread → butter</b>.</p>\n' + measures + pic_lift()),
          ('apriori', 'Apriori', 'Apriori: join, then prune',
           split('<div><p>Apriori works level by level: frequent single items, then pairs, then triples. Letters are items.</p>'
                 '<p>A <b>candidate</b> is a group that may be frequent and still has to be counted. To <b>prune</b> is to drop a candidate without counting it. <b>L2</b> is the list of frequent pairs, <b>C3</b> of candidate triples.</p></div>', apriori))],
         [('Support', 'Divides by <b>all</b> baskets. The same for X → Y and Y → X.',
           'Confidence', 'Divides by the baskets with <b>X</b> (the left side). X → Y and Y → X usually differ.'),
          ('Confidence', 'Can be high only because Y is in almost every basket.' + liftpic,
           'Lift', 'Corrects for that: confidence / support of Y (the share of all baskets with Y).'),
          ('Candidate', 'Survived pruning. It may still fail: it has to be counted.',
           'Frequent itemset', 'Counted, and its support reaches minsup.'),
          ('Trivial rule', 'Obvious link (paint → brush): strong numbers, nothing new.',
           'Unexplained rule', 'No clear reason for the link: check before you act. A <b>useful</b> rule is the third type: new and something you can act on.')],
         f'<p>A shop looks at the rule <b>coffee → sugar</b>.</p>' + data_table(('Baskets', 'Number'), (('all', n2), ('with coffee', coffee), ('with sugar', sugar), ('with both', cs)))
         + parts('', ['Find the support of the rule.', 'Find its confidence.', 'Find its lift. What does it mean?']),
         parts('', ['30 / 200 = <b>15%</b>.', '30 / 80 = <b>37.5%</b>.',
                    'Sugar is in 100 / 200 = 50%, so lift = 37.5% / 50% = <b>0.75</b>. Below 1: with coffee in the basket, sugar is <b>less</b> likely than usual.']),
         [('Itemset, k-itemset', 'A group of items; a k-itemset has k items.'),
          ('A credible rule', 'Good confidence, high support and lift above 1. High confidence with low support needs caution.'),
          ('Why Apriori is fast', 'At most k passes over the data, where k is the size of the largest itemset.'),
          ('What the method cannot use', 'It assumes categories; there is no good algorithm here for numbers.'),
          ('Not only shops', 'A set of text documents works too: each document is a "bag" of words.'),
          ('Origin', 'Proposed by Agrawal and colleagues in 1993, first for market basket analysis.')],
         [('assoc-01', 'Rules and market baskets'), ('assoc-02', 'Support'), ('assoc-03', 'Confidence'), ('assoc-04', 'Expected confidence and lift'),
          ('assoc-05', 'minsup and minconf'), ('assoc-06', 'The Apriori property'), ('assoc-07', 'Join and prune'), ('assoc-08', 'Rule types and credibility')],
         mix_intro='<p>Pairs that are easy to confuse, and what tells them apart.</p>',
         reminder=card('the three measures of X → Y', ['Support = baskets with X and Y / all baskets', 'Confidence = baskets with X and Y / baskets with X',
                       'Lift = confidence / (baskets with Y / all baskets)'],
                       f'{r_n} baskets: tea {r_x}, honey {r_y}, both {r_b}. Support {r_b/r_n:.0%}, confidence {r_b/r_x:.0%}, honey in {r_y/r_n:.0%}, so lift {(r_b/r_x)/(r_y/r_n):g}.'))


# ====================================================================== RFM
# name, R from-to, F from-to, colour, label lines (slide 54 of the lecture)
SEGMENTS = [
    ("Can't lose them", (1, 2), (5, 5), 'e', ["Can't lose them"]),
    ('At risk', (1, 2), (3, 4), 'b', ['At risk']),
    ('Hibernating', (1, 2), (1, 2), 'muted', ['Hibernating']),
    ('About to sleep', (3, 3), (1, 2), 'f', ['About', 'to sleep']),
    ('Need Attention', (3, 3), (3, 3), 'f', ['Need', 'Attention']),
    ('Loyal Customers', (3, 4), (4, 5), 'c', ['Loyal', 'Customers']),
    ('Champions', (5, 5), (4, 5), 'd', ['Champions']),
    ('Potential Loyalists', (4, 5), (2, 3), 'a', ['Potential', 'Loyalists']),
    ('Promising', (4, 4), (1, 1), 'd', ['Promising']),
    ('New Customers', (5, 5), (1, 1), 'a', ['New', 'Customers']),
]

def segment(r, f):
    hit = [s[0] for s in SEGMENTS if s[1][0] <= r <= s[1][1] and s[2][0] <= f <= s[2][1]]
    assert len(hit) == 1, (r, f, hit)
    return hit[0]

def quintile(values, ascending):
    """One customer per 20% group: the best of five gets 5."""
    order = sorted(values, key=values.get, reverse=not ascending)
    return {k: 5 - i for i, k in enumerate(order)}

def rfm():
    for r in range(1, 6):
        for f in range(1, 6): segment(r, f)  # every cell in exactly one segment
    W, Hh, X0, Y0 = 74, 66, 28, 48
    o = [T(8, 16, 'Where each pair of scores lands', 'h', 'start')]
    for name, (r0, r1), (f0, f1), col, lines in SEGMENTS:
        x, y = X0 + (r0 - 1)*W, Y0 + (5 - f1)*Hh
        w, h = (r1 - r0 + 1)*W, (f1 - f0 + 1)*Hh
        o.append(rect(x + 1.5, y + 1.5, w - 3, h - 3, 'seg', 6, f'style="fill:var(--{col});stroke:var(--{col})"'))
        span = lambda a, b: f'{a}' if a == b else f'{a}-{b}'
        labels = [(s, 't b') for s in lines] + [(f'R {span(r0, r1)}', 't'), (f'F {span(f0, f1)}', 't')]
        if w > W or len(labels) * 13.5 > h - 4:
            labels = [(s, 't b') for s in lines] + [(f'R {span(r0, r1)} · F {span(f0, f1)}' if w > W else f'R{span(r0, r1)} F{span(f0, f1)}', 't')]
        top = y + h/2 - (len(labels) - 1)*7 + 4.5
        o += [T(x + w/2, top + 14*i, s, c) for i, (s, c) in enumerate(labels)]
    for v in range(1, 6):
        o.append(T(X0 + (v - .5)*W, Y0 + 5*Hh + 17, v, 'b') + T(X0 - 14, Y0 + (5.5 - v)*Hh + 5, v, 'b'))
    y = Y0 + 5*Hh
    o.append(T(X0 - 14, Y0 - 6, 'F', 'h'))
    o.append(T(X0 + 2.5*W, y + 37, 'R = Recency score: 1 long ago, 5 just bought →', 's'))
    o.append(T(8, y + 60, 'F = Frequency score (upwards): 1 rarely, 5 very often.', 's', 'start'))
    grid = svg('rfm-grid', y + 70, 'Ten customer segments on a grid of recency score and frequency score', ''.join(o))

    days = {'Ana': 2, 'Ben': 8, 'Cleo': 15, 'Dan': 30, 'Eva': 70}
    buys = {'Ana': 3, 'Ben': 20, 'Cleo': 1, 'Dan': 11, 'Eva': 7}
    rs, fs = quintile(days, True), quintile(buys, False)
    assert rs == {'Ana': 5, 'Ben': 4, 'Cleo': 3, 'Dan': 2, 'Eva': 1}
    assert fs == {'Ben': 5, 'Dan': 4, 'Eva': 3, 'Ana': 2, 'Cleo': 1}
    def strip(y0, title, sub, values, scores, unit):
        o = [T(8, y0 + 16, title, 'h', 'start'), T(8, y0 + 35, sub, 's', 'start')]
        for i, k in enumerate(sorted(scores, key=scores.get, reverse=True)):
            x = 4 + i*79.5
            o.append(rect(x, y0 + 46, 74, 62, 'node') + T(x + 37, y0 + 63, k, 't b') + T(x + 37, y0 + 80, f'{values[k]} {unit if values[k] != 1 else unit[:-1]}', 't')
                     + T(x + 37, y0 + 100, f'score {scores[k]}', 't b'))
        return ''.join(o)
    body = strip(0, 'R: days since the last purchase', 'Sorted: fewest days first. Fewer days = higher score.', days, rs, 'days') + \
        line(0, 118, 400, 118, 'sep') + strip(122, 'F: number of purchases', 'Sorted: most purchases first. More = higher score.', buys, fs, 'buys')
    body += T(8, 252, f'Ben: R {rs["Ben"]} and F {fs["Ben"]} → {segment(rs["Ben"], fs["Ben"])}.', '', 'start')
    scoring = svg('rfm-scoring', 262, 'Five customers scored 5 to 1 by recency and by frequency', body)

    actions = [('Champions', 'Reward them (loyalty cards, exclusive rewards); early buyers of new products.'),
               ('Loyal Customers', 'Loyalty programs, up-selling and cross-selling, ask for reviews.'),
               ('Potential Loyalists', 'Offer membership, suggest products, get them to buy more often.'),
               ('New Customers', 'Help them start, introduce the company and its products.'),
               ('Promising', 'Make the brand known: free trials, product samples.'),
               ('Need Attention', 'Personal messages, recommendations from their history, limited offers.'),
               ('About to sleep', 'Reconnect with discounts and deals.'),
               ('At risk', 'Personal e-mails to bring them back.'),
               ("Can't lose them", 'Find out what went wrong: surveys, talk to them, win them back.'),
               ('Hibernating', 'One last promotion.')]
    assert [a for a, _ in actions] != [] and {a for a, _ in actions} == {s[0] for s in SEGMENTS}
    act_html = dl(actions, 'th-cols')

    q_days = {'Rui': 40, 'Mia': 3, 'Zoe': 21, 'Tom': 9, 'Ida': 55}
    q = quintile(q_days, True)
    assert q['Zoe'] == 3 and segment(q['Zoe'], 3) == 'Need Attention' and round((3 + 3 + 5)/3, 1) == 3.7

    e_days = [6, 90, 12, 33, 2]
    e_r = {d: 5 - i for i, d in enumerate(sorted(e_days))}
    assert [e_r[d] for d in sorted(e_days)] == [5, 4, 3, 2, 1] and segment(5, 1) == 'New Customers' and round((5 + 1 + 2)/3, 1) == 2.7

    # one small figure beside each of the four ideas
    buys3 = ((70, 20), (150, 35), (230, 15))
    assert sum(v for _, v in buys3) == 70
    o = [line(8, 40, 290, 40, 'axis')] + [circ(x, 40, 'ga', 7) + T(x, 25, f'\u20ac{v}', 'b') for x, v in buys3]
    o += [line(290, 22, 290, 58, 'tree'), T(290, 16, 'today', 'b'), arrow(232, 58, 288, 58), T(260, 76, '12 days', '')]
    o += [T(4, 100, 'R = 12 days, F = 3 buys, M = \u20ac70', 'b', 'start')]
    i1 = mini('rfm-idea-three', 108, 'One customer: three purchases of 20, 35 and 15 euros, the last one 12 days ago', ''.join(o))
    o = []
    for k in range(5):
        x = 6 + 62*k
        o += [rect(x, 4, 58, 32, 'whole' if k == 4 else 'node', 4), T(x + 29, 26, k + 1, 'b'), T(x + 29, 54, '20%', 't')]
    o += [T(6, 80, 'worst', 's', 'start'), T(314, 80, 'best', 's', 'end'), arrow(60, 76, 270, 76)]
    i2 = mini('rfm-idea-fifths', 88, 'Sorted customers cut into five equal groups of 20 percent, scored 1 for the worst to 5 for the best', ''.join(o))
    o = (box_text(2, 4, 86, 46, 'R 1, F 5', 'long ago') + arrow(88, 27, 104, 27) + box_text(104, 4, 108, 46, "Can't lose", 'them') + arrow(212, 27, 228, 27)
         + box_text(228, 4, 90, 46, 'talk to', 'them'))
    i3 = mini('rfm-idea-action', 54, "R 1 and F 5 give the segment Can't lose them, whose action is to talk to them", o)
    o = [rect(8, 22, 180, 34, 'whole', 4), T(98, 44, 'past purchases', 'b'), line(190, 12, 190, 66, 'tree'), T(190, 80, 'today', ''),
         rect(194, 22, 118, 34, 'gone', 4), T(253, 44, 'future: ?')]
    i4 = mini('rfm-idea-past', 88, 'RFM counts past purchases only and says nothing about the future', ''.join(o))

    # the segments that are easy to confuse, on the same grid as the Segments tab
    widths, CH, GX, GY = (44, 44, 54, 82, 88), 32, 30, 4
    left = [GX + sum(widths[:i]) for i in range(6)]
    o = []
    for name, col, label in (("Can't lose them", 'e', "Can't lose"), ('At risk', 'b', 'At risk'), ('Loyal Customers', 'c', 'Loyal'),
                             ('Champions', 'd', 'Champions'), ('Promising', 'd', 'Promising'), ('New Customers', 'a', 'New')):
        _, (r0, r1), (f0, f1), _, _ = next(s for s in SEGMENTS if s[0] == name)
        x, y, w, h = left[r0 - 1], GY + (5 - f1)*CH, left[r1] - left[r0 - 1], (f1 - f0 + 1)*CH
        o.append(rect(x + 1.5, y + 1.5, w - 3, h - 3, 'seg', 5, f'style="fill:var(--{col});stroke:var(--{col})"'))
        o.append(T(x + w/2, y + h/2 + 5, label, 'b'))
    o.append(rect(GX, GY, left[5] - GX, 5*CH, 'box', 0))
    o += [T(left[v - 1] + widths[v - 1]/2, GY + 5*CH + 18, f'R{v}') for v in range(1, 6)]
    o += [T(GX - 6, GY + (5.5 - v)*CH + 5, f'F{v}', '', 'end') for v in range(1, 6)]
    pairs_grid = svg('rfm-pairs-pic', 190, "A small grid of R and F scores with Can't lose them, At risk, Loyal Customers, Champions, Promising and New Customers marked", ''.join(o), w=346)

    lead = ('<p>Five customers and the days since their last purchase. Zoe has F = 3 and M = 5.</p>'
            + data_table(('Customer', *q_days), [('Days', *q_days.values())]))
    asks = ["What is Zoe's R score?", 'Which segment is Zoe in, and what is its action?', "What is Zoe's average RFM score?"]
    choose = pick(lead, [(asks[0],), (asks[1], 'Need Attention', 'R 3 and F 3. Its action: personal recommendations and limited offers.'), (asks[2],)],
                  [('Segment', ['Loyal Customers', 'Need Attention', 'About to sleep', 'Potential Loyalists'])])
    page('rfm', 'RFM', 7,
         ([("<b>RFM groups customers you already have by what they did.</b> <b>R</b>ecency: days since the last purchase. <b>F</b>requency: number of purchases. <b>M</b>onetary: total money spent.", i1),
           ("<b>Each gets a score from 1 to 5.</b> Sort the customers and cut them into five equal groups (20% each). 5 is always the best group.", i2),
           ("<b>R and F give one of ten segments, and each segment gets its own action.</b> A segment is a group of similar customers. Read R first (is the customer still here?), then F (how loyal?).", i3),
           ("<b>It only looks back.</b> It says little about new customers, you must choose which time period to analyse, and F and M tend to move together (one fix: use average money per purchase).", i4)], ''),
         [('scores', 'Scores', 'From raw data to scores', box('th-pics', scoring, pic_levels())),
          ('segments', 'Segments', 'The ten segments', split(grid, '<p class="note">All 25 pairs of R and F belong to exactly one segment. M is not on this grid.</p>')),
          ('actions', 'Actions', 'What to do with each', '<p>RFM scores each customer on Recency, Frequency and Monetary value; R and F then give one of ten segments (tab Segments). Each segment gets its own action.</p>' + act_html)],
         [('Recency in days', 'Small is good: bought a few days ago.', 'Recency score', 'Large is good: 5 = bought very recently.'),
          ("Can't lose them", 'R 1-2 and <b>F 5</b>: talk to them in person.', 'At risk', 'R 1-2 and <b>F 3-4</b>: send personal messages.'),
          ('New Customers', '<b>R 5</b>, F 1: help them start.', 'Promising', '<b>R 4</b>, F 1: show your products, give samples.'),
          ('Champions', '<b>R 5</b>, F 4-5.', 'Loyal Customers', '<b>R 3-4</b>, F 4-5.')],
         lead + parts('', asks),
         parts('', ['Sorted by days: Mia 5, Tom 4, <b>Zoe 3</b>, Rui 2, Ida 1.', 'R 3 and F 3 \u2192 <b>Need Attention</b>: personal recommendations and limited offers.', '(3 + 3 + 5) / 3 = <b>3.7</b>.']),
         [('The RFM score', 'The three scores written together, or their average. Higher = more valuable to the business.'),
          ('Monetary tiers', 'Platinum, Gold, Silver, Bronze: the more they spend with you, the more you invest in them.'),
          ('What each score tells', 'Recency: engagement; a low score warns of churn (leaving). Frequency: loyalty. Monetary: the value of the customer.'),
          ('Questions it answers', 'Who is most valuable, whom to target, who may leave or has left, whom to keep, who may buy a new product.'),
          ('Why it matters', 'Customers are not worth the same, so the money for winning and keeping them should follow their value.')],
         [('rfm-01', 'RFM basics and assumptions'), ('rfm-02', 'Scoring and the RFM score'), ('rfm-03', 'The segments on the grid'), ('rfm-04', 'Monetary tiers')],
         extra='<details class="th-offslides" open><summary>In our question bank, not on this year\'s slides</summary>'
               + dl([('Migration matrix', 'Counts customers moving between segments from one period to the next. Retention: kept / start. Churn: lost to the company / start. Net change: joined \u2212 lost.'),
                     ('Leverage in RFM', "A segment's share of spending / its share of customers. Above 1: a customer there is worth more than average.")]) + pic_matrix() + '</details>',
         mix_intro=split('<p>Pairs that are easy to confuse, and what tells them apart. The grid marks where the compared segments sit: R across, F upwards.</p>', pairs_grid),
         reminder=card('scoring', ['Sort the customers and cut them into five equal groups.', 'R: fewest days = 5. F and M: the most = 5.', 'Average RFM = (R + F + M) / 3.',
                       'Segment: read R, then F (tab Segments).'],
                       f'days {", ".join(map(str, e_days))}. Sorted {", ".join(map(str, sorted(e_days)))} \u2192 R = 5, 4, 3, 2, 1. A customer with R 5, F 1, M 2 is a New Customer, average 2.7.'),
         pick=choose)


# ====================================================================== SOM
def som():
    alpha, sigma = .5, 1.0
    x = (8.0, 6.0)
    W = {1: (5.0, 4.0), 2: (3.0, 2.0), 3: (1.0, 4.0)}
    d = {j: math.dist(x, w) for j, w in W.items()}
    bmu = min(d, key=d.get)
    assert bmu == 1
    h = {j: math.exp(-(j - bmu)**2 / (2*sigma**2)) for j in W}
    share = {j: alpha*h[j] for j in W}
    after = {j: tuple(W[j][k] + share[j]*(x[k] - W[j][k]) for k in (0, 1)) for j in W}
    pct = {j: round(share[j]*100) for j in W}
    assert pct == {1: 50, 2: 30, 3: 7}

    def panel(y0, moved):
        px = lambda p: (p[0]*45 + 14, y0 + 250 - p[1]*33)
        P = {j: px(after[j] if moved else W[j]) for j in W}
        o = [line(*P[1], *P[2], 'link'), line(*P[2], *P[3], 'link')]
        if moved:
            for j in W:
                o.append(circ(*px(W[j]), 'was', 12))
                o.append(arrow(*px(W[j]), *P[j], 0 if j == 3 else 12))
        else:
            o.append(line(*P[1], *px(x), 'move'))
        for j in W:
            o.append(circ(*P[j], 'proto', 12 if j != 3 or not moved else 9))
            o.append(f'<text x="{P[j][0]:.1f}" y="{P[j][1]+5:.1f}" text-anchor="middle" class="b" style="fill:var(--panel)">{j}</text>')
        cx, cy = px(x)
        o.append(f'<path d="M{cx} {cy-13}L{cx+13} {cy}L{cx} {cy+13}L{cx-13} {cy}Z" class="case"/>' + T(cx, cy - 20, 'case x', 'n b'))
        return ''.join(o), P

    before, P = panel(20, False)
    o = [T(8, 16, 'Before: a case x arrives', 'h', 'start'), T(8, 36, 'Unit 1 is closest, so it is the winner (BMU).', 's', 'start'), before,
         T(P[1][0] + 18, P[1][1] + 14, 'BMU', 'n b', 'start')]
    y = 262
    o.append(line(0, y - 6, 400, y - 6, 'sep') + T(8, y + 14, 'After one step: all move towards x', 'h', 'start')
             + T(8, y + 34, 'The winner most, its grid neighbours less.', 's', 'start'))
    aft, Q = panel(y + 30, True)
    o.append(aft)
    o.append(T(Q[1][0] + 6, Q[1][1] - 19, f'BMU: {pct[1]}% of the way', 'n t b', 'end'))
    o.append(T(Q[2][0] + 18, Q[2][1] + 14, f'neighbour: {pct[2]}%', 'n t b', 'start'))
    o.append(T(8, Q[3][1] - 34, f'2 grid steps: {pct[3]}%', 'n t b', 'start'))
    ly = y + 30 + 250
    o.append(circ(18, ly, 'proto', 8) + T(32, ly + 5, 'prototype of a unit (numbered)', 's', 'start') + circ(268, ly, 'was', 8) + T(282, ly + 5, 'where it was', 's', 'start'))
    o.append(line(8, ly + 22, 30, ly + 22, 'link') + T(36, ly + 27, 'grid link: 1 - 2 - 3 are neighbours on the map', 's', 'start'))
    o.append(f'<path d="M18 {ly+36}l9 9l-9 9l-9 -9z" class="case"/>' + T(32, ly + 50, 'the case (one row of data)', 's', 'start'))
    whole = ''.join(o)
    step = box('th-grid th-two',
               svg('som-before', 252, 'Before the step: unit 1 is closest to case x, so it is the winner', whole),
               svg('som-after', 268, f'After one step: the winner moves {pct[1]}% of the way, its grid neighbour {pct[2]}%, the unit two steps away {pct[3]}%', whole, y=258),
               ) + svg('som-legend', 74, 'Legend: prototype, where it was, grid link, the case', whole, y=ly - 12)

    # U-matrix on a chain of five units
    w = [1, 2, 3, 8, 9]
    U = [sum(abs(w[i] - w[j]) for j in (i-1, i+1) if 0 <= j < 5) / sum(1 for j in (i-1, i+1) if 0 <= j < 5) for i in range(5)]
    assert U == [1, 1, 3, 3, 1]
    o = [T(8, 16, 'Five units in a row: their prototypes', 'h', 'start')]
    for i, v in enumerate(w):
        cx = 44 + i*78
        o.append(rect(cx - 30, 28, 60, 34, 'node') + T(cx, 51, v))
        if i: o.append(line(cx - 48, 45, cx - 30, 45, 'link'))
    o.append(T(8, 92, 'U-matrix: mean distance to the grid neighbours', 'h', 'start'))
    for i, u in enumerate(U):
        cx = 44 + i*78
        o.append(rect(cx - 30, 104, 60, 34, 'edge'))
        o.append(rect(cx - 30, 104, 60, 34, 'u', 6, f'style="fill-opacity:{0.1 if u == 1 else 0.8}"'))
        o.append(f'<text x="{cx}" y="127" text-anchor="middle" class="b" style="fill:var(--{"text" if u == 1 else "panel"})">U = {u:g}</text>')
    o.append(T(83, 160, 'inside a group', 't') + T(83, 176, '(light, close)', 't') + T(239, 160, 'border', 't b') + T(239, 176, '(dark, far)', 't') + T(356, 160, 'inside', 't'))
    o.append(T(8, 204, 'Example for unit 3: (1 + 5) / 2 = 3.', 's', 'start'))
    um = svg('som-umatrix', 214, 'U-matrix of five units: the two units next to the large gap between 3 and 8 are dark', ''.join(o))

    q_b, q_n, q_x, q_a, q_h = 10, 16, 4, .4, .5
    r_b, r_n = q_b + q_a*1*(q_x - q_b), q_n + q_a*q_h*(q_x - q_n)
    assert abs(q_x - q_b) < abs(q_x - q_n) and (round(r_b, 2), round(r_n, 2)) == (7.6, 13.6)

    # one small figure beside each of the four ideas
    o = [line(40 + 46*c, 18 + 34*r, 40 + 46*(c + 1), 18 + 34*r, 'link') for r in range(3) for c in range(2)]
    o += [line(40 + 46*c, 18 + 34*r, 40 + 46*c, 18 + 34*(r + 1), 'link') for r in range(2) for c in range(3)]
    for r, row in enumerate(((1, 2, 3), (2, 3, 4), (3, 4, 5))):
        o += [rect(26 + 46*c, 6 + 34*r, 28, 24, 'node', 4) + T(40 + 46*c, 23 + 34*r, v, 'b') for c, v in enumerate(row)]
    o += [T(172, 36, 'neighbours on the', '', 'start'), T(172, 56, 'grid hold similar', '', 'start'), T(172, 76, 'prototypes', '', 'start')]
    i1 = mini('som-idea-grid', 104, 'A three by three grid of units; neighbouring units hold similar prototype values', ''.join(o))
    o = (box_text(2, 4, 92, 46, 'Compete', 'BMU wins') + arrow(94, 27, 112, 27) + box_text(112, 4, 100, 46, 'Cooperate', 'neighbours') + arrow(212, 27, 228, 27)
         + box_text(228, 4, 90, 46, 'Adapt', 'all move'))
    i2 = mini('som-idea-moves', 54, 'Competition picks the winner, cooperation adds its grid neighbours, adaptation moves them all', o)
    o = []
    for x0, reach, a, b in ((4, 2, 'early: wide,', 'big steps'), (170, 1, 'late: narrow,', 'small steps')):
        for r in range(3):
            for c in range(5):
                d = abs(c - 2) + abs(r - 1)
                o.append(circ(x0 + 14 + 26*c, 12 + 24*r, 'gb' if d == 0 else 'ga' if d <= reach else 'node', 7))
        o += [T(x0 + 66, 92, a, ''), T(x0 + 66, 110, b, '')]
    o.append(T(4, 132, 'orange = BMU, blue = neighbours that move', 's', 'start'))
    i3 = mini('som-idea-shrink', 138, 'Early on the neighbourhood is wide and the steps are big; later only the closest neighbours move, in small steps', ''.join(o))
    o = (box_text(2, 4, 92, 46, 'Check', 'QE, TE') + arrow(94, 27, 112, 27) + box_text(112, 4, 100, 46, 'Look at', 'the maps') + arrow(212, 27, 228, 27)
         + box_text(228, 4, 90, 46, 'Cluster', 'the units'))
    i4 = mini('som-idea-read', 54, 'First check QE and TE, then look at the U-matrix and component planes, then cluster the units', o)

    # distance on the map against distance in the data
    o = [line(30 + 50*k, 20, 80 + 50*k, 20, 'link') for k in range(4)] + [circ(30 + 50*k, 20, 'gb' if k == 0 else 'ga' if k == 3 else 'node', 9) for k in range(5)]
    o += [arrow(36, 40, 176, 40), T(106, 58, '3 grid steps apart', 'b'), T(30, 9, 'BMU', 't b')]
    grid_d = pic('som-grid-distance', 64, 'Five units in a row: the winner and another unit are three grid steps apart', ''.join(o))
    assert math.dist((1, 1), (4, 5)) == 5
    fx, fy = lambda x: 30 + x*30, lambda y: 62 - y*9
    o = [line(fx(1), fy(1), fx(4), fy(5), 'tree'), circ(fx(1), fy(1), 'ga', 8), circ(fx(4), fy(5), 'case', 8), T(fx(1) + 14, fy(1) + 5, 'prototype', 's', 'start'),
         T(fx(4) + 14, fy(5) + 5, 'case', 's', 'start'), T(fx(2.5) - 8, fy(3) - 6, '5 apart', 'b', 'end')]
    data_d = pic('som-data-distance', 70, 'A case and a prototype five apart in the data', ''.join(o))

    # the reminder beside the task: the rule, the names, an example on a number line
    old_b, old_n, ex_case, ex_a, ex_h = 2, 4, 10, .5, .5
    new_b, new_n = old_b + ex_a*1*(ex_case - old_b), old_n + ex_a*ex_h*(ex_case - old_n)
    assert (new_b, new_n) == (6, 5.5)
    gx = lambda v: 14 + v*30
    o = [line(gx(0), 70, gx(10.4), 70, 'axis')] + [line(gx(v), 66, gx(v), 74, 'axis') for v in range(11)]
    o += [T(gx(v), 90, v, 't') for v in (0, 2, 4, 6, 8, 10)]
    o += [circ(gx(old_b), 70, 'ga', 7), circ(gx(old_n), 70, 'ga', 7), circ(gx(ex_case), 70, 'case', 8), T(gx(ex_case), 56, 'case', 't b')]
    o += [arrow(gx(old_b), 38, gx(new_b), 38), T(gx(old_b) - 6, 30, 'winner 2 \u2192 6', 'b', 'start'), arrow(gx(old_n), 58, gx(new_n), 58),
          T(gx(old_n), 110, 'neighbour 4 \u2192 5.5', '', 'start'), circ(gx(new_b), 38, 'was', 6), circ(gx(new_n), 58, 'was', 5)]
    numline = svg('som-remind', 118, 'A number line: the case is at 10; the winner moves from 2 to 6 and the neighbour from 4 to 5.5', ''.join(o), w=340)
    som_reminder = card('one update', ['new = old + \u03b1 \u00d7 h \u00d7 (case \u2212 old)', '\u03b1 = learning rate; h = 1 for the winner, smaller for a neighbour.',
                        'BMU: Best Matching Unit, the closest prototype.', 'QE, Quantisation Error: mean distance from case to BMU.',
                        'TE, Topographic Error: share of cases whose two best units are not neighbours.'],
                        f'case {ex_case}, \u03b1 = {ex_a:g}. Winner 2 (h = 1), neighbour 4 (h = {ex_h:g}).', numline)

    page('som', 'Self-Organizing Maps', 8,
         ([("<b>A SOM (Self-Organizing Map) is a grid of units.</b> Each unit has a fixed place on the grid and a <i>prototype</i>, a point in the data that it stands for. Neighbours on the grid end up with similar prototypes, so you get groups <i>and</i> a map of how they relate.", i1),
           ("<b>It learns in three moves, one case at a time.</b> Competition: the closest prototype wins (the <b>BMU</b>, Best Matching Unit). Cooperation: its grid neighbours share the win. Adaptation: they all move towards the case.", i2),
           ("<b>Both the step and the reach shrink.</b> The learning rate \u03b1 sets how far prototypes move, the radius \u03c3 how many neighbours move. First the map untangles (<i>ordering</i>), then it fine-tunes (<i>convergence</i>). There is no target.", i3),
           ("<b>You read the trained map.</b> Check how well it fits, then look at its pictures. For segments, cluster the prototypes afterwards (for example with k-means).", i4)], ''),
         [('training', 'Training', 'One training step',
           '<p>A Self-Organizing Map (SOM) is a grid of <b>units</b>, each standing for a point in the data, its <b>prototype</b>. A case arrives, the closest unit wins (the BMU, Best Matching Unit) and moves towards it, and so do its neighbours. α is the learning rate.</p><p>New prototype = old + α × h × (case − old). <b>h</b> is 1 for the winner and smaller the farther a unit is <i>on the grid</i>. Here α = 0.5 and h = 1, 0.61, 0.14 (a Gaussian neighbourhood with σ = 1).</p>\n' + step + box('th-pics th-wide', pic_schedule())),
          ('umatrix', 'U-matrix', 'The U-matrix', split(um, '<p class="note">Always check the legend: this course draws dark = far apart, other programs may do the opposite.</p>'))],
         [('Grid distance', 'Between places on the map. It decides h: who else moves.' + grid_d, 'Data distance', 'Between a case and a prototype. It decides who wins.' + data_d),
          ('QE', 'Quantisation Error: mean distance from a case to its BMU. How close the fit is. A bigger map lowers it.',
           'TE', 'Topographic Error: share of cases whose best and second-best units are not neighbours. How folded the map is.'),
          ('U-matrix', 'How far each unit is from its neighbours, all variables together. Shows borders.',
           'Component plane', 'The value of <b>one</b> variable across the map. Darker = higher.'),
          ('Online training', 'One case at a time, with a learning rate.', 'Batch training', 'All cases each round, weighted means. No learning rate; the order of cases does not matter.')],
         parts(f'The case is <b>{q_x}</b>, \u03b1 = <b>{q_a}</b>. h = 1 for the winner and <b>{q_h}</b> for its neighbour.', [
             f'The winner has prototype <b>{q_b}</b>. Where does it move?', f'The neighbour has prototype <b>{q_n}</b>. Where does it move?',
             'For 5 of 100 cases the two best units are not neighbours. What is the TE?']),
         parts('', [f'10 + 0.4 \u00d7 1 \u00d7 (4 \u2212 10) = <b>{r_b:g}</b>.', f'16 + 0.4 \u00d7 0.5 \u00d7 (4 \u2212 16) = <b>{r_n:g}</b>.', '5 / 100 = <b>5%</b>.']),
         [('Map size', 'Start with about 5 × √n units (n = number of cases): 400 cases, 100 units. A bigger map: lower QE (so QE cannot pick the size), slower, more empty units; TE may not improve.'),
          ('Lattice and shape', 'Rectangular (4 neighbours) or hexagonal (6, preferred); flat sheet, cylinder or toroid (a doughnut, no border).'),
          ('Initialisation', 'Random, or linear along the main directions of the data: ordered from the start and repeatable.'),
          ('Preparing variables', 'Scale them first (z-scores); log skewed counts; many correlated columns count several times. With a missing value, the BMU is found on the rest.'),
          ('Hit map', 'How many cases each unit holds. Empty units usually sit between groups.'),
          ('Linked maps', 'Select a region of the grid and see its cases in another chart or on a geographic map.'),
          ('Overlays and trajectories', 'Paint a variable not used in training; follow one case or group over time.'),
          ('New cases', 'Any new case gets a BMU.'),
          ('Two effects', 'Sparse areas get more units than their share of data; units at the edge are pulled to the centre.'),
          ('Variants', 'k-means SOM (cluster the prototypes), GeoSOM (geography), growing hierarchical SOM, supervised SOM (with a target).')],
         [('som-01', 'What a SOM is'), ('som-02', 'Training and its two phases'), ('som-03', 'Lattice and initialisation'), ('som-04', 'Learning rate and neighbourhood'),
          ('som-05', 'QE, TE and empty units'), ('som-06', 'U-matrix and other views'), ('som-07', 'SOM variants')],
         mix_intro='<p>Pairs that are easy to confuse, and what tells them apart.</p>', reminder=som_reminder)


# ====================================================================== helpers for the pages below
def head(x, y, ang):
    p = lambda d, w: f'{x - d*math.cos(ang) - w*math.sin(ang):.1f} {y - d*math.sin(ang) + w*math.cos(ang):.1f}'
    return f'<path d="M{x:.1f} {y:.1f}L{p(9,5)}L{p(9,-5)}z" class="head"/>'

def solid(x1, y1, x2, y2):
    a = math.atan2(y2 - y1, x2 - x1)
    return line(x1, y1, x2 - 6*math.cos(a), y2 - 6*math.sin(a), 'tree') + head(x2, y2, a)

def mark(x, y):
    return circ(x, y, 'node', 9) + T(x, y + 4.5, 'A', 't b')

def lines_at(x, y, rows, anchor='start', step=19):
    return ''.join(T(x, y + step*i, s, c, anchor) for i, (s, c) in enumerate(rows))

def mini(name, h, label, body):
    """A compact figure for an idea: 320 units wide with large type, so it stays readable on a phone."""
    return svg(f'{name}-mini', h, label, body, w=320)


def pic(name, h, label, body, w=260):
    """A small picture in a cell of the mix-ups table or above it."""
    return svg(f'{name}-pic', h, label, body, w=w)


def card(title, rows, example, figure=''):
    """The reminder beside a task: the rule and an example with numbers of its own."""
    return f'<h3>Reminder: {title}</h3><p>{"<br>".join(rows)}</p><p><b>Example:</b> {example}</p>' + figure


def box_text(x, y, w, h, *rows, cls='node'):
    """A box with centred lines of normal size."""
    top = y + h/2 - (len(rows) - 1)*9 + 5
    return rect(x, y, w, h, cls) + ''.join(T(x + w/2, top + 18*i, r, 'b' if i == 0 else '') for i, r in enumerate(rows))


def data_table(head, rows):
    """A small table of the data of a task."""
    tr = lambda cells, tag: '<tr>' + ''.join(f'<{tag}>{c}</{tag}>' for c in cells) + '</tr>'
    return '<table class="th-data"><thead>' + tr(head, 'th') + '</thead><tbody>' + ''.join(tr(r, 'td') for r in rows) + '</tbody></table>'


# ====================================================================== Introduction and CRISP-DM
def intro():
    W, H = 104, 42
    pos = {'B': (130, 82, 'Business', 'Understanding'), 'U': (270, 82, 'Data', 'Understanding'), 'P': (318, 174, 'Data', 'Preparation'),
           'M': (300, 272, 'Modelling', ''), 'E': (200, 346, 'Evaluation', ''), 'D': (78, 208, 'Deployment', '')}
    cx, cy, R = 200, 210, 196
    o = [f'<circle cx="{cx}" cy="{cy}" r="{R}" class="gone" style="fill:none"/>']
    for deg in (-90, 0, 90, 180):  # clockwise marks on the outer circle
        a = math.radians(deg)
        o.append(head(cx + R*math.cos(a), cy + R*math.sin(a), a + math.pi/2))
    o += [solid(182, 75, 218, 75), solid(218, 90, 182, 90),          # B <-> U
          solid(296, 103, 313, 153),                                   # U -> P
          solid(306, 195, 306, 251), solid(324, 251, 324, 195),        # P <-> M
          solid(282, 293, 244, 327),                                   # M -> E
          solid(148, 344, 88, 229),                                    # E -> D
          '<path d="M206 325Q272 215 168 108" class="tree"/>', head(163, 103, math.atan2(-107, -104))]  # E -> B
    for i, (k, (x, y, a, b)) in enumerate(pos.items()):
        o.append(rect(x - W/2, y - H/2, W, H, 'node'))
        o.append(T(x, y - 3, a, 't b') + T(x, y + 13, b, 't b') if b else T(x, y + 5, a, 't b'))
        o.append(T(x + {'P': 32, 'M': -32}.get(k, 0), y - H/2 - 5, i + 1, 'n t b'))
    o.append(T(164, 214, 'DATA', 'h'))
    o.append(line(10, 424, 40, 424, 'tree') + head(44, 424, 0) + T(52, 429, 'one arrow: go on to this phase', 's', 'start'))
    o.append(solid(10, 440, 48, 440) + solid(48, 449, 10, 449) + T(56, 449, 'two arrows side by side: go back and forth', 's', 'start'))
    o.append(f'<line x1="10" y1="465" x2="44" y2="465" class="gone"/>' + T(52, 470, 'big dashed circle: the whole work repeats', 's', 'start'))
    o.append(T(10, 492, 'Numbers 1-6: the usual order. DATA sits in the middle.', 's', 'start'))
    whole = ''.join(o)
    legend = svg('intro-cycle-legend', 88, 'Legend: one arrow goes on, two go back and forth, the dashed circle repeats the whole work', whole, y=414)
    backs = [(('Data Understanding', 2), ('Business Understanding', 1), 'The table has no purchase dates, so "stopped buying" cannot be counted. Change the question, or get other data.'),
             (('Modelling', 4), ('Data Preparation', 3), 'The model cannot use a city written as text. Turn it into numbers, then model again.'),
             (('Evaluation', 5), ('Business Understanding', 1), 'The model finds leavers, but calling them costs more than it brings. Set the goal again.')]
    goback = ('<div class="th-back"><h3>Why an arrow goes back (a shop example)</h3>'
              + ''.join(f'<div><p><b>{a[1]}</b> {a[0]} <span aria-label="back to">\u2192</span> <b>{b[1]}</b> {b[0]}</p><p>{why}</p></div>' for a, b, why in backs) + '</div>')
    cyc = split(svg('intro-cycle', 414, 'CRISP-DM: six phases in a circle. Two-way arrows between Business Understanding and Data Understanding, and between Data Preparation and Modelling; Evaluation points back to Business Understanding and on to Deployment', whole),
                '<div>' + legend + goback + '</div>')

    # One story through the six phases. The code is run as written by scripts/dm-phases-check.py.
    story = [
        ('1. Business Understanding', 'Determine business objectives; assess the situation (resources, limits, assumptions).',
         'Agree what the business wants, what is allowed, and how success is measured.',
         'The shop asks: which customers will not buy again? It can call 100 of them a month.', None),
        ('2. Data Understanding', 'Collect initial data; describe it; explore it; <b>verify data quality</b>.',
         'Get the data and look at it. Find the problems, do not fix them yet.',
         'The shop has one file of orders: customer, date, amount. Some customer numbers are empty.',
         [('orders = pd.read_csv("orders.csv", parse_dates=["date"])', 'Load every order; read the dates as dates.'),
          ('orders.isna().mean()', 'For each column: which share is empty.'),
          ('orders.describe()', 'Smallest, largest, average: spot impossible values.')]),
        ('3. Data Preparation', 'Select; <b>clean</b>; construct (new attributes); integrate (join tables); format (syntax only, same meaning).',
         'Fix the data and shape it into the table a model reads: here, one row per customer.',
         'Look at orders up to 30 June. "Stopped" means no order after that day.',
         [('past = orders.drop_duplicates().dropna(subset=["customer_id"]).query("date <= \'2026-06-30\'")', 'Clean: remove copies and orders with no customer. Select: up to 30 June.'),
          ('X = past.groupby("customer_id").agg(orders=("date", "size"), spent=("amount", "sum"), days_quiet=("date", lambda d: (pd.Timestamp("2026-06-30") - d.max()).days))', 'Construct: one row per customer with three new columns.'),
          ('y = ~X.index.isin(orders.query("date > \'2026-06-30\'")["customer_id"])', 'The known answer: True if the customer never came back.')]),
        ('4. Modelling', 'Select the technique; design the test (for example a train and a test set); build; <b>assess the model</b> (technically).',
         'Choose a method, decide how to test it, build it, check it works.',
         'A small decision tree (yes/no questions) learns who stopped, and is tested on customers it has not seen.',
         [('X_train, X_test, y_train, y_test = train_test_split(X, y, random_state=0)', 'Design the test: keep a quarter of the customers aside.'),
          ('model = DecisionTreeClassifier(max_depth=3).fit(X_train, y_train)', 'Build: learn from the other three quarters.'),
          ('recall_score(y_test, model.predict(X_test))', 'Assess: which share of the real leavers it finds.')]),
        ('5. Evaluation', '<b>Evaluate results</b> against the business goal; review the process (quality check); decide the next steps.',
         'Ask whether the result solves the business problem of phase 1.',
         'Goal: of the 100 customers called, at least 60 are real leavers. Is it met?',
         [('risk = model.predict_proba(X_test)[:, 1]', 'For each test customer: how likely to leave.'),
          ('called = y_test[risk.argsort()[::-1][:100]]', 'The 100 with the highest risk: the ones to call.'),
          ('called.mean()', 'Share of real leavers among them. Compare with 0.6.')]),
        ('6. Deployment', 'Plan deployment; plan monitoring and maintenance; final report; review the project.',
         'Put the result to work, and watch that it stays right.',
         'On the first day of each month the shop gets a list of 100 customers to call.',
         [('new = pd.read_csv("customers_now.csv", index_col="customer_id")', 'The same three columns, counted up to today.'),
          ('new["risk"] = model.predict_proba(new[X.columns])[:, 1]', 'Score every customer with the same model.'),
          ('new.nlargest(100, "risk").to_csv("call_list.csv")', 'Save the list the shop will use.')]),
    ]
    cards = []
    for name, tasks, plain, work, code in story:
        card_ = f'<h3>{name}</h3><p class="th-tasks">{tasks}</p><p><b>In plain words:</b> {plain}</p><p><b>In the shop:</b> {work}</p>'
        if code:
            card_ += ('<details class="th-code"><summary>See it in code <span>(not needed by heart)</span></summary>'
                      + ''.join(f'<div><code>{html.escape(c, quote=False)}</code><span>{note}</span></div>' for c, note in code) + '</details>')
        else:
            card_ += ('<p class="th-goal"><b>No code here.</b> Question: which customers will stop buying? '
                      'Measure of success: at least 60 of the 100 called really were about to leave.</p>')
        cards.append(f'<li>{card_}</li>')
    story_html = ('<p>One story through all six phases: <b>a shop wants to know which customers will stop buying</b>. '
                  'The code (pandas and scikit-learn, two Python libraries) only makes each phase concrete.</p>'
                  '<ol class="th-phases">' + ''.join(cards) + '</ol>')

    # one small figure beside each of the four ideas
    o = [node(4, 6, 112, 46, 'Large data', 'sales receipts'), node(144, 6, 112, 46, 'Pattern', 'bread → butter'),
         node(284, 6, 112, 46, 'Decision', 'shelve together'), arrow(116, 29, 144, 29), arrow(256, 29, 284, 29)]
    i1 = svg('intro-idea-mining', 60, 'Data mining: from large data (sales receipts) to a pattern (bread buyers take butter) to a decision (shelve them together)', ''.join(o))
    o = []
    for y, name, a, b, out in ((4, 'Traditional', 'Program', 'Data', 'Output'), (60, 'ML', 'Data', 'Answers', 'Program')):
        o += [T(4, y + 28, name, 't b', 'start'), node(88, y + 2, 74, 40, a), T(172, y + 28, '+', 't b'), node(182, y + 2, 74, 40, b),
              arrow(258, y + 22, 318, y + 22), T(286, y + 15, 'gives', 't'), rect(320, y + 2, 76, 40, 'whole' if out == 'Program' else 'node'), T(358, y + 27, out, 't b')]
    i2 = svg('intro-idea-swap', 106, 'Traditional programming: program and data give output. Machine learning: data and answers give a program', ''.join(o))
    o = []
    dots = ((-34, 0), (-22, 18), (-40, 24), (18, 6), (34, 20), (30, -4))
    o += [circ(68 + x, 24 + y, 'u', 4.5) for x, y in dots]
    o += [f'<ellipse cx="36" cy="38" rx="22" ry="22" class="set"/>', f'<ellipse cx="95" cy="31" rx="22" ry="23" class="set"/>']
    o += [circ(188 + x, 24 + y, 'ga', 4.5) if x < 0 else sq(188 + x, 24 + y, 'gb', 4) for x, y in dots]
    o.append(line(184, 8, 184, 56, 'cut'))
    # the loop: the agent acts on the world (right), the world gives a reward back (left)
    o += [node(292, 2, 60, 22, 'agent'), node(292, 46, 60, 22, 'world'),
          '<path d="M352 13Q376 13 376 35Q376 57 360 57" class="edge"/>', head(352, 57, math.pi), '<path d="M292 57Q268 57 268 35Q268 13 284 13" class="edge"/>', head(292, 13, 0),
          T(372, 40, 'act', 't', 'end'), T(272, 40, 'reward', 't', 'start')]
    for x, a, b in ((68, 'Unsupervised', 'no answers: groups'), (190, 'Supervised', 'answers known'), (322, 'Reinforcement', 'learns from rewards')):
        o.append(T(x, 84, a, 't b') + T(x, 100, b, 't'))
    i3 = svg('intro-idea-learning', 106, 'Unsupervised: points without answers, groups are found. Supervised: points with known answers are split. Reinforcement: an agent acts and gets rewards', ''.join(o))
    o = []
    short = (('Business', 'Understanding'), ('Data', 'Understanding'), ('Data', 'Preparation'), ('Modelling',), ('Evaluation',), ('Deployment',))
    spots = ((4, 4), (140, 4), (276, 4), (276, 62), (140, 62), (4, 62))
    for k, ((x, y), rows) in enumerate(zip(spots, short)):
        o.append(node(x, y, 120, 42, f'{k + 1}. {rows[0]}', *rows[1:]))
    o += [arrow(124, 25, 140, 25), arrow(260, 25, 276, 25), arrow(336, 46, 336, 62), arrow(276, 83, 260, 83), arrow(140, 83, 124, 83)]
    i4 = svg('intro-idea-phases', 108, 'The six phases of CRISP-DM in order: Business Understanding, Data Understanding, Data Preparation, Modelling, Evaluation, Deployment', ''.join(o))

    strip = phases([('Business Understanding', 'sets the business goal', ''), ('Data Understanding', 'look for problems', 'a'),
                    ('Data Preparation', 'fix them', 'a'), ('Modelling', 'technically good?', 'b'),
                    ('Evaluation', 'meets the goal set in phase 1?', 'b'), ('Deployment', 'puts it to use', '')])

    task_lead = 'Which phase and task is each?'
    cases = ['A report says 7% of the birth dates are empty.', 'A date column is rewritten from text to the form the tool accepts.',
             'A model is right on 92% of test cases, but the manager asks if it will cut the cost of lost customers.']
    phase_names = ['Business Understanding', 'Data Understanding', 'Data Preparation', 'Modelling', 'Evaluation', 'Deployment']
    task_names = ['Verify data quality', 'Clean data', 'Format data', 'Construct data', 'Assess model', 'Evaluate results']
    helps = ('<h4>Six phases</h4>' + dl([('1. Business Understanding', 'The business goal and the limits.'), ('2. Data Understanding', 'Get the data and look at it.'),
                                         ('3. Data Preparation', 'Fix and reshape the data.'), ('4. Modelling', 'Build a model and test it.'),
                                         ('5. Evaluation', 'Does it meet the business goal?'), ('6. Deployment', 'Put it to use and watch it.')])
             + '<h4>Tasks in the choices</h4>' + dl([('Verify data quality', 'Look for missing or wrong values.'), ('Clean data', 'Fix them.'),
                                                     ('Format data', 'Change the form, not the meaning.'), ('Construct data', 'Make new columns.'),
                                                     ('Assess model', 'Is the model technically good?'), ('Evaluate results', 'Does it meet the business goal?')]))
    choose = pick(f'<p>{task_lead}</p>', [
        (cases[0], ['Data Understanding', 'Verify data quality'], 'Looking for empty values is a quality check. Filling them would be Data Preparation.'),
        (cases[1], ['Data Preparation', 'Format data'], 'Only the form changes, not the meaning.'),
        (cases[2], ['Evaluation', 'Evaluate results'], 'The 92% is a technical check (Assess model). The manager asks about the business goal.')],
        [('Phase', phase_names), ('Task', task_names)], help=('Remind me: the phases and tasks', helps))

    page('intro', 'Introduction and CRISP-DM', 7,
         ([("<b>Data mining finds patterns in large data to help decisions.</b> It uses the methods of machine learning (ML), where the computer learns from data instead of following written rules.", i1),
           ("<b>Traditional programming and ML swap places.</b> Traditional: you give a program and data, you get output. ML: you give data and the answers (when they exist), you get a program that then works on new data.", i2),
           ("<b>Learning differs by what you are given.</b> <i>Unsupervised</i>: no target (the answer you want to predict), find structure (this course, Data Mining I). <i>Supervised</i>: known target (Data Mining II). <i>Reinforcement</i>: actions get rewards, learn a <i>policy</i> (which action in which state).", i3),
           ("<b>CRISP-DM is the main project method.</b> Cross-Industry Standard Process for Data Mining, 1996, six phases, not owned by a company, neutral to industry and tool.", i4)], ''),
         [('crisp', 'CRISP-DM', 'CRISP-DM: the circle', '<p><b>CRISP-DM</b> (Cross-Industry Standard Process for Data Mining) is the usual plan of a data mining project: six phases, with ways back.</p>' + cyc),
          ('phases', 'Phases', 'What happens in each phase', story_html)],
         [('Verify data quality', 'Phase 2: you <b>look</b> for problems (missing values, completeness).', 'Clean data', 'Phase 3: you <b>fix</b> them.'),
          ('Assess model', 'Phase 4: is the model technically good?', 'Evaluate results', 'Phase 5: does it meet the business goal?'),
          ('CRISP-DM', '6 phases, starts with the business problem, no company owns it.',
           'SEMMA', 'Sample, Explore, Modify, Model, Assess: 5 steps used by SAS (a software company), stress on statistics.'),
          ('Description', 'Show patterns and trends (with a first look through statistics and charts).', 'Clustering', 'Put similar records into groups; no target.')],
         parts(task_lead, cases),
         parts('', ['<b>Data Understanding</b>, verify data quality.', '<b>Data Preparation</b>, format data: the meaning does not change.', '<b>Evaluation</b>, evaluate results against the business goal.']),
         [('Data Science', 'The meeting of computer science, mathematics and statistics, and business knowledge.'),
          ('From wide to narrow', 'Data Science, Data Analysis, Data Analytics, Data Mining: each sits inside the one before.'),
          ('Big data', 'Volumes too large for traditional applications.'),
          ('Common tasks', 'Description, clustering, association, regression, classification.'),
          ('KDD (Knowledge Discovery in Databases)', 'Selection, preprocessing, transformation, data mining, interpretation and evaluation; you may go back.'),
          ('EDA (Exploratory Data Analysis)', 'Collect and clean, one variable, several variables, reduce or explore features, form hypotheses.'),
          ('Metrics', 'Which measure to use depends on the type of problem and on the data.')],
         [('intro-01', 'DM, ML, AI, BI'), ('intro-02', 'Programming vs ML'), ('intro-04', 'Types of learning'), ('intro-05', 'Common tasks'), ('intro-07', 'CRISP-DM'),
          ('intro-11', 'CRISP-DM tasks and arrows'), ('intro-08', 'SEMMA'), ('intro-09', 'KDD'), ('intro-10', 'EDA')],
         mix_intro='<p>Pairs that are easy to confuse, and what tells them apart. Two pairs are neighbouring phases, marked in the strip.</p>' + strip,
         pick=choose)


# ====================================================================== Data understanding and visualisation
def vis():
    v = [4, 6, 7, 8, 9, 10, 11, 13, 24]
    q = lambda p: sorted(v)[int(p*(len(v) - 1))]
    assert all((p*(len(v) - 1)).is_integer() for p in (.25, .5, .75))
    q1, med, q3 = q(.25), q(.5), q(.75)
    iqr = q3 - q1
    lo, hi = q1 - 1.5*iqr, q3 + 1.5*iqr
    mean = sum(v)/len(v)
    sd = math.sqrt(sum((x - mean)**2 for x in v)/(len(v) - 1))
    z = (24 - mean)/sd
    inside = [x for x in v if lo <= x <= hi]
    out = [x for x in v if x not in inside]
    assert (q1, med, q3, iqr, lo, hi, out, min(inside), max(inside)) == (7, 9, 11, 4, 1, 17, [24], 4, 13)
    assert (round(mean, 1), round(sd, 1), round(z, 1)) == (10.2, 5.8, 2.4)

    fx = lambda x: 16 + x*14.4
    o = [T(8, 16, 'Nine values, sorted', 'h', 'start')]
    for x in v:
        o.append(circ(fx(x), 46, 'gb' if x in out else 'ga', 6) + T(fx(x), 36 if x % 2 == 0 else 68, x, 't'))
    y = 130
    o += [line(fx(min(inside)), y, fx(q1), y, 'tree'), line(fx(q3), y, fx(max(inside)), y, 'tree'),
          line(fx(min(inside)), y - 11, fx(min(inside)), y + 11, 'tree'), line(fx(max(inside)), y - 11, fx(max(inside)), y + 11, 'tree'),
          rect(fx(q1), y - 24, fx(q3) - fx(q1), 48, 'node', 3), line(fx(med), y - 24, fx(med), y + 24, 'strike'),
          circ(fx(24), y, 'gb', 6), T(fx(24), y - 14, 'outlier', 't b'),
          line(fx(lo), 90, fx(lo), 174, 'cut'), line(fx(hi), 90, fx(hi), 174, 'cut')]
    o += [T(fx(q1) - 4, y - 31, f'Q1 = {q1}', 't b', 'end'), T(fx(q3) + 4, y - 31, f'Q3 = {q3}', 't b', 'start'), T(fx(med), y + 40, f'median = {med}', 't b'),
          T(fx(lo), 190, f'lower limit {lo:g}', 't', 'start'), T(fx(hi), 190, f'upper limit {hi:g}', 't')]
    o += [lines_at(8, 218, [('Box: the middle half, from Q1 to Q3. IQR = Q3 − Q1 = 4.', 's'),
                            ('Line in the box: the median.', 's'),
                            ('Whiskers: reach the last values inside the limits (4, 13).', 's'),
                            ('Dashed lines: limits = Q1 − 1.5 × IQR, Q3 + 1.5 × IQR.', 's'),
                            ('Orange point: outside the limits, so an outlier.', 's')], step=20)]
    plot = svg('vis-boxplot', 308, 'Boxplot of 4, 6, 7, 8, 9, 10, 11, 13, 24: Q1 7, median 9, Q3 11, limits 1 and 17, so 24 is an outlier', ''.join(o))

    # the same nine values as a histogram
    edges = list(range(3, 28, 3))
    counts = [sum(a <= x < a + 3 for x in v) for a in edges[:-1]]
    assert sum(counts) == len(v) and counts == [1, 3, 3, 1, 0, 0, 0, 1]
    hx = lambda x: 16 + x*13.8
    o = [T(8, 16, 'The same nine values as a histogram', 'h', 'start'), line(hx(3), 108, hx(27), 108, 'axis')]
    for a, n in zip(edges, counts):
        if n: o += [rect(hx(a) + 1, 108 - 22*n, hx(3) - hx(0) - 2, 22*n, 'count' if a == 24 else 'proto', 2), T(hx(a + 1.5), 102 - 22*n, n, 't b')]
    o += [T(hx(a), 126, a, 't') for a in edges[::1]] + [T(hx(19.5), 96, 'gap', 't b')]
    o += [lines_at(8, 150, [('Each bar counts the values in one range of width 3.', 's'),
                            ('It shows the shape and the gap. The boxplot shows', 's'),
                            ('the median, the quartiles and the outlier.', 's')], step=20)]
    hist = svg('vis-hist', 196, 'Histogram of the same nine values in ranges of width 3: 1, 3, 3, 1, then nothing, then 1 at 24 to 27', ''.join(o))

    scales = [('N', 'Nominal', 'names only', 'eye colour', 'count, mode (most frequent)'),
              ('O', 'Ordinal', 'names with an order', 'shirt size S, M, L', 'also sort, median (middle value)'),
              ('I', 'Interval', 'equal steps, no true zero', 'temperature in °C', 'also subtract, mean (average)'),
              ('R', 'Ratio', 'equal steps and a true zero (0 = none)', 'salary', 'also say "twice as much"')]
    def scale_pic(key, label, body):
        return svg(f'vis-noir-{key}', 84, label, body, w=260)
    o = [line(10, 62, 250, 62, 'axis')]
    for x, h, name, n in ((24, 46, 'brown', 9), (104, 26, 'blue', 5), (184, 16, 'green', 3)):
        o += [rect(x, 62 - h, 52, h, 'proto', 2), T(x + 26, 57 - h, n, 't b'), T(x + 26, 78, name, 't')]
    o.append(T(88, 12, '\u2190 mode', 't b', 'start'))
    pic_n = scale_pic('n', 'Counts of eye colours: brown 9, blue 5, green 3; brown is the mode', ''.join(o))
    o = []
    for i, size in enumerate(('S', 'S', 'M', 'L', 'L')):
        x = 14 + 48*i
        o += [rect(x, 22, 40, 30, 'whole' if i == 2 else 'node', 4), T(x + 20, 42, size, 't b')]
    o += [T(130, 72, 'median = M', 't b'), arrow(20, 12, 240, 12)]
    pic_o = scale_pic('o', 'Five shirt sizes sorted S, S, M, L, L; the middle one, M, is the median', ''.join(o))
    ix = lambda c: 20 + (c + 10)*7
    o = [line(ix(-10), 44, ix(22), 44, 'axis')] + [line(ix(c), 39, ix(c), 49, 'tree') + T(ix(c), 64, c, 't') for c in (-10, 0, 10, 20)]
    o += [circ(ix(10), 44, 'ga', 5), circ(ix(20), 44, 'gb', 5), arrow(ix(10), 28, ix(20), 28), T(ix(15), 20, '+10 \u00b0C', 't b'),
          T(ix(0), 24, '0 is just a mark', 't'), T(130, 80, '20 \u00b0C is not twice 10 \u00b0C', 't b')]
    pic_i = scale_pic('i', 'A temperature axis from minus 10 to 20 degrees: the step from 10 to 20 is plus 10, zero is only a mark on the axis', ''.join(o))
    o = [line(40, 10, 40, 66, 'tree'), T(40, 80, '0 = none', 't')]
    for y, v_ in ((16, 1000), (44, 2000)):
        o += [rect(40, y, v_/13, 18, 'proto' if v_ == 1000 else 'count', 2), T(46 + v_/13, y + 14, f'{v_} \u20ac', 't b', 'start')]
    o.append(T(182, 80, 'twice as long', 't b'))
    pic_r = scale_pic('r', 'Two bars from zero, 1000 and 2000 euros: the second is twice as long', ''.join(o))
    noir = ('<p>A <b>measurement scale</b> says what the values of a column mean, so it decides which operations and statistics are allowed.</p>\n'
            '<ol class="th-noir">' + ''.join(f'<li><span class="l">{l}</span><div><b>{n}</b>: {what}. <span class="eg">Example: {eg}.</span><br>You may: {may}.</div>{f}</li>'
                                             for (l, n, what, eg, may), f in zip(scales, (pic_n, pic_o, pic_i, pic_r))) + '</ol>\n'
            '<p class="note">NOIR: each scale allows everything above it, plus something new.</p>')

    # which chart answers which question
    def chart(name, label, body, h=112):
        return svg(f'vis-chart-{name}', h, label, body, w=320)
    o = [line(20, 90, 300, 90, 'axis')]
    for i, h in enumerate((14, 30, 56, 72, 52, 34, 20, 10)):
        o.append(rect(32 + 32*i, 90 - h, 30, h, 'proto', 1))
    o.append(T(160, 108, 'age of customers', 't'))
    c_hist = chart('hist', 'Histogram of ages: bars rise to a peak and fall', ''.join(o))
    o = []
    for y, name, lo_, q1_, med_, q3_, hi_, out_ in ((26, 'Lisbon', 60, 100, 130, 180, 240, 282), (68, 'Porto', 40, 70, 90, 120, 170, None)):
        o += [T(4, y + 5, name, 't', 'start'), line(lo_, y, q1_, y, 'tree'), line(q3_, y, hi_, y, 'tree'), rect(q1_, y - 13, q3_ - q1_, 26, 'node', 3), line(med_, y - 13, med_, y + 13, 'strike')]
        if out_: o.append(circ(out_, y, 'gb', 5))
    o += [line(56, 90, 300, 90, 'axis'), T(178, 108, 'money spent', 't')]
    c_box = chart('box', 'Two boxplots of money spent, Lisbon higher than Porto, one outlier in Lisbon', ''.join(o))
    o = []
    for x0, pts, title in ((14, ((10, 74), (24, 66), (36, 68), (50, 54), (62, 56), (76, 42), (88, 44), (100, 30), (112, 26), (124, 18)), 'related'),
                           (178, ((10, 40), (22, 72), (34, 20), (48, 58), (60, 30), (72, 76), (86, 46), (98, 18), (110, 62), (124, 36)), 'no relation')):
        o += [line(x0, 6, x0, 88, 'axis'), line(x0, 88, x0 + 130, 88, 'axis')] + [circ(x0 + x, y, 'ga', 4.5) for x, y in pts] + [T(x0 + 65, 108, title, 't b')]
    c_scat = chart('scatter', 'Two scatter plots: in one the points rise together, in the other they are spread with no pattern', ''.join(o))
    sales = ((20, 66), (60, 58), (100, 62), (140, 44), (180, 48), (220, 30), (260, 22), (300, 28))
    o = [line(12, 88, 308, 88, 'axis'), '<polyline points="' + ' '.join(f'{x},{y}' for x, y in sales) + '" class="curve"/>']
    o += [circ(x, y, 'ga', 4) for x, y in sales] + [T(20, 108, 'January', 't', 'start'), T(300, 108, 'August', 't', 'end')]
    c_line = chart('line', 'A line of monthly sales from January to August, going up', ''.join(o))
    o = [line(56, 6, 56, 108, 'axis')]
    for i, (name, w) in enumerate((('Shoes', 220), ('Shirts', 150), ('Hats', 70))):
        o += [T(50, 28 + 34*i, name, 't', 'end'), rect(57, 12 + 34*i, w, 24, 'proto', 2)]
    c_bar = chart('bar', 'Three bars: shoes sell most, then shirts, then hats', ''.join(o))
    o = [T(x, 14, name, 't') for x, name in ((106, 'age'), (176, 'visits'), (246, 'spend'))]
    for i, (name, row) in enumerate((('Ana', (.2, .9, .8)), ('Rui', (.8, .2, .15)), ('Eva', (.4, .7, .95)), ('Tom', (.9, .15, .3)))):
        y = 22 + 22*i
        o.append(T(64, y + 15, name, 't', 'end'))
        o += [rect(72 + 70*k, y, 68, 20, 'u', 2, f'style="fill:var(--a);fill-opacity:{v_}"') for k, v_ in enumerate(row)]
    c_heat = chart('heat', 'A grid of four customers and three columns; a darker cell is a bigger value', ''.join(o))
    charts = [('Histogram', 'What shape do the values of one number column have?', c_hist),
              ('Boxplot', 'How do groups compare: middle, spread, outliers?', c_box),
              ('Scatter plot', 'Do two number columns move together?', c_scat),
              ('Line chart', 'How does a value change over time?', c_line),
              ('Bar chart', 'Which category is biggest?', c_bar),
              ('Heatmap', 'Where are the big values across many columns at once? Darker = bigger.', c_heat)]
    charts_html = ('<p>Start from the question, then pick the chart.</p><div class="th-grid th-charts">'
                   + ''.join(f'<div><h3>{n}</h3><p>{q_}</p>{f}</div>' for n, q_, f in charts) + '</div>')

    # Pearson against Spearman on the same eight points: the values, then their ranks
    xs, ys = list(range(1, 9)), [1, 1.2, 1.5, 2, 3, 5, 9, 17]
    def corr(a, b):
        ma, mb = sum(a)/len(a), sum(b)/len(b)
        return sum((x - ma)*(y - mb) for x, y in zip(a, b))/math.sqrt(sum((x - ma)**2 for x in a)*sum((y - mb)**2 for y in b))
    ranks = [sorted(ys).index(y) + 1 for y in ys]
    r_p, r_s = corr(xs, ys), corr(xs, ranks)
    assert ranks == xs and round(r_s, 2) == 1 and round(r_p, 2) == .85
    pairs_pics = []
    for name, vals, top, title, label in (('pearson', ys, 17, f'values: r = {r_p:.2f}', f'Eight points that rise along a curve: Pearson r is {r_p:.2f}'),
                                          ('spearman', ranks, 8, f'ranks: {r_s:.0f}', 'The ranks of the same points lie on a straight line: Spearman is 1')):
        o = [line(30, 6, 30, 80, 'axis'), line(30, 80, 236, 80, 'axis')]
        o += [circ(30 + 24*x, 80 - 70*v_/top, 'ga', 4.5) for x, v_ in zip(xs, vals)] + [T(133, 98, title, 't b')]
        pairs_pics.append(pic(f'vis-{name}', 104, label, ''.join(o)))

    # one small figure beside each of the four ideas
    o = [rect(8, 22, 270, 66, 'box', 4)] + [line(8, y, 278, y, 'axis') for y in (44, 66)] + [line(x, 22, x, 88, 'axis') for x in (98, 188)]
    o.append(rect(8, 44, 270, 22, 'whole', 2))
    for y, row, cls in ((38, ('name', 'city', 'age'), 't b'), (60, ('Ana', 'Porto', '31'), 't'), (82, ('Rui', 'Lisbon', '45'), 't')):
        o += [T(x, y, v, cls) for x, v in zip((53, 143, 233), row)]
    o += [T(8, 14, 'a column = one feature', 't b', 'start'), arrow(160, 10, 216, 24), T(290, 52, 'a row =', 't b', 'start'), T(290, 68, 'one object', 't b', 'start')]
    o += [T(x, 104, v, 't') for x, v in zip((53, 143, 233), ('nominal', 'nominal', 'ratio'))] + [T(290, 104, '← scale', 't', 'start')]
    i1 = svg('vis-idea-table', 110, 'A small table: a row is one object, a column is one feature; name and city are nominal, age is ratio', ''.join(o))
    o, at = skew(10, 78, 300, 66)
    for k, dy, anchor, dx in (('mode', 92, 'end', 4), ('median', 106, 'middle', 0), ('mean', 92, 'start', -4)):
        o.append(T(at[k] + dx, dy, k, 't b', anchor))
    o += [T(392, 30, 'shape: a long', 't', 'end'), T(392, 46, 'tail to the right', 't', 'end'), line(150, 62, 300, 62, 'move'), head(302, 62, 0), head(148, 62, math.pi), T(226, 56, 'spread', 't')]
    i2 = svg('vis-idea-shape', 112, 'A curve with a long right tail: the mode at the peak, the median to its right, the mean further right', ''.join(o))
    o = [rect(8, 4, 190, 88, 'box', 4)] + [line(8, y, 198, y, 'axis') for y in (26, 48, 70)]
    for y, v, why in ((20, 'age', ''), (42, '−3', 'impossible value'), (64, '?', 'missing entry'), (86, '999999', 'code for "unknown"')):
        o.append(T(22, y, v, 't b', 'start'))
        if why: o += [arrow(206, y - 5, 90, y - 5), T(214, y, why, 't', 'start')]
    i3 = svg('vis-idea-quality', 96, 'A column of ages with three problems: minus 3 is impossible, a question mark is a missing entry, 999999 is a code for unknown', ''.join(o))
    o = []
    for k, hs in enumerate(((8, 20, 30, 14), (30, 18, 10, 6), (6, 10, 18, 30), (14, 30, 16, 8), (20, 22, 19, 24), (30, 8, 6, 22))):
        x0, y0 = 8 + (k % 3)*58, 36 + (k//3)*38
        o += [rect(x0 + i*11, y0 - h, 9, h, 'proto', 1) for i, h in enumerate(hs)]
    o += [rect(240 + i*34, 74 - h, 24, h, 'count' if i == 2 else 'gone', 2) for i, h in enumerate((24, 30, 62, 20))]
    o += [T(320, 10, 'one message', 't'), line(208, 4, 208, 100, 'axis'), T(94, 92, 'Exploratory: discover', 't b'), T(308, 92, 'Explanatory: tell', 't b')]
    i4 = svg('vis-idea-purpose', 100, 'Exploratory: many quick charts to discover. Explanatory: one clean chart with one bar highlighted to tell a message', ''.join(o))

    # the two skewed curves of the mix-ups
    curves = []
    for right, name in ((True, 'right'), (False, 'left')):
        o, at = skew(8, 62, 244, 54, right)
        d = 1 if right else -1
        o += [T(at['mode'] - d*3, 76, 'mode', 't', 'end' if right else 'start'), T(at['median'], 90, 'median', 't'),
              T(at['mean'] + d*3, 76, 'mean', 't', 'start' if right else 'end')]
        curves.append(svg(f'vis-skew-{name}', 96, f'A curve with a long tail to the {name}, with its mode, median and mean marked', ''.join(o), w=260))

    # the Lie Factor: the same two numbers on an axis from 0 and on a cut one
    v_old, v_new = 100, 120
    bars = []
    for name, start, lf in (('honest', 0, 1.0), ('cut', 60, 2.5)):
        h_old, h_new = ((v - start)*3/60 for v in (v_old, v_new)) if start else (2.0, 2.4)
        assert round(((h_new - h_old)/h_old)/((v_new - v_old)/v_old), 2) == lf
        px = 20
        o = [line(30, 78, 230, 78, 'axis'), T(24, 82, f'{start}', 't', 'end')]
        for x, h, v in ((62, h_old, v_old), (148, h_new, v_new)):
            o += [rect(x, 78 - h*px, 46, h*px, 'count' if x > 100 else 'proto', 2), T(x + 23, 73 - h*px, v, 't b'), T(x + 23, 93, f'{h:.1f} cm', 't')]
        o.append(T(130, 108, f'axis starts at {start}', 't b'))
        bars.append(pic(f'vis-lie-{name}', 112, f'Two bars for sales 100 and 120 on an axis that starts at {start}: heights {h_old:.1f} and {h_new:.1f} centimetres', ''.join(o)))

    # the reminder beside the task: the rule, and an example with numbers of its own
    r1, r3, ex = 6, 10, (15, 18)
    r_iqr = r3 - r1
    r_lo, r_hi = r1 - 1.5*r_iqr, r3 + 1.5*r_iqr
    assert (r_iqr, r_lo, r_hi) == (4, 0, 16) and ex[0] <= r_hi < ex[1]
    gx = lambda x: 24 + x*19
    o = [line(gx(r_lo), 52, gx(r1), 52, 'tree'), line(gx(r3), 52, gx(ex[0]), 52, 'tree'), rect(gx(r1), 34, gx(r3) - gx(r1), 36, 'node', 3),
         line(gx(8), 34, gx(8), 70, 'strike'), line(gx(r_lo), 24, gx(r_lo), 80, 'cut'), line(gx(r_hi), 24, gx(r_hi), 80, 'cut'),
         circ(gx(ex[0]), 52, 'ga', 6), circ(gx(ex[1]), 52, 'gb', 6),
         T(gx(r1), 26, f'Q1 = {r1}', 't b'), T(gx(r3), 26, f'Q3 = {r3}', 't b'), T(8, 96, f'lower limit {r_lo:g}', 't', 'start'),
         T(gx(r_hi), 96, f'upper limit {r_hi:g}', 't'), T(gx(ex[0]) - 4, 40, f'{ex[0]} inside', 't', 'end'), T(398, 76, f'{ex[1]} outlier', 't b', 'end')]
    remind_fig = svg('vis-remind', 104, f'Example: Q1 {r1}, Q3 {r3}, limits {r_lo:g} and {r_hi:g}; {ex[0]} is inside, {ex[1]} is an outlier', ''.join(o))
    reminder = ('<h3>Reminder: the IQR rule</h3>'
                '<p>IQR = Q3 − Q1<br>Lower limit = Q1 − 1.5 × IQR<br>Upper limit = Q3 + 1.5 × IQR<br>Outside the limits = outlier.</p>'
                f'<p><b>Example:</b> Q1 = {r1}, Q3 = {r3}, so IQR = {r_iqr}.<br>Lower = {r1} − 1.5 × {r_iqr} = {r_lo:g}. Upper = {r3} + 1.5 × {r_iqr} = {r_hi:g}.</p>' + remind_fig)

    q_lo, q_hi = 20 - 1.5*(32 - 20), 32 + 1.5*(32 - 20)
    assert (q_lo, q_hi) == (2, 50)

    lead = 'New numbers: <b>Q1 = 20</b> and <b>Q3 = 32</b>. By the IQR rule, which of these values are outliers?'
    io = ['Outlier', 'Inside the limits']
    choose = pick(f'<p>{lead}</p>', [('1', 'Outlier', 'IQR = 12, so the lower limit is 20 − 18 = 2. 1 is below it.'),
                                    ('49', 'Inside the limits', 'The upper limit is 32 + 18 = 50. 49 is under it.'),
                                    ('52', 'Outlier', '52 is above the upper limit, 50.')], [('Answer', io)])

    page('vis', 'Data understanding and visualisation', 9,
         ([("<b>First learn what each column is.</b> A row is an object (one customer), a column a feature (their age). The scale of a feature (tab NOIR) decides what you may calculate with it.", i1),
           ("<b>Describe the centre, the spread and the shape.</b> Centre: mean, median (middle value), mode (most frequent). Spread: standard deviation. Shape: skewness (which side has the long tail) and kurtosis (how heavy the tails are). Outliers pull the mean, the median much less.", i2),
           ("<b>Check quality and outliers before modelling.</b> Impossible values, wrong codes, missing entries, values far from the rest: otherwise garbage in, garbage out.", i3),
           ("<b>A chart has a purpose.</b> Exploratory: to discover, many quick charts for analysts. Explanatory: to communicate, a few clean charts for decision-makers.", i4)], ''),
         [('charts', 'Charts', 'Which chart answers which question', charts_html),
          ('boxplot', 'Boxplot', 'Boxplot and the 1.5 × IQR rule', split('<div><p><b>IQR</b> = interquartile range. Q1 and Q3 are the values below which 25% and 75% of the data lie. Here they are computed by linear interpolation (the slides do not fix a method); with nine values they are the 3rd and 7th.</p>\n' +
           f'\n<p class="note">The other rule: <b>z-score</b> = (value − mean) / standard deviation, outlier if more than 3 away. Here mean = {mean:.1f}, standard deviation (dividing by n − 1) = {sd:.1f}, so 24 has z = {z:.1f}: the z-rule misses it, because 24 itself stretches both.</p>' + hist + '</div>', plot)),
          ('noir', 'NOIR', 'NOIR: the four measurement scales', noir)],
         [('Interval', 'Equal steps, but 0 is just a point on the scale: 20 °C is not twice as warm as 10 °C.', 'Ratio', '0 means none at all (a <b>true zero</b>): 2000 € is twice 1000 €.'),
          ('Right skew', 'Positive skewness: long tail to the right; usually mode &lt; median &lt; mean.' + curves[0], 'Left skew', 'Negative: long tail to the left; usually mean &lt; median &lt; mode.' + curves[1]),
          ('Pearson', 'Correlation r (how closely two columns move together, from −1 to 1) for a <b>straight-line</b> link between continuous variables.' + pairs_pics[0],
           'Spearman', 'The same idea on <b>ranks</b> (positions when sorted); also for ordinal data.' + pairs_pics[1]),
          ('Relevance', 'A predictor (a column used to predict) strongly correlated with the target (the column to predict) is likely useful.', 'Redundancy', 'Two predictors strongly correlated with each other (above about 0.8) say the same: keep one.'),
          ('Honest chart', '<b>Lie Factor</b> = change in the chart / change in the data, each |new \u2212 old| / old. Here 20% / 20% = 1.' + bars[0],
           'Cut axis', 'Bars grow 50%, sales only 20%: 50 / 20 = <b>2.5</b>.' + bars[1])],
         parts(lead, ['1', '49', '52']),
         '<p>IQR = 12, so the limits are 20 − 18 = <b>2</b> and 32 + 18 = <b>50</b>.</p>' + parts('', ['1: <b>outlier</b> (below 2).', '49: inside.', '52: <b>outlier</b> (above 50).']),
         [('Normal distribution', 'About 68%, 95% and 99.7% of values lie within 1, 2 and 3 standard deviations of the mean.'),
          ('Kurtosis', 'Weight of the tails. Normal = 3; above 3 heavy tails, below 3 light.'),
          ('Normality tests', 'Shapiro-Wilk, Jarque-Bera (skewness and kurtosis), Kolmogorov-Smirnov (any reference distribution); rarely used in practice.'),
          ('Which chart', 'Histogram: shape of one numeric variable. Boxplot: compare groups. Scatter plot: two numeric. Line: change over time. Bar chart: categories.'),
          ('Heatmap', 'A grid of cells, the colour shows how big each value is: many columns at once.'),
          ('Five principles', 'Clarity, colour with intent, consistency, use perception well (position and length beat area and colour), accuracy.'),
          ('Lie Factor (Tufte)', '1 is honest; Tufte accepts 0.95 to 1.05. Above 1 the chart exaggerates the change, below 1 it hides part of it.'),
          ('Model results', 'With a target: quality against a simple baseline, segments, cases, business effect. Without: cluster label, distance to the centre, anomaly score.')],
         [('vis-02', 'NOIR scales'), ('vis-03', 'Data quality'), ('vis-04', 'Mean, median, mode'), ('vis-05', 'Spread and shape'), ('vis-06', 'IQR and z-score'),
          ('vis-08', 'Relevance and redundancy'), ('vis-09', 'Pearson'), ('vis-10', 'Spearman'), ('vis-11', 'Chart types'), ('vis-12', 'Lie Factor'),
          ('vis-14', 'Explore or explain'), ('vis-15', 'Showing model results'), ('vis-07', 'Normality tests'), ('vis-01', 'Data formats'), ('vis-13', 'EDA example')],
         mix_intro='<p>Pairs that are easy to confuse, and what tells them apart.</p>', reminder=reminder, pick=choose)


# ====================================================================== Preprocessing
def prep():
    v = [10, 20, 30, 40, 100]
    mm = [(x - 10)/90 for x in v]
    mean = sum(v)/5
    sd = math.sqrt(sum((x - mean)**2 for x in v)/4)
    zs = [(x - mean)/sd for x in v]
    q1, med, q3 = v[1], v[2], v[3]
    rb = [(x - med)/(q3 - q1) for x in v]
    mm4 = [(x - 10)/30 for x in v[:4]]
    assert [round(a, 2) for a in mm] == [0, .11, .22, .33, 1]
    assert (mean, round(sd, 1)) == (40, 35.4) and [round(a, 2) for a in zs] == [-.85, -.57, -.28, 0, 1.7]
    assert rb == [-1, -.5, 0, .5, 3.5] and [round(a, 2) for a in mm4] == [0, .33, .67, 1]

    num = lambda a: f'{a:.2f}'.replace('-', '−')
    def row(y, title, sub, vals, lo, hi, fmt):
        fx = lambda a: 28 + (a - lo)/(hi - lo)*344
        o = [T(8, y + 16, title, 'h', 'start'), T(8, y + 35, sub, 's', 'start'), line(14, y + 68, 386, y + 68, 'axis')]
        for i, a in enumerate(vals):
            o.append(sq(fx(a), y + 68, 'gb', 7) if i == 4 else circ(fx(a), y + 68, 'ga', 7))
            o.append(T(fx(a), y + (56 if i % 2 == 0 else 90), fmt(a), 'n t'))
        return ''.join(o)
    body = (row(0, 'The raw values', '10, 20, 30, 40 and one outlier, 100', v, 10, 100, str)
            + row(104, 'Min-max, with the outlier', '(x − min) / (max − min): four squeezed into 0-0.33', mm, 0, 1, num)
            + row(208, 'Min-max, without the outlier', 'the same four values use the whole 0-1', mm4, 0, 1, num)
            + row(312, 'Z-score, with the outlier', '(x − mean) / SD: mean 40, SD 35.4', zs, -1, 2, num)
            + row(416, 'Robust scaler, with the outlier', '(x − median) / (Q3 − Q1) = (x − 30) / 20', rb, -1, 3.5, num)
            + circ(22, 534, 'ga', 7) + T(36, 539, 'ordinary value', 's', 'start') + sq(172, 534, 'gb', 7) + T(186, 539, 'the outlier (100)', 's', 'start')
            + T(8, 564, 'Each line has its own axis: compare the gaps.', 's', 'start'))
    scale = box('th-grid th-two', *[svg(f'prep-scale-{n}', 104, label, body, y=104*i) for i, (n, label) in enumerate((
                    ('raw', 'The raw values 10, 20, 30, 40 and 100'), ('minmax', 'Min-max with the outlier: four values squeezed into 0 to 0.33'),
                    ('minmax-clean', 'Min-max without the outlier'), ('zscore', 'Z-score with the outlier'), ('robust', 'Robust scaler with the outlier')))],
                svg('prep-scale-legend', 56, 'Legend: ordinary value, the outlier; each line has its own axis', body, y=520))

    a, b, x = 50, 200, 80
    m = (x - a)/(b - a)
    assert (m, 1 + m*4) == (.2, 1.8)
    e_lo, e_hi, e_v = 10, 30, 25
    e_m = (e_v - e_lo)/(e_hi - e_lo)
    assert (e_m, 1 + e_m*4) == (.75, 4)

    # one small figure beside each of the four ideas
    i1 = mini('prep-idea-raw', 54, 'Raw data with gaps and errors is prepared into a clean table, which the algorithm uses',
              box_text(2, 4, 96, 46, 'Raw data', 'gaps, errors') + arrow(98, 27, 118, 27) + box_text(118, 4, 96, 46, 'Prepared', 'clean table')
              + arrow(214, 27, 234, 27) + box_text(234, 4, 84, 46, 'Model'))
    o = []
    for k, (name, what) in enumerate((('Missing', 'age: ?'), ('Inconsistent', 'US and USA'), ('Outlier', '10, 20, 30, 900'))):
        y = 2 + 34*k
        o.append(T(4, y + 20, name, 'b', 'start') + box_text(132, y, 180, 28, what))
    i2 = mini('prep-idea-clean', 104, 'Three problems: a missing value, two spellings of one country, one value far from the rest', ''.join(o))
    ages, incomes, r_age, r_inc = (25, 60), (30000, 30500), 50, 50000
    d_age, d_inc = ages[1] - ages[0], incomes[1] - incomes[0]
    assert (d_age, d_inc, d_age/r_age, d_inc/r_inc) == (35, 500, .7, .01)
    o = [T(4, 16, 'How far apart are two customers?', 'b', 'start')]
    for k, (title, rows) in enumerate((('raw', (('age: 35', d_age/500), ('income: 500', 1))), ('scaled', (('age: 0.70', .7), ('income: 0.01', .01))))):
        y = 26 + 50*k
        o.append(T(4, y + 25, title, 'b', 'start'))
        for j, (label, share) in enumerate(rows):
            o.append(T(160, y + 14 + 20*j, label, '', 'end') + rect(168, y + 3 + 20*j, max(3, 140*share), 13, 'proto' if j == 0 else 'case', 2))
    i3 = mini('prep-idea-scale', 122, 'Raw: the income difference of 500 dwarfs the age difference of 35. Scaled to 0 to 1: age 0.70, income 0.01', ''.join(o))

    # what a gap can depend on
    schemes = []
    for name, cause, eg in (('MCAR', ('nothing', 'pure chance'), 'a lab tube is dropped'),
                            ('MAR', ('age', 'another column'), 'the young skip it'),
                            ('MNAR', ('income', 'itself'), 'high earners skip it')):
        body = (T(4, 16, f'{name}: it depends on', 'h', 'start') + box_text(4, 24, 112, 48, *cause, cls='whole') + arrow(116, 48, 148, 48)
                + box_text(148, 24, 108, 48, 'gap in', 'income') + T(4, 88, f'e.g. {eg}', 's', 'start'))
        schemes.append(pic(f'prep-gap-{name.lower()}', 92, f'{name}: the gap in income depends on {cause[0]}, {cause[1]}. Example: {eg}', body))

    # bins: the same values cut two ways
    vals = [1, 2, 3, 4, 10, 21]
    cut_w, cut_f = (1 + 21)/2, 3.5
    assert [v < cut_w for v in vals] == [True]*5 + [False] and sum(v < cut_f for v in vals) == 3
    def bins(name, cut, left, right):
        fx = lambda v: 10 + (v - 1)*12
        o = [line(6, 14, 254, 14, 'axis')] + [circ(fx(v), 14, 'ga' if v < cut else 'gb', 5) for v in vals]
        o += [line(fx(cut), 0, fx(cut), 26, 'cut'), T(6, 40, left, 's', 'start'), T(254, 40, right, 's', 'end')]
        return pic(f'prep-bins-{name}', 44, f'Values 1, 2, 3, 4, 10, 21 cut at {cut:g}: {left}, {right}', ''.join(o))
    eq_w = bins('width', cut_w, '5 values', '1 value')
    eq_f = bins('freq', cut_f, '3 values', '3 values')

    lead = 'A price column has minimum <b>50</b> and maximum <b>200</b>.'
    asks = ['Scale the price <b>80</b> to [0, 1].', 'Scale the same price to [1, 5].', 'In a survey, high earners leave the income field empty. MCAR, MAR or MNAR?']
    choose = pick(f'<p>{lead}</p>', [(asks[0],), (asks[1],), (asks[2], 'MNAR', 'The hidden value itself, a high income, causes the gap.')],
                  [('Answer', ['MCAR', 'MAR', 'MNAR'])])
    page('prep', 'Data preprocessing', 8,
         ([("<b>Preprocessing turns raw data into what an algorithm can use.</b> Garbage in, garbage out; it is the largest share of the work (about 60% on the slides' older chart, 39-45% in newer surveys).", i1),
           ("<b>Cleaning covers three problems:</b> missing values, wrong or inconsistent values, and outliers. Find them first, then decide; dropping rows is not automatically right.", i2),
           ("<b>Scale before you measure distances.</b> Otherwise the variable with the biggest numbers decides.", i3),
           ("<b>Then reshape:</b> transform skewed values, build new features, encode categories, group values. (Removing rows and columns: see Data reduction.)", '')], box('th-pics th-wide th-reshape', pic_log(), pic_dummy())),
         [('scaling', 'Scaling', 'Scaling, and what an outlier does',
           '<p>Min-max to [0, 1]: <b>(x − min) / (max − min)</b>. To another range [a, b], such as [1, 5]: <b>a + that × (b − a)</b>. Z-score: (x − mean) / SD (standard deviation, here dividing by n − 1). Robust: (x − median) / (Q3 − Q1), with Q1 = 20 and Q3 = 40. All are linear: they change the units, <b>not the shape</b>.</p>\n' + scale),
          ('missing', 'Missing values', 'Missing values: what you can do', dl([
              ('Delete the rows', 'Simple, but biased if the gaps are not random, and you lose the other columns.'),
              ('Fill with a constant', '0 or "Missing". A 0 then looks like a real zero.'),
              ('Fill with mean, median or mode', 'Mean or median for numbers, mode (most frequent) for categories. Can create nonsense: "Divorced" at age 12.'),
              ('Fill with a random value', 'Drawn from the column\'s own values: keeps the variability.'),
              ('Predict it', 'A model, for example KNN (K-Nearest Neighbours): copy or average from the k most similar rows. Scale first.')], 'th-cols'))],
         [('MCAR', 'Missing Completely At Random: nothing predicts the gap.',
           'MAR / MNAR', '<b>MAR</b>, Missing At Random: <i>other columns</i> predict the gap. <b>MNAR</b>, Not At Random: <i>the hidden value itself</i> causes it.'),
          ('Min-max', 'Fixed range, usually 0 to 1. Very sensitive to outliers.', 'Z-score', 'Mean 0, standard deviation 1. No fixed range.'),
          ('k − 1 flags', 'A flag is a 0/1 column. One per category except one, the reference (for regression).', 'k flags', 'One per category: clustering usually keeps all of them.'),
          ('Equal width', 'Bins (groups of numbers) cover equal ranges.' + eq_w, 'Equal frequency', 'Bins hold equal numbers of rows. K-means can also set bins.' + eq_f)],
         parts(lead, asks),
         parts('', ['(80 − 50) / (200 − 50) = <b>0.2</b>.', 'new min + 0.2 × (new max − new min) = 1 + 0.2 × 4 = <b>1.8</b>.', '<b>MNAR</b>: the hidden value itself causes the gap.']),
         [('Disguised missing', '0, −1, 99999 or "N/A" hide gaps. Add a flag column (1 = was missing) before filling.'),
          ('Incoherencies', 'Check that values fit together and use one label: USA and US.'),
          ('Outdated values', 'Data expire: an old age or address looks valid but is no longer true. Store the date of birth and compute the age.'),
          ('Outliers', 'Not always errors. Remove only a few (about 3% at most), clip to percentiles such as 1st and 99th, give a new value, or transform.'),
          ('Multivariate outliers', 'Normal in each column, odd together (widowed at 12): Mahalanobis distance, LOF (Local Outlier Factor), DBSCAN noise, Isolation Forest.'),
          ('Power transforms', 'Right skew: logarithm. Left skew: cube.'),
          ('Ordinal encoding', 'Ordered labels become 1, 2, 3: assumes equal distances between levels.'),
          ('Feature engineering', 'A new column from others, for example money per purchase.'),
          ('Reclassification', 'Merge many categories into a few.')],
         [('prep-02', 'Why preprocess'), ('prep-03', 'Auditing data'), ('prep-04', 'MCAR, MAR, MNAR'), ('prep-05', 'Imputation'), ('prep-06', 'Incoherencies'),
          ('prep-07', 'Outliers'), ('prep-15', 'Multivariate outliers'), ('prep-08', 'Scaling'), ('prep-09', 'Power transforms'), ('prep-10', 'Feature engineering'),
          ('prep-11', 'Encoding'), ('prep-12', 'Binning'), ('prep-13', 'Reclassification'), ('prep-01', 'Data types')],
         mix_intro='<p>Pairs that are easy to confuse. First, three reasons for a gap: what does it depend on?</p>' + box('th-grid th-three', *schemes),
         reminder=card('scaling and gaps', ['Min-max: v\' = (v − min) / (max − min)', 'To [a, b]: a + v\' × (b − a)',
                       'MCAR: chance. MAR: another column. MNAR: the value itself.'],
                       f'min {e_lo}, max {e_hi}, value {e_v}: v\' = {e_v - e_lo} / {e_hi - e_lo} = {e_m:g}. To [1, 5]: 1 + {e_m:g} × 4 = {1 + e_m*4:g}.'),
         pick=choose)


# ====================================================================== Data reduction
def reduct():
    cols = [('ID', 8, 56), ('Age', 64, 46), ('Year_Birth', 110, 94), ('Country', 204, 76), ('Donation', 280, 112)]
    rows = [('1001', '23', '1997', 'PT', ''), ('1002', '28', '1992', 'PT', ''), ('1003', '37', '1983', 'PT', '75'), ('1001', '23', '1997', 'PT', '')]
    assert rows[0] == rows[3] and len({r[3] for r in rows}) == 1
    o = [T(8, 16, 'A small customer table', 'h', 'start')]
    marks = {2: 2, 3: 3, 4: 4}
    for i, (name, x, w) in enumerate(cols):
        if i in marks:
            o.append(rect(x + 2, 28, w - 4, 144, 'gone'))
        o.append(T(x + w/2, 46, name, 't b'))
        for j, r in enumerate(rows):
            o.append(T(x + w/2, 74 + 28*j, r[i] or '(empty)', 't' if r[i] else 's t'))
    o.append(line(8, 55, 392, 55, 'axis') + line(12, 153, 388, 153, 'strike'))
    def badge(x, y, n):
        return circ(x, y, 'node', 11) + T(x, y + 5, n, 't b')
    o.append(badge(cols[0][1] + cols[0][2]/2, 188, 1))
    for i, n in marks.items():
        o.append(badge(cols[i][1] + cols[i][2]/2, 188, n))
    items = [(1, 'Same ID, same values: remove the copy.', '(struck through above)'),
             (2, 'Year_Birth repeats Age: keep one of the two.', 'Correlated variables are redundant.'),
             (3, 'Country is always PT: one value, no information.', 'A "unary" variable: remove.'),
             (4, 'Donation: almost always empty in the full table.', 'Replace it with a 0/1 flag "donated".')]
    for k, (n, a, b) in enumerate(items):
        y = 224 + 46*k
        o.append(badge(20, y, n) + T(40, y + 5, a, 't b', 'start') + T(40, y + 23, b, 's', 'start'))
    o.append(T(8, 410, 'Dashed area = a column that needs a decision.', 's', 'start'))
    whole = ''.join(o)
    table = split(svg('reduct-table', 205, 'A table with a duplicate row, two redundant age columns, a country with one value and a mostly empty donation column', whole),
                  svg('reduct-decisions', 215, 'What to do with each of the four numbered problems', whole, y=205))

    assert round(465/500*100) == 93
    ex_empty, ex_rows = 190, 200
    assert ex_empty/ex_rows == .95

    # one small figure beside each of the four ideas
    o = []
    for r in range(4):
        for c in range(4):
            o.append(rect(4 + c*36, 4 + r*22, 36, 22, 'box', 0))
    o += [rect(4, 48, 144, 22, 'whole', 0), rect(112, 4, 36, 88, 'gone', 0), line(8, 59, 144, 59, 'strike'), line(130, 8, 130, 88, 'strike'),
          T(160, 63, 'a row (record)', '', 'start'), T(160, 20, 'a column (variable)', '', 'start'), arrow(156, 15, 148, 15)]
    i1 = mini('reduct-idea-both', 98, 'A table with one row and one column struck out: reduction removes records and variables', ''.join(o))
    vals, dup = [10, 10, 40], [10, 10, 40, 40]
    assert (sum(vals)/3, sum(dup)/4) == (20, 25)
    o = []
    for k, (title, v, mean) in enumerate((('10, 10, 40: mean 20', vals, 20), ('40 counted twice: mean 25', dup, 25))):
        y = 4 + 52*k
        o += [T(4, y + 14, title, 'b', 'start'), line(8, y + 34, 312, y + 34, 'axis')]
        seen = {}
        for x in v:
            seen[x] = seen.get(x, 0) + 1
            o.append(circ(20 + x*6.5, y + 34 - (seen[x] - 1)*10, 'ga' if x != 40 or seen[x] == 1 else 'gb', 6))
        mx = 20 + mean*6.5
        o.append(line(mx, y + 24, mx, y + 44, 'cut'))
    o.append(T(4, 114, 'Dashed line: the mean.', 's', 'start'))
    i2 = mini('reduct-idea-duplicate', 120, 'A duplicate counts a case twice: the mean of 10, 10, 40 is 20, with 40 twice it is 25', ''.join(o))
    o = [circ(14 + 9*k, 34 - 4*k, 'ga', 3.5) for k in range(7)] + [T(96, 24, 'two columns move together', 'b', 'start')]
    o += [T(14 + 24*k, 62, 'PT', '') for k in range(3)] + [T(96, 62, 'unary: one value', 'b', 'start')]
    o += [rect(4 + 24*k, 80, 20, 18, 'gone' if k < 2 else 'node', 3) for k in range(3)] + [T(96, 94, 'almost all empty', 'b', 'start')]
    i3 = mini('reduct-idea-useless', 102, 'Three columns to remove: one that repeats another, one with a single value, one that is almost all empty', ''.join(o))
    pts = [(20, 70), (60, 54), (100, 62), (140, 38), (180, 46), (220, 24), (260, 32), (300, 12)]
    o = [f'<polyline points="{" ".join(f"{x},{y}" for x, y in pts)}" class="cut" style="fill:none"/>', line(20, 68, 300, 16, 'tree')]
    o += [circ(x, y, 'ga', 5) for x, y in pts]
    o += [line(8, 90, 36, 90, 'tree'), T(42, 95, 'simple', '', 'start'), line(140, 90, 168, 90, 'cut'), T(174, 95, 'overfits', '', 'start')]
    i4 = mini('reduct-idea-overfit', 100, 'A straight line follows the trend of the points; a zigzag through every point learns the noise, which is overfitting', ''.join(o))

    # one value everywhere against almost one value
    strips = []
    for name, odd, words in (('unary', None, 'all the same'), ('nearly', 7, 'one differs')):
        o = [rect(4 + 25*k, 2, 22, 18, 'count' if k == odd else 'node', 3) for k in range(10)] + [T(4, 36, words, 's', 'start')]
        strips.append(pic(f'reduct-{name}', 42, f'Ten values of one column, {words}', ''.join(o)))

    lead = 'A table has 500 rows. What do you do in each case?'
    asks = ['Price_EUR and Price_USD always move together (correlation r = 1).', 'Store is "Lisbon" in every row.',
            'Coupon is empty in 465 rows.', 'Two rows have the same customer ID and the same values.']
    keep1, drop, flag, dup, none = 'Keep one of the two columns', 'Remove the column', 'Keep only a yes/no flag', 'Remove the repeated row', 'Change nothing'
    choose = pick(f'<p>{lead}</p>', [
        (asks[0], keep1, 'Both columns say the same: one is enough.'),
        (asks[1], drop, 'One value in every row (unary) tells nothing apart.'),
        (asks[2], (drop, flag), '93% empty: remove it. If using a coupon may matter, keep a flag instead.'),
        (asks[3], dup, 'Same ID and same values: the second row is a copy.')], [('Answer', [keep1, drop, flag, dup, none])])
    page('reduct', 'Data reduction', 6,
         ([("<b>Reduction removes what adds no information:</b> rows (records) and columns (variables).", i1),
           ("<b>Remove a row only when it is surely a duplicate.</b> Duplicates count one case twice and overweight its values.", i2),
           ("<b>Remove variables that repeat each other or say nothing:</b> highly correlated, unary (a single value), or missing almost everywhere.", i3),
           ("<b>Fewer variables are better.</b> They are easier to interpret (the principle of <i>parsimony</i>), and in supervised problems they reduce overfitting (learning the noise of the training data).", i4)], ''),
         [('remove', 'What to remove', 'What to remove', table),
          ('many', 'Many variables', 'Why many variables hurt', split(dl([
              ('Multicollinearity', 'Several variables are correlated: the solution becomes unstable and the repeated idea gets too much weight.'),
              ('Curse of dimensionality', 'With more features the data become sparse (spread thin). For clustering, distances grow alike, so the "nearest" neighbour means less.')]), pic_redundant()) + box('th-pics th-wide', pic_sparse()))],
         [('Same ID', 'An ID is unique, so a second row with the same ID and values is a copy: remove.',
           'Same values, no ID', 'Gender, children, status alike: probably two people. Do not remove.'),
          ('Unary', 'One value in every row: remove.' + strips[0], 'Nearly unary', 'Almost one value: first check it against the target (the column to predict).' + strips[1]),
          ('90% or more missing', 'The usual reason to remove a variable.', 'Missing with a pattern', 'Who skips may tell something: keep it as a flag, a yes/no column.')],
         parts(lead, asks),
         parts('', ['Keep <b>one</b> of the two prices.', 'Remove <b>Store</b> (unary).',
                    '465 / 500 = <b>93%</b> empty: remove it, unless using a coupon may matter; then keep a flag "used a coupon".',
                    'Remove the copy: keep one row per customer.']),
         [('PCA (Principal Component Analysis)', 'New axes that keep most of the variance; marked out of scope on the slides.'),
          ('Which of a correlated pair', 'Keep the one less correlated with the other predictors, or the one other selection methods rank higher.'),
          ('In Python', 'drop_duplicates() for rows, VarianceThreshold for near-constant columns.')],
         [('prep-14', 'Data reduction')],
         mix_intro='<p>Pairs that are easy to confuse, and what tells them apart.</p>',
         reminder=card('when to drop', ['A row: only a copy with the same ID and values.', 'A column with one value.',
                       'One of two columns with correlation |r| above about 0.8.', '90% or more empty, unless the gap means something (then a flag).'],
                       f'a column empty in {ex_empty} of {ex_rows} rows is {ex_empty/ex_rows:.0%} empty: drop. Two columns with r = 0.86: keep one.'),
         pick=choose)


# ====================================================================== Choosing an algorithm / learning with labels
def superv():
    qs = [(['Should a case belong', 'partly to several groups?'], ['Fuzzy c-means', 'needs K and m'], ['or Gaussian mixture', 'K chosen by BIC']),
          (['Should odd cases stay', 'out as noise?'], ['DBSCAN', 'one density'], ['or HDBSCAN', 'mixed densities']),
          (['Odd but connected shapes,', 'such as rings?'], ['Spectral', 'needs K and a'], ['neighbour graph', '']),
          (['Do you know the number', 'of clusters K?'], ['k-means', 'round groups;'], ['fast', ''])]
    o = [T(8, 16, 'Start here (no labels, you want groups)', 'h', 'start')]
    cuts = []
    for i, (q, a, b) in enumerate(qs):
        cuts.append(len(o))
        y = 30 + i*108
        o.append(rect(8, y + 10, 196, 52, 'node') + T(106, y + 32, q[0], 't b') + T(106, y + 50, q[1], 't b'))
        o.append(solid(204, y + 36, 250, y + 36) + T(226, y + 28, 'yes', 't b'))
        o.append(rect(252, y, 142, 84, 'node', 6, 'style="stroke-width:3"'))
        o.append(lines_at(323, y + 18, [(a[0], 't b'), (a[1], 't'), (b[0], 't b' if b[0].startswith('or ') else 't'), (b[1], 't')], 'middle', 18))
        o.append(solid(106, y + 62, 106, y + (104 if i == 1 else 118)) + T(116, y + 94, 'no', 't b', 'start'))
        if i == 1:
            # the two panels break here: the same mark A at both ends; the words follow the layout (dmShortFigure.css)
            o.append(mark(106, y + 113) + T(122, y + 118, 'continues at the top right', 't b th-beside', 'start')
                     + T(122, y + 118, 'continues below', 't b th-under', 'start'))
    y = 30 + 4*108
    end = len(o)
    o.append(rect(8, y + 10, 270, 52, 'node', 6, 'style="stroke-width:3"') + T(143, y + 32, 'Hierarchical (Ward)', 't b') + T(143, y + 50, 'cut the tree at a K or a height', 't'))
    o.append(rect(12, y + 74, 24, 16, 'node') + T(44, y + 87, 'thin frame: a question', 's', 'start')
             + rect(202, y + 74, 24, 16, 'node', 6, 'style="stroke-width:3"') + T(234, y + 87, 'thick: an answer', 's', 'start'))
    o.append(T(8, y + 112, 'K = number of clusters; m = how soft the memberships are.', 's', 'start'))
    o.append(T(8, y + 132, 'BIC = Bayesian Information Criterion, lower is better.', 's', 'start'))
    first, second, legend = ''.join(o[:cuts[2]]), ''.join(o[cuts[2]:end + 1]), ''.join(o[end + 1:])
    tree = box('th-tree', box('th-grid th-two',
               box('', svg('superv-tree-1', 262, 'Choosing a clustering algorithm: soft memberships lead to fuzzy c-means or a Gaussian mixture, noise to DBSCAN or HDBSCAN', first),
                   svg('superv-tree-legend', 76, 'Legend and abbreviations', legend, y=y + 68)),
               svg('superv-tree-2', y + 68 - 221, 'Then: odd connected shapes lead to spectral clustering, a known number of clusters to k-means, otherwise hierarchical Ward', mark(106, 231) + solid(106, 240, 106, 256) + second, y=221)))

    # one small figure beside each of the four ideas
    o = []
    for y, title, a, b in ((2, 'labels known', 'predict', 'the label'), (52, 'no labels', 'find', 'groups')):
        o += [box_text(2, y, 132, 42, title), arrow(134, y + 21, 168, y + 21), box_text(168, y, 150, 42, a, b)]
    i1 = mini('superv-idea-labels', 98, 'With known labels you predict the label; without labels you look for groups', ''.join(o))
    o = [star(40, 24, 'cena', 11, 4.8)] + [circ(40 + dx, 24 + dy, 'ga', 4) for dx, dy in ((-18, -8), (18, -10), (-14, 14), (16, 14))]
    o += ['<path d="M100 40V30H116V40M108 30V16H128V40M118 16V8" class="tree"/>']
    o += [circ(188 + dx, 24 + dy, 'gb', 4) for dx, dy in ((-10, -6), (-2, -10), (6, -6), (-6, 2), (4, 4), (-12, 8), (2, 12), (12, 6))]
    o += ['<path d="M240 40Q258 40 266 22Q272 6 280 6Q288 6 294 22Q302 40 318 40" class="curve"/>']
    o += [T(x, 62, a, 'b') + T(x, 80, b, '') for x, a, b in ((40, 'near a', 'centre'), (114, 'branch of', 'a tree'), (188, 'dense', 'region'), (278, 'a distri-', 'bution'))]
    i2 = mini('superv-idea-kinds', 88, 'Four meanings of a cluster: near a centre, a branch of a tree, a dense region, a distribution', ''.join(o))
    o = [T(4, 14, 'A new customer arrives:', 'b', 'start')]
    for y, name, answer, cls in ((24, 'inductive', 'gets a group', 'whole'), (70, 'transductive', 'no rule: ?', 'gone')):
        o += [T(4, y + 25, name, '', 'start'), arrow(104, y + 20, 140, y + 20), box_text(140, y, 172, 40, answer, cls=cls)]
    i3 = mini('superv-idea-new', 114, 'A new customer: an inductive method gives a group at once, a transductive one has no rule for it', ''.join(o))
    o = (box_text(2, 4, 90, 46, 'Cluster', 'labels') + arrow(92, 27, 108, 27) + box_text(108, 4, 96, 46, 'Train a', 'tree') + arrow(204, 27, 220, 27)
         + box_text(220, 4, 98, 46, 'Copies', 'well?'))
    i4 = mini('superv-idea-teach', 54, 'Cluster labels train a tree; its accuracy says how well it copies the clusters', o)

    # core, border, noise and two new cases, on the New case tab
    eps = 64
    core, border, noise = (130, 98), (185, 98), (308, 150)
    nbrs = ((105, 70), (100, 118), (150, 60))
    x_new, y_new = (112, 140), (236, 74)
    assert math.dist(core, border) <= eps and math.dist(core, x_new) <= eps and math.dist(core, y_new) > eps and math.dist(border, y_new) <= eps
    assert math.dist(noise, core) > eps and math.dist(noise, border) > eps
    def cross(x, y, h=7):
        return f'<path d="M{x-h} {y-h}l{2*h} {2*h}M{x+h} {y-h}l{-2*h} {2*h}" class="p-noise"/>'
    o = [circ(*core, 'r-core', eps)] + [circ(*q, 'p-core', 7) for q in (core, *nbrs)] + [circ(*border, 'p-border', 7), cross(*noise),
         circ(*x_new, 'case', 8), circ(*y_new, 'case', 8), line(core[0], core[1], core[0] - eps, core[1], 'radius'), T(core[0] - eps/2 - 6, core[1] - 6, 'eps', 'b')]
    o += [T(core[0] + 6, core[1] - 12, 'core', 'b'), T(border[0] + 12, border[1] + 18, 'border', 'b', 'start'), T(noise[0], noise[1] - 14, 'noise', 'b'),
          T(x_new[0], 182, 'X joins', 'b'), T(y_new[0] + 14, y_new[1] + 4, 'Y: noise', 'b', 'start')]
    o += [T(50, 206, 'X: inside the circle of the core point.', 's', 'start'), T(50, 226, 'Y: near the border point only.', 's', 'start'),
          circ(58, 246, 'case', 7), T(72, 251, 'a new case', 's', 'start')]
    newfig = svg('superv-newcase', 260, 'A core point with a circle of radius eps; new case X inside the circle joins the cluster, new case Y near only a border point is noise', ''.join(o), x=40, w=330)

    # a case walking down a small tree: the path taken is drawn thick
    o = (node(120, 4, 160, 36, 'spend under 50?') + solid(240, 40, 296, 74) + T(282, 58, 'no', 't b', 'start')
         + line(160, 40, 104, 74, 'strike') + head(104, 74, math.atan2(34, -56)) + T(118, 58, 'yes', 't b', 'end')
         + node(20, 76, 170, 46, 'leaf: group A') + node(210, 76, 170, 46, 'leaf: group B')
         + T(200, 140, 'A customer who spends 30: yes, so group A (thick path).', 's'))
    treepath = svg('superv-path', 146, 'A tree with one question, spend under 50. A customer who spends 30 follows yes to the leaf group A', o)

    # where the labels of semi- and self-supervised come from
    o = [circ(14 + 24*k, 14, 'ga' if k in (1, 6) else 'node', 8) for k in range(10)] + [T(4, 40, 'a few labelled (blue), many not', 's', 'start')]
    semi = pic('superv-semi', 46, 'Ten cases, two with a label and eight without', ''.join(o))
    o = [T(4, 20, 'The cat sat on the', '', 'start'), line(146, 22, 196, 22, 'tree'), T(4, 40, 'the hidden word is the label', 's', 'start')]
    self_ = pic('superv-self', 46, 'A sentence with the last word hidden: the data give their own label', ''.join(o))

    old_eps, ex_c, ex_far = 3, 2.5, 3.5
    assert ex_c <= old_eps < ex_far

    asks = ['A new customer is <b>1.4</b> from a border point of cluster A and <b>2.3</b> from the nearest core point of any cluster. Which cluster?',
            'Another is <b>1.5</b> from a core point of cluster B and <b>1.0</b> from a border point of cluster A. Which cluster?',
            'Is DBSCAN inductive or transductive?']
    which = [('Answer', ['Cluster A', 'Cluster B', 'Noise'])]
    choose = pick('<p>DBSCAN with <b>eps = 2</b>.</p>', [
        (asks[0], 'Noise', 'No core point is within eps (2.3 &gt; 2). A border point does not count.'),
        (asks[1], 'Cluster B', 'A core point is within eps. A border point does not pass on its cluster.'),
        (asks[2], 'Transductive', 'It has no model for new cases, only the core point rule.')],
        {0: which, 1: which, 2: [('Answer', ['Inductive', 'Transductive'])]})
    page('superv', 'Choosing an algorithm', 6,
         ([("<b>Labels decide the kind of problem.</b> With a known target you predict it (<i>supervised</i>: classification for a category, regression for a number). Without one you look for groups or patterns (<i>unsupervised</i>).", i1),
           ("<b>Choose a clustering method by what \"cluster\" must mean for your problem:</b> near a centre, a branch of a tree, a dense region, a distribution.", i2),
           ("<b>Some methods can place new cases, some cannot.</b> <i>Inductive</i> ones give a model for new data; <i>transductive</i> ones only describe the data they saw.", i3),
           ("<b>Cluster labels can teach a classifier.</b> Its accuracy says how well it copies the clusters, not whether the clusters are right.", i4)], ''),
         [('method', 'Which method', 'Which clustering algorithm?', '<p>One reasonable route through the course\'s comparison of algorithms; real problems can need more than one.</p>' + tree),
          ('newcase', 'New case', 'A new case after DBSCAN', split(dl([
              ('Three kinds of point', '<b>Core:</b> at least minPts points within eps (the DBSCAN radius). <b>Border:</b> fewer, but within eps of a core point. <b>Noise:</b> neither.'),
              ('Core point rule', 'If the new case lies within eps of a <b>core</b> point, it joins that cluster (the nearest core decides). Otherwise it is noise.'),
              ('Train a classifier', 'Use the cluster labels as the target, for example a small decision tree; its yes/no questions also describe the clusters. Test it on cases kept aside.')]), newfig)
            + split(dl([('A case down a tree', 'Start at the top question (the <b>root</b>), follow the matching branch down to a <b>leaf</b> (an end box): its label is the answer.')]), treepath))],
         [('Inductive', 'Learns a rule or model, so a customer who arrives next month gets a group at once: k-means (nearest centroid), SOM (best matching unit), Gaussian mixture.',
           'Transductive', 'Only labels the customers it was given: DBSCAN, HDBSCAN, hierarchical, spectral. A new one needs an extra rule, or a new run.'),
          ('Semi-supervised', 'A few human labels plus many unlabelled cases.' + semi, 'Self-supervised', 'No human labels: the data make their own, such as guessing a hidden word.' + self_),
          ('Clustering', 'Groups without known answers.', 'Classification', 'Learns known classes, then predicts them.')],
         parts('DBSCAN with <b>eps = 2</b>.', asks),
         parts('', ['None: it is <b>noise</b>. No core point is within eps (2.3 &gt; 2).', '<b>B</b>: a core point is within eps. A border point does not pass on its cluster.',
                    '<b>Transductive</b>: it has no model for new cases, only the rule above.']),
         [('Label propagation', 'Labels spread along a graph of similar cases: each takes the average of its neighbours; the known labels are reset each round.'),
          ('Self-training', 'A model adds its most confident predictions as new labels; early mistakes reinforce themselves (confirmation bias).'),
          ('When unlabelled data help', 'When cases in the same cluster tend to share a class.'),
          ('SOM + clustering', 'Cluster the prototypes of a map; a new case goes to its BMU (Best Matching Unit), then to that segment.'),
          ('kNN (k-Nearest Neighbours)', 'The answer comes from the k most similar cases; scale the variables first.')],
         [('eval-10', 'Choosing measures and algorithms'), ('sup-01', 'Supervised or not'), ('sup-02', 'Cluster, then predict'), ('sup-04', 'Placing new points'),
          ('sup-05', 'Semi-supervised learning'), ('sup-06', 'Self-supervised learning'), ('sup-03', 'k-nearest neighbours')],
         extra=box('th-pics th-wide', pic_knn()),
         mix_intro='<p>Pairs that are easy to confuse, and what tells them apart.</p>',
         reminder=card('a new case after DBSCAN', ['Within eps of a core point: join that cluster (the nearest core).', 'Otherwise: noise. Border points do not pass on a cluster.'],
                       f'eps = {old_eps}. A new case {ex_c} from a core point of C joins C. A case whose nearest core point is {ex_far} away is noise.'),
         pick=choose)


# ====================================================================== pictures of chapters 3 to 9
# One function per picture, so that each can be changed on its own: a question as its title, the picture, one "Notice" line.
def shown(question, body, notice):
    return f'<div class="th-shown"><h3 class="th-h3">{question}</h3>{body}<p class="th-notice"><b>Notice:</b> {notice}</p></div>'


def panel(name, h, label, body):
    """A drawing 320 units wide, so that its text keeps its size on a phone."""
    return svg(name, h, label, body, w=320)


def cross(x, y, h=7):
    return f'<path d="M{x-h:.1f} {y-h:.1f}l{2*h} {2*h}M{x+h:.1f} {y-h:.1f}l{-2*h} {2*h}" class="p-noise"/>'


def path(pts, cls):
    return '<polyline points="' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts) + f'" class="{cls}"/>'


def pic_log():
    rnd = random.Random(3)
    spend = [10**rnd.gauss(2, .45) for _ in range(200)]
    logs = [math.log10(v) for v in spend]
    def skewness(v):
        m = sum(v)/len(v)
        sd = math.sqrt(sum((x - m)**2 for x in v)/len(v))
        return sum(((x - m)/sd)**3 for x in v)/len(v)
    assert skewness(spend) > 1.5 and abs(skewness(logs)) < .3
    figs = []
    for name, vals, lo, hi, title, ticks, label in (
            ('prep-log-before', spend, 0, max(spend), 'before: spend in \u20ac', (0, 500, 1000, 1500),
             'Histogram of spend before the logarithm: one very tall bar at the left and a long thin tail to the right'),
            ('prep-log-after', logs, min(logs), max(logs), 'after: log10 of spend', (1, 2, 3),
             'Histogram of the logarithm of spend: a roughly symmetric hill with its top in the middle')):
        n = 12
        counts = [0]*n
        for v in vals:
            counts[min(n - 1, int((v - lo)/(hi - lo)*n))] += 1
        fx = lambda v: 16 + (v - lo)/(hi - lo)*288
        o = [T(160, 14, title, 't b'), line(16, 112, 304, 112, 'axis')]
        o += [rect(16 + i*24 + 1, 112 - c/max(counts)*82, 22, c/max(counts)*82, 'proto', 1) for i, c in enumerate(counts) if c]
        o += [T(fx(v), 128, v, 't') for v in ticks if lo <= v <= hi]
        figs.append(panel(name, 134, label, ''.join(o)))
    return shown('What does a logarithm do to a skewed column?', box('th-pair', *figs),
                 'the same 200 customers. log10 turns 10, 100, 1000 into 1, 2, 3, so large values move close: the long right tail is gone.')


def pic_dummy():
    colours = ['red', 'blue', 'green', 'blue']
    kinds = list(dict.fromkeys(colours))
    assert kinds == ['red', 'blue', 'green']
    one = data_table(('customer', 'colour'), [(i + 1, c) for i, c in enumerate(colours)])
    rows = ''.join(f'<tr><th scope="row">{i + 1}</th>' + ''.join(f'<td class="{"on" if c == k else "off"}">{int(c == k)}</td>' for k in kinds) + '</tr>'
                   for i, c in enumerate(colours))
    many = ('<table class="th-data th-grid01"><thead><tr><th>customer</th>' + ''.join(f'<th>{k}</th>' for k in kinds) + f'</tr></thead><tbody>{rows}</tbody></table>')
    return shown('How does a column of categories become numbers?',
                 f'<div class="th-tables">{one}<span class="th-to" aria-label="becomes">\u2192</span>{many}</div>',
                 f'{len(kinds)} colours make {len(kinds)} columns of 0 and 1 (flags, also called dummy columns), with one 1 in each row. No colour counts as bigger than another.')


def pic_sparse():
    rnd = random.Random(11)
    a, b = list(range(10)), list(range(10))
    rnd.shuffle(a); rnd.shuffle(b)
    pts = [(i, a[i], b[i]) for i in range(10)]
    used = [len({p[:d] for p in pts}) for d in (1, 2, 3)]
    assert used == [10, 10, 10]
    o = [T(160, 14, '1 feature: 10 of 10 cells filled', 't b')]
    for i in range(10):
        o += [rect(20 + 28*i, 70, 28, 28, 'box', 0), circ(34 + 28*i, 84, 'ga', 6)]
    one = panel('reduct-sparse-1', 180, 'One feature cut into 10 cells: each of the 10 points fills one cell, so all cells are filled', ''.join(o))
    o = [T(160, 14, '2 features: 10 of 100', 't b')]
    o += [rect(85 + 15*i, 26 + 15*j, 15, 15, 'box', 0) for i in range(10) for j in range(10)]
    o += [circ(85 + 15*x + 7.5, 26 + 15*y + 7.5, 'ga', 5) for x, y, _ in pts]
    two = panel('reduct-sparse-2', 180, 'The same 10 points with two features: a 10 by 10 grid with only 10 cells filled', ''.join(o))
    o = [T(160, 14, '3 features: 10 of 1000', 't b')]
    for z in range(10):
        x0, y0 = 6 + 63*(z % 5), 32 + 74*(z//5)
        o += [rect(x0, y0, 56, 56, 'box', 0)] + [line(x0 + 5.6*i, y0, x0 + 5.6*i, y0 + 56, 'sep') for i in range(1, 10)]
        o += [circ(x0 + 5.6*x + 2.8, y0 + 5.6*y + 2.8, 'ga', 3.5) for x, y, w in pts if w == z]
    three = panel('reduct-sparse-3', 180, 'With three features there are 10 layers of 100 cells each, and each layer holds only one of the 10 points', ''.join(o))
    return shown('Why does space get empty as features are added?', box('th-pair', one, two, three),
                 'each feature is cut into 10 parts. The same 10 points fill all, then a tenth, then a hundredth of the cells, so neighbours are far apart.')


def pic_redundant():
    cm = [152, 158, 163, 168, 172, 177, 181, 188]
    inch = [v/2.54 for v in cm]
    mx, my = sum(cm)/len(cm), sum(inch)/len(inch)
    r = sum((x - mx)*(y - my) for x, y in zip(cm, inch))/math.sqrt(sum((x - mx)**2 for x in cm)*sum((y - my)**2 for y in inch))
    assert abs(r - 1) < 1e-9
    fx = lambda v: 56 + (v - 150)*6.2
    fy = lambda v: 160 - (v - 59)*9
    o = [line(48, 164, 308, 164, 'axis'), line(48, 8, 48, 164, 'axis'), line(fx(cm[0]), fy(inch[0]), fx(cm[-1]), fy(inch[-1]), 'sep')]
    o += [circ(fx(x), fy(y), 'ga', 5) for x, y in zip(cm, inch)]
    o += [T(fx(v), 182, v, 't') for v in (150, 170, 190)] + [T(42, fy(v) + 5, v, 't', 'end') for v in (60, 70)]
    o += [T(180, 200, 'height in cm', 't b'), T(56, 18, 'height in inches', 't b', 'start'), T(300, 140, f'r = {r:.0f}', 'b', 'end')]
    fig = panel('reduct-redundant', 208, 'Height in centimetres against the same height in inches for 8 people: all points lie on one straight line, r = 1', ''.join(o))
    return shown('When does a second column add nothing?', fig,
                 'every point is on one line (r, the correlation, is 1): once you know the cm, the inches are known. Keep one of the two.')


def pic_lift():
    n, bread, butter = 100, 40, 50
    figs = []
    for name, both, word in (('below', 10, 'below 1'), ('one', 20, 'equal to 1'), ('above', 30, 'above 1')):
        conf, exp = both/bread, butter/n
        lift = conf/exp
        assert lift == {'below': .5, 'one': 1, 'above': 1.5}[name]
        o = [T(160, 14, f'lift {lift:g}: {word}', 'h'), T(160, 34, f'{both} of the {bread} bread baskets have butter', 't')]
        for k in range(bread):
            x, y = 62 + 20*(k % 10), 44 + 20*(k//10)
            o.append(rect(x, y, 16, 16, 'proto' if k < both else 'node', 2))
        for y, text, v, cls in ((138, 'with bread', conf, 'proto'), (162, 'all baskets', exp, 'gone')):
            o += [T(92, y + 13, text, 't', 'end'), rect(100, y, 180*v, 17, cls, 2), T(106 + 180*v, y + 13, f'{v:.0%}', 't b', 'start')]
        figs.append(panel(f'assoc-lift-{name}', 186, f'{both} of {bread} bread baskets have butter, {conf:.0%}, against {exp:.0%} of all baskets: lift {lift:g}', ''.join(o)))
    return shown('What do lift below 1, equal to 1 and above 1 look like?', box('th-pair', *figs),
                 f'in all three, {bread} of {n} baskets have bread and {butter} have butter. Only the number with both changes. Lift compares the two bars: top / bottom.')


def pic_levels():
    ben = {'R': 4, 'F': 5, 'M': 3}
    o = []
    for k, (letter, name, low, high) in enumerate((('R', 'Recency', 'long ago', 'just bought'), ('F', 'Frequency', 'buys rarely', 'buys very often'),
                                                   ('M', 'Monetary', 'spends little', 'spends the most'))):
        y = 96*k
        o.append(T(8, y + 16, f'{letter}: {name}', 'b', 'start'))
        for i in range(1, 6):
            x, h = 8 + 62*(i - 1), 8*i
            o.append(rect(x + 14, y + 62 - h, 28, h, 'count' if ben[letter] == i else 'gone', 2))
            o.append(T(x + 28, y + 76, i, 't b'))
            if ben[letter] == i: o.append(T(x + 28, y + 56 - h, 'Ben', 't b'))
        o += [T(8, y + 88, f'1 = {low}', 's', 'start'), T(312, y + 88, f'5 = {high}', 's', 'end')]
    fig = panel('rfm-levels', 286, 'Three scales from 1 to 5: recency from long ago to just bought, frequency from rarely to very often, monetary from little to the most. Ben has R 4, F 5 and M 3', ''.join(o))
    return shown('What does a high or a low score mean?', fig,
                 'on all three scales a higher bar is better, although for R it means fewer days. Ben: R 4, F 5, M 3.')


def pic_matrix():
    move = {'Loyal': (35, 10, 5), 'At risk': (4, 12, 4)}
    new = (6, 2)
    cols = ('Loyal', 'At risk', 'left')
    start = {k: sum(v) for k, v in move.items()}
    end = [sum(v[i] for v in move.values()) + (new[i] if i < 2 else 0) for i in range(3)]
    joined, lost = sum(new), end[2]
    assert start == {'Loyal': 50, 'At risk': 20} and joined == 8 and lost == 9 and end[0] + end[1] == sum(start.values()) + joined - lost
    keep, churn = move['Loyal'][0]/start['Loyal'], move['Loyal'][2]/start['Loyal']
    assert (keep, churn) == (.7, .1)
    body = ''.join(f'<tr><th scope="row">{k}</th>' + ''.join(f'<td class="{"mark" if (k, c) == ("Loyal", "At risk") else ""}">{v}</td>' for c, v in zip(cols, row))
                   + f'<td>{start[k]}</td></tr>' for k, row in move.items())
    body += f'<tr><th scope="row">new</th><td>{new[0]}</td><td>{new[1]}</td><td>\u2013</td><td>\u2013</td></tr>'
    table = ('<table class="th-data th-matrix"><caption>Rows: segment last year. Columns: segment this year.</caption><thead><tr><th>last \\ this</th>'
             + ''.join(f'<th>{c}</th>' for c in cols) + f'<th>start</th></tr></thead><tbody>{body}</tbody></table>')
    read = (f'<p>The marked cell: <b>{move["Loyal"][1]}</b> customers who were Loyal last year are At risk this year.</p>'
            f'<p>Loyal: retention {move["Loyal"][0]} / {start["Loyal"]} = <b>{keep:.0%}</b>, churn {move["Loyal"][2]} / {start["Loyal"]} = <b>{churn:.0%}</b>.<br>'
            f'All customers: net change {joined} joined \u2212 {lost} left = <b>\u2212{lost - joined}</b>.</p>')
    return shown('Who moved between segments? (a migration, or transition, matrix)', f'<div class="th-tables">{table}<div class="th-read">{read}</div></div>',
                 'read a row first: it says where last year\'s customers of one segment are now. For Loyal and At risk the cells add up to start; new customers had no segment last year.')


def pic_dendrogram():
    xs = [1, 2, 5, 7, 12, 13]
    gap = lambda a, b: min(abs(xs[i] - xs[j]) for i in a for j in b)
    groups, merges = [(i,) for i in range(len(xs))], []
    while len(groups) > 1:
        a, b = min(((a, b) for i, a in enumerate(groups) for b in groups[i + 1:]), key=lambda p: gap(*p))
        merges.append((a, b, gap(a, b)))
        groups = [g for g in groups if g not in (a, b)] + [a + b]
    assert [m[2] for m in merges] == [1, 1, 2, 3, 5]
    fx = lambda i: 46 + 50*i
    fy = lambda h: 150 - 22*h
    figs = []
    for name, cut, want in (('high', 4, 2), ('low', 2.5, 3)):
        parts_ = [(i,) for i in range(len(xs))]
        for a, b, h in merges:
            if h < cut: parts_ = [g for g in parts_ if g not in (a, b)] + [a + b]
        parts_.sort(key=min)
        assert len(parts_) == want
        o = [T(160, 14, f'cut at height {cut:g}: {want} clusters', 't b'), line(24, fy(0), 24, fy(5), 'axis')]
        o += [line(20, fy(h), 24, fy(h), 'axis') + T(16, fy(h) + 5, h, 't', 'end') for h in range(0, 6)]
        at = {(i,): (fx(i), fy(0)) for i in range(len(xs))}
        for a, b, h in merges:
            (xa, ya), (xb, yb) = at[a], at[b]
            o.append(f'<path d="M{xa:.1f} {ya:.1f}V{fy(h):.1f}H{xb:.1f}V{yb:.1f}" class="tree"/>')
            at[a + b] = ((xa + xb)/2, fy(h))
        o.append(line(24, fy(cut), 310, fy(cut), 'cut'))
        for g, group in enumerate(parts_):
            for i in group:
                x = fx(i)
                o.append([circ(x, 164, 'ga', 6), sq(x, 164, 'gb', 5.5), f'<path d="M{x} 156.5l7.5 13h-15z" class="u"/>'][g])
        o += [T(fx(i), 186, v, 't') for i, v in enumerate(xs)]
        figs.append(panel(f'clust-dendro-{name}', 192, f'A tree over the values {", ".join(map(str, xs))}, cut at height {cut:g} into {want} clusters', ''.join(o)))
    return shown('Where do you cut the tree?', box('th-pair', *figs),
                 'one tree (a dendrogram), two cuts. Its height is how far apart two groups were when they joined (here: their two nearest points). Cut lower, get more clusters.')


def pic_moons():
    rnd = random.Random(5)
    pts, truth = [], []
    for k in range(22):
        t = math.pi*k/21
        for g, (x, y) in enumerate(((math.cos(t), math.sin(t)), (1 - math.cos(t), .45 - math.sin(t)))):
            pts.append((x + rnd.uniform(-.05, .05), y + rnd.uniform(-.05, .05)))
            truth.append(g)
    ids = range(len(pts))
    # k-means: the best (smallest SSE) of every pair of starting points
    def kmeans(c):
        for _ in range(50):
            g = [min((0, 1), key=lambda i: math.dist(q, c[i])) for q in pts]
            c = [tuple(sum(q[d] for q, gi in zip(pts, g) if gi == i)/g.count(i) for d in (0, 1)) for i in (0, 1)]
        return sum(math.dist(q, c[gi])**2 for q, gi in zip(pts, g)), g, c
    _, km, centres = min((kmeans([pts[i], pts[j]]) for i in ids for j in ids if i < j), key=lambda r: r[0])
    if km[0] != 0: km, centres = [1 - g for g in km], centres[::-1]
    wrong = min(sum(a != b for a, b in zip(km, truth)), sum(a == b for a, b in zip(km, truth)))
    assert wrong >= 6, wrong
    eps, min_pts = .35, 4
    near = [[j for j in ids if math.dist(pts[i], pts[j]) <= eps] for i in ids]
    db, label = [None]*len(pts), 0
    for i in ids:
        if db[i] is None and len(near[i]) >= min_pts:
            todo = [i]
            while todo:
                q = todo.pop()
                if db[q] is None:
                    db[q] = label
                    if len(near[q]) >= min_pts: todo += near[q]
            label += 1
    assert label == 2 and db == truth, (label, db)
    fx = lambda x: 40 + (x + 1.05)*78
    fy = lambda y: 118 - y*78
    figs = []
    for name, g, title, text in (('kmeans', km, 'k-means, k = 2', f'k-means cuts both curves in two halves: {wrong} of {len(pts)} points are with the other curve'),
                                 ('dbscan', db, f'DBSCAN, eps = {eps:g}, minPts = {min_pts}', 'DBSCAN gives each curve its own cluster')):
        o = [T(160, 14, title, 't b')]
        o += [circ(fx(x), fy(y), 'ga', 4.5) if gi == 0 else sq(fx(x), fy(y), 'gb', 4) for (x, y), gi in zip(pts, g)]
        if name == 'kmeans':
            o += [star(fx(x), fy(y), 'cen' + ab, 11, 4.6) for (x, y), ab in zip(centres, 'ab')] + [T(160, 190, 'stars: the two centres', 's')]
        else:
            o.append(T(160, 190, 'no centres, no k', 's'))
        figs.append(panel(f'clust-moons-{name}', 196, f'Two curved shapes. {text}', ''.join(o)))
    return shown('Which method follows curved shapes?', box('th-pair', *figs),
                 f'the same {len(pts)} points. Circles and squares are the clusters found: k-means splits by distance to a centre, DBSCAN follows the dense path.')


def pic_schedule():
    a0, a1, s0, s1 = .5, .02, 3, .3
    figs = []
    for name, sym, title, lo, hi, cls, text in (('alpha', '\u03b1', 'learning rate \u03b1', a1, a0, 'curve', 'Learning rate falling from 0.5 to 0.02'),
                                               ('sigma', '\u03c3', 'neighbourhood radius \u03c3', s1, s0, 'curve', 'Neighbourhood radius falling from 3 to 0.3')):
        v = lambda t: hi*(lo/hi)**t
        assert abs(v(0) - hi) < 1e-9 and abs(v(1) - lo) < 1e-9
        fx, fy = (lambda t: 40 + 260*t), (lambda x: 112 - x/hi*84)
        o = [T(160, 14, title, 't b'), line(40, 112, 304, 112, 'axis'), line(40, 24, 40, 112, 'axis'), line(fx(.25), 24, fx(.25), 112, 'sep'),
             path([(fx(k/40), fy(v(k/40))) for k in range(41)], cls), T(34, fy(hi) + 5, f'{hi:g}', 't', 'end'), T(296, fy(lo) - 8, f'{lo:g}', 't b', 'end'),
             T(fx(.125), 128, 'early', 't'), T(fx(.625), 128, 'late', 't'), T(304, 128, 'steps \u2192', 's', 'end')]
        figs.append(panel(f'som-fall-{name}', 134, text + ' over the training steps, fast at first', ''.join(o)))

    # a chain of 10 units trained on points along an arc, with those two schedules
    rnd = random.Random(2)
    data = [(math.cos(t) + rnd.gauss(0, .05), math.sin(t) + rnd.gauss(0, .05)) for t in (math.pi*k/59 for k in range(60))]
    w = [[rnd.uniform(-.6, .6), rnd.uniform(.1, .8)] for _ in range(10)]
    steps, shots = 3000, {0: None, 750: None, 3000: None}
    for t in range(steps + 1):
        if t in shots: shots[t] = [tuple(u) for u in w]
        if t == steps: break
        a, sg = a0*(a1/a0)**(t/steps), s0*(s1/s0)**(t/steps)
        x = data[rnd.randrange(len(data))]
        bmu = min(range(10), key=lambda i: math.dist(w[i], x))
        for i in range(10):
            h = math.exp(-(i - bmu)**2/(2*sg*sg))
            w[i] = [w[i][d] + a*h*(x[d] - w[i][d]) for d in (0, 1)]
    qe = {t: sum(min(math.dist(x, u) for u in m) for x in data)/len(data) for t, m in shots.items()}
    angle = lambda m: [math.atan2(u[1], u[0]) for u in m]
    ordered = lambda m: angle(m) in (sorted(angle(m)), sorted(angle(m), reverse=True))
    assert not ordered(shots[0]) and ordered(shots[750]) and ordered(shots[3000]) and qe[0] > qe[750] > qe[3000], (qe, [ordered(m) for m in shots.values()])
    fx, fy = (lambda x: 160 + 118*x), (lambda y: 152 - 118*y)
    maps = []
    for name, t, title, text in (('start', 0, 'start: tangled', 'a random start, the chain of units crosses itself'),
                                 ('early', 750, 'early: put in order', 'the chain has unfolded in the order of the data but is still short of it'),
                                 ('late', 3000, 'late: fine-tuned', 'the chain follows the data closely')):
        m = shots[t]
        o = [T(160, 14, title, 't b')]
        o += [circ(fx(x), fy(y), 'node', 3) for x, y in data]
        o.append(path([(fx(x), fy(y)) for x, y in m], 'tree'))
        for i, (x, y) in enumerate(m):
            o.append(circ(fx(x), fy(y), 'ga', 6))
        o.append(T(160, 178, f'QE = {qe[t]:.2f}', 's'))
        maps.append(panel(f'som-phase-{name}', 186, f'A map of 10 units in a row on points along a curve: {text}', ''.join(o)))
    return shown('How do the step and the reach change, and what does the map do?', box('th-pair', *figs) + box('th-pair', *maps),
                 'one row of 10 units (dots joined in grid order) learning 60 cases (hollow dots). Large \u03b1 and \u03c3 unfold it; small ones only polish it, and QE, the mean distance to the BMU, falls.')


def pic_knn():
    new = (0, 0)
    pts = [((-.5, .62), 'B'), ((1.2, .05), 'A'), ((-.9, -1.07), 'A'), ((.55, -1.5), 'A'), ((-1.75, .75), 'B'),
           ((1.9, 1.6), 'A'), ((-2.4, -.4), 'B'), ((-1.6, 1.95), 'B'), ((2.3, -1.0), 'A'), ((-.3, 2.35), 'B')]
    ranked = sorted(pts, key=lambda p: math.dist(new, p[0]))
    d = [math.dist(new, p[0]) for p in ranked]
    votes = lambda k: [p[1] for p in ranked[:k]]
    radius = {1: 1.05, 5: 2.1}
    assert votes(1) == ['B'] and votes(5).count('A') == 3 and votes(5).count('B') == 2
    assert all(d[k - 1] < r - .1 and d[k] > r + .1 for k, r in radius.items())
    fx, fy = (lambda x: 160 + 48*x), (lambda y: 134 - 48*y)
    figs = []
    for k, answer, why in ((1, 'B', 'the 1 nearest is B'), (5, 'A', '3 are A, 2 are B')):
        o = [T(160, 14, f'k = {k}: the answer is {answer}', 'h'), circ(fx(0), fy(0), 'r-core', 48*radius[k])]
        o += [circ(fx(x), fy(y), 'ga', 6.5) if c == 'A' else sq(fx(x), fy(y), 'gb', 6) for (x, y), c in pts]
        o += [circ(fx(0), fy(0), 'node', 11), T(fx(0), fy(0) + 5, '?', 't b'), T(160, 256, why, 's')]
        figs.append(panel(f'superv-knn-{k}', 264, f'A new case among points of class A (circles) and class B (squares); with k = {k}, {why}, so the answer is {answer}', ''.join(o)))
    return shown('Can the choice of k change the answer?', box('th-pair', *figs),
                 'kNN (k-nearest neighbours) gives a new case the commonest class among its k closest cases. Same new case (?), circles = class A, squares = class B.')


if __name__ == '__main__':
    (OUT / 'figures').mkdir(parents=True, exist_ok=True)
    for old in (OUT / 'figures').glob('*.svg'):
        old.unlink()
    for build in (intro, vis, prep, reduct, association, rfm, clustering, som, superv):
        build()
    (OUT / 'chapters.json').write_text(json.dumps(list(CHAPTERS.values()), ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(CHAPTERS)} chapters, {sum(c["minutes"] for c in CHAPTERS.values())} minutes, {len(list((OUT / "figures").glob("*.svg")))} figures')
