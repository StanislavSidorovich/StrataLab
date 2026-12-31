"""Draws the figures of the Business Intelligence "Theory in short" into src/data/biShort/figures/ (run: python scripts/bi-short-figures.py).
`ch1-idea1.svg` is the picture of idea 1 of chapter 1; `ch3-tab1.svg` takes the place of the first ``` block of tab 1 of chapter 3.
The classes take the theme's colours in src/ui/bpmShort.css (shared with the BPM figures). Own examples only.
Every figure is 340 units wide: it stands beside its text on a wide screen and under it on a phone, at about its own size."""
import pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'data' / 'biShort' / 'figures'
OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob('*.svg'):
    old.unlink()

W = 340


def svg(name, h, label, body):
    (OUT / f'{name}.svg').write_text(f'<svg viewBox="0 0 {W} {h}" role="img" aria-label="{label}">{body}</svg>\n', encoding='utf-8', newline='\n')


def T(x, y, s, cls='t', a='middle'):
    return f'<text x="{x}" y="{y}" text-anchor="{a}" class="{cls}">{s}</text>'


def rect(x, y, w, h, cls='node', rx=7):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" class="{cls}"/>'


# PLACEHOLDER: one figure, so that the layout can be seen
svg('ch1-idea1', 70, 'PLACEHOLDER picture', rect(70, 10, 200, 50) + T(170, 40, 'PLACEHOLDER picture'))
