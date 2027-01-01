"""Draws the figures of the BPM "Theory in short" into src/data/bpmShort/figures/ (run: python scripts/bpm-short-figures.py).
The classes take the theme's colours in src/ui/bpmShort.css. Own examples only (a bike shop, a library, a gym)."""
import math
import pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'data' / 'bpmShort' / 'figures'
OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob('*.svg'):
    old.unlink()


# ---------------------------------------------------------------- SVG helpers
def svg(name, w, h, label, body):
    (OUT / f'{name}.svg').write_text(f'<svg viewBox="0 0 {w} {h}" role="img" aria-label="{label}">{body}</svg>\n', encoding='utf-8', newline='\n')


def T(x, y, s, cls='', a='middle'):
    return f'<text x="{x}" y="{y}" text-anchor="{a}" class="{cls}">{s}</text>'


def lines(x, y, rows, cls='', a='middle', dy=14):
    return ''.join(T(x, y + i * dy, r, cls, a) for i, r in enumerate(rows))


def rect(x, y, w, h, cls='node', rx=7):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" class="{cls}"/>'


def task(x, y, w, h, *rows, cls='node'):
    y0 = y + h / 2 - (len(rows) - 1) * 7 + 4.5
    return rect(x, y, w, h, cls) + lines(x + w / 2, y0, rows, 't')


def path(pts, cls='flow'):
    return '<path d="M' + 'L'.join(f'{x} {y}' for x, y in pts) + f'" class="{cls}"/>'


def head(x, y, x0, y0, cls='head', size=8):
    a = math.atan2(y - y0, x - x0)
    p = lambda d, w: f'{x - d * math.cos(a) - w * math.sin(a):.1f} {y - d * math.sin(a) + w * math.cos(a):.1f}'
    return f'<path d="M{x} {y}L{p(size, size / 2)}L{p(size, -size / 2)}z" class="{cls}"/>'


def flow(*pts):
    """sequence flow: solid line, filled head"""
    return path(pts) + head(*pts[-1], *pts[-2])


def mflow(*pts):
    """message flow: dashed, open circle at start, open head at end"""
    x, y = pts[0]
    return path(pts, 'msg') + f'<circle cx="{x}" cy="{y}" r="4" class="open"/>' + head(*pts[-1], *pts[-2], cls='open', size=10)


def assoc(*pts):
    (x1, y1), (x2, y2) = pts[-2], pts[-1]
    a = math.atan2(y2 - y1, x2 - x1)
    q = lambda s: f'{x2 - 8 * math.cos(a + s):.1f} {y2 - 8 * math.sin(a + s):.1f}'
    return path(pts, 'assoc') + f'<path d="M{q(.45)}L{x2} {y2}L{q(-.45)}" class="edge"/>'


def envelope(x, y, filled=False):
    body = f'<rect x="{x - 8}" y="{y - 5.5}" width="16" height="11" class="{"solid" if filled else "open"}"/>'
    flap = f'<path d="M{x - 8} {y - 5.5}L{x} {y + 1}L{x + 8} {y - 5.5}" class="{"cut" if filled else "edge"}"/>'
    return body + flap


def clock(x, y):
    return (f'<circle cx="{x}" cy="{y}" r="8" class="open"/><path d="M{x} {y - 5.5}V{y}H{x + 4.5}" class="edge"/>')


def bolt(x, y, filled=False):
    return (f'<path d="M{x - 7} {y + 8}L{x - 2} {y - 8}L{x + 2} {y - 1}L{x + 7} {y - 8}L{x + 2} {y + 8}L{x - 2} {y + 1}z" '
            f'class="{"solid" if filled else "open"}"/>')


def event(x, y, kind='start', mark=None, r=15):
    """kind: start | inter | end | boundary-non (dashed)"""
    cls = {'start': 'ev', 'inter': 'ev', 'end': 'evend', 'non': 'evdash'}[kind]
    s = f'<circle cx="{x}" cy="{y}" r="{r}" class="{cls}"/>'
    if kind in ('inter', 'non'):
        s += f'<circle cx="{x}" cy="{y}" r="{r - 3.5}" class="{"evdash" if kind == "non" else "ring"}"/>'
    if mark == 'msg':
        s += envelope(x, y)
    elif mark == 'msg-t':
        s += envelope(x, y, True)
    elif mark == 'time':
        s += clock(x, y)
    elif mark == 'err':
        s += bolt(x, y)
    elif mark == 'err-t':
        s += bolt(x, y, True)
    elif mark == 'term':
        s += f'<circle cx="{x}" cy="{y}" r="9" class="solid"/>'
    return s


def gate(x, y, kind, r=17):
    s = f'<path d="M{x} {y - r}L{x + r} {y}L{x} {y + r}L{x - r} {y}z" class="node"/>'
    k = r * .38
    if kind == 'x':
        s += f'<path d="M{x - k} {y - k}L{x + k} {y + k}M{x + k} {y - k}L{x - k} {y + k}" class="bold"/>'
    elif kind == '+':
        k = r * .5
        s += f'<path d="M{x - k} {y}H{x + k}M{x} {y - k}V{y + k}" class="bold"/>'
    elif kind == 'o':
        s += f'<circle cx="{x}" cy="{y}" r="{r * .42}" class="boldc"/>'
    elif kind == 'ev':
        pts = ' '.join(f'{x + r * .3 * math.sin(2 * math.pi * i / 5):.1f},{y - r * .3 * math.cos(2 * math.pi * i / 5):.1f}'
                       for i in range(5))
        s += (f'<circle cx="{x}" cy="{y}" r="{r * .6}" class="ring"/><circle cx="{x}" cy="{y}" r="{r * .45}" class="ring"/>'
              f'<polygon points="{pts}" class="ring"/>')
    return s


def doc(x, y, w=24, h=30):
    return (f'<path d="M{x} {y}H{x + w - 8}L{x + w} {y + 8}V{y + h}H{x}zM{x + w - 8} {y}V{y + 8}H{x + w}" class="node"/>')


def store(x, y):
    return (f'<path d="M{x} {y + 5}v24c0 3 6 5 14 5s14-2 14-5v-24" class="node"/><ellipse cx="{x + 14}" cy="{y + 5}" rx="14" ry="5" class="node"/>'
            f'<path d="M{x} {y + 10}c0 3 6 5 14 5s14-2 14-5M{x} {y + 15}c0 3 6 5 14 5s14-2 14-5" class="edge"/>')


# ---------------------------------------------------------------- chapter 1
def parts():
    s = (event(28, 40, 'start') + lines(42, 74, ['Bike', 'dropped off'], 't') + flow((43, 40), (66, 40))
         + task(66, 20, 80, 40, 'Check', 'bike') + flow((146, 40), (168, 40)) + gate(185, 40, 'x')
         + T(185, 14, 'Worth it?', 't') + flow((202, 40), (232, 40)) + T(216, 33, 'yes', 't')
         + task(232, 20, 80, 40, 'Repair', 'bike') + flow((312, 40), (352, 40)) + event(367, 40, 'end')
         + T(356, 16, 'Bike repaired', 't') + flow((185, 57), (185, 104), (232, 104)) + T(191, 82, 'no', 't', 'start')
         + task(232, 86, 80, 36, 'Return', 'bike') + flow((312, 104), (352, 104)) + event(367, 104, 'end') + T(362, 134, 'Returned', 't'))
    s += T(28, 108, 'event', 's') + T(106, 76, 'activity', 's') + T(160, 70, 'decision', 's') + lines(367, 150, ['outcomes:', '+ and -'], 's')
    svg('parts', 400, 168, 'A bike repair process: start event, activity, decision, two end events', s)


def lifecycle():
    nodes = [(200, 75, ['Discovery']), (335, 150, ['Analysis']), (305, 262, ['Redesign']),
             (95, 262, ['Implementation']), (65, 150, ['Monitoring &amp;', 'controlling'])]
    s = task(140, 4, 120, 32, 'Identification') + flow((200, 36), (200, 58)) + T(208, 50, 'process architecture', 's', 'start')
    for x, y, rows in nodes:
        s += task(x - 55, y - 17, 110, 36, *rows)
    s += flow((255, 76), (320, 133)) + T(300, 96, 'as-is model', 's', 'start')
    s += flow((340, 169), (322, 244)) + lines(326, 205, ['weaknesses', '+ impact'], 's', 'end')
    s += flow((250, 262), (150, 262)) + T(200, 279, 'to-be model', 's')
    s += flow((82, 244), (62, 169)) + lines(78, 205, ['process', 'running'], 's', 'start')
    s += flow((80, 133), (145, 76)) + lines(92, 85, ['performance', 'insights'], 's', 'end')
    s += lines(200, 160, ['circular: monitoring', 'feeds the next round'], 't b')
    svg('lifecycle', 400, 288, 'BPM lifecycle: identification, then a circle of discovery, analysis, redesign, implementation and monitoring', s)


# ---------------------------------------------------------------- chapter 2
def landscape():
    s = T(200, 16, 'Management: set direction and rules', 'b t')
    s += task(30, 26, 100, 32, 'Planning') + task(150, 26, 100, 32, 'Budgeting') + task(270, 26, 100, 32, 'Safety rules')
    s += T(200, 80, 'Core: value for external customers (a gym)', 'b t')
    for i, rows in enumerate((['Sell', 'plans'], ['Onboard'], ['Run', 'classes'], ['Support'])):
        x = 12 + i * 96
        s += f'<path d="M{x} 90H{x + 78}L{x + 92} 110L{x + 78} 130H{x}L{x + 12} 110z" class="core"/>' + lines(x + 48, 114 - (len(rows) - 1) * 7, rows, 't')
    s += task(30, 148, 100, 32, 'Hiring') + task(150, 148, 100, 32, 'IT') + task(270, 148, 100, 32, 'Cleaning')
    s += T(200, 198, 'Support: give resources to other processes', 'b t')
    svg('landscape', 400, 206, 'A gym process landscape with management, core and support groups', s)


def levels():
    s = ''
    for i, (a, b) in enumerate((('Level 1: process landscape', 'all main processes, very simple'), ('Level 2: abstract models', 'the main steps of each process'), ('Level 3: detailed models (BPMN)', 'every element specified'))):
        w, y = 250 + i * 70, 6 + i * 52
        s += rect(200 - w / 2, y, w, 46, 'node', 4) + T(200, y + 20, a, 't b') + T(200, y + 36, b, 's')
    svg('levels', 400, 164, 'Three levels of a process architecture, wider and more detailed downwards', s)


def matrix():
    cols = ['Adult', 'Student', 'Trainer']
    rows = [('Sell plan', 'xx.'), ('Check health form', 'xx.'), ('Book classes', 'xx.'), ('Run payroll', '..x')]
    s = ''
    for i, c in enumerate(cols):
        s += T(180 + i * 70, 18, c, 't b')
    s += T(6, 18, 'function \\ case type', 's', 'start')
    for j, (r, m) in enumerate(rows):
        y = 28 + j * 30
        s += path([(6, y), (360, y)], 'sep') + T(6, y + 20, r, 't', 'start')
        for i, ch in enumerate(m):
            if ch == 'x':
                s += T(180 + i * 70, y + 20, 'X', 'b')
    s += rect(145, 28, 140, 90, 'dashbox', 8) + rect(285, 118, 70, 30, 'dashbox', 8)
    s += lines(215, 164, ['process 1:', 'membership'], 't b') + lines(322, 164, ['process 2:', 'payroll'], 't b')
    svg('matrix', 400, 184, 'Case and function matrix of a gym split into a membership process and a payroll process', s)


# ---------------------------------------------------------------- chapter 3
def fragment(a, b, top='A', bottom='B'):
    g = gate(30, 50, a) + gate(165, 50, b)
    g += flow((2, 50), (13, 50)) + flow((30, 33), (30, 14), (60, 14)) + flow((30, 67), (30, 86), (60, 86))
    g += task(60, 2, 70, 24, top) + task(60, 74, 70, 24, bottom)
    g += flow((130, 14), (165, 14), (165, 33)) + flow((130, 86), (165, 86), (165, 67)) + flow((182, 50), (196, 50))
    return g


def gateways():
    for kind, name, label in (('x', 'gw-xor', 'XOR split and XOR join'), ('+', 'gw-and', 'AND split and AND join'), ('o', 'gw-or', 'OR split and OR join')):
        svg(name, 200, 102, label, fragment(kind, kind))
    svg('trap-deadlock', 200, 102, 'XOR split closed by an AND join', fragment('x', '+'))
    svg('trap-sync', 200, 102, 'AND split closed by an XOR join', fragment('+', 'x'))


def loop():
    s = (event(20, 40, 'start') + flow((35, 40), (58, 40)) + gate(75, 40, 'x') + flow((92, 40), (115, 40))
         + task(115, 22, 100, 36, 'Check', 'form') + flow((215, 40), (240, 40)) + gate(257, 40, 'x') + flow((274, 40), (340, 40))
         + event(355, 40, 'end') + T(305, 32, 'complete', 't') + flow((257, 57), (257, 92), (75, 92), (75, 57)) + T(166, 108, 'incomplete: go back', 't')
         + T(75, 14, 'XOR join', 's') + T(257, 14, 'XOR split', 's'))
    svg('loop', 400, 114, 'Rework loop: XOR join at the entry, XOR split at the exit', s)


def pools():
    s = rect(10, 4, 380, 34, 'pool', 0) + T(200, 26, 'Customer (black box pool: insides hidden)', 't b')
    s += rect(10, 80, 380, 130, 'pool', 0) + path([(34, 80), (34, 210)], 'edge') + path([(34, 145), (390, 145)], 'edge')
    s += '<text class="t b" text-anchor="middle" transform="translate(27 145) rotate(-90)">Bike shop (pool)</text>'
    s += T(382, 96, 'Front desk (lane)', 's', 'end') + T(44, 204, 'Workshop (lane)', 's', 'start')
    s += event(70, 112, 'start', 'msg') + flow((85, 112), (120, 112)) + task(120, 94, 90, 36, 'Book', 'repair')
    s += flow((210, 112), (240, 112), (240, 176), (262, 176)) + task(262, 158, 80, 36, 'Fix', 'bike') + flow((342, 176), (356, 176)) + event(371, 176, 'end')
    s += mflow((70, 38), (70, 97)) + T(76, 62, 'request', 't', 'start')
    s += mflow((302, 158), (302, 38)) + T(308, 62, 'ready notice', 't', 'start')
    s += T(200, 228, 'dashed = message flow (between pools only)', 's')
    svg('pools', 400, 234, 'A customer pool and a bike shop pool with two lanes, joined by message flows', s)


def symbol_grid(name, label, rows):
    """rows: (icon drawn around 26, y; name; meaning); a text row is a heading"""
    s, y = '', 4
    for r in rows:
        if isinstance(r, str):
            s += T(4, y + 16, r, 'b', 'start')
            y += 24
            continue
        ic, title, meaning = r
        s += ic(y + 20) + T(58, y + 17, title, 't b', 'start') + T(58, y + 33, meaning, 's', 'start')
        y += 44
    svg(name, 400, y, label, s)


def symbols():
    ev = lambda k, m=None: (lambda y: event(26, y, k, m, 17))
    gt = lambda k: (lambda y: gate(26, y, k, 19))
    symbol_grid('sym-events', 'BPMN events: position by border, trigger by icon, direction by fill', [
        'The border tells the position',
        (ev('start'), 'Start event', 'thin border. Creates a token.'),
        (ev('inter'), 'Intermediate event', 'double border. The token waits here.'),
        (ev('end'), 'End event', 'thick border. Removes the token.'),
        'The icon tells the trigger, the fill the direction',
        (ev('start', 'msg'), 'Message start', 'a message arrives and starts the case.'),
        (ev('inter', 'msg'), 'Message catch', 'empty envelope: wait for a message.'),
        (ev('inter', 'msg-t'), 'Message throw', 'dark envelope: send a message.'),
        (ev('end', 'msg-t'), 'Message end', 'send a message and finish.'),
        (ev('start', 'time'), 'Timer start', 'begin at a date or interval.'),
        (ev('inter', 'time'), 'Timer delay or timeout', 'wait; on a border it is a time limit.'),
        (ev('inter', 'err'), 'Error catch', 'an error inside the activity.'),
        (ev('end', 'err-t'), 'Error end', 'throws the error.'),
        (ev('end', 'term'), 'Terminate end', 'kills every token on this level.'),
        'On the edge of an activity',
        (ev('inter', 'msg'), 'Interrupting', 'solid border: the activity stops.'),
        (ev('non', 'msg'), 'Non-interrupting', 'dashed border: the activity goes on.'),
    ])
    symbol_grid('sym-other', 'BPMN gateways, activities, data and lines', [
        'Gateways',
        (gt('x'), 'Exclusive (XOR)', 'data chooses one branch.'),
        (gt('ev'), 'Event-based', 'the first event to happen chooses.'),
        (gt('+'), 'Parallel (AND)', 'all branches.'),
        (gt('o'), 'Inclusive (OR)', 'one or more branches.'),
        'Activities, data and lines',
        (lambda y: rect(6, y - 14, 40, 28) + rect(21, y + 3, 10, 9, 'open', 0) + path([(23, y + 7.5), (29, y + 7.5)], 'edge') + path([(26, y + 4.5), (26, y + 10.5)], 'edge'), 'Collapsed sub-process', 'box with [+]: steps hidden.'),
        (lambda y: doc(14, y - 15), 'Data object', 'may carry a state: Order [confirmed].'),
        (lambda y: store(12, y - 17), 'Data store', 'data that outlives one case.'),
        (lambda y: path([(34, y - 14), (18, y - 14), (18, y + 14), (34, y + 14)], 'edge'), 'Text annotation', 'a note; no effect on tokens.'),
        (lambda y: flow((4, y), (48, y)), 'Sequence flow', 'order of work inside one pool.'),
        (lambda y: mflow((8, y), (48, y)), 'Message flow', 'between pools only.'),
        (lambda y: assoc((4, y), (48, y)), 'Data association', 'data in or out of an activity.'),
    ])


def eventgate():
    s = (task(2, 38, 80, 36, 'Send', 'estimate') + flow((82, 56), (103, 56)) + gate(120, 56, 'ev') + lines(113, 86, ['event-based', 'gateway'], 's', 'end'))
    s += flow((120, 39), (120, 20), (176, 20)) + event(192, 20, 'inter', 'msg') + T(192, 49, 'accepted', 't') + flow((207, 20), (246, 20)) + task(246, 4, 90, 32, 'Start repair')
    s += flow((120, 73), (120, 116), (176, 116)) + event(192, 116, 'inter', 'time') + T(192, 145, '7 days', 't') + flow((207, 116), (246, 116)) + task(246, 100, 90, 32, 'Close job')
    s += flow((336, 20), (356, 20)) + event(371, 20, 'end') + flow((336, 116), (356, 116)) + event(371, 116, 'end')
    svg('eventgate', 400, 150, 'Event-based gateway: an acceptance message races a seven day timer', s)


# ---------------------------------------------------------------- chapter 4
def stages():
    s = ''
    for i, (a, b) in enumerate((('1 Define the setting', 'analyst + domain experts'), ('2 Gather information', 'evidence, interviews, workshops'),
                                ('3 Model', 'five steps'), ('4 Assure quality', 'verify, validate, certify'))):
        y = 4 + i * 56
        s += rect(70, y, 260, 40) + T(200, y + 17, a, 't b') + T(200, y + 32, b, 's')
        if i < 3:
            s += flow((200, y + 40), (200, y + 56))
    svg('stages', 400, 214, 'Four stages of process discovery', s)


def quality():
    s = rect(120, 8, 160, 36) + T(200, 31, 'process model', 't b')
    for x, name, kind, ask in ((68, 'Verification', 'syntactic quality', ['structure and', 'behaviour right?']),
                               (200, 'Validation', 'semantic quality', ['matches', 'reality?']),
                               (332, 'Certification', 'pragmatic quality', ['usable: readable,', 'maintainable?'])):
        s += flow((200, 44), (x, 80)) + rect(x - 64, 80, 128, 96) + T(x, 99, name, 't b') + T(x, 115, kind, 's') + lines(x, 137, ask, 't')
    svg('quality', 400, 182, 'Verification checks syntax, validation checks truth, certification checks readability', s)


# ---------------------------------------------------------------- chapter 5
def vatree():
    s = rect(100, 4, 200, 34) + T(200, 26, 'a step of a task', 't b')
    s += flow((200, 38), (200, 56)) + gate(200, 74, 'x') + T(224, 66, 'would the customer pay?', 't', 'start')
    s += flow((183, 74), (70, 74), (70, 108)) + T(120, 68, 'yes', 't') + rect(12, 108, 116, 52, 'va') + lines(70, 130, ['VA', 'keep'], 't b', dy=18)
    s += flow((200, 91), (200, 112)) + T(206, 106, 'no', 't', 'start') + gate(200, 130, 'x') + lines(222, 112, ['needed by the', 'business or rules?'], 't', 'start')
    s += flow((200, 147), (200, 172)) + T(206, 163, 'yes', 't', 'start') + rect(142, 172, 116, 52, 'bva') + lines(200, 194, ['BVA', 'minimize'], 't b', dy=18)
    s += flow((217, 130), (330, 130), (330, 172)) + T(322, 146, 'no', 't', 'end') + rect(272, 172, 116, 52, 'nva') + lines(330, 194, ['NVA', 'eliminate'], 't b', dy=18)
    svg('vatree', 400, 232, 'Decision tree for value adding, business value adding and non value adding steps', s)


PARETO = [('Late repair', 4200), ('Wrong part', 1800), ('Lost slip', 900), ('Typos', 300)]


def pareto():
    total = sum(v for _, v in PARETO)
    assert total == 7200 and PARETO[0][1] + PARETO[1][1] == 6000
    s, cum, x, pts = '', 0, 40, []
    for name, v in PARETO:
        h = v / 4200 * 120
        s += rect(x, 150 - h, 56, h, 'bar', 2) + T(x + 28, 145 - h, f'{v}', 't') + T(x + 28, 166, name, 's')
        cum += v
        pts.append((x + 28, 150 - cum / total * 120))
        x += 88
    s += path(pts, 'curve') + ''.join(f'<circle cx="{a}" cy="{b:.1f}" r="3.5" class="solid"/>' for a, b in pts)
    c = 0
    for (name, v), (a, b) in zip(PARETO, pts):
        c += v
        pct = f'{round(c / total * 100)}%'
        # the first point sits inside its own bar: its label goes into the gap beside it, where no halo is needed
        s += T(a, round(b - 9, 1), pct, 't b lift') if c > 4200 else T(a + 44, round(b + 5, 1), pct, 't b')
    s += path([(30, 150), (392, 150)], 'axis')
    svg('pareto', 400, 175, 'Pareto chart: the first two issues make 83 percent of the yearly loss', s)


def pick():
    s = ''
    for x, y, n, d, cls in ((40, 8, 'Implement', 'high payoff, easy', 'va'), (210, 8, 'Challenge', 'high payoff, hard', 'bva'),
                            (40, 78, 'Possible', 'low payoff, easy', 'node'), (210, 78, 'Kill', 'low payoff, hard', 'nva')):
        s += rect(x, y, 170, 70, cls, 0) + T(x + 85, y + 32, n, 'b') + T(x + 85, y + 52, d, 't')
    s += '<text class="t b" text-anchor="middle" transform="translate(20 78) rotate(-90)">payoff</text>' + T(210, 168, 'difficulty: easy to hard', 't b')
    svg('pick', 400, 174, 'PICK chart: Possible, Implement, Challenge, Kill', s)


def why():
    s = task(110, 4, 180, 40, 'Repairs are ready', 'late') + T(296, 28, 'the effect', 's', 'start')
    for y, rows in ((62, ('Parts arrive late',)), (120, ('Parts are ordered only', 'after the bike is opened')), (178, ('Nobody asks about the', 'fault at drop-off'))):
        s += flow((200, y - 18), (200, y)) + T(208, y - 5, 'why?', 't', 'start') + task(100, y, 200, 40, *rows)
    svg('why', 400, 224, 'Why-why chain from an effect to a root cause', s)


# ---------------------------------------------------------------- chapter 6
def timebar():
    s, x = '', 56
    for w, cls, name in ((40, 'nva', 'wait'), (36, 'va', 'work'), (90, 'nva', 'wait'), (36, 'va', 'work'), (50, 'nva', 'wait'), (36, 'va', 'work')):
        s += rect(x, 24, w - 2, 34, cls, 3) + T(x + w / 2 - 1, 46, name, 't')
        x += w
    s += path([(56, 70), (344, 70)], 'edge') + head(344, 70, 56, 70) + head(56, 70, 344, 70)
    s += T(200, 90, 'cycle time (CT) = start to end', 't b') + T(200, 16, 'processing time (PT) = the "work" pieces', 't')
    svg('timebar', 400, 96, 'Cycle time is waiting plus processing', s)


def blocks():
    g = flow((2, 50), (20, 50)) + task(20, 32, 68, 36, 'A (10)') + flow((88, 50), (112, 50)) + task(112, 32, 68, 36, 'B (20)') + flow((180, 50), (198, 50))
    svg('block-seq', 200, 100, 'Two tasks in sequence', g)

    def br(kind, a, b):
        g = gate(30, 50, kind) + gate(170, 50, kind) + flow((2, 50), (13, 50))
        g += flow((30, 33), (30, 15), (65, 15)) + flow((30, 67), (30, 85), (65, 85)) + task(65, 3, 70, 24, a) + task(65, 73, 70, 24, b)
        g += flow((135, 15), (170, 15), (170, 33)) + flow((135, 85), (170, 85), (170, 67)) + flow((187, 50), (198, 50))
        if kind == 'x':
            g += T(35, 29, '90%', 't', 'start') + T(35, 81, '10%', 't', 'start')
        return g

    svg('block-xor', 200, 100, 'XOR block with branch probabilities', br('x', 'B (20)', 'C (10)'))
    svg('block-and', 200, 100, 'AND block', br('+', 'B (20)', 'C (10)'))
    g = (flow((2, 40), (20, 40)) + gate(37, 40, 'x') + flow((54, 40), (66, 40)) + task(66, 22, 68, 36, 'B (20)') + flow((134, 40), (146, 40)) + gate(163, 40, 'x')
         + flow((180, 40), (198, 40)) + flow((163, 57), (163, 84), (37, 84), (37, 57)) + T(100, 78, 'r = 20%', 't'))
    svg('block-loop', 200, 100, 'Rework loop with probability of going back', g)


def queue():
    s = T(40, 20, 'arrivals', 't') + flow((4, 58), (82, 58)) + T(40, 50, 'λ', 'b')
    for i in range(6):
        s += rect(84 + i * 18, 42, 14, 32, 'cell', 2)
    s += T(137, 92, 'queue: Lq cases, wait Wq', 't')
    s += flow((192, 58), (216, 58))
    for y in (24, 58, 92):
        s += f'<ellipse cx="260" cy="{y}" rx="40" ry="14" class="node"/>' + T(260, y + 5, 'server μ', 't')
    s += flow((302, 58), (392, 58)) + T(346, 50, 'done', 't')
    s += path([(84, 122), (302, 122)], 'edge') + path([(84, 116), (84, 128)], 'edge') + path([(302, 116), (302, 128)], 'edge')
    s += T(193, 143, 'system: L cases, time W', 't b')
    svg('queue', 400, 150, 'A queue with arrival rate lambda and c servers with service rate mu each', s)


def curve():
    X = lambda r: 40 + r * 340
    Y = lambda v: 150 - v * 6.5
    pts = [(round(X(r / 100), 1), round(Y((r / 100) / (1 - r / 100)), 1)) for r in range(0, 96)]
    s = path([(40, 150), (385, 150)], 'axis') + path([(40, 14), (40, 150)], 'axis') + path(pts, 'curve')
    for r, lab in ((.5, '50%: 1'), (.8, '80%: 4'), (.9, '90%: 9'), (.95, '95%: 19')):
        v = r / (1 - r)
        s += f'<circle cx="{X(r):.1f}" cy="{Y(v):.1f}" r="3.5" class="solid"/>' + T(round(X(r) - 7, 1), round(Y(v) - 3, 1), lab, 't', 'end')
    s += T(212, 170, 'utilization ρ', 't b') + T(46, 16, 'wait in queue, counted in service times', 's', 'start')
    svg('curve', 400, 175, 'Waiting time grows steeply when utilization approaches 100 percent', s)


# ---------------------------------------------------------------- chapter 7
def redesign():
    def column(x, title, steps, cls):
        s = T(x + 90, 16, title, 'b')
        for i, rows in enumerate(steps):
            y = 26 + i * 56
            s += task(x, y, 180, 40, *rows, cls=cls)
            if i < len(steps) - 1:
                s += flow((x + 90, y + 40), (x + 90, y + 56))
        return s

    s = column(8, 'Before', [['Write the quote', '(60 min of work)'], ['Check parts in stock', '(often: none, job lost)'], ['E-mail questions', 'and wait'], ['Send quote']], 'node')
    s += column(212, 'After', [['Online form:', 'all details at once'], ['Check parts first:', 'none, say no early'], ['Write and send', 'the quote']], 'va')
    svg('redesign', 400, 246, 'A bike shop quote before and after redesign: complete form, parts check first, quote written and sent in one step', s)


def quadrangle():
    s = '<path d="M200 36L318 112L200 188L82 112z" class="core"/>'
    s += T(200, 24, 'Cost', 'b') + T(330, 108, 'Flexibility', 'b', 'start')
    s += T(200, 210, 'Quality', 'b') + T(70, 108, 'Time', 'b', 'end')
    s += lines(200, 106, ['improve one corner,', 'watch the other three'], 't')
    svg('quadrangle', 400, 218, 'The Devil\'s Quadrangle: time, cost, quality and flexibility pull against each other', s)


# ---------------------------------------------------------------- chapter 8
def techniques():
    s = ''
    for i, (name, a, b) in enumerate((('Discovery', 'event log', 'new model'), ('Conformance', 'log + model', 'deviations'), ('Enhancement', 'log + model', 'better model'))):
        y = 4 + i * 52
        s += T(4, y + 24, name, 'b', 'start') + rect(120, y, 110, 38) + T(175, y + 24, a, 't') + flow((230, y + 19), (270, y + 19)) + rect(270, y, 110, 38, 'va') + T(325, y + 24, b, 't')
    svg('techniques', 400, 158, 'Three process mining techniques and what goes in and comes out', s)


def petri():
    place = lambda x, dot=False: f'<circle cx="{x}" cy="44" r="16" class="open"/>' + (f'<circle cx="{x}" cy="44" r="5" class="solid"/>' if dot else '')
    s = place(30, True) + flow((46, 44), (86, 44)) + task(86, 24, 74, 40, 'Pick', 'up') + flow((160, 44), (184, 44)) + place(200)
    s += flow((216, 44), (256, 44)) + task(256, 24, 74, 40, 'Return') + flow((330, 44), (354, 44)) + place(370)
    s += lines(30, 82, ['place with', 'a token'], 's') + lines(123, 82, ['transition', '= activity'], 's') + T(200, 82, 'place', 's')
    svg('petri', 400, 102, 'A Petri net: places, transitions and a token that marks the current state', s)


def footnet():
    """the net of the footprint example in chapter 8 (tests/bpm.test.ts checks the matrix it comes from)"""
    pos = {'i': (14, 60), 'a': (54, 60), 'p1': (96, 24), 'p2': (96, 96), 'b': (140, 24), 'c': (140, 96), 'p3': (184, 24),
           'p4': (184, 96), 'd': (228, 60), 'p5': (272, 60), 'e': (324, 24), 'f': (324, 96), 'o': (380, 60)}
    s = ''
    for x, y in (('i', 'a'), ('a', 'p1'), ('a', 'p2'), ('p1', 'b'), ('p2', 'c'), ('b', 'p3'), ('c', 'p4'), ('p3', 'd'), ('p4', 'd'),
                 ('d', 'p5'), ('p5', 'e'), ('p5', 'f'), ('e', 'o'), ('f', 'o')):
        (x1, y1), (x2, y2) = pos[x], pos[y]
        d = math.hypot(x2 - x1, y2 - y1)
        cut = lambda name: 17 if name in 'abcdef' else 12
        ux, uy = (x2 - x1) / d, (y2 - y1) / d
        s += flow((round(x1 + ux * cut(x), 1), round(y1 + uy * cut(x), 1)), (round(x2 - ux * cut(y), 1), round(y2 - uy * cut(y), 1)))
    for name, (x, y) in pos.items():
        if name in 'abcdef':
            s += rect(x - 14, y - 14, 28, 28, rx=3) + T(x, y + 5, name, 'b')
        else:
            s += f'<circle cx="{x}" cy="{y}" r="11" class="open"/>' + (f'<circle cx="{x}" cy="{y}" r="4" class="solid"/>' if name == 'i' else '')
    s += T(14, 90, 'start', 's') + T(380, 90, 'end', 's')
    svg('footnet', 400, 120, 'A Petri net: after a, b and c run in parallel, d waits for both, then either e or f', s)


def conformance():
    s = T(4, 18, 'Model (the rule)', 'b', 'start')
    for i, n in enumerate(('Reserve', 'Check card', 'Pick up', 'Return')):
        x = 4 + i * 100
        s += task(x, 28, 90, 34, n)
        if i < 3:
            s += flow((x + 90, 45), (x + 100, 45))
    s += T(4, 92, 'Log of one loan (what happened)', 'b', 'start')
    for i, n in ((0, 'Reserve'), (2, 'Pick up'), (3, 'Return')):
        s += task(4 + i * 100, 102, 90, 34, n)
    s += flow((94, 119), (204, 119)) + flow((294, 119), (304, 119)) + rect(104, 102, 90, 34, 'nva') + T(149, 156, 'skipped: a deviation', 't b')
    svg('conformance', 400, 164, 'Conformance checking: the log skips the card check that the model requires', s)


for draw in (parts, lifecycle, landscape, levels, matrix, gateways, loop, pools, symbols, eventgate, stages, quality,
             vatree, pareto, pick, why, timebar, blocks, queue, curve, redesign, quadrangle, techniques, petri, footnet, conformance):
    draw()
print(len(list(OUT.glob('*.svg'))), 'figures')
