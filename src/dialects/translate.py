# T-SQL → DuckDB (stage 4), run by Pyodide in a Web Worker (src/dialects/sqlglotWorker.ts) and
# by the tests in Node (tests/translate.test.ts). sqlglot does the translation; this file splits
# the script into statements (so each one can be shown next to its translation), fixes the few
# things sqlglot leaves as they are, and turns its warnings into notes a learner can read.
import logging
import re

import sqlglot
from sqlglot import exp
from sqlglot.errors import ErrorLevel, ParseError
from sqlglot.tokens import TokenType

GO = re.compile(r"^[ \t]*GO[ \t]*(?:\d+[ \t]*)?\r?$", re.IGNORECASE | re.MULTILINE)


class _Notes(logging.Handler):
    def __init__(self):
        super().__init__(logging.WARNING)
        self.items = []

    def emit(self, record):
        self.items.append(record.getMessage())


_handler = _Notes()
logging.getLogger("sqlglot").addHandler(_handler)
logging.getLogger("sqlglot").propagate = False


def _statements(script):
    """(source text, start offset) of each statement: GO lines and top-level semicolons split."""
    out = []
    pos = 0
    for m in list(GO.finditer(script)) + [None]:
        end = m.start() if m else len(script)
        batch = script[pos:end]
        try:
            tokens = sqlglot.Dialect.get_or_raise("tsql").tokenize(batch)
        except Exception:
            tokens = []
        start = 0
        for t in tokens:
            if t.token_type == TokenType.SEMICOLON:
                out.append((batch[start : t.start], pos + start))
                start = t.end + 1
        out.append((batch[start:], pos + start))
        pos = m.end() if m else len(script)
    return [(s, at) for s, at in out if _has_code(s)]


def _has_code(s):
    s = re.sub(r"--[^\n]*|/\*.*?\*/", "", s, flags=re.DOTALL)
    return bool(s.strip())


# What PowerDesigner writes for SQL Server (the "Microsoft SQL Server 2008" DBMS): guarded drops, column
# descriptions through sp_addextendedproperty, and CLUSTERED / NONCLUSTERED keys. DuckDB has none of
# them, so each is turned into what the script means (or left out, with a note saying why).
_FLAGS = re.IGNORECASE | re.DOTALL
_GUARDED_OBJECT = re.compile(
    r"^if\s+exists\s*\(\s*select\s+1\s+from\s+sysobjects\s+where\s+id\s*=\s*object_id\('[^']+'\)\s+and\s+type\s*=\s*'[UV]'\s*\)\s*drop\s+(table|view)\s+(\S+)$",
    _FLAGS,
)
_GUARDED_INDEX = re.compile(
    r"^if\s+exists\s*\(\s*select\s+1\s+from\s+sysindexes\s+where\s+id\s*=\s*object_id\('[^']+'\)\s+and\s+name\s*=\s*'([^']+)'\s+and\s+indid\s*>\s*0\s+and\s+indid\s*<\s*255\s*\)\s*drop\s+index\s+\S+$",
    _FLAGS,
)
_GUARDED_FK = re.compile(
    r"^if\s+exists\s*\(\s*select\s+1\s+from\s+sys\.sysreferences\s+r\s+join\s+sys\.sysobjects\b.*?\)\s*alter\s+table\s+(\S+)\s+drop\s+constraint\s+(\S+)$",
    _FLAGS,
)
_DESCRIPTION = re.compile(
    r"^declare\s+@CurrentUser\s+sysname\s+select\s+@CurrentUser\s*=\s*user_name\(\)\s+exec(?:ute)?\s+sp_addextendedproperty\s+N?'MS_Description',\s*N?'((?:[^']|'')*)',\s*N?'user',\s*@CurrentUser,\s*N?'table',\s*N?'([^']+)'(?:,\s*N?'column',\s*N?'([^']+)')?$",
    _FLAGS,
)
# SET IDENTITY_INSERT t ON / OFF lines (SSMS writes them around the INSERTs of a table with an IDENTITY column).
_IDENTITY_LINE = re.compile(r"^[ \t]*set[ \t]+identity_insert[ \t]+[^\n]+?[ \t]+(?:on|off)[ \t]*;?[ \t]*(?:\r?\n|\Z)", re.IGNORECASE | re.MULTILINE)
_IDENTITY_NOTE = "SET IDENTITY_INSERT is left out: it lets SQL Server accept your own values in an IDENTITY column. Here the column only has a default (a sequence), so a value written in INSERT is kept as it is."
# CREATE DATABASE x / USE x on a line of their own, at the start of a statement (comments may come before).
# A name is [x y], "x y" or a plain word. Lab has one database, so they are left out and the name is passed
# on (as "database") for the dataset a script's tables are offered.
_DB_NAME = r"(\[[^\]\n]+\]|\"[^\"\n]+\"|[\w$@#]+)"
_DATABASE_LINE = re.compile(
    r"\A((?:\s|--[^\n]*(?=\n|\Z)|/\*.*?\*/)*?)(create\s+database|drop\s+database(?:\s+if\s+exists)?|use)\s+" + _DB_NAME + r"([ \t]+[^\n;]*)?[ \t]*;?[ \t]*(?:\r?\n|\Z)",
    _FLAGS,
)
_CLUSTERED = re.compile(r"\b(?:non)?clustered\b[ \t]*", re.IGNORECASE)
_COMMENTS = re.compile(r"--[^\n]*|/\*.*?\*/", re.DOTALL)


def _powerdesigner(text):
    """(DuckDB SQL or "", notes) for the statements PowerDesigner wraps around its DDL; None for any other."""
    code = _COMMENTS.sub("", text).strip()
    m = _GUARDED_OBJECT.match(code)
    if m:
        return f"DROP {m.group(1).upper()} IF EXISTS {m.group(2)}", []
    m = _GUARDED_INDEX.match(code)
    if m:
        return f"DROP INDEX IF EXISTS {m.group(1)}", []
    m = _GUARDED_FK.match(code)
    if m:
        return "", [f"Left out: {m.group(2)} is part of CREATE TABLE here (DuckDB adds foreign keys only when it creates a table) and goes with the table."]
    m = _DESCRIPTION.match(code)
    if m:
        what, table, column = m.groups()
        target = f"COMMENT ON COLUMN {table}.{column} IS '{what}'" if column else f"COMMENT ON TABLE {table} IS '{what}'"
        return target, ["PowerDesigner's description becomes COMMENT ON (the declare and select lines only look up the current user for sp_addextendedproperty)."]
    return None


def _without_clustered(text):
    """CREATE / ALTER with CLUSTERED and NONCLUSTERED taken out (and a note when it did)."""
    if not re.match(r"\s*(?:create|alter)\b", _COMMENTS.sub("", text), re.IGNORECASE) or not _CLUSTERED.search(text):
        return text, []
    return _CLUSTERED.sub("", text), ["CLUSTERED / NONCLUSTERED left out: DuckDB has no clustered indexes."]


# ALTER TABLE forms sqlglot does not read (it keeps them as an untranslated command) or DuckDB does not have.
# _alter_table rewrites them into what sqlglot reads, or answers them with a note. See the constraints part of
# the DBMS course (SQL Server): CHECK / UNIQUE / FOREIGN KEY / DEFAULT added and dropped with ALTER TABLE.
_NAME = r"(?:\[[^\]\n]+\]|\"[^\"\n]+\"|[\w$@#]+)"
_ALTER = re.compile(r"^(\s*alter\s+table\s+(" + _NAME + r"(?:\s*\.\s*" + _NAME + r")*))\s+(.*)$", _FLAGS)
_WITH_CHECK = re.compile(r"^with\s+(no)?check\s+(?=add\b)", re.IGNORECASE)
_TOGGLE = re.compile(r"^(no)?check\s+constraint\s+(" + _NAME + r"(?:\s*,\s*" + _NAME + r")*)\s*;?\s*$", re.IGNORECASE)
_DEFAULT_FOR = re.compile(r"^add\s+(?:constraint\s+" + _NAME + r"\s+)?default\s+(.+?)\s+for\s+(" + _NAME + r")\s*;?\s*$", _FLAGS)
# ALTER TABLE t ADD CHECK (…) anywhere in a script that has no semicolons (sqlglot reads ADD CHECK only with a name).
_UNNAMED_ANY = re.compile(r"(\balter\s+table\s+" + _NAME + r"(?:\s*\.\s*" + _NAME + r")*\s+add\s+)(?=(?:check\s*\(|unique\b|primary\s+key\b|foreign\s+key\b))", re.IGNORECASE)
_UNNAMED = re.compile(r"(^add\s+|,\s*)(?=(?:check\s*\(|unique\b|primary\s+key\b|foreign\s+key\b))", re.IGNORECASE)
UNNAMED = "__lab_unnamed"
_NOCHECK_NOTE = (
    "WITH NOCHECK left out: in SQL Server it adds the rule without checking the rows already in the table. "
    "DuckDB has no such switch: a rule folded into CREATE TABLE checks every row as it is inserted."
)


def _alter_table(text):
    """(text for sqlglot, notes, done): done is (target, notes) when the statement is answered without sqlglot."""
    m = _ALTER.match(_COMMENTS.sub("", text).strip())
    if not m:
        return text, [], None
    head, rest = m.group(1).strip(), m.group(3).strip()
    notes = []
    w = _WITH_CHECK.match(rest)
    if w:
        rest = rest[w.end():]
        if w.group(1):
            notes.append(_NOCHECK_NOTE)
    t = _TOGGLE.match(rest)
    if t:
        what = "turns constraints off (rows are no longer checked)" if t.group(1) else "turns constraints back on"
        return text, [], ("", [f"Left out: in SQL Server, {rest.rstrip(';').strip()} {what}. DuckDB constraints are always on and cannot be switched off."])
    d = _DEFAULT_FOR.match(rest)
    if d:
        notes.append("ADD CONSTRAINT … DEFAULT … FOR becomes ALTER COLUMN … SET DEFAULT (DuckDB has no named defaults; DROP CONSTRAINT cannot remove it, SET DEFAULT NULL does).")
        return f"{head} ALTER COLUMN {d.group(2)} SET DEFAULT {d.group(1)}", notes, None
    rest = _UNNAMED.sub(lambda u: f"{u.group(1)}CONSTRAINT {UNNAMED} ", rest)
    return f"{head} {rest}", notes, None


# CREATE TYPE name FROM base [NOT] NULL: SQL Server's alias type. DuckDB has CREATE TYPE name AS base, without nullability.
_CREATE_TYPE = re.compile(r"^\s*create\s+type\s+(" + _NAME + r"(?:\s*\.\s*" + _NAME + r")?)\s+from\s+(.+?)(\s+not\s+null|\s+null)?\s*;?\s*$", _FLAGS)


def _create_type(text):
    """(DuckDB SQL, notes) for CREATE TYPE … FROM …; None for any other statement."""
    m = _CREATE_TYPE.match(_COMMENTS.sub("", text))
    if not m:
        return None
    name, base, null = m.groups()
    try:
        cast = sqlglot.parse_one(f"CAST(NULL AS {base})", read="tsql")
    except Exception:
        return None
    notes = []
    _fix(cast, notes)
    dt = cast.find(exp.DataType)
    ident = exp.to_table(name.replace("[", '"').replace("]", '"'), dialect="duckdb")
    if ident.args.get("db") and ident.db.lower() == "dbo":
        ident.set("db", None)
    if null and "not" in null.lower():
        notes.insert(0, f"NOT NULL left out: in DuckDB a type has no nullability. Write NOT NULL on each column of type {ident.name}, or a NULL goes in where SQL Server would refuse it.")
    return f"CREATE TYPE {ident.sql(dialect='duckdb')} AS {dt.sql(dialect='duckdb')}", notes


def _cascades(tree, notes):
    """ON DELETE / ON UPDATE CASCADE | SET NULL | SET DEFAULT: DuckDB does not read them, so the key stays and the action goes."""
    for ref in tree.find_all(exp.Reference):
        options = ref.args.get("options") or []
        if not options:
            continue
        ref.set("options", [])
        table = ref.this.this.name if isinstance(ref.this, exp.Schema) else ref.this.name
        for o in options:
            om = re.match(r"on\s+(delete|update)\s+(cascade|set\s+null|set\s+default)", str(o).strip(), re.IGNORECASE)
            if not om:
                continue
            when, action = om.group(1).lower(), re.sub(r"\s+", " ", om.group(2).lower())
            if when == "delete":
                does = {"cascade": "delete the rows that refer to it here as well", "set null": "set the key to NULL in the rows that refer to it here", "set default": "set the key to its default in the rows that refer to it here"}[action]
                fix = "delete (or change) the rows here first, then the parent row, each DELETE on its own and not inside one BEGIN … COMMIT (in a transaction DuckDB still sees the old child rows and rejects the parent's DELETE)"
                notes.append(f"ON DELETE {action.upper()} left out, the foreign key stays (NO ACTION): DuckDB has no referential actions. In SQL Server deleting a {table} row would {does}; here that DELETE is rejected. So a DELETE that SQL Server carries down a chain of CASCADE keys (FESTIVALS → EDITIONS → CONCERTS on the slides) stops here with a foreign key error: that is DuckDB, not a mistake on the slide. To do it by hand, {fix}.")
            else:
                notes.append(f"ON UPDATE {action.upper()} left out, the foreign key stays (NO ACTION): DuckDB has no referential actions. In SQL Server changing a key in {table} would carry the change to the rows that refer to it here; in DuckDB an UPDATE of a key that rows here still refer to is rejected.")


def _nullable_unique(tree, notes):
    """UNIQUE on a column that allows NULL: SQL Server lets one NULL through, DuckDB (like the SQL standard) any number."""
    if not isinstance(tree, exp.Create) or tree.args.get("kind") != "TABLE" or not isinstance(tree.this, exp.Schema):
        return
    cols = {}
    keyed = set()
    for item in tree.this.expressions:
        if isinstance(item, exp.ColumnDef):
            kinds = [c.args.get("kind") for c in item.args.get("constraints") or []]
            cols[item.name.lower()] = any(isinstance(k, (exp.NotNullColumnConstraint, exp.PrimaryKeyColumnConstraint)) and not (isinstance(k, exp.NotNullColumnConstraint) and k.args.get("allow_null")) for k in kinds)
            if any(isinstance(k, exp.UniqueColumnConstraint) for k in kinds):
                keyed.add(item.name.lower())
        for pk in item.find_all(exp.PrimaryKey):
            for c in pk.expressions:
                cols[c.name.lower()] = True
    for item in tree.this.expressions:
        if isinstance(item, exp.Constraint):
            for u in item.find_all(exp.UniqueColumnConstraint):
                if isinstance(u.this, exp.Schema):
                    keyed.update(c.name.lower() for c in u.this.expressions)
    loose = [c for c in cols if c in keyed and not cols[c]]
    if loose:
        names = ", ".join(n.name for n in tree.this.expressions if isinstance(n, exp.ColumnDef) and n.name.lower() in loose)
        notes.append(f"UNIQUE on {names}, which allows NULL: SQL Server accepts only one NULL there (a second one is a duplicate key); DuckDB, like the SQL standard, accepts any number.")


def _index(tree, notes):
    """CREATE INDEX: no NULLS FIRST on the columns; a WHERE filter only when it means what a DuckDB index already does."""
    if not isinstance(tree, exp.Create) or tree.args.get("kind") != "INDEX" or not isinstance(tree.this, exp.Index):
        return tree
    params = tree.this.args.get("params")
    if params is None:
        return tree
    for o in params.args.get("columns") or []:
        if isinstance(o, exp.Ordered):
            if o.args.get("desc"):
                o.set("nulls_first", None)
            else:
                o.replace(o.this)
    where = params.args.get("where")
    if where is None:
        return tree
    cols = [c.this if isinstance(c, exp.Ordered) else c for c in params.args.get("columns") or []]
    cond = where.this
    simple = isinstance(cond, exp.Not) and isinstance(cond.this, exp.Is) and isinstance(cond.this.expression, exp.Null)
    if tree.args.get("unique") and simple and len(cols) == 1 and cond.this.this.name.lower() == cols[0].name.lower():
        params.set("where", None)
        notes.append(
            f"WHERE {cols[0].name} IS NOT NULL left out: in SQL Server this filter lets many NULLs into a UNIQUE column. "
            "DuckDB's UNIQUE (like the SQL standard's) already accepts any number of NULLs, so a plain unique index does the same."
        )
        return tree
    notes.append("Not run: DuckDB has no filtered (partial) indexes. An index only makes queries faster, so leaving it out changes no result; a UNIQUE filtered index's rule is not checked here.")
    return None


def _is_text(node):
    return (isinstance(node, exp.Literal) and node.is_string) or isinstance(node, exp.DPipe)


TEXT_TYPES = (exp.DataType.Type.VARCHAR, exp.DataType.Type.NVARCHAR, exp.DataType.Type.TEXT, exp.DataType.Type.NCHAR, exp.DataType.Type.CHAR)


def _text_length(dt):
    """10 for VARCHAR(10), None for VARCHAR, VARCHAR(MAX) or a type that is not text."""
    if not isinstance(dt, exp.DataType) or dt.this not in TEXT_TYPES or not dt.expressions:
        return None
    p = dt.expressions[0]
    p = p.this if isinstance(p, exp.DataTypeParam) else p
    return int(p.name) if isinstance(p, exp.Literal) and p.name.isdigit() else None


MONEY = {exp.DataType.Type.MONEY: "DECIMAL(19, 4)", exp.DataType.Type.SMALLMONEY: "DECIMAL(10, 4)"}

IDENTITY = (exp.AutoIncrementColumnConstraint, exp.GeneratedAsIdentityColumnConstraint)


def _sequences(tree, notes, identity):
    """IDENTITY columns: DuckDB has none, so each gets a sequence as its default. Returns the CREATE SEQUENCE statements."""
    out = []
    if not isinstance(tree, exp.Create) or tree.args.get("kind") != "TABLE" or not isinstance(tree.this, exp.Schema):
        return out
    table = tree.this.this.name
    for col in tree.find_all(exp.ColumnDef):
        for c in list(col.args.get("constraints") or []):
            kind = c.args.get("kind")
            if not isinstance(kind, IDENTITY):
                continue
            seq = f"{table}_{col.name}_seq"
            generated = isinstance(kind, exp.GeneratedAsIdentityColumnConstraint)
            start = kind.args.get("start") if generated else None
            step = kind.args.get("increment") if generated else None
            if (start is None or start.name == "1") and (step is None or step.name == "1"):
                # The table, as the translated script names it (dbo. is left out as in _fix).
                name = tree.this.this.copy()
                if name.args.get("db") and name.db.lower() == "dbo" and not name.args.get("catalog"):
                    name.set("db", None)
                identity.append({"sequence": seq, "table": name.sql(dialect="duckdb"), "column": col.this.sql(dialect="duckdb")})
            out.append(f"CREATE OR REPLACE SEQUENCE {seq} START {start.name if start is not None else 1} INCREMENT {step.name if step is not None else 1}")
            c.replace(exp.ColumnConstraint(kind=exp.DefaultColumnConstraint(this=exp.func("nextval", exp.Literal.string(seq)))))
            notes.append(f"{col.name}: IDENTITY becomes the sequence {seq}, used as the column's default (DuckDB has no identity columns).")
    return out


def _fix(tree, notes):
    """What sqlglot keeps as written but DuckDB reads differently."""
    # PRIMARY KEY (a ASC): sqlglot adds NULLS FIRST to key columns, which DuckDB does not read there.
    for key in tree.find_all(exp.PrimaryKey):
        for o in list(key.find_all(exp.Ordered)):
            o.replace(o.this)
    # 'a' + name: T-SQL joins text with +, DuckDB only adds numbers. Deepest first, so
    # first_name + ' ' + last_name becomes first_name || ' ' || last_name.
    adds = list(tree.find_all(exp.Add))
    for node in reversed(adds):
        if _is_text(node.this) or _is_text(node.expression):
            node.replace(exp.DPipe(this=node.this, expression=node.expression, safe=True))
    # dbo.orders: the user's tables live in DuckDB's main schema.
    for t in tree.find_all(exp.Table):
        if t.args.get("db") and t.db.lower() == "dbo" and not t.args.get("catalog"):
            t.set("db", None)
    # CONVERT(varchar(10), d, 120), CAST(x AS NVARCHAR(5)): SQL Server cuts the text to that
    # length (the usual way to get 'yyyy-mm-dd'); DuckDB's VARCHAR has no length, so left(…, n).
    for node in reversed(list(tree.find_all(exp.Cast, exp.TryCast, exp.Convert))):
        dt = node.this if isinstance(node, exp.Convert) else node.args.get("to")
        n = _text_length(dt)
        if n is not None:
            dt.replace(exp.DataType.build("VARCHAR"))
            node.replace(exp.Left(this=node.copy(), expression=exp.Literal.number(n)))
    _cascades(tree, notes)
    _nullable_unique(tree, notes)
    money = set()
    for dt in list(tree.find_all(exp.DataType)):
        # BIT is a yes/no column in SQL Server; in DuckDB it is a string of bits.
        if dt.this == exp.DataType.Type.BIT:
            dt.replace(exp.DataType.build("BOOLEAN"))
        # money / smallmoney: SQL Server's fixed-point money, 4 decimals; DuckDB has no money type.
        # sysname: SQL Server's type for object and login names, nvarchar(128) NOT NULL.
        elif dt.this == exp.DataType.Type.USERDEFINED and str(dt.args.get("kind") or "").lower() == "sysname":
            dt.replace(exp.DataType.build("VARCHAR"))
            notes.append("sysname becomes VARCHAR (in SQL Server it is nvarchar(128) for names of logins and objects).")
        elif dt.this in MONEY:
            size = MONEY[dt.this]
            dt.replace(exp.DataType.build(size))
            money.add(f"{dt.this.value.lower()} becomes {size}")
        # numeric / decimal with no (p, s): SQL Server makes it (18, 0), DuckDB (18, 3), so ids came out as 2.000.
        elif dt.this == exp.DataType.Type.DECIMAL and not dt.expressions:
            dt.set("expressions", [exp.DataTypeParam(this=exp.Literal.number(18)), exp.DataTypeParam(this=exp.Literal.number(0))])
        # NVARCHAR(MAX), NVARCHAR(50): one text type in DuckDB, Unicode and without a length.
        elif dt.this in TEXT_TYPES:
            dt.replace(exp.DataType.build("VARCHAR"))
    if money:
        notes.append(f"{', '.join(sorted(money))} (the same range and 4 decimals; DuckDB has no money type).")
    if tree.find(exp.CurrentUser):
        notes.append("SUSER_SNAME() / SYSTEM_USER become current_user: DuckDB in the browser has no logins, so it is always the same name (duckdb), not who is signed in.")
    # AVG of a plain column: SQL Server keeps an integer column's type (AVG of 70, 73, 77 is 73), DuckDB gives 73.33.
    plain_avg = [a.this.name for a in tree.find_all(exp.Avg) if isinstance(a.this, exp.Column)]
    if plain_avg:
        notes.append(f"AVG({plain_avg[0]}): if {plain_avg[0]} is an integer column, SQL Server returns an integer (73, not 73.33) and DuckDB returns the decimal. Write AVG({plain_avg[0]} * 1.0) to get the decimal in both.")
    if isinstance(tree, exp.TruncateTable):
        notes.append("TRUNCATE TABLE empties the table as in SQL Server, but an IDENTITY column does not start again at 1: here its sequence goes on from the last id.")
    if any(isinstance(v, exp.Parameter) or (isinstance(v, exp.Var) and v.name.startswith("@")) for v in tree.walk()) or tree.find(exp.Declare):
        notes.append("Variables (@name) have no place in a DuckDB query: write the value in, or use SET VARIABLE name = value and getvariable('name').")
    return tree


# A statement starting a line: T-SQL scripts often leave out the semicolons.
STARTS = re.compile(r"^(?=(?:SELECT|INSERT|UPDATE|DELETE|MERGE|CREATE|DROP|ALTER|TRUNCATE|WITH|DECLARE|SET|EXEC|EXECUTE|PRINT|IF|BEGIN)\b)", re.IGNORECASE | re.MULTILINE)


def _clean(text):
    """The statements in `text`, or None when it doesn't read or reads only as an untranslated command."""
    try:
        trees = [t for t in sqlglot.parse(text, read="tsql") if t is not None]
    except ParseError:
        return None
    return None if any(isinstance(t, exp.Command) for t in trees) else trees


def _parse(text):
    trees = _clean(text)
    if trees is not None:
        return [(text, trees)]
    # SELECT @x <newline> SELECT 1: sqlglot needs a separator (without one it fails, or keeps the
    # lot as an untranslated command). Cut before each line that starts with a statement word and
    # glue the pieces back until they read: a UNION's second SELECT or a subquery on its own line
    # joins the piece before it.
    pieces = [p for p in STARTS.split(text) if _has_code(p)]
    if len(pieces) > 1:
        out, cur = [], ""
        for p in pieces:
            cur += p
            got = _clean(cur)
            if got is not None:
                out.append((cur.strip(), got))
                cur = ""
        if not cur:
            _handler.items = []
            return out
    return [(text, [t for t in sqlglot.parse(text, read="tsql") if t is not None])]  # raises the first error, or keeps the command


def _note(text):
    known = {
        "Unsupported query option.": "OPTION (…) query hints are SQL Server's own: left out.",
        "Unsupported Execute syntax": "EXEC runs a stored procedure; DuckDB has none (a MACRO is the nearest thing).",
    }
    if "Falling back to parsing as a 'Command'" in text:
        return "sqlglot could not read this statement, so it is passed on as written."
    return known.get(text, text)


def _peel_databases(text):
    """(text without leading CREATE DATABASE / USE lines, names of the databases they named)."""
    names = []
    while True:
        m = _DATABASE_LINE.match(text)
        if not m or (m.group(2).lower() == "use" and m.group(4)):
            return text, names
        names.append((m.group(2), m.group(3).strip("[]\"")))
        text = m.group(1) + text[m.end():]


def translate(script, pretty_multiline=True):
    """[{source, at, target, notes, error, database?}] per statement; target is None when it could not be read."""
    result = []
    for source, at in _statements(script):
        whole = source.strip()
        text, dbs = _peel_databases(whole)
        text, identity_lines = _IDENTITY_LINE.subn("", text)
        first = len(result)
        if identity_lines and not _has_code(text):
            result.append({"source": whole, "at": at, "target": "", "notes": [_IDENTITY_NOTE], "error": None})
            continue
        if dbs:
            kw, name = dbs[-1]
            note = f"Lab has one database, so {kw.upper()} {name} is left out. Its nearest thing is a dataset: when a script makes tables, Lab offers {name} as the dataset's name."
            if kw.lower().startswith("drop"):
                note = f"Lab has one database, so {kw.upper()} {name} is left out. Running the script again replaces its tables: the script's own DROP TABLE lines do that."
            if not _has_code(text):
                result.append({"source": whole, "at": at, "target": "", "notes": [note], "error": None, **({} if kw.lower().startswith("drop") else {"database": name})})
                continue
        result.extend(_translate_one(text.strip(), at + max(0, source.find(text.strip())), pretty_multiline))
        if len(result) > first:
            if identity_lines:
                result[first]["notes"] = [_IDENTITY_NOTE] + result[first]["notes"]
            if dbs:
                named = [d for d in dbs if not d[0].lower().startswith("drop")]
                if named:
                    result[first]["database"] = named[-1][1]
                result[first]["notes"] = [note] + result[first]["notes"]
    return result


def _translate_one(text, at, pretty_multiline):
    result = []
    for source, at in [(text, at)]:
        _handler.items = []
        special = _powerdesigner(text) or _create_type(text)
        if special:
            result.append({"source": text, "at": at, "target": special[0], "notes": special[1], "error": None})
            continue
        readable, clustered_notes = _without_clustered(text)
        readable, alter_notes, done = _alter_table(readable)
        if not done:
            readable = _UNNAMED_ANY.sub(lambda u: f"{u.group(1)}CONSTRAINT {UNNAMED} ", readable)
        if done:
            result.append({"source": text, "at": at, "target": done[0], "notes": clustered_notes + done[1], "error": None})
            continue
        try:
            parsed = _parse(readable)
        except Exception as e:  # sqlglot raises ParseError, and now and then something else on odd input
            result.append({"source": text, "at": at, "target": None, "notes": [], "error": _parse_error(e)})
            continue
        for piece, trees in parsed:
            notes = list(clustered_notes) + alter_notes
            skipped = False
            if len(parsed) > 1:
                _handler.items = []
            try:
                pretty = pretty_multiline and "\n" in piece
                identity = []
                before = [seq for t in trees for seq in _sequences(t, notes, identity)]
                sqls = [_duckdb_sql(t, notes, pretty) for t in trees]
                skipped = any(q is None for q in sqls)
                target = ";\n".join(before + [q for q in sqls if q])
                target = re.sub(rf"CONSTRAINT\s+{UNNAMED}\s+", "", target)
                error = None
            except Exception as e:
                target, error = None, str(e)
            notes = list(dict.fromkeys([_note(n) for n in _handler.items] + notes))
            if target is not None and not target.strip() and not skipped:  # EXEC: nothing left to run
                target, error = None, notes.pop(0) if notes else "This statement has no DuckDB counterpart."
            # The statement as written, not as it was made readable for sqlglot.
            shown = text if piece == readable else re.sub(rf"CONSTRAINT\s+{UNNAMED}\s+", "", piece)
            entry = {"source": shown, "at": at + max(0, source.find(shown)), "target": target, "notes": notes, "error": error}
            if error is None and identity:
                entry["identity"] = identity
            result.append(entry)
    return result


def _duckdb_sql(tree, notes, pretty):
    """The DuckDB SQL of one statement; None when it is left out on purpose (a note says why)."""
    drop = _drop_constraints(tree, notes)
    if drop is not None:
        return drop
    tree = _fix(tree, notes)
    if _index(tree, notes) is None:
        return None
    return tree.sql(dialect="duckdb", pretty=pretty, unsupported_level=ErrorLevel.WARN)


def _drop_constraints(tree, notes):
    """ALTER TABLE … DROP CONSTRAINT: DuckDB drops no constraint, only an index (a UNIQUE Lab made one of)."""
    if not isinstance(tree, exp.Alter) or not tree.args.get("actions"):
        return None
    drops = tree.args["actions"]
    if not all(isinstance(d, exp.Drop) and str(d.args.get("kind") or "").upper() == "CONSTRAINT" for d in drops):
        return None
    table = tree.this
    schema = table.db if table.args.get("db") and table.db.lower() != "dbo" else None
    prefix = exp.to_identifier(schema).sql(dialect="duckdb") + "." if schema else ""
    out = [f"DROP INDEX IF EXISTS {prefix}{exp.to_identifier(n.name).sql(dialect='duckdb')}" for d in drops for n in d.args.get("tables") or []]
    notes.append(
        "DuckDB cannot drop a constraint, so this becomes DROP INDEX IF EXISTS. A UNIQUE that Lab added with ALTER TABLE … ADD CONSTRAINT "
        "to a table that already existed is a unique index here, and this removes it. A CHECK, a FOREIGN KEY, or a constraint written in "
        "CREATE TABLE stays in force: to change one, create the table again without it."
    )
    return ";\n".join(out)


def _parse_error(e):
    if not isinstance(e, ParseError):
        return str(e).split("\n")[0]
    errors = getattr(e, "errors", None) or []
    if errors:
        first = errors[0]
        text = re.sub(r"<Token token_type: [^,]+, text: ([^,]*),.*?>", r"\1", first.get("description", "Could not read this statement"))
        return f"{text} (line {first.get('line')}, column {first.get('col')})"
    return str(e).split("\n")[0]
