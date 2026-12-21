"""Builds notebooks/dm-bank-check.ipynb, the Colab notebook that re-runs the checks of the Data Mining question bank.

    python scripts/build-dm-notebook.py        (or: npm run dm:kit, which also writes the CSV and the fallback copies)

Why the scripts are embedded and not fetched from GitHub when the notebook runs: the notebook then checks the very code it
shows (no version skew between a notebook and a script that moved on), it needs the network for the bank only (and the
bank has a second address), and a professor can read every line without leaving the page. The cost is a copy, so
tests/dmVerifyKit.test.ts fails when an embedded cell differs from its file: edit a script, rerun this builder.
Nothing about the bank's size is written into the logic; the numbers 429 / 33 / 99 appear only in the sentences that say
what to expect, and they are taken from the bank when this script runs.
"""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANKS = ROOT / 'src' / 'data' / 'examBanks'
OUT = ROOT / 'notebooks' / 'dm-bank-check.ipynb'
REPO = 'StanislavSidorovich/StrataLab'
SCRIPT_FILES = ['dm-calc-check.py'] + [f'dm-calc-extra/batch-{i}.py' for i in range(1, 6)] + ['dm-figures.py', 'dm-figures-colours.json']


def read(p: Path) -> str:
    return p.read_text(encoding='utf-8').replace('\r\n', '\n')


text_bank = json.loads(read(BANKS / 'dm.bank.json'))['questions']
fig_bank = json.loads(read(BANKS / 'dm-figures.bank.json'))['questions']
N_TEXT, N_FIG = len(text_bank), len(fig_bank)
N_CALC = sum(1 for q in text_bank + fig_bank if q.get('calc'))

cells = []


def md(s: str):
    cells.append({'cell_type': 'markdown', 'metadata': {}, 'source': s.strip('\n').splitlines(True)})


def code(s: str, **meta):
    cells.append({'cell_type': 'code', 'metadata': meta, 'execution_count': None, 'outputs': [], 'source': s.strip('\n').splitlines(True)})


def script_cell(rel: str):
    body = read(ROOT / 'scripts' / rel).rstrip('\n')
    code(f'%%writefile dmcheck/scripts/{rel}\n{body}', quaera_source=f'scripts/{rel}')


md(f"""
# Check the Data Mining question bank yourself

Quaera Lab has a Data Mining mock exam ({N_TEXT + N_FIG} questions). This notebook re-runs, in your browser, the checks that were run on its answer key, so you do not have to take the key on trust.

**How to use it:** menu *Runtime → Run all* (about a minute). Nothing to install, no Google account settings to change; every cell is read-only with respect to your files. The last cell says `ALL CHECKS PASSED` or lists what failed.

| Part | What it proves | Expected |
|---|---|---|
| A | the bank is loaded and well formed | {N_TEXT} text questions, {N_FIG} figure questions, {N_CALC} calculation questions |
| B | every calculation question's key is recomputed from the numbers in its own text | `{N_CALC} / {N_CALC} match` |
| C | every figure is redrawn from data with fixed seeds, the facts each answer needs are asserted, and the words about colours agree with the colour scale drawn | no `FAIL` |
| D | one summary | `ALL CHECKS PASSED` |

Source: [github.com/{REPO}](https://github.com/{REPO}) (Apache-2.0 code, CC BY-NC-SA 4.0 content). This is an unofficial student project, not a university publication.
""")

md("""
## A. Load the bank

Downloads the two bank files from GitHub (`raw.githubusercontent.com`); if that is blocked, from lab.quaera.app (the same files); if both fail it says so and tells you how to upload them by hand. Then it prints the counts and checks the structure: unique ids, exactly one right option per multiple-choice question.

**Expect:** `{N_TEXT} text questions`, `{N_FIG} figure questions`, `{N_CALC} calculation questions`.
""".replace('{N_TEXT}', str(N_TEXT)).replace('{N_FIG}', str(N_FIG)).replace('{N_CALC}', str(N_CALC)))

code('''
import json, os, re, subprocess, sys, urllib.request
from collections import Counter

WORK = 'dmcheck'
os.makedirs(f'{WORK}/scripts/dm-calc-extra', exist_ok=True)
RESULTS = []   # (check name, passed, detail); the last cell reads it

def record(name, ok, detail=''):
    RESULTS.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + (f': {detail}' if detail else ''))

REPO_RAW = 'https://raw.githubusercontent.com/StanislavSidorovich/StrataLab/main/src/data/examBanks/'
SITE = 'https://lab.quaera.app/for-teachers/dm-bank/'
LOCAL = os.environ.get('DM_BANK_DIR')   # only used by the project's own automated test of this notebook

def get_bank(name):
    path = f'{WORK}/{name}'
    errors = []
    if LOCAL:
        data = open(os.path.join(LOCAL, name), encoding='utf-8').read(); where = 'local folder'
    else:
        data = None
        for label, base in (('GitHub', REPO_RAW), ('lab.quaera.app', SITE)):
            try:
                with urllib.request.urlopen(base + name, timeout=30) as r:
                    data = r.read().decode('utf-8'); where = label; break
            except Exception as e:
                errors.append(f'{label}: {type(e).__name__}: {e}')
        if data is None and os.path.exists(path):
            data = open(path, encoding='utf-8').read(); where = f'your uploaded copy {path}'
        if data is None:
            raise RuntimeError(f'Could not download {name}.\\n  ' + '\\n  '.join(errors) +
                f'\\nWorkaround: download it from {SITE}{name} on another device or network, upload it into the "{WORK}" folder (Files panel on the left) and run this cell again.')
    bank = json.loads(data)
    assert isinstance(bank.get('questions'), list) and bank['questions'], f'{name} has no questions'
    open(path, 'w', encoding='utf-8').write(data)
    print(f'{name}: {len(bank["questions"])} questions (from {where})')
    return bank

text_bank = get_bank('dm.bank.json')
fig_bank = get_bank('dm-figures.bank.json')
ALL_Q = text_bank['questions'] + fig_bank['questions']
Q = {q['id']: q for q in ALL_Q}
CALC = [q for q in ALL_Q if q.get('calc')]

print()
print(f"{len(text_bank['questions'])} text questions, {len(fig_bank['questions'])} figure questions, {len(CALC)} calculation questions")
print('kinds:', dict(Counter(q['kind'] for q in ALL_Q)), '| levels:', dict(Counter(q.get('level') for q in ALL_Q)))

ids = [q['id'] for q in ALL_Q]
record('ids are unique', len(ids) == len(set(ids)), f'{len(ids)} ids')
bad = [q['id'] for q in ALL_Q if q['kind'] == 'mcq' and sum(bool(o.get('right')) for o in q['options']) != 1]
bad += [q['id'] for q in ALL_Q if q['kind'] == 'tf' and not isinstance(q.get('answer'), bool)]
record('every multiple-choice question has exactly one right option, every true/false has an answer', not bad, ', '.join(bad))
''')

md("""
## B. Recompute every calculation question

A calculation question is marked `calc: true` in the bank: its key comes from numbers in its own text (a distance, a support, a z-score, a SOM update...). Six scripts redo each calculation from those numbers with plain Python and compare with the key; they also recompute the wrong options where their *why* explains how they were produced. The scripts are the exact files from the repository (`scripts/dm-calc-check.py` and `scripts/dm-calc-extra/batch-1..5.py`); each cell below only saves one of them. You do not need to read them to run the notebook, but you can.

Some questions are deliberately *false statements* (for example "the first merge is Hub1 + Hub2"); for those the script checks that the statement really is false, and the table shows `OK` when the key is right.

### The scripts (open to read, no need to)
""")
for rel in SCRIPT_FILES[:6]:
    script_cell(rel)

md("""
### Run them and read the table

Each script prints one line per recomputed number ending in `OK` or `MISMATCH`. The cell collects the lines per question. A question passes when it has at least one recomputed line and none is a mismatch. A calculation question that no script covers counts as a failure, so a new calculation question cannot slip in unchecked. The table lists every calculation question: id, start of the text, the key, the first recomputed value, how many numbers were recomputed, and the verdict.

**Expect:** the last line is `{N} / {N} match`.
""".replace('{N}', str(N_CALC)))

code('''
import pandas as pd
from IPython.display import display

SCRIPTS = ['dm-calc-check.py'] + [f'dm-calc-extra/batch-{i}.py' for i in range(1, 6)]
env = dict(os.environ, PYTHONIOENCODING='utf-8')
lines = []   # (script, question id, what, computed, ok)
problems = []

for s in SCRIPTS:
    cmd = [sys.executable, f'scripts/{s}'] + ([os.path.abspath(f'{WORK}/dm.bank.json')] if s == 'dm-calc-check.py' else [])
    r = subprocess.run(cmd, cwd=WORK, capture_output=True, text=True, encoding='utf-8', env=env, timeout=300)
    if r.returncode != 0:
        problems.append(f'{s} crashed: ' + (r.stderr.strip().splitlines() or ['?'])[-1])
    for raw in r.stdout.splitlines():
        parts = re.split(r'\\s*\\|\\s*', raw.strip().strip('|').strip())
        if len(parts) >= 4 and re.fullmatch(r'dm-[a-z]+-[\\d-]+', parts[0]):
            tail = ' '.join(parts[2:])
            ok = 'MISMATCH' not in tail and re.search(r'\\bOK', tail) is not None
            lines.append((s, parts[0], parts[1], parts[2], ok))
        elif 'MISMATCH' in raw:
            problems.append(f'{s}: {raw.strip()[:120]}')

def key_of(q):
    if q['kind'] == 'tf': return 'true' if q['answer'] else 'false'
    if q['kind'] == 'mcq': return next(o['text'] for o in q['options'] if o.get('right'))
    return '(essay)'

rows = []
for q in CALC:
    mine = [l for l in lines if l[1] == q['id']]
    rows.append({'id': q['id'], 'stem': (q['stem'][:58] + '...') if len(q['stem']) > 58 else q['stem'],
                 'key': key_of(q)[:38], 'recomputed': (mine[0][3][:30] if mine else '(no script covers it)'),
                 'numbers checked': len(mine), 'OK': 'OK' if mine and all(l[4] for l in mine) else 'FAIL'})
df = pd.DataFrame(rows)
unknown = sorted({l[1] for l in lines} - set(Q))
if unknown: problems.append('scripts mention ids that are not in the bank: ' + ', '.join(unknown))

pd.set_option('display.max_rows', None, 'display.width', 200, 'display.max_colwidth', 60)
display(df)
n_ok = int((df['OK'] == 'OK').sum()) if len(df) else 0
print(f'{n_ok} / {len(df)} match')
for p in problems: print('PROBLEM:', p)
failed = df.loc[df['OK'] != 'OK', 'id'].tolist() if len(df) else []
record('calculation questions recomputed', not failed and not problems and len(df) > 0, f'{n_ok} / {len(df)} match' + (f'; failing: {failed}' if failed else '') + (f'; {len(problems)} problem(s)' if problems else ''))
''')

N_DRAWN = len(list((ROOT / 'public' / 'figures' / 'dm').glob('*.svg')))
md("""
## C. Redraw the figures and check their colours

The figure questions ("which panel is the k = 1 model?", "which cluster is the best customers?") show pictures that are **not** copies of anything: `scripts/dm-figures.py` generates each one from synthetic data with fixed random seeds, and **asserts the fact each answer relies on** (for example that the k = 1 panel really is the ragged one, that there are exactly three outliers). If a library update or a changed seed moved a picture away from its key, the script stops with `FAIL`.

The cells below save the script and a small file saying what the colours of each colour-scale figure mean (`dm-figures-colours.json`), run it, and show four of the figures. The same script also draws the pictures of the study cards (file names starting with `card-`), with the numbers written on them asserted in the same way.

**Expect:** one line per figure ({N_DRAWN} figures) and `ok: every asserted fact matches the answer key`; no `FAIL`.
""".replace('{N_DRAWN}', str(N_DRAWN)))
script_cell('dm-figures.py')
script_cell('dm-figures-colours.json')

code('''
from pathlib import Path
from IPython.display import SVG

r = subprocess.run([sys.executable, 'scripts/dm-figures.py'], cwd=WORK, capture_output=True, text=True, encoding='utf-8', env=env, timeout=900)
out_lines = r.stdout.strip().splitlines()
print('\\n'.join(l[:150] for l in out_lines))
if r.returncode != 0 and not any(l.startswith('FAIL') for l in out_lines):
    print(r.stderr[-1500:])
fails = [l for l in out_lines if l.startswith('FAIL')]
made = sorted(p.stem for p in Path(f'{WORK}/public/figures/dm').glob('*.svg'))
needed = sorted({Path(q['figure']['src']).stem for q in ALL_Q if q.get('figure')})
missing = [n for n in needed if n not in made]
record('figures regenerated and every asserted fact holds', r.returncode == 0 and not fails and not missing,
       f'{len(made)} drawn ({sum(n.startswith("card-") for n in made)} for study cards), {len(needed)} used by the bank' + (f'; missing {missing}' if missing else '') + (f'; {len(fails)} failed' if fails else ''))
for name in ('knn-panels', 'som-umatrix-hits', 'dbscan-types', 'corr-heatmap'):
    if name in made:
        print(name); display(SVG(filename=f'{WORK}/public/figures/dm/{name}.svg'))
''')

md("""
### The colour check

A picture can be right and its caption still wrong: "the dark ridges" on a scale where *bright* means high. Three of the figures carry a colour scale (a U-matrix, two SOM component planes, a correlation heat map). The file `dm-figures-colours.json` declares for each what its colours mean. This cell checks, independently of the script above:

1. the colormap really drawn has the declared direction (the light end of `magma` is its high end; in `RdBu_r` the high end is red), measured from the colormap's own colours;
2. no stem, caption, picture description, right answer or explanation of a figure question pairs a colour with the opposite meaning ("dark ridge", "bright = close", "blue = positive"), and no figure *without* a declared scale describes colours as values;
3. as a control, the checker is shown two deliberately wrong sentences and must flag them.

**Expect:** a small table where every `agrees` is `True`, then `0 colour/meaning clashes` and `control: wrong sentences caught`.
""")

code('''
import matplotlib.pyplot as plt

COLOURS = json.load(open(f'{WORK}/scripts/dm-figures-colours.json', encoding='utf-8'))['figures']
COLOUR_WORDS = {
    'bright': 'bright brighter brightest light lighter lightest pale paler yellow yellowish white'.split(),
    'dark': 'dark darker darkest black blackish'.split(),
    'red': 'red reddish redder'.split(), 'blue': 'blue bluish bluer'.split(),
}
MEANING = {
    'sequential': {'high': 'high higher highest far farther further distant ridge ridges boundary boundaries gap gaps large larger largest'.split(),
                   'low': 'low lower lowest close closer closest near nearby valley valleys similar small smaller smallest'.split()},
    'diverging': {'high': ['positive', 'plus'], 'low': ['negative', 'minus']},
}
WINDOW, END = 6, set('.;:!?')

def tokens(text):
    return re.findall(r'[a-z]+|[.;:!?]', re.sub(r'[-+\\u2212]?\\d+([.,]\\d+)?', ' ', text.lower()))

def pairings(text, colours, meaning):
    t = tokens(text)
    side = {w: s for s in ('high', 'low') for w in meaning[s]}
    colour_of = {w: c for c, ws in colours.items() for w in ws}
    out = []
    for i, w in enumerate(t):
        if w not in colour_of: continue
        for d in range(1, WINDOW + 1):
            hit = None
            for j in (i + d, i - d):
                if j < 0 or j >= len(t): continue
                between = t[i + 1:j] if j > i else t[j + 1:i]
                if any(x in END for x in between) or t[j] in END: continue
                if t[j] in side: hit = t[j]; break
            if hit:
                out.append((colour_of[w], w, hit, side[hit])); break
    return out

def stated_texts(q):
    out = []
    if not (q['kind'] == 'tf' and q.get('answer') is False): out.append(('stem', q['stem']))
    f = q.get('figure', {})
    out += [('figure.alt', f['alt'])] if f.get('alt') else []
    out += [('figure.caption', f['caption'])] if f.get('caption') else []
    out += [('why', q['why'])] if q.get('why') else []
    for i, o in enumerate(q.get('options', []), 1):
        if o.get('right'): out.append((f'option {i} text', o['text']))
        if o.get('why'): out.append((f'option {i} why', o['why']))
    return out

def colour_clashes(q):
    name = Path(q['figure']['src']).stem
    d = COLOURS.get(name)
    errors = []
    for where, text in stated_texts(q):
        if d is None:
            for c, w, m, s in pairings(text, {k: COLOUR_WORDS[k] for k in ('bright', 'dark')}, MEANING['sequential']):
                errors.append(f'{q["id"]}: {where} reads "{w} ... {m}" but {name} has no declared colour scale')
        else:
            cols = {d['high']: COLOUR_WORDS.get(d['high'], [d['high']]), d['low']: COLOUR_WORDS.get(d['low'], [d['low']])}
            for c, w, m, s in pairings(text, cols, MEANING[d['scale']]):
                if s != ('high' if c == d['high'] else 'low'):
                    errors.append(f'{q["id"]}: {where} reads "{w} ... {m}" but in {name} ({d["cmap"]}) {c} means {"high" if c == d["high"] else "low"}')
    return errors

def lum(rgba):
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgba[:3]]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]

def agrees(d):
    cm = plt.get_cmap(d['cmap'])   # works in every matplotlib version
    lo, hi = cm(0.0), cm(1.0)
    if d['scale'] == 'sequential':
        return ('bright' if lum(hi) > lum(lo) else 'dark') == d['high'] and abs(lum(hi) - lum(lo)) > 0.3, round(lum(lo), 2), round(lum(hi), 2)
    hue = lambda c: 'red' if c[0] > c[2] + 0.2 else 'blue' if c[2] > c[0] + 0.2 else '?'
    return (hue(hi), hue(lo)) == (d['high'], d['low']), hue(lo), hue(hi)

table = []
for name, d in COLOURS.items():
    ok, a, b = agrees(d)
    table.append({'figure': name, 'colormap': d['cmap'], 'texts say high =': d['high'], 'low end': a, 'high end': b, 'agrees': ok})
display(pd.DataFrame(table))

with_figure = [q for q in ALL_Q if q.get('figure')]
clashes = [e for q in with_figure for e in colour_clashes(q)]
print(f'{sum(len(stated_texts(q)) for q in with_figure)} texts of {len(with_figure)} figure questions read, {len(clashes)} colour/meaning clashes')
for e in clashes: print('  ', e)

fake = lambda text: {'id': 'control', 'kind': 'mcq', 'stem': text, 'figure': {'src': 'figures/dm/som-umatrix-hits.svg'}, 'options': []}
caught = colour_clashes(fake('The dark ridges separate the clusters.')) and colour_clashes(fake('A bright valley means the nodes are close.'))
passed = not colour_clashes(fake('The bright ridges separate the clusters.'))
print('control: wrong sentences caught' if caught and passed else 'control FAILED: the colour checker misses a deliberate error')
record('colour scales agree with the words about them', all(r['agrees'] for r in table) and not clashes and caught and passed,
       f'{len(table)} colour-scale figures, {len(clashes)} clashes')
''')

md("""
## D. Summary
""")
code('''
print(f'{"check":<95} result')
for name, ok, detail in RESULTS:
    print(f'{name[:93]:<95} {"PASS" if ok else "FAIL"}')
failed = [(n, d) for n, ok, d in RESULTS if not ok]
print()
if failed:
    print(f'{len(failed)} CHECK(S) FAILED:')
    for n, d in failed: print(f' - {n}: {d}')
else:
    print(f'ALL CHECKS PASSED ({len(RESULTS)} of {len(RESULTS)}): {len(ALL_Q)} questions loaded, {len(CALC)} calculations recomputed, figures redrawn, colours consistent.')
''')

nb = {
    'cells': cells,
    'metadata': {
        'colab': {'name': 'dm-bank-check.ipynb', 'provenance': []},
        'kernelspec': {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'},
        'language_info': {'name': 'python'},
        'quaera': {
            'expected': {'text': N_TEXT, 'figure': N_FIG, 'calc': N_CALC},
            'sources': {f'scripts/{r}': hashlib.sha256(read(ROOT / 'scripts' / r).rstrip('\n').encode('utf-8')).hexdigest() for r in SCRIPT_FILES},
        },
    },
    'nbformat': 4, 'nbformat_minor': 5,
}
for i, c in enumerate(cells): c['id'] = f'dm{i:02d}'
OUT.parent.mkdir(exist_ok=True)
OUT.write_text(json.dumps(nb, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
try:
    import nbformat
    nbformat.validate(nbformat.read(str(OUT), as_version=4))
except ImportError:
    pass
print(f'wrote {OUT.relative_to(ROOT)}: {len(cells)} cells; expected {N_TEXT} text, {N_FIG} figure, {N_CALC} calc')
