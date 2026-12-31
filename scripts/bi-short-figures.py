"""Draws the figures of the Business Intelligence "Theory in short" into src/data/biShort/figures/ (run: python scripts/bi-short-figures.py).
`ch1-idea1.svg` is the picture of idea 1 of chapter 1; `ch3-tab1.svg` takes the place of the first ``` block of tab 1 of chapter 3.
The classes take the theme's colours in src/ui/bpmShort.css (shared with the BPM figures). Own examples only.
Every figure is 340 units wide: it stands beside its text on a wide screen and under it on a phone, at about its own size."""
import math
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


def lines(x, y, rows, cls='t', a='middle', dy=16):
    return ''.join(T(x, y + i * dy, r, cls, a) for i, r in enumerate(rows))


def box(x, y, w, h, *rows, cls='node', head_cls='t b'):
    """a box with its lines centred; the first is bold"""
    y0 = y + h / 2 - (len(rows) - 1) * 8 + 4.5
    return rect(x, y, w, h, cls) + ''.join(T(x + w / 2, y0 + i * 16, r, head_cls if i == 0 else 't') for i, r in enumerate(rows))


def path(pts, cls='flow'):
    return '<path d="M' + 'L'.join(f'{x} {y}' for x, y in pts) + f'" class="{cls}"/>'


def head(x, y, x0, y0, size=8):
    a = math.atan2(y - y0, x - x0)
    p = lambda d, w: f'{x - d * math.cos(a) - w * math.sin(a):.1f} {y - d * math.sin(a) + w * math.cos(a):.1f}'
    return f'<path d="M{x} {y}L{p(size, size / 2)}L{p(size, -size / 2)}z" class="head"/>'


def flow(*pts, cls='flow'):
    return path(pts, cls) + head(*pts[-1], *pts[-2])


def down(x, y1, y2):
    return flow((x, y1), (x, y2))


def dot(x, y, r=4, cls='solid'):
    return f'<circle cx="{x}" cy="{y}" r="{r}" class="{cls}"/>'


def cyl(x, y, w, h, *rows, cls='node'):
    """a data store"""
    s = (f'<path d="M{x} {y + 8}V{y + h - 8}C{x} {y + h + 3} {x + w} {y + h + 3} {x + w} {y + h - 8}V{y + 8}" class="{cls}"/>'
         f'<ellipse cx="{x + w / 2}" cy="{y + 8}" rx="{w / 2}" ry="8" class="{cls}"/>')
    y0 = y + h / 2 + 10 - (len(rows) - 1) * 8
    return s + ''.join(T(x + w / 2, y0 + i * 16, r, 't b' if i == 0 else 't') for i, r in enumerate(rows))


def cross(x, y, k=6):
    return path([(x - k, y - k), (x + k, y + k)], 'bold') + path([(x + k, y - k), (x - k, y + k)], 'bold')


def tick(x, y):
    return path([(x - 5, y), (x - 1, y + 4), (x + 6, y - 5)], 'bold')


# ---------------------------------------------------------------- chapter 1: from data to decisions
def c1():
    s = T(170, 16, 'Just new tools', 's') + path([(124, 12), (216, 12)], 'edge')
    s += rect(30, 28, 280, 168, 'dashbox') + lines(170, 47, ('Shared data and analytics,', 'business and IT together'), 's')
    for i, name in enumerate(('Customer experience', 'Operational processes', 'Business models')):
        s += box(50, 76 + i * 38, 240, 32, name, cls='core')
    s += down(170, 200, 216) + T(170, 233, 'The organisation changes', 't b')
    svg('ch1-idea1', 240, 'Digital transformation changes customer experience, processes and business models, not only tools', s)

    s = box(60, 4, 220, 44, 'Data', 'one raw ticket row') + down(170, 48, 78) + T(180, 68, 'process', 's', 'start')
    s += box(60, 78, 220, 44, 'Information', 'Fridays: 96% full', cls='core') + down(170, 122, 152) + T(180, 142, '+ context', 's', 'start')
    s += box(60, 152, 220, 44, 'Knowledge', 'regatta rush: add a boat', cls='va')
    svg('ch1-idea2', 200, 'Data becomes information when processed, and knowledge when context is added', s)

    s = ''
    for i, (wave, name, who) in enumerate((('1st wave', 'Technical', 'IT to user'), ('2nd wave', 'Self-service', 'analyst to user'), ('3rd wave', 'End-user', 'everyone'))):
        x, h = 6 + i * 112, 70 + i * 36
        s += box(x, 146 - h, 104, h, wave, name, who, cls=('node', 'core', 'va')[i])
    s += lines(170, 168, ('Goal: the right information,', 'at the right moment and place'), 's')
    svg('ch1-idea3', 188, 'Three waves of business intelligence, each reaching more people', s)

    s = T(6, 16, 'Business value', 't b', 'start') + path([(24, 26), (24, 196), (332, 196)], 'axis') + T(332, 214, 'Time to action', 't b', 'end')
    pts = [(40, 40), (112, 104), (196, 150), (308, 180)]
    s += '<path d="M40 40C62 70 84 90 112 104S164 138 196 150S268 174 308 180" class="curve"/>' + ''.join(dot(x, y) for x, y in pts)
    s += T(50, 36, 'event', 's', 'start') + T(308, 170, 'action', 's')
    s += T(88, 66, 'data latency', 't', 'start') + T(162, 114, 'analysis latency', 't', 'start') + T(240, 134, 'decision', 't', 'start') + T(240, 150, 'latency', 't', 'start')
    svg('ch1-idea4', 220, 'Business value falls while time passes: data latency, analysis latency and decision latency', s)

    s = box(30, 4, 280, 62, 'Data lake: usable', 'quality, security, privacy,', 'access rules in place', cls='va')
    s += down(170, 66, 98) + T(180, 86, 'rules missing', 's', 'start')
    s += box(30, 98, 280, 62, 'Data swamp', 'no governance:', 'nobody trusts or finds anything', cls='nva')
    svg('ch1-idea5', 164, 'Without governance a data lake turns into a data swamp', s)

    s = path([(16, 214), (16, 16)], 'axis') + head(16, 10, 16, 30) + T(24, 16, 'Impact', 't b', 'start')
    s += path([(16, 214), (326, 214)], 'axis') + head(334, 214, 314, 214) + T(332, 232, 'Complexity', 't b', 'end')
    for x, y, name, q, cls in ((26, 156, 'Descriptive', 'What happened?', 'node'), (92, 96, 'Predictive', 'What will happen?', 'core'),
                               (164, 36, 'Prescriptive', 'What should we do?', 'va')):
        s += box(x, y, 154, 48, name, q, cls=cls)
    svg('ch1-idea6', 236, 'Descriptive, predictive and prescriptive analytics: each step is harder and more valuable', s)


# ---------------------------------------------------------------- chapter 2: warehousing foundations
def c2():
    s = box(60, 4, 220, 44, 'Tool', 'one person', cls='node') + down(170, 48, 66)
    s += box(40, 66, 260, 44, 'Network', 'shared rules and definitions', cls='core') + down(170, 110, 128)
    s += box(20, 128, 300, 44, 'System', 'everyone, every day', cls='va')
    s += T(170, 192, 'Success = better decisions', 't b')
    svg('ch2-idea1', 198, 'From one personal tool to a shared network to a system used by everyone', s)

    s = T(170, 14, 'Before touching any data', 's')
    s += box(20, 22, 300, 46, 'Business problem', '"teens visit less"') + down(170, 68, 84)
    s += box(52, 84, 236, 46, 'Business needs', 'youth engagement', cls='core') + down(170, 130, 146)
    s += box(78, 146, 184, 46, 'Business question', 'loans by branch, month', cls='va')
    svg('ch2-idea2', 196, 'Narrow a business problem to needs, then to a measurable question', s)

    s = box(30, 4, 280, 66, 'OLTP: runs the business', 'current data, many writes,', 'normalised tables', cls='core')
    s += down(170, 70, 108) + T(182, 94, 'ETL (copy and reshape)', 's', 'start')
    s += box(30, 108, 280, 66, 'OLAP: analyses the business', 'years of history, mostly reads,', 'denormalised tables', cls='va')
    svg('ch2-idea3', 178, 'Operational systems feed the analytical store through ETL', s)

    s = ''
    for i, (name, a, b) in enumerate((('Subject-oriented', 'by topic: loans,', 'members'), ('Integrated', 'EN, 1 and English', 'become one code'),
                                      ('Time-variant', 'years of dated', 'history'), ('Non-volatile', 'loaded once,', 'then only read'))):
        s += box(4 + (i % 2) * 170, 4 + (i // 2) * 76, 162, 70, name, a, b, cls='core')
    svg('ch2-idea4', 154, 'The four characteristics of a data warehouse', s)

    s = T(6, 16, 'Dependent data marts', 't b', 'start')
    s += box(8, 30, 74, 36, 'Sources') + flow((82, 48), (114, 48)) + box(114, 30, 74, 36, 'EDW', cls='core')
    s += flow((188, 48), (206, 48), (206, 30), (228, 30)) + flow((188, 48), (206, 48), (206, 68), (228, 68))
    s += box(228, 16, 60, 30, 'DM 1') + box(228, 54, 60, 30, 'DM 2') + tick(312, 40) + T(312, 62, 'one', 's') + T(312, 76, 'truth', 's')
    s += path([(4, 100), (336, 100)], 'sep') + T(6, 122, 'Independent data marts', 't b', 'start')
    s += box(8, 144, 74, 36, 'Sources') + flow((82, 162), (114, 162), (114, 140), (228, 140)) + flow((82, 162), (114, 162), (114, 184), (228, 184))
    s += box(228, 126, 60, 30, 'DM 1', cls='nva') + box(228, 170, 60, 30, 'DM 2', cls='nva') + cross(312, 156) + T(312, 180, 'silos', 's')
    svg('ch2-idea5', 206, 'Dependent marts are fed from one warehouse; independent marts are built from the sources and disagree', s)

    s = T(84, 16, 'Top-down', 't b') + T(256, 16, 'Bottom-up', 't b')
    s += box(24, 28, 120, 46, 'EDW first', 'everything', cls='core') + down(52, 74, 108) + down(116, 74, 108)
    s += box(20, 108, 62, 34, 'DM 1') + box(86, 108, 62, 34, 'DM 2')
    s += box(192, 28, 62, 34, 'DM 1') + box(258, 28, 62, 34, 'DM 2')
    s += path([(223, 62), (223, 76), (289, 76), (289, 62)], 'edge') + T(256, 92, 'conformed dims', 's') + down(256, 96, 108)
    s += box(196, 108, 120, 34, 'Whole DW', cls='core')
    s += path([(170, 8), (170, 178)], 'sep') + lines(84, 160, ('slow, costly,', 'integrated'), 's') + lines(256, 160, ('fast start,', 'needs a plan'), 's')
    svg('ch2-idea6', 182, 'Top-down builds the warehouse first; bottom-up builds data marts and joins them with conformed dimensions', s)


# ---------------------------------------------------------------- chapter 3: dimensional modelling
def c3():
    s = ''
    for x, y, name in ((4, 4, 'dim_date'), (226, 4, 'dim_station'), (4, 154, 'dim_bike'), (226, 154, 'dim_rider')):
        s += box(x, y, 110, 34, name)
    for a, b, one, many in (((59, 38), (118, 72), (56, 54), (110, 64)), ((281, 38), (222, 72), (284, 54), (230, 64)),
                            ((59, 154), (118, 120), (56, 146), (110, 136)), ((281, 154), (222, 120), (284, 146), (230, 136))):
        s += path([a, b], 'edge') + T(*one, '1', 't b') + T(*many, 'N', 't b')
    s += box(94, 72, 152, 48, 'fact_rental', 'keys + measures', cls='va')
    s += lines(170, 210, ('one dimension row, many fact rows;', 'the facts take most of the space'), 's')
    svg('ch3-idea1', 232, 'A fact table in the middle, four dimension tables around it, each one-to-many', s)

    def grid(x0, y0, filled):
        return ''.join(f'<rect x="{x0 + i * 16}" y="{y0 + j * 16}" width="12" height="12" class="{"bar" if (i, j) in filled else "node"}"/>' for i in range(5) for j in range(2))
    s = ''
    for i, (name, a, filled, cls) in enumerate((
            ('Event', 'a row when it happens', {(0, 0), (3, 0), (1, 1)}, 'node'),
            ('Factless', 'no number: count rows', {(1, 0), (4, 1)}, 'node'),
            ('Snapshot', 'a row every period, zeros too', {(i, j) for i in range(5) for j in range(2)}, 'node'),
            ('Cumulative', 'running total so far', None, 'node'))):
        y = 4 + i * 54
        s += rect(2, y, 336, 48, cls) + T(12, y + 20, name, 't b', 'start') + T(12, y + 38, a, 't', 'start')
        if filled is None:
            s += ''.join(f'<rect x="{250 + i * 16}" y="{y + 36 - h}" width="12" height="{h}" class="bar"/>' for i, h in enumerate((8, 13, 19, 25, 30)))
        else:
            s += grid(250, y + 10, filled)
    svg('ch3-idea2', 218, 'Four types of fact table: event, factless, snapshot and cumulative snapshot', s)

    s = ''
    for i, (mark, name, a, b, cls) in enumerate((('+', 'Additive', 'sum over every dimension', 'rides, euros', 'va'),
                                                 ('±', 'Semi-additive', 'sum, but not over time', 'bikes docked at midnight', 'bva'),
                                                 ('×', 'Non-additive', 'never sum', 'hourly rate, discount %', 'nva'))):
        y = 4 + i * 70
        s += rect(2, y, 336, 64, cls) + T(24, y + 40, mark, 'b') + T(48, y + 20, name, 't b', 'start') + T(48, y + 38, a, 't', 'start') + T(48, y + 55, 'e.g. ' + b, 's', 'start')
    svg('ch3-idea3', 214, 'Additive, semi-additive and non-additive measures with examples', s)

    s = box(80, 24, 180, 38, 'District × year') + box(80, 78, 180, 38, 'Station × month') + box(80, 132, 180, 46, 'One ride', 'the grain', cls='va')
    s += flow((44, 170), (44, 34)) + lines(44, 196, ('roll up:', 'always works'), 's')
    s += path([(296, 34), (296, 164)], 'msg') + head(296, 172, 296, 150) + cross(296, 190) + lines(290, 214, ('below the grain:', 'impossible'), 's')
    svg('ch3-idea4', 236, 'You can always roll up from the grain, never drill below it', s)

    s = rect(20, 4, 300, 206) + T(170, 24, 'dim_date', 't b')
    for i, name in enumerate(('Year', 'Quarter', 'Month', 'Day')):
        s += box(40, 34 + i * 44, 100, 28, name, cls='core')
        if i:
            s += flow((90, 34 + i * 44), (90, 18 + i * 44))
    s += path([(140, 180), (164, 180)], 'msg') + rect(164, 154, 144, 52, 'dashbox') + lines(236, 176, ('weekday,', 'is_holiday'), 't')
    s += T(236, 144, 'attributes', 's')
    s += rect(40, 216, 260, 28, 'nva') + T(170, 235, 'sk_date is not a level', 't b')
    svg('ch3-idea5', 248, 'A date hierarchy from day to year; other attributes sit beside it, the surrogate key stays out', s)

    s = box(100, 4, 140, 34, 'dim_date', cls='core')
    s += box(4, 88, 130, 34, 'fact_rental', cls='va') + box(186, 88, 150, 34, 'fact_district_count', cls='va')
    s += box(4, 182, 130, 34, 'dim_station') + box(196, 182, 130, 34, 'dim_district', cls='core')
    s += flow((128, 38), (69, 88)) + flow((212, 38), (261, 88)) + flow((69, 182), (69, 122)) + flow((261, 182), (261, 122)) + flow((196, 199), (134, 199))
    s += T(170, 64, 'conformed', 's') + T(261, 234, 'outrigger', 's')
    svg('ch3-idea6', 240, 'Two fact tables share the date dimension; the district dimension is an outrigger of the station dimension', s)

    def table(x, y, w, name, rows, cls):
        h = 24 + len(rows) * 16 + 6
        return rect(x, y, w, h, cls) + T(x + w / 2, y + 17, name, 't b') + ''.join(T(x + 8, y + 38 + i * 16, r, 's' if cls == 'node' else 't', 'start') for i, r in enumerate(rows))
    s = table(2, 2, 162, 'dim_date', ('sk_date (key)', 'proper_date', 'weekday_name', 'is_weekend', 'month, quarter, year'), 'node')
    s += table(176, 2, 162, 'dim_bike', ('sk_bike (key)', 'bk_bike', 'bike_type', 'frame_size', 'purchase_year'), 'node')
    s += table(70, 136, 200, 'fact_rental: one ride', ('fk_date', 'fk_bike', 'fk_station', 'fk_rider', 'ride_minutes (additive)', 'ride_fee_eur (additive)'), 'va')
    s += table(2, 288, 162, 'dim_station', ('sk_station (key)', 'bk_station', 'station_name', 'district, city', 'is_near_metro'), 'node')
    s += table(176, 288, 162, 'dim_rider', ('sk_rider (key)', 'bk_rider', 'pass_type', 'age_band', 'signup_year'), 'node')
    s += flow((40, 112), (40, 190), (70, 190)) + flow((300, 112), (300, 190), (270, 190)) + flow((40, 288), (40, 234), (70, 234)) + flow((300, 288), (300, 234), (270, 234))
    s += T(46, 182, '1:N', 's', 'start') + T(294, 182, '1:N', 's', 'end') + T(46, 248, '1:N', 's', 'start') + T(294, 248, '1:N', 's', 'end')
    svg('ch3-tab1', 400, 'Star schema of the bike rental: the fact table of rides and its date, bike, station and rider dimensions', s)


# ---------------------------------------------------------------- chapter 4: design, history and cleaning
def c4():
    s = ''
    for i, (name, q) in enumerate((('1. Business process', 'class bookings'), ('2. Grain', 'one member, one session'),
                                   ('3. Dimensions', 'date, club, class, member'), ('4. Facts', 'fee, minutes attended'))):
        y = 4 + i * 62
        s += box(50, y, 240, 46, name, q, cls='va' if i == 1 else 'core')
        if i < 3:
            s += down(170, y + 46, y + 62)
    s += T(170, 254, 'steps 3 and 4 must fit the grain', 's')
    svg('ch4-idea1', 260, 'Four steps in order: business process, grain, dimensions, facts', s)

    s = T(6, 16, 'Star: one join, flat, fast', 't b', 'start')
    s += box(128, 66, 84, 34, 'fact', cls='va') + box(8, 30, 90, 30, 'date') + box(242, 30, 90, 30, 'club') + box(8, 104, 90, 30, 'class')
    s += path([(98, 45), (128, 76)], 'edge') + path([(242, 45), (212, 76)], 'edge') + path([(98, 119), (128, 92)], 'edge')
    s += path([(4, 148), (336, 148)], 'sep') + T(6, 170, 'Snowflake: more joins, normalised', 't b', 'start')
    s += box(4, 184, 66, 34, 'fact', cls='va') + box(92, 184, 66, 34, 'class') + box(180, 184, 72, 34, 'category') + box(274, 184, 62, 34, 'area')
    s += path([(70, 201), (92, 201)], 'edge') + path([(158, 201), (180, 201)], 'edge') + path([(252, 201), (274, 201)], 'edge')
    svg('ch4-idea2', 222, 'A star schema keeps each dimension flat; a snowflake splits it into a chain of tables', s)

    s = T(170, 16, 'dim_club', 't b') + rect(4, 26, 332, 84)
    s += path([(4, 54), (336, 54)], 'sep') + path([(4, 82), (336, 82)], 'sep') + path([(96, 26), (96, 110)], 'sep') + path([(206, 26), (206, 110)], 'sep')
    for x, rows in ((50, ('sk_club', '101', '102')), (151, ('bk_club', 'CLB-04', 'CLB-09')), (271, ('club_name', 'River North', 'Harbour'))):
        for i, r in enumerate(rows):
            s += T(x, 45 + i * 28, r, 't b' if i == 0 else 't')
    s += flow((50, 140), (50, 112)) + flow((151, 140), (151, 112))
    s += lines(50, 156, ('our own', 'number (SK)'), 's') + lines(160, 156, ('code from', 'the source (BK)'), 's')
    svg('ch4-idea3', 176, 'A dimension table with a surrogate key of our own and the business key kept from the source', s)

    s = T(170, 16, 'Studio capacity changes: 20 to 30', 't b')
    for i, (name, rows) in enumerate((('Type 0: ignore', ('key 101: 20',)), ('Type 1: overwrite', ('key 101: 30', '20 is lost')),
                                      ('Type 2: new row', ('key 101: 20', 'key 102: 30')), ('Type 3: new column', ('key 101: now 30,', 'previous 20')))):
        s += box(4 + (i % 2) * 170, 28 + (i // 2) * 80, 162, 74, name, *rows, cls='va' if i == 2 else 'node')
    svg('ch4-idea4', 186, 'What each slowly changing dimension type does with a changed value', s)

    s = rect(2, 4, 336, 142, 'dashbox') + T(170, 24, 'Staging area: end users never see it', 's')
    for x, name in ((10, '1. Parse'), (120, '2. Correct'), (222, '3. Standardise')):
        s += box(x, 38, 94 if x < 222 else 108, 36, name, cls='core')
    s += flow((104, 56), (120, 56)) + flow((214, 56), (222, 56)) + down(276, 74, 96)
    s += box(222, 96, 108, 36, '4. Match', cls='core') + flow((222, 114), (200, 114)) + box(72, 96, 128, 36, '5. Consolidate', cls='va')
    svg('ch4-idea5', 150, 'Five cleansing steps inside the staging area: parse, correct, standardise, match, consolidate', s)

    s = cyl(6, 8, 92, 76, 'Bronze', 'raw', cls='nva') + cyl(124, 8, 92, 76, 'Silver', 'cleaned', cls='node') + cyl(242, 8, 92, 76, 'Gold', 'for BI', cls='bva')
    s += flow((98, 48), (124, 48)) + flow((216, 48), (242, 48))
    s += box(40, 102, 260, 44, 'Load window', 'e.g. 02:00 to 04:00, at night', cls='core')
    svg('ch4-idea6', 150, 'Data moves from the Bronze layer to Silver and Gold inside a load window', s)


# ---------------------------------------------------------------- chapter 5: Fabric and staging ETL
def c5():
    s = rect(2, 2, 336, 236, 'dashbox') + T(170, 22, 'Fabric workspace', 't b')
    s += box(30, 34, 280, 50, '01 Sources', 'Lakehouse: raw CSV files') + down(170, 84, 100)
    s += box(30, 100, 280, 50, '02 Staging area', 'Warehouse, Dataflows, Pipeline', cls='core') + down(170, 150, 166)
    s += box(30, 166, 280, 50, '03 Data warehouse', 'Warehouse: the final star', cls='va')
    svg('ch5-idea1', 242, 'Three layers inside a Fabric workspace: sources, staging, data warehouse', s)

    s = box(20, 4, 300, 52, 'Classic database', 'duplicate key: rejected', cls='va') + cross(296, 30)
    s += box(20, 66, 300, 52, 'Fabric Warehouse', 'duplicate key: accepted', cls='nva') + tick(296, 92)
    s += lines(170, 138, ('So check keys yourself in ETL.', 'Types: VARCHAR, DATE, INT, DECIMAL'), 't')
    svg('ch5-idea2', 160, 'A classic database rejects a duplicate key, a Fabric Warehouse accepts it', s)

    s = T(6, 16, 'One clean file', 't b', 'start')
    s += box(20, 26, 160, 40, 'Copy data', cls='core') + flow((180, 46), (222, 46)) + box(222, 26, 100, 40, 'stg table')
    s += path([(4, 84), (336, 84)], 'sep') + T(6, 108, 'Merge, clean or calculate', 't b', 'start')
    s += box(20, 118, 160, 64, 'Dataflow Gen2', 'Power Query:', 'merge, group by', cls='va') + flow((180, 150), (222, 150)) + box(222, 130, 100, 40, 'stg table')
    svg('ch5-idea3', 186, 'Copy data moves one clean file; a Dataflow transforms data on the way', s)

    def pipeline(name, label, top, dims, facts):
        s = ''
        y = 4
        for i, band in enumerate((top, ('Wait 1',), dims, ('Wait 2',), facts)):
            rows = [band[k:k + 3] for k in range(0, len(band), 3)]
            for r in rows:
                w = (332 - 6 * (len(r) - 1)) / len(r)
                for k, text in enumerate(r):
                    parts = text.split('|')
                    s += box(round(4 + k * (w + 6), 1), y, round(w, 1), 38, *parts, cls='nva' if i == 0 else 'node' if len(band) == 1 else 'core' if i == 2 else 'va')
                y += 42
            y -= 4
            if i < 4:
                s += down(170, y, y + 30) + T(180, y + 19, 'on success', 's', 'start')
                y += 30
        svg(name, y + 4, label, s)
    pipeline('ch5-idea4', 'Clear, wait, load dimensions in parallel, wait, load facts', ('Clear', 'Clear', 'Clear'), ('Dim', 'Dim', 'Dim', 'Dim', 'Dim'), ('Fact', 'Fact'))
    pipeline('ch5-tab2', 'The staging pipeline of the food bank: three clear scripts, five dimension loads, two fact loads',
             ('Clear|deliveries', 'Clear|stock', 'Clear|dimensions'), ('Copy:|pantry', 'Flow:|food', 'Flow:|volunteer', 'Flow:|vehicle', 'Flow:|date'),
             ('Flow:|stock facts', 'Flow:|delivery facts'))

    s = box(20, 4, 300, 52, 'Run on its own', 'use Replace: old rows go') + box(20, 66, 300, 52, 'Inside a pipeline that clears first', 'Replace or Append', cls='core')
    s += box(20, 134, 300, 40, 'Save and close is not a run', cls='nva')
    svg('ch5-idea5', 178, 'Replace is safe when run alone; saving a dataflow does not run it', s)

    s = box(60, 4, 220, 34, 'Export template (.pqt)') + down(170, 38, 58) + box(60, 58, 220, 34, 'Import into a new dataflow', cls='core')
    s += down(170, 92, 112) + box(20, 112, 300, 50, '1. Fix the source IDs', 'in Advanced Editor', cls='bva')
    s += box(20, 170, 300, 50, '2. Fix the destination', 'Edit destination settings', cls='bva')
    svg('ch5-idea6', 224, 'After importing a dataflow template, fix the source IDs and the destination', s)


# ---------------------------------------------------------------- chapter 6: quality checks and loading
def c6():
    s = box(80, 4, 180, 32, '1. Staging') + down(170, 36, 52) + box(80, 52, 180, 32, '2. Quality rules', cls='core') + down(170, 84, 100)
    s += box(80, 100, 180, 32, '3. Log table') + down(170, 132, 148)
    s += '<path d="M170 148L228 178L170 208L112 178z" class="bva"/>' + T(170, 183, 'Any FAIL?', 't b')
    s += flow((112, 178), (62, 178), (62, 226)) + T(78, 171, 'no', 't b') + flow((228, 178), (278, 178), (278, 226)) + T(262, 171, 'yes', 't b')
    s += box(12, 226, 100, 40, 'Load DW', cls='va') + box(216, 226, 122, 40, 'Fix, rerun', cls='nva')
    svg('ch6-idea1', 270, 'Staging, quality rules, log table: load the warehouse only when nothing failed', s)

    s = rect(2, 2, 336, 176, 'core') + T(170, 24, 'Outer query: the reporter', 't b')
    s += box(40, 36, 260, 56, 'Inner query: the finder', 'returns the bad rows') + down(170, 92, 114)
    s += lines(170, 134, ('counts them, writes a description,', "marks 'OK' or 'FAIL',", 'adds one row to the log'), 't')
    svg('ch6-idea2', 182, 'The inner query finds bad rows, the outer query counts them and writes OK or FAIL to the log', s)

    s = ''
    for i, (n, a, b) in enumerate((('Rule 1', 'dimension: business key', 'is unique'), ('Rule 2', 'dimension: other attributes', 'are unique together'),
                                   ('Rule 3', 'fact: the set of foreign keys', 'is unique'), ('Rule 4', 'fact: every foreign key', 'has a parent'))):
        y = 4 + i * 52
        s += rect(2, y, 336, 46, 'core') + T(12, y + 28, n, 't b', 'start') + lines(84, y + 19, (a, b), 't', 'start')
    s += rect(2, 214, 336, 46, 'dashbox') + T(12, 242, 'Extra', 't b', 'start') + lines(84, 233, ('business rules: values make', 'sense (price above 0)'), 't', 'start')
    svg('ch6-idea3', 264, 'Four mandatory rules for keys and grain, plus business rules for values', s)

    def table(x, y, w, name, rows, cls='node'):
        s = T(x + w / 2, y - 8, name, 't b') + rect(x, y, w, len(rows) * 26, cls)
        return s + ''.join(T(x + w / 2, y + 18 + i * 26, r) for i, r in enumerate(rows)) + ''.join(path([(x, y + i * 26), (x + w, y + i * 26)], 'sep') for i in range(1, len(rows)))
    s = table(8, 28, 112, 'staging (BK)', ('LIS', 'MAD', 'OPO')) + flow((124, 67), (206, 67)) + lines(165, 46, ('number', 'the rows'), 's')
    s += table(210, 28, 122, 'DW (SK, BK)', ('1   LIS', '2   MAD', '3   OPO'), 'va')
    s += T(170, 130, 'Date skips this: it already has its key', 's')
    svg('ch6-idea4', 136, 'Surrogate keys are numbers given to the business keys while loading the warehouse', s)

    s = ''
    for i, (name, cls) in enumerate((('1. Clear DW dimensions and facts', 'nva'), ('2. Wait 1', 'node'), ('3. Load dimensions, make keys', 'core'),
                                     ('4. Wait 2: keys must exist first', 'node'), ('5. Load facts, look keys up', 'va'))):
        y = 4 + i * 52
        s += box(30, y, 280, 34, name, cls=cls)
        if i < 4:
            s += down(170, y + 34, y + 52)
    svg('ch6-idea5', 250, 'The warehouse load order: clear, wait, dimensions, wait, facts', s)

    s = box(40, 4, 260, 46, 'stg_fact_booking', "fk_airport = 'OPO'") + path([(170, 50), (170, 72)], 'msg') + head(170, 82, 170, 60)
    s += box(40, 82, 260, 62, 'dim_airport', "find bk_airport = 'OPO'", 'read sk_airport = 3', cls='core') + down(170, 144, 176)
    s += box(40, 176, 260, 46, 'fact_booking (DW)', 'fk_airport = 3', cls='va')
    svg('ch6-idea6', 226, 'A lookup swaps the business key in the staging fact for the surrogate key of the dimension', s)


# ---------------------------------------------------------------- chapter 7: full and incremental loading
def c7():
    def cells(x, y, n, fresh=()):
        return ''.join(rect(x + i * 19, y, 17, 22, 'va' if i + 1 in fresh else 'node', 3) + T(x + i * 19 + 8.5, y + 16, str(i + 1)) for i in range(n))
    s = ''
    for k, (title, n) in enumerate((('Day 1', 3), ('Day 2: clear, then move all again', 4))):
        y = 4 + k * 82
        s += T(6, y + 14, title, 't b', 'start')
        for i, name in enumerate(('Source', 'Staging', 'DW')):
            x = 6 + i * 126
            s += T(x, y + 36, name, 's', 'start') + cells(x, y + 44, n, (4,))
            if i < 2:
                s += flow((x + 80, y + 55), (x + 120, y + 55))
    svg('ch7-idea1', 160, 'A full load moves every row again: three rows on day one, all four on day two', s)

    s = ''
    for i, (name, cls) in enumerate((('1. Read the latest value in the DW', 'core'), ('2. Save that marker in staging', 'core'), ('3. Clear staging only', 'nva'),
                                     ('4. Keep rows newer than the marker', 'core'), ('5. Append to the DW, no clearing', 'va'), ('6. Clear the marker', 'core'))):
        y = 4 + i * 50
        s += box(30, y, 280, 34, name, cls=cls)
        if i < 5:
            s += down(170, y + 34, y + 50)
    svg('ch7-idea2', 292, 'Six steps of an incremental load with a marker', s)

    s = ''
    for i in range(5):
        x = 14 + i * 64
        s += box(x, 52, 56, 36, f'row {i + 1}', cls='node' if i < 3 else 'va')
    s += path([(202, 96), (202, 22)], 'edge') + '<path d="M202 22L246 31L202 40z" class="nva"/>' + T(196, 34, 'marker', 't b', 'end')
    s += lines(100, 112, ('old: skip', 'already in the DW'), 't') + lines(266, 112, ('fresh:', 'load'), 't')
    svg('ch7-idea3', 136, 'The marker splits the rows into old ones, skipped, and fresh ones, loaded', s)

    s = box(4, 4, 162, 40, 'Full load', cls='core') + box(174, 4, 162, 40, 'Incremental', cls='va')
    for x, rows in ((10, (('first version',), ('little data',), ('no reliable', 'marker'), ('simple, safe',))),
                    (180, (('full load', 'already works'), ('huge data',), ('clean marker',), ('time to test',)))):
        y = 68
        for r in rows:
            s += tick(x + 8, y - 4) + lines(x + 22, y, r, 't', 'start')
            y += 16 * len(r) + 12
    s += path([(170, 52), (170, 190)], 'sep')
    svg('ch7-idea4', 194, 'When to choose a full load and when an incremental one', s)

    s = ''
    for i, name in enumerate(('Weekly full load', 'Nightly full load', 'Hourly incremental', 'Near real time')):
        y = 4 + i * 54
        s += box(70, y, 220, 36, name, cls='va' if i == 3 else 'core')
        if i < 3:
            s += down(180, y + 36, y + 54)
    s += flow((36, 8), (36, 196)) + '<text transform="rotate(-90 22 102)" x="22" y="102" text-anchor="middle" class="t">shorter load window</text>'
    svg('ch7-idea5', 204, 'Loads get more frequent and the load window shorter', s)

    s = rect(10, 4, 320, 136) + T(170, 28, 'Incremental safety test', 't b') + path([(10, 40), (330, 40)], 'sep')
    for i, r in enumerate(('A new day adds only new rows', 'A second run adds 0 rows', 'History in the DW is untouched')):
        y = 62 + i * 28
        s += rect(26, y - 11, 15, 15, 'node', 2) + tick(33, y - 4) + T(52, y + 1, r, 't', 'start')
    svg('ch7-idea6', 144, 'Three checks before trusting an incremental load', s)


for chapter in (c1, c2, c3, c4, c5, c6, c7):
    chapter()
print(len(list(OUT.glob('*.svg'))), 'figures')
