"""Draws the figures of the Data Governance "Theory in short" into src/data/dgShort/figures/ (run: python scripts/dg-short-figures.py).
The classes take the theme's colours in src/ui/bpmShort.css (shared with the BPM figures). Own examples only.
Every figure is 340 units wide: it stands beside its text on a wide screen and under it on a phone, at about its own size."""
import math
import pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'data' / 'dgShort' / 'figures'
OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob('*.svg'):
    old.unlink()

W = 340


# ---------------------------------------------------------------- SVG helpers
def svg(name, h, label, body):
    (OUT / f'{name}.svg').write_text(f'<svg viewBox="0 0 {W} {h}" role="img" aria-label="{label}">{body}</svg>\n', encoding='utf-8', newline='\n')


def T(x, y, s, cls='t', a='middle'):
    return f'<text x="{x}" y="{y}" text-anchor="{a}" class="{cls}">{s}</text>'


def lines(x, y, rows, cls='t', a='middle', dy=15):
    return ''.join(T(x, y + i * dy, r, cls, a) for i, r in enumerate(rows))


def rect(x, y, w, h, cls='node', rx=7):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" class="{cls}"/>'


def box(x, y, w, h, *rows, cls='node', tcls='t'):
    """a box with its lines centred; the first may be bold with tcls='t b'"""
    y0 = y + h / 2 - (len(rows) - 1) * 7.5 + 4.5
    return rect(x, y, w, h, cls) + ''.join(T(x + w / 2, y0 + i * 15, r, tcls if i == 0 else 't') for i, r in enumerate(rows))


def line(x1, y1, x2, y2, cls='edge'):
    return f'<path d="M{x1} {y1}L{x2} {y2}" class="{cls}"/>'


def head(x, y, x0, y0, size=8):
    a = math.atan2(y - y0, x - x0)
    p = lambda d, w: f'{x - d * math.cos(a) - w * math.sin(a):.1f} {y - d * math.sin(a) + w * math.cos(a):.1f}'
    return f'<path d="M{x} {y}L{p(size, size / 2)}L{p(size, -size / 2)}z" class="head"/>'


def flow(x1, y1, x2, y2, cls='flow'):
    return line(x1, y1, x2, y2, cls) + head(x2, y2, x1, y1)


def dot(x, y, r=5, cls='solid'):
    return f'<circle cx="{x}" cy="{y}" r="{r}" class="{cls}"/>'


def circle(x, y, r, *rows, cls='node', tcls='t'):
    y0 = y - (len(rows) - 1) * 7.5 + 4.5
    return f'<circle cx="{x}" cy="{y}" r="{r}" class="{cls}"/>' + lines(x, y0, rows, tcls)


# ---------------------------------------------------------------- chapter 1
def two_ways():
    s = (box(70, 4, 200, 40, 'Strategy and value', 'COBIT: top-down', tcls='t b') + flow(170, 44, 170, 70)
         + box(90, 72, 160, 38, 'Data governance', cls='va', tcls='t b') + flow(170, 138, 170, 112)
         + box(50, 140, 240, 40, 'Quality, metadata, lineage', 'DMM: bottom-up', tcls='t b'))
    svg('two-ways', 184, 'Data governance is reached from strategy above and from data work below', s)


def layers():
    s = ''
    for i, (name, do, q, focus, cls) in enumerate((
            ('GOVERNANCE · know why', 'Evaluate, direct, monitor', 'Are we doing the right things?', 'strategic value, oversight', 'va'),
            ('MANAGEMENT · know that', 'Plan, build, run, monitor', 'Are we doing things right?', 'execution, optimisation', 'core'),
            ('OPERATIONS · know how', 'Execute', 'Are things done efficiently?', 'day-to-day performance', 'bva'))):
        x, y = 4 + i * 26, 4 + i * 80
        s += rect(x, y, 280, 74, cls) + T(x + 10, y + 18, name, 't b', 'start') + lines(x + 10, y + 36, (do, q, 'Focus: ' + focus), 't', 'start')
    svg('layers', 242, 'Three stepped layers: governance, management, operations, each with its question', s)


def complex_():
    s = rect(2, 2, 164, 196) + T(84, 20, 'COMPLICATED', 't b')
    for i in range(4):
        x = 24 + i * 40
        s += circle(x, 60, 12, str(i + 1))
        if i < 3:
            s += flow(x + 12, 60, x + 28, 60)
    s += lines(84, 108, ('known steps', 'a finish line', 'action, then reaction', 'tools, staff, money', 'solve it'))
    s += rect(174, 2, 164, 196, 'nva') + T(256, 20, 'COMPLEX', 't b')
    pts = {'Branch A': (208, 46), 'Branch B': (304, 46), 'IT': (208, 100), 'Council': (304, 100)}
    names = list(pts)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            s += line(*pts[a], *pts[b])
    for n, (x, y) in pts.items():
        s += box(x - 30, y - 11, 60, 22, n)
    s += lines(256, 133, ('many actors, no end', 'understand, adapt', 'interdependencies', 'governed: decide', 'the direction'))
    svg('complex', 200, 'Complicated: a straight line of steps with an end. Complex: a web of actors with no finish line', s)


def it_bars():
    s = line(20, 150, 320, 150, 'axis')
    s += rect(70, 146, 60, 4, 'bar', 0) + T(100, 138, 'about 1%', 't b') + T(100, 168, 'Information')
    s += rect(210, 20, 60, 130, 'bar', 0) + T(240, 13, 'about 99%', 't b') + T(240, 168, 'Technology')
    s += T(170, 190, 'the gap: nobody owns the "I"', 't b')
    svg('it-bars', 196, 'About 99 percent of attention goes to technology and 1 percent to information', s)


def waves():
    s = ''
    for i, n in enumerate(('Mainframe', 'Client-server, internet', 'Cloud, mobile, Big Data', 'Accelerators such as AI', 'Autonomous systems')):
        y, w = 4 + i * 32, 190 + i * 36
        s += rect(2, y, w, 27, 'core') + T(12, y + 18, f'{i + 1}  {n}', 't', 'start')
    svg('waves', 162, 'Five waves of platforms, each wider than the one before', s)


def lenses():
    s = line(20, 34, 320, 34, 'flow') + head(330, 34, 20, 34)
    for x, who, when, says, cls in ((58, 'Auditor', 'past', '"Show me"', 'node'), (170, 'Advisor', 'present', '"It depends"', 'va'),
                                    (282, 'Consultant', 'future', '"Here is the plan"', 'node')):
        s += dot(x, 34) + T(x, 18, when, 's') + line(x, 40, x, 52) + box(x - 54, 52, 108, 44, who, says, cls=cls, tcls='t b')
    s += T(170, 115, 'governance lives mostly here', 's')
    svg('lenses', 120, 'Auditor looks at the past, advisor at the present, consultant at the future', s)


# ---------------------------------------------------------------- chapter 2
def chain():
    nodes = {'Data': (170, 24), 'Information': (282, 100), 'Knowledge': (246, 214), 'Decision': (94, 214), 'Value': (58, 100)}
    names = list(nodes)
    s = ''
    for i, (a, b) in enumerate(zip(names, names[1:] + names[:1])):
        (x1, y1), (x2, y2) = nodes[a], nodes[b]
        d = math.hypot(x2 - x1, y2 - y1)
        ux, uy = (x2 - x1) / d, (y2 - y1) / d
        cut = lambda dx, dy: min(52 / abs(dx) if dx else 999, 22 / abs(dy) if dy else 999)
        c = cut(ux, uy)
        s += flow(round(x1 + ux * c, 1), round(y1 + uy * c, 1), round(x2 - ux * c, 1), round(y2 - uy * c, 1), 'msg' if a == 'Value' else 'flow')
    for n, (x, y) in nodes.items():
        s += box(x - 48, y - 18, 96, 36, n, cls='nva' if n == 'Decision' else 'va' if n == 'Value' else 'node', tcls='t b')
    s += T(244, 52, 'Apps', 's', 'start') + T(272, 162, 'BI', 's', 'start') + T(170, 207, 'AI', 's') + T(68, 158, 'AI Agents', 's', 'end') \
        + T(96, 52, 'new data', 's', 'end')
    s += T(94, 248, 'weakest link, mostly human', 's')
    s += rect(4, 260, 332, 42, 'dashbox') + T(170, 277, 'Blockers: silos, no shared meaning,') + T(170, 293, 'no owners, unmonitored quality')
    svg('chain', 306, 'The data to value cycle: data, information, knowledge, decision, value and new data; the decision is the weakest link', s)


def triangle():
    s = '<path d="M170 34L62 170H278z" class="pool"/>' + T(170, 126, 'VALUE', 'b')
    s += box(115, 6, 110, 34, 'Benefits', cls='va', tcls='t b') + box(6, 154, 110, 34, 'Risk', cls='nva', tcls='t b') \
        + box(224, 154, 110, 34, 'Resources', cls='bva', tcls='t b')
    s += T(170, 210, 'break one corner and the value goes', 's')
    svg('triangle', 216, 'Value in the middle of a triangle of benefits, risk and resources', s)


def stakeholders():
    s = ''
    for x, y, who, what in ((62, 28, 'Finance', 'savings'), (278, 28, 'Club managers', 'freedom'), (62, 168, 'Privacy officer', 'control'),
                            (278, 168, 'Members', 'better service')):
        s += flow(170, 98, x + (38 if x < 170 else -38), y + (24 if y < 98 else -24)) + box(x - 60, y - 24, 120, 48, who, what, tcls='t b')
    s += circle(170, 98, 46, 'Member', 'data', cls='core', tcls='t b')
    svg('stakeholders', 196, 'Member data pulled four ways: finance, club managers, privacy officer, members', s)


def walls():
    s = T(4, 16, 'Data', 't b', 'start') + T(336, 16, 'Value', 't b', 'end') + flow(46, 12, 150, 12) + line(178, 12, 284, 12, 'msg') + head(292, 12, 178, 12)
    for i, (n, a, b, cls) in enumerate((
            ('1 Unseen value', 'the board sees no return,', 'so nobody funds it', 'node'),
            ('2 Unclear ownership', '"data is IT\'s problem":', 'this one holds the others up', 'nva'),
            ('3 Silos, shadow IT', 'each area keeps and', 'buys its own data', 'node'),
            ('4 Regulatory pressure', 'new rules, and no', 'structure to answer', 'node'))):
        y = 28 + i * 52
        s += rect(4, y, 332, 46, cls, 3) + T(12, y + 27, n, 't b', 'start') + lines(328, y + 19, (a, b), 't', 'end')
    svg('walls', 236, 'Four walls between data and value; unclear ownership holds the others up', s)


def before_ai():
    s = ''
    for i, n in enumerate(('Define', 'Own', 'Measure', 'Pilot', 'Scale')):
        x = 2 + i * 69
        s += box(x, 8, 60, 34, n, cls='va' if i < 3 else 'core', tcls='t b')
        if i < 4:
            s += flow(x + 60, 25, x + 69, 25)
    s += '<path d="M2 50v8H200v-8M209 50v8H338v-8" class="edge"/>' + lines(101, 75, ('governance', 'weeks')) + lines(273, 75, ('analytics', 'and AI'))
    svg('before-ai', 96, 'Define, own and measure first, then pilot and scale', s)


def outsourcing():
    s = ''
    for i, (n, what, cls) in enumerate((('Stakeholders', 'delegate: needs', 'node'), ('Governance', 'direct: accountable', 'va'),
                                        ('Management', 'instruct: work to plan', 'core'), ('Operations', 'execute: work done', 'core'))):
        y = 4 + i * 46 + (26 if i > 1 else 0)
        s += box(8, y, 176, 38, n, what, cls=cls, tcls='t b')
        if i in (0, 2):
            s += flow(96, y + 38, 96, y + 46)
    s += line(4, 101, 336, 101, 'msg') + flow(96, 88, 96, 120)
    s += lines(262, 62, ('cannot be', 'outsourced'), 't b') + '<path d="M190 122h8v84h-8" class="edge"/>' \
        + lines(268, 152, ('can be', 'outsourced', 'to a vendor'), 't b')
    svg('outsourcing', 214, 'Governance stays with the organisation; management and operations can be outsourced', s)


# ---------------------------------------------------------------- chapter 3
def nested():
    s = ''
    for i, (n, cls) in enumerate((('ECOSYSTEM: partners, regulators', 'node'), ('CORPORATE GOVERNANCE', 'bva'),
                                  ('GOVERNANCE OF I&amp;T', 'core'), ('DATA GOVERNANCE', 'va'))):
        x, y = 2 + i * 14, 2 + i * 34
        s += rect(x, y, 336 - i * 28, 214 - i * 46, cls) + T(170, y + 21, n, 't b')
    s += lines(170, 143, ('meaning, quality, ownership,', 'decision rights'))
    svg('nested', 218, 'Data governance inside governance of information and technology, inside corporate governance, inside the ecosystem', s)


def models():
    s = ''
    for i, (name, note, top, unit, cls) in enumerate((
            ('Centralised', 'one answer, slow', 'decides all', 'follow', 'node'),
            ('Federated', 'the usual landing point', 'sets the rules', 'inside', 'va'),
            ('Decentralised', 'fast, numbers clash', '', 'alone', 'node'))):
        y = 2 + i * 92
        s += rect(2, y, 336, 86, cls) + T(12, y + 19, name, 't b', 'start') + T(328, y + 19, note, 's', 'end')
        if top:
            s += box(86, y + 26, 168, 22, 'Centre: ' + top)
        for k, u in enumerate('ABC'):
            x = 30 + k * 100
            s += box(x, y + 58, 80, 22, f'{u}: {unit}')
            if top:
                s += flow(170, y + 48, x + 40, y + 58)
    svg('models', 276, 'Centralised: the centre decides. Federated: the centre sets rules, units decide inside them. Decentralised: each unit alone', s)


def tensions():
    p = {'People': (48, 46), 'Processes': (292, 46), 'Organisation': (48, 196), 'Technology': (292, 196)}
    s, names = '', ''
    for a, b, n, x, y in (('People', 'Processes', 'Commitment', 170, 51), ('Processes', 'Technology', 'Enablement', 292, 126),
                          ('Organisation', 'Technology', 'Architecture', 170, 201), ('People', 'Organisation', 'Culture', 48, 126),
                          ('People', 'Technology', 'Emergence', 122, 92), ('Organisation', 'Processes', 'Governance', 122, 160)):
        s += line(*p[a], *p[b], 'curve' if n == 'Governance' else 'edge')
        w = len(n) * 7 + 12
        names += rect(x - w / 2, y - 14, w, 19, 'open', 4) + T(x, y, n, 't b' if n == 'Governance' else 't')
    s += names
    for n, (x, y) in p.items():
        s += circle(x, y, 44, n, cls='va' if n == 'Organisation' else 'core', tcls='t b')
    s += lines(170, 258, ('Organisation: principles, values,', 'policies, standards'), 's')
    svg('tensions', 280, 'Four elements, people, processes, organisation and technology, joined by six tensions', s)


def slogan():
    s = rect(2, 4, 162, 106, 'nva') + T(83, 24, '✗ Slogan', 't b') + lines(83, 54, ('"Everyone is', 'responsible', 'for quality"')) + T(83, 102, 'nothing to test', 's')
    s += rect(176, 4, 162, 106, 'va') + T(257, 24, '✓ Principle', 't b') + lines(257, 54, ('"One number,', 'one owner, signed', 'before release"')) + T(257, 102, 'an auditor can check', 's')
    svg('slogan', 114, 'A slogan cannot be tested; a principle names an owner and can be checked', s)


def assess():
    def row(y, names, cls):
        s = ''
        for i, rows in enumerate(names):
            x = 2 + i * 116
            s += box(x, y, 104, 40, *rows, cls=cls)
            if i < 2:
                s += flow(x + 104, y + 20, x + 116, y + 20)
        return s
    s = T(2, 14, '✗ Tool first', 't b', 'start') + row(22, (('Buy a tool',), ('Launch a', 'project'), ('Hire a', 'team')), 'nva')
    s += T(2, 88, '✓ Diagnose first', 't b', 'start') + row(96, (('1 Assess', 'as-is'), ('2 Target', 'to-be'), ('3 Plan', 'close the gap')), 'va')
    svg('assess', 140, 'Do not buy first: assess, set the target, then plan', s)


def raci_key():
    s = ''
    for i, (letter, name, what, cls) in enumerate((('R', 'Responsible', 'does the work', 'node'), ('A', 'Accountable', 'signs off; only one', 'va'),
                                                   ('C', 'Consulted', 'asked before', 'node'), ('I', 'Informed', 'told after', 'node'))):
        y = 2 + i * 34
        s += rect(2, y, 336, 29, cls) + T(20, y + 20, letter, 'b') + T(40, y + 19, name, 't b', 'start') + T(328, y + 19, what, 't', 'end')
    svg('raci-key', 138, 'RACI: responsible, accountable, consulted, informed', s)


# ---------------------------------------------------------------- chapter 4
def lenses3():
    s = box(6, 62, 100, 46, 'Northside', 'Food Bank', tcls='t b')
    for i, (n, what) in enumerate((('Lens 1: DX', 'digital transformation'), ('Lens 2: DMM', 'how well data runs'), ('Lens 3: COBIT', 'I&amp;T alignment'))):
        y = 4 + i * 58
        s += flow(106, 85, 160, y + 23) + box(162, y, 176, 46, n, what, tcls='t b')
    svg('lenses3', 170, 'Three lenses on one organisation: digital transformation, data maturity, COBIT', s)


def cobit():
    s = rect(2, 2, 336, 48, 'va') + T(170, 22, 'GOVERNANCE (the board)', 't b') + T(170, 40, 'EDM: Evaluate, Direct, Monitor · 5')
    s += T(170, 68, 'MANAGEMENT (executives)', 't b')
    for i, (n, a, k, cnt) in enumerate((('APO', 'Align, Plan,', 'Organise', 14), ('BAI', 'Build, Acquire,', 'Implement', 11),
                                       ('DSS', 'Deliver, Service,', 'Support', 6), ('MEA', 'Monitor, Evaluate,', 'Assess', 4))):
        x, y = 2 + (i % 2) * 170, 76 + (i // 2) * 84
        s += rect(x, y, 166, 78, 'core') + T(x + 83, y + 18, f'{n} · {cnt}', 't b') + lines(x + 83, y + 35, (a, k))
        if n == 'APO':
            s += T(x + 83, y + 70, 'APO14 is here', 't b')
    s += T(170, 256, '5 + 14 + 11 + 6 + 4 = 40 objectives', 's')
    svg('cobit', 262, 'COBIT 2019: 5 governance objectives and 35 management objectives in four domains', s)


def cascade():
    s = ''
    for i, (a, b, cls) in enumerate((('Stakeholder needs', 'board, regulator, donors', 'node'), ('13 enterprise goals', 'e.g. EG07 management information', 'bva'),
                                     ('13 alignment goals', 'e.g. AG10 I&amp;T information', 'core'), ('40 objectives', 'e.g. APO14 Managed Data', 'va'))):
        y = 2 + i * 66
        s += box(40, y, 260, 44, a, b, cls=cls, tcls='t b')
        if i < 3:
            s += flow(170, y + 44, 170, y + 66) + (T(180, y + 59, 'primary (P) link', 's', 'start') if i else '')
    svg('cascade', 246, 'Goals cascade: stakeholder needs, enterprise goals, alignment goals, objectives', s)


def components():
    cx, cy = 170, 138
    names = (('Processes',), ('Organisational', 'structures'), ('Information',), ('People and', 'skills'), ('Culture,', 'behaviour'),
             ('Principles,', 'policies'), ('Services,', 'infrastructure'))
    s = ''
    pts = []
    for i in range(7):
        a = 2 * math.pi * i / 7
        pts.append((round(cx + 116 * math.sin(a), 1), round(cy - 114 * math.cos(a), 1)))
        s += line(cx, cy, *pts[-1])
    for (x, y), rows in zip(pts, names):
        s += box(x - 50, y - 19, 100, 38, *rows, cls='core')
    s += circle(cx, cy, 36, 'APO14', cls='va', tcls='t b')
    svg('components', 270, 'Seven components around one objective', s)


def families():
    s = ''
    for i, (n, rows, cls) in enumerate((
            ('Meaning and accountability', ('01 strategy, roles · 02 glossary', '03 metadata'), 'va'),
            ('Quality', ('04 strategy · 05 profiling', '06 assessment · 07 cleansing'), 'core'),
            ('Life cycle and continuity', ('08 life cycle · 09 archiving', '10 backup and restore'), 'bva'))):
        y = 2 + i * 70
        s += rect(2, y, 336, 64, cls) + T(170, y + 20, n, 't b') + lines(170, y + 39, rows)
    svg('families', 208, 'Ten APO14 practices in three families', s)


def evidence():
    s = rect(2, 2, 162, 158, 'nva') + lines(83, 22, ('DOCUMENT', 'intention only'), 't b')
    s += lines(83, 70, ('a policy file', 'in a folder', 'a draft glossary', 'slides, no roles')) + T(83, 148, '✗ not proof', 't b')
    s += rect(176, 2, 162, 158, 'va') + lines(257, 22, ('PRACTICE', 'operating evidence'), 't b')
    s += lines(257, 70, ('approved by a', 'named owner', 'used in real reports', 'reviewed, dated,', 'measured')) + T(257, 148, '✓ accepted', 't b')
    svg('evidence', 164, 'A document shows intention; approved, used and reviewed practice is evidence', s)


# ---------------------------------------------------------------- chapter 5
def umbrella():
    s = box(20, 4, 300, 46, 'COBIT 2019 · APO14', 'why and what', cls='va', tcls='t b')
    for x, a, b, cls in ((60, 'CMMI DMM', 'data: how well', 'core'), (170, 'ITIL', 'IT services', 'node'), (280, 'CIS Controls', 'data protection', 'node')):
        s += flow(x, 50, x, 84) + box(x - 54, 86, 108, 46, a, b, cls=cls, tcls='t b')
    svg('umbrella', 136, 'COBIT is the umbrella over DMM, ITIL and the CIS critical security controls', s)


def categories():
    s = ''
    for i, n in enumerate(('Data Management Strategy', 'Data Governance', 'Data Quality', 'Data Operations', 'Platform and Architecture')):
        s += box(20, 2 + i * 30, 300, 26, n, cls='va' if n == 'Data Governance' else 'core')
    s += box(20, 158, 300, 26, '5 supporting processes', cls='dashbox')
    svg('categories', 188, 'Five DMM categories and five supporting processes', s)


def template():
    s = ''
    for i, n in enumerate(('Purpose', 'Goals', 'Core questions', 'Related areas', 'Practices, levels 1-5', 'Work products: proof')):
        x, y = 2 + (i % 2) * 170, 4 + (i // 2) * 42
        s += box(x, y, 166, 34, f'{i + 1}  {n}', cls='va' if i == 5 else 'node')
    svg('template', 128, 'The six parts of a DMM process area', s)


def levels():
    s = ''
    for i, (n, what) in enumerate((('1 Performed', 'in projects'), ('2 Managed', 'some areas'), ('3 Defined', 'enterprise-wide'),
                                   ('4 Measured', 'statistics'), ('5 Optimized', 'improving'))):
        y, x = 176 - i * 42, 2 + i * 28
        s += rect(x, y, 224, 38, 'va' if i == 2 else 'core') + T(x + 10, y + 24, n, 't b', 'start') + T(x + 214, y + 24, what, 't', 'end')
    s += T(170, 234, 'no skipping: Level N needs all of 1 to N', 's')
    svg('levels', 240, 'Five maturity levels as steps: Performed, Managed, Defined, Measured, Optimized', s)


def weakest():
    s = line(20, 160, 320, 160, 'axis')
    for x, n, lvl, cls in ((50, 'Area A', 3, 'bar'), (145, 'Area B', 2, 'bar'), (240, 'Area C', 4, 'bar')):
        h = lvl * 34
        s += rect(x, 160 - h, 56, h, cls, 0) + T(x + 28, 160 - h - 6, f'Level {lvl}', 't b') + T(x + 28, 178, n)
    s += line(20, 92, 320, 92, 'curve') + T(170, 198, 'organisation = Level 2: the lowest area', 't b')
    svg('weakest', 204, 'Areas at levels 3, 2 and 4: the organisation is at level 2', s)


def cost_value():
    s = line(14, 150, 330, 150, 'axis')
    for i, (c, v) in enumerate(((14, 18), (30, 58), (50, 96), (100, 108), (134, 114))):
        x = 24 + i * 62
        s += rect(x, 150 - c, 20, c, 'cell', 0) + rect(x + 22, 150 - v, 20, v, 'bar', 0) + T(x + 21, 167, f'L{i + 1}')
    s += rect(144, 36, 50, 136, 'dashbox') + T(169, 30, 'target', 't b')
    s += rect(40, 182, 14, 12, 'cell', 0) + T(60, 192, 'cost of the level', 't', 'start') + rect(196, 182, 14, 12, 'bar', 0) + T(216, 192, 'value', 't', 'start')
    svg('cost-value', 200, 'Cost and value by level: the gap is widest at level 3 in this example; at level 5 cost is above value', s)


def gap():
    s = ''
    for i, (a, b, c, cls) in enumerate((('As-is', 'with evidence', 'Level 2 in finance', 'node'), ('To-be', 'decided, not wished', 'Level 3 in 2 domains, 18 months', 'va'),
                                        ('Gap', 'between the two', 'sponsor, owners, glossary missing', 'bva'), ('Initiatives', 'close the gap', 'a charter, named owners, a glossary', 'core'))):
        y = 2 + i * 64
        s += rect(20, y, 300, 50, cls) + T(32, y + 21, f'{i + 1}  {a}', 't b', 'start') + T(308, y + 21, b, 's', 'end') + T(170, y + 40, c)
        if i < 3:
            s += flow(170, y + 50, 170, y + 64)
    svg('gap', 246, 'As-is, then to-be, then the gap, then the initiatives', s)


# ---------------------------------------------------------------- chapter 6
def questions():
    s = ''
    for i, (a, b) in enumerate((('1 Levels', 'the steps'), ('2 Domains', 'what is assessed'), ('3 Dimensions', 'criteria inside'), ('4 Artifacts', 'the evidence'))):
        x, y = 2 + (i % 2) * 170, 4 + (i // 2) * 50
        s += box(x, y, 166, 42, a, b, tcls='t b')
    s += flow(170, 100, 170, 116) + box(14, 118, 312, 42, 'no common benchmark:', 'match your own framework', cls='va', tcls='t b')
    svg('questions', 164, 'Four questions for any maturity model: levels, domains, dimensions, artifacts', s)


def pentagon():
    p = {'DG': (170, 36), 'DMS': (60, 112), 'DQ': (280, 112), 'PA': (90, 222), 'DO': (250, 222)}
    s = ''
    for a, b in (('DMS', 'DQ'), ('DMS', 'PA'), ('DMS', 'DO'), ('DQ', 'DO'), ('DQ', 'PA'), ('PA', 'DO')):
        s += line(*p[a], *p[b], 'axis')
    for b in ('DMS', 'DQ', 'PA', 'DO'):
        s += line(*p['DG'], *p[b], 'thick')
    for k, rows in (('DG', ('Data', 'Governance')), ('DMS', ('Data Mgmt', 'Strategy')), ('DQ', ('Data', 'Quality')),
                    ('PA', ('Platform,', 'Architecture')), ('DO', ('Data', 'Operations'))):
        x, y = p[k]
        s += box(x - 50, y - 20, 100, 40, *rows, cls='va' if k == 'DG' else 'core')
    s += rect(20, 252, 300, 26, 'dashbox') + T(170, 270, 'supporting processes')
    svg('pentagon', 282, 'Data Governance linked to all four other DMM categories, which are also linked to each other', s)


def tiers():
    s = ''
    for i, (a, b, cls) in enumerate((('Executive: data council', 'approves policy, settles disputes', 'va'),
                                     ('Tactical: data owners', 'own the meaning of a domain', 'core'),
                                     ('Operational: stewards, custodians', 'keep terms and controls, run IT', 'bva'))):
        y = 2 + i * 76
        s += box(30, y, 280, 46, a, b, cls=cls, tcls='t b')
        if i < 2:
            s += flow(90, y + 46, 90, y + 76) + T(98, y + 65, 'decisions', 's', 'start') + flow(250, y + 76, 250, y + 46) + T(242, y + 65, 'issues', 's', 'end')
    svg('tiers', 202, 'Three tiers: decisions go down, issues go up', s)


def glossary():
    s = ''
    for i, (a, b) in enumerate((('1 Term', ''), ('2 Definition', ''), ('3 Calculation rule', 'numerator, denom., date'), ('4 Scope', 'what is in and out'),
                                ('5 Owner', 'decides, approves'), ('6 Steward', ''), ('7 Source', 'system of record'), ('8 Status, version', ''))):
        x, y = 2 + (i % 2) * 170, 2 + (i // 2) * 48
        rows = (a, b) if b else (a,)
        s += box(x, y, 166, 42, *rows, cls='va' if i in (2, 3, 4) else 'node', tcls='t b')
    s += T(170, 208, 'green: most often missing', 's')
    svg('glossary', 214, 'Eight elements of a glossary entry; calculation rule, scope and owner are most often missing', s)


def metadata():
    s = box(100, 2, 140, 34, '"82% on time"', cls='node', tcls='t b')
    for i, (a, rows, cls) in enumerate((('Business', ('what it means: term, definition,', 'allowed values, rules'), 'core'),
                                        ('Technical', ('where it lives: tables, columns,', 'types, ETL code'), 'core'),
                                        ('Operational', ('how it is run: refresh, access,', 'steward, who governs'), 'va'))):
        y = 56 + i * 68
        s += rect(20, y, 318, 60, cls) + T(179, y + 18, a, 't b') + lines(179, y + 35, rows)
    s += '<path d="M100 19H8V222" class="edge"/>' + flow(8, 86, 20, 86) + flow(8, 154, 20, 154) + flow(8, 222, 20, 222)
    svg('metadata', 254, 'Three kinds of metadata around one number: business, technical, operational', s)


def meter():
    s = ''
    for a, b, n, cls in ((0, 15, 'N', 'nva'), (15, 50, 'P', 'bva'), (50, 85, 'L', 'core'), (85, 100, 'F', 'va')):
        x, w = 14 + a * 3.1, (b - a) * 3.1
        s += rect(round(x, 1), 22, round(w, 1), 34, cls, 0) + T(round(x + w / 2, 1), 44, n, 'b')
    for v in (0, 15, 50, 85, 100):
        s += T(round(14 + v * 3.1, 1), 72, f'{v}%', 's')
    s += T(14, 14, 'share of practices with evidence', 's', 'start')
    for i, (n, v, mark) in enumerate((('Level 1', 100, 'F'), ('Level 2', 80, 'L'), ('Level 3', 90, 'F'))):
        y = 92 + i * 26
        s += T(14, y + 14, n, 't', 'start') + rect(70, y, v * 2, 18, 'va' if mark == 'F' else 'core', 0) + T(78 + v * 2, y + 14, f'{v}% {mark}', 't', 'start')
    s += T(170, 186, 'result: Level 2, as Level 2 is not F', 't b')
    svg('meter', 192, 'N, P, L, F bands, and an example where levels 100, 80 and 90 percent give level 2', s)


def areas():
    s = box(60, 2, 220, 56, '1 Governance Management', 'who decides: council,', 'owners, issue path', cls='va', tcls='t b')
    s += flow(100, 58, 66, 118) + flow(240, 58, 274, 118)
    s += lines(72, 86, ('approves,', 'enforces'), 's', 'end') + lines(268, 86, ('sets strategy,', 'approves'), 's', 'start')
    s += box(2, 120, 148, 56, '2 Business Glossary', 'what terms mean', tcls='t b') + box(190, 120, 148, 56, '3 Metadata Mgmt', 'what exists, lineage', tcls='t b')
    s += flow(150, 148, 190, 148) + T(170, 192, 'terms map to fields', 's')
    s += flow(112, 120, 126, 60, 'msg') + flow(228, 120, 214, 60, 'msg') + lines(170, 90, ('exceptions,', 'measures'), 's')
    s += lines(170, 216, ('Together they oversee strategy, quality,', 'operations, platform and architecture.'), 's')
    svg('areas', 238, 'Governance Management approves the Business Glossary and Metadata Management, which report back to it', s)


def lineage():
    s = ''
    for i, (a, b, cls) in enumerate((('1 Departure system', 'system of record: gate logs', 'va'), ('2 Nightly extract', 'ETL job, 02:00, who ran it', 'core'),
                                     ('3 Commercial spreadsheet', 'the rule changes: late inbound out', 'nva'), ('4 Board slide', 'published: 82% on time', 'node'))):
        y = 2 + i * 66
        s += box(30, y, 280, 46, a, b, cls=cls, tcls='t b')
        if i < 3:
            s += flow(170, y + 46, 170, y + 66)
    svg('lineage', 248, 'Lineage of the on-time figure from the departure system to the board slide', s)


for draw in (two_ways, layers, complex_, it_bars, waves, lenses, chain, triangle, stakeholders, walls, before_ai, outsourcing,
             nested, models, tensions, slogan, assess, raci_key, lenses3, cobit, cascade, components, families, evidence,
             umbrella, categories, template, levels, weakest, cost_value, gap, questions, pentagon, tiers, glossary, metadata, meter, areas, lineage):
    draw()
print(len(list(OUT.glob('*.svg'))), 'figures')
