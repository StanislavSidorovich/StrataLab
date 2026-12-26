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


# CREATE PROCEDURE / FUNCTION / TRIGGER: in SQL Server the body runs to the end of the batch (the next GO).
_MODULE = re.compile(r"\A(?:\s|--[^\n]*|/\*.*?\*/)*(?:create\s+(?:or\s+alter\s+)?|alter\s+)(?:proc|procedure|function|trigger)\b", re.IGNORECASE | re.DOTALL)


def _statements(script):
    """(source text, start offset, batch number) of each statement: GO lines and top-level semicolons split.
    A semicolon inside BEGIN … END (an IF or WHILE block) does not split, and a CREATE PROCEDURE / FUNCTION /
    TRIGGER takes its whole batch."""
    out = []
    pos = 0
    for n, m in enumerate(list(GO.finditer(script)) + [None]):
        end = m.start() if m else len(script)
        batch = script[pos:end]
        if _MODULE.match(batch):
            out.append((batch, pos, n))
        else:
            try:
                tokens = sqlglot.Dialect.get_or_raise("tsql").tokenize(batch)
            except Exception:
                tokens = []
            start = 0
            block = case = 0
            for i, t in enumerate(tokens):
                if t.token_type == TokenType.SEMICOLON:
                    if block:
                        continue
                    out.append((batch[start : t.start], pos + start, n))
                    start = t.end + 1
                elif t.token_type == TokenType.CASE:
                    case += 1
                elif t.token_type == TokenType.END:
                    if case:
                        case -= 1
                    elif block:
                        block -= 1
                elif t.token_type == TokenType.BEGIN:
                    after = tokens[i + 1] if i + 1 < len(tokens) else None
                    if after is not None and after.token_type != TokenType.SEMICOLON and after.text.upper() not in ("TRAN", "TRANSACTION", "DISTRIBUTED"):
                        block += 1
            out.append((batch[start:], pos + start, n))
        pos = m.end() if m else len(script)
    return [(s, at, n) for s, at, n in out if _has_code(s)]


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
# The T-SQL tab (context "databases") runs them instead: a database is a schema (src/core/databases.ts).
_MORE_NAMES = re.compile(r"\s*,\s*" + _DB_NAME)
_ONLY_COMMENT = re.compile(r"\s*(?:--.*|/\*.*?\*/\s*)?$", re.DOTALL)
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
    """ON DELETE / ON UPDATE CASCADE | SET NULL | SET DEFAULT: DuckDB does not read them, so the key stays and the action goes.
    Every key of a CREATE TABLE / ALTER TABLE is remembered (_STATE["fks"]) so that a later DELETE in the T-SQL tab can carry
    the action out itself (see "Referential actions" below), and the entry says which to keep for later Runs (fkActions)."""
    child = None
    if isinstance(tree, exp.Create) and tree.args.get("kind") == "TABLE" and isinstance(tree.this, exp.Schema):
        child = tree.this.this
        _remember_pk(tree)
        key = _key(child)
        _STATE["fks"] = [fk for fk in _STATE["fks"] if fk["child"] != key]  # the table is made anew: its old keys are gone
    elif isinstance(tree, exp.Alter) and isinstance(tree.this, exp.Table):
        child = tree.this
    for ref in tree.find_all(exp.Reference):
        options = ref.args.get("options") or []
        table = ref.this.this.name if isinstance(ref.this, exp.Schema) else ref.this.name
        actions = {"delete": "NO ACTION", "update": "NO ACTION"}
        for o in options:
            om = re.match(r"on\s+(delete|update)\s+(cascade|set\s+null|set\s+default|no\s+action)", str(o).strip(), re.IGNORECASE)
            if om:
                actions[om.group(1).lower()] = re.sub(r"\s+", " ", om.group(2).upper())
        if child is not None:
            _remember_fk(child, ref, actions)
        if not options:
            continue
        ref.set("options", [])
        for when in ("delete", "update"):
            action = actions[when].lower()
            if action == "no action":
                continue
            if when == "delete":
                does = {"cascade": "delete the rows that refer to it here as well", "set null": "set the key to NULL in the rows that refer to it here", "set default": "set the key to its default in the rows that refer to it here"}[action]
                notes.append(
                    f"ON DELETE {action.upper()}: DuckDB has no referential actions, so the foreign key itself is NO ACTION and Lab carries the action out. "
                    f"In a T-SQL tab, deleting a {table} row will {does}: Lab runs those statements itself before the DELETE, "
                    "down the whole chain of keys (see the DELETE's translation). Outside the T-SQL tab, and inside BEGIN TRAN … COMMIT, "
                    "the DELETE of a row that is still referred to is rejected instead."
                )
            elif action == "cascade":
                notes.append(f"ON UPDATE CASCADE left out, the foreign key stays (NO ACTION): DuckDB has no referential actions. In SQL Server changing a key in {table} would carry the change to the rows that refer to it here; in DuckDB an UPDATE of a key that rows here still refer to is rejected (Lab does not carry this one out).")
            else:
                notes.append(f"ON UPDATE {action.upper()}: DuckDB has no referential actions, so the foreign key itself is NO ACTION. In a T-SQL tab, before an UPDATE that changes a key in {table}, Lab sets the key of the rows that refer to it here to {'NULL' if action == 'set null' else 'its default'} itself.")


# ---- Referential actions: Lab carries out ON DELETE CASCADE / SET NULL / SET DEFAULT (T-SQL tab only) ----
# DuckDB's foreign keys only block. In the T-SQL tab (context "fks"), a DELETE of a table that other tables refer to with an
# action becomes several statements: the rows to delete are written down first (temporary tables, by rowid, down the chain),
# a key without an action that still refers to one of them stops everything before anything changes (SQL Server's message),
# then SET NULL / SET DEFAULT, then the child DELETEs deepest first, then the DELETE itself. Outside a transaction DuckDB takes
# that order; inside BEGIN TRAN it still sees the child rows deleted earlier in the transaction and rejects the parent.
CASCADE_DEPTH = 32  # SQL Server's nesting limit


def _remember_pk(tree):
    key = _key(tree.this.this)
    cols = []
    for item in tree.this.expressions:
        if isinstance(item, exp.ColumnDef) and any(isinstance(c.args.get("kind"), exp.PrimaryKeyColumnConstraint) for c in item.args.get("constraints") or []):
            cols.append(item.name)
        for pk in item.find_all(exp.PrimaryKey):
            cols.extend(c.name for c in pk.expressions)
    if cols:
        _STATE["pks"][key] = cols


def _remember_fk(child, ref, actions):
    """One foreign key of this script, as the T-SQL tab's DELETE needs it."""
    con = ref.parent
    while con is not None and not isinstance(con, (exp.ColumnDef, exp.ForeignKey)):
        con = con.parent
    if isinstance(con, exp.ColumnDef):
        cols = [con.name]
    elif isinstance(con, exp.ForeignKey):
        cols = [c.name for c in con.expressions]
    else:
        return
    named = ref.find_ancestor(exp.Constraint)
    parent = ref.this.this if isinstance(ref.this, exp.Schema) else ref.this
    if not isinstance(parent, exp.Table):
        return
    if not parent.args.get("db") and child.args.get("db") and child.db.lower() != "dbo":
        parent = exp.to_table(f"{child.db}.{parent.name}")  # DuckDB keys stay in one schema
    pcols = [c.name for c in ref.this.expressions] if isinstance(ref.this, exp.Schema) else []
    _STATE["fks"].append({
        "child": _key(child), "childSql": _plain(child), "columns": cols,
        "parent": _key(parent), "refColumns": pcols,
        "onDelete": actions["delete"], "onUpdate": actions["update"],
        "name": named.name if named is not None and named.name else None,
        "script": True,
    })


def _plain(table):
    """A table's DuckDB name without alias, dbo left out; a table of the current database is named with it."""
    t = exp.Table(this=table.this.copy(), db=table.args["db"].copy() if table.args.get("db") and table.db.lower() != "dbo" else None)
    if t.args.get("db") is None and _STATE["database"]:
        t.set("db", _current_identifier())
    return t.sql(dialect="duckdb")


def _fk_actions(source_fks):
    """fkActions of a statement: the keys it made, for the T-SQL tab to keep (see core/fkActions.ts)."""
    return [{k: fk[k] for k in ("childSql", "columns", "parent", "refColumns", "onDelete", "onUpdate", "name")} for fk in source_fks]


def _children(key):
    """The keys that refer to a table ('schema.table'): this script's first, then what the database holds."""
    mine = [fk for fk in _STATE["fks"] if fk["parent"] == key]
    made = {fk["child"] for fk in _STATE["fks"]}
    theirs = [fk for fk in _STATE["db_fks"] if fk["parent"] == key and fk["child"] not in made]
    return mine + theirs


def _parent_key(table):
    """The 'schema.table' a DELETE target names, looking where DuckDB looks (main, demo, exam) for a name without a schema."""
    key = _key(table)
    if table.args.get("db") or _home(table.name):
        return key
    known = {fk["parent"] for fk in _STATE["fks"] + _STATE["db_fks"]} | set(_STATE["pks"])
    for schema in _default_schemas():
        k = f"{schema}.{table.name.lower()}"
        if k in known:
            return k
    return key


def _ref_columns(fk):
    if fk["refColumns"]:
        return fk["refColumns"]
    return _STATE["pks"].get(fk["parent"]) or _STATE["db_pks"].get(fk["parent"]) or []


def _q(name):
    return exp.to_identifier(name).sql(dialect="duckdb")


def _sql_text(text):
    return "'" + text.replace("'", "''") + "'"


def _match(fk, snap):
    return " AND ".join(f"s.{_q(p)} = c.{_q(c)}" for c, p in zip(fk["columns"], _ref_columns(fk)))


def _shown(name):
    """The table's own name for a message: no schema, no quotes."""
    return name.split(".")[-1].strip('"')


def _snap():
    _STATE["snap"] += 1
    return f"__lab_cascade_{_STATE['snap']}"


def _cascade_delete(tree, notes):
    """(statements before, the DELETE to run, statements after) for a DELETE in the T-SQL tab; the DELETE as it was when
    no key with an action refers to its table."""
    if not _STATE["cascade"] or not isinstance(tree, exp.Delete) or not isinstance(tree.this, exp.Table):
        return [], tree, []
    target = tree.this
    root = _parent_key(target)
    if not any(fk["onDelete"] != "NO ACTION" for fk in _children(root)):
        return [], tree, []
    ref = target.alias_or_name
    src = target.copy()
    using = tree.args.get("using") or []
    sel = exp.select(exp.alias_(exp.column("rowid", table=ref), "__lab_rowid"), exp.column(exp.Star(), table=ref)).distinct()
    sel = sel.from_(src)
    for u in using:
        sel = sel.join(u.copy())
    if tree.args.get("where"):
        sel = sel.where(tree.args["where"].this.copy())
    first = _snap()
    snaps = [f"CREATE OR REPLACE TEMP TABLE {first} AS {sel.sql(dialect='duckdb')}"]
    by_table = {root: [first]}
    names = {root: target.name}
    guards, updates, deletes, done = [], [], [], []

    def visit(key, snap, path):
        if len(path) > CASCADE_DEPTH:
            raise Refused(f"More than {CASCADE_DEPTH} levels of ON DELETE CASCADE: Lab stops here, as SQL Server stops nesting at {CASCADE_DEPTH}. Nothing was deleted.")
        for fk in _children(key):
            if not _ref_columns(fk) or len(_ref_columns(fk)) != len(fk["columns"]):
                notes.append(f"The key from {fk['childSql']} to this table names no columns Lab could find, so its {fk['onDelete']} is not carried out.")
                continue
            action = fk["onDelete"]
            child = fk["childSql"]
            cond = f"EXISTS (SELECT 1 FROM {snap} AS s WHERE {_match(fk, snap)})"
            if action == "CASCADE":
                if fk["child"] in path:
                    chain = " → ".join([names.get(p, _shown(p)) for p in path] + [_shown(fk["childSql"])])
                    raise Refused(f"The ON DELETE CASCADE keys go round in a circle ({chain}). SQL Server refuses such keys when the table is made (error 1785, \"may cause cycles or multiple cascade paths\"), so this DELETE has no SQL Server answer: Lab ran nothing. Make one of the keys NO ACTION.")
                s2 = _snap()
                snaps.append(f"CREATE OR REPLACE TEMP TABLE {s2} AS SELECT DISTINCT c.rowid AS __lab_rowid, c.* FROM {child} AS c WHERE {cond}")
                by_table.setdefault(fk["child"], []).append(s2)
                names[fk["child"]] = _shown(fk["childSql"])
                visit(fk["child"], s2, path + [fk["child"]])
                deletes.append(f"DELETE FROM {child} WHERE rowid IN (SELECT __lab_rowid FROM {s2})")
                done.append(f"{_shown(child)}: rows deleted (CASCADE)")
            elif action in ("SET NULL", "SET DEFAULT"):
                value = "NULL" if action == "SET NULL" else "DEFAULT"
                sets = ", ".join(f"{_q(c)} = {value}" for c in fk["columns"])
                updates.append(f"UPDATE {child} AS c SET {sets} WHERE {cond}")
                done.append(f"{_shown(child)}: {', '.join(fk['columns'])} set to {value} ({action})")
            else:
                guards.append((fk, snap))

    visit(root, first, [root])
    checks = []
    for fk, snap in guards:
        cond = f"EXISTS (SELECT 1 FROM {snap} AS s WHERE {_match(fk, snap)})"
        spared = "".join(f" AND c.rowid NOT IN (SELECT __lab_rowid FROM {s})" for s in by_table.get(fk["child"], []))
        name = fk.get("name") or f"FK_{_shown(fk['childSql'])}_{_shown(fk['parent']).upper()}"
        msg = (f"The DELETE statement conflicted with the REFERENCE constraint \"{name}\". The conflict occurred in table \"dbo.{_shown(fk['childSql'])}\", "
               f"column '{fk['columns'][0]}'. The statement has been terminated. (Lab checked this before changing anything: no row was deleted.)")
        checks.append(f"SELECT error({_sql_text(msg)}) FROM {fk['childSql']} AS c WHERE {cond}{spared} LIMIT 1")
    plain = target.copy()
    plain.set("alias", None)
    main = exp.Delete(this=plain, where=exp.Where(this=exp.In(this=exp.column("rowid"), query=exp.Subquery(this=exp.select("__lab_rowid").from_(first)))))
    drops = [f"DROP TABLE IF EXISTS {s}" for s in [first] + [x for k, v in by_table.items() if k != root for x in v] + [x for x in by_table.get(root, [])[1:]]]
    drops = list(dict.fromkeys(drops))
    notes.append(
        "ON DELETE actions carried out by Lab (DuckDB has none): the rows to delete are written down first, a key without an action that still "
        "refers to one of them stops everything before any change, then " + "; ".join(done) + ", then this DELETE. SQL Server does it in one statement; "
        "here each part runs on its own, and the row count shown is this table's rows only."
    )
    if _STATE["tran"]:
        notes.append("Inside BEGIN TRAN DuckDB still sees the child rows deleted earlier in the same transaction and rejects the parent's DELETE with a foreign key error. Run this DELETE outside a transaction (end it with COMMIT or ROLLBACK first).")
    return snaps + checks + updates + deletes, main, drops


def _cascade_update(tree, notes):
    """ON UPDATE SET NULL / SET DEFAULT before an UPDATE that changes a referenced key; a note for ON UPDATE CASCADE."""
    if not _STATE["cascade"] or not isinstance(tree, exp.Update) or not isinstance(tree.this, exp.Table):
        return []
    target = tree.this
    root = _parent_key(target)
    changed = {eq.this.name.lower() for eq in tree.expressions if isinstance(eq, exp.EQ) and isinstance(eq.this, exp.Column)}
    hit = [fk for fk in _children(root) if fk["onUpdate"] != "NO ACTION" and changed & {c.lower() for c in _ref_columns(fk)}]
    if not hit:
        return []
    out = []
    ref = target.alias_or_name
    sel = exp.select(exp.column(exp.Star(), table=ref)).distinct().from_(target.copy())
    f = tree.args.get("from_")
    if f is not None:
        sel = sel.join(f.this.copy())
    if tree.args.get("where"):
        sel = sel.where(tree.args["where"].this.copy())
    snap = None
    for fk in hit:
        if fk["onUpdate"] == "CASCADE":
            notes.append(f"ON UPDATE CASCADE from {fk['childSql']} is not carried out: DuckDB cannot change a key that rows still refer to, so this UPDATE is rejected where SQL Server would change {fk['childSql']} too.")
            continue
        if snap is None:
            snap = _snap()
            out.append(f"CREATE OR REPLACE TEMP TABLE {snap} AS {sel.sql(dialect='duckdb')}")
        value = "NULL" if fk["onUpdate"] == "SET NULL" else "DEFAULT"
        sets = ", ".join(f"{_q(c)} = {value}" for c in fk["columns"])
        out.append(f"UPDATE {fk['childSql']} AS c SET {sets} WHERE EXISTS (SELECT 1 FROM {snap} AS s WHERE {_match(fk, snap)})")
        notes.append(f"ON UPDATE {fk['onUpdate']} carried out by Lab: before this UPDATE, the rows of {fk['childSql']} that refer to the changed keys get {value}.")
    return out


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
    """Text for sure: a string (N'…' too), a || already made, a CAST / CONVERT to a text type (a text @variable is one)."""
    if isinstance(node, exp.Paren):
        return _is_text(node.this)
    if isinstance(node, (exp.Cast, exp.TryCast)):
        return isinstance(node.to, exp.DataType) and node.to.this in TEXT_TYPES
    return (isinstance(node, exp.Literal) and node.is_string) or isinstance(node, (exp.DPipe, exp.National))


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
    key = _key(tree.this.this)
    _STATE["seqs"][key] = None
    _STATE["tables"][key] = {c.name.lower(): _dt_kind(c.args.get("kind")) for c in tree.this.expressions if isinstance(c, exp.ColumnDef)}
    # The table is made anew: what the database knew about its IDENTITY is out of date.
    _STATE["identity"][key] = None
    columns = [c for c in tree.this.expressions if isinstance(c, exp.ColumnDef)]
    for col in columns:
        if any(isinstance(c.args.get("kind"), IDENTITY) for c in col.args.get("constraints") or []):
            others = [c.name for c in columns if c is not col and not any(isinstance(k.args.get("kind"), exp.ComputedColumnConstraint) for k in c.args.get("constraints") or [])]
            _STATE["identity"][key] = {"column": col.name, "others": others}
    for col in tree.find_all(exp.ColumnDef):
        for c in list(col.args.get("constraints") or []):
            kind = c.args.get("kind")
            if not isinstance(kind, IDENTITY):
                continue
            # Next to its table (exam.loans → exam.loans_loan_id_seq): dropping the schema takes it along, and
            # SCOPE_IDENTITY() / IDENT_CURRENT() find it in the table's schema. dbo. means the default schema here.
            owner = tree.this.this.args.get("db")
            prefix = f"{owner.sql(dialect='duckdb')}." if owner is not None and owner.name.lower() != "dbo" and not tree.this.this.args.get("catalog") else ""
            if not prefix and _STATE["database"]:
                prefix = f"{_current_identifier().sql(dialect='duckdb')}."
            seq = f"{prefix}{table}_{col.name}_seq"
            _STATE["seqs"][key] = (seq, col.name.lower())
            generated = isinstance(kind, exp.GeneratedAsIdentityColumnConstraint)
            start = kind.args.get("start") if generated else None
            step = kind.args.get("increment") if generated else None
            if (start is None or start.name == "1") and (step is None or step.name == "1"):
                # The table, as the translated script names it (dbo. is left out as in _fix).
                name = tree.this.this.copy()
                if name.args.get("db") and name.db.lower() == "dbo" and not name.args.get("catalog"):
                    name.set("db", None)
                if not name.args.get("db") and _STATE["database"]:
                    name.set("db", _current_identifier())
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
    # dbo.orders: the user's tables live in DuckDB's main schema (or the current database's, on the search path).
    for t in tree.find_all(exp.Table):
        if t.args.get("db") and t.db.lower() == "dbo" and not t.args.get("catalog"):
            t.set("db", None)
    _drops_stay_home(tree)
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
    if plain_avg and not _STATE["ints"]:
        notes.append(_avg_note(plain_avg[0]))
    if isinstance(tree, exp.TruncateTable):
        notes.append("TRUNCATE TABLE empties the table as in SQL Server, but an IDENTITY column does not start again at 1: here its sequence goes on from the last id.")
    # dbo.MinutesOnStage(x): a function made here is a MACRO in DuckDB's main schema, called without dbo.
    for d in list(tree.find_all(exp.Dot)):
        if isinstance(d.this, exp.Identifier) and d.this.name.lower() == "dbo" and isinstance(d.expression, exp.Anonymous):
            d.replace(d.expression)
    return tree


def _avg_note(col):
    return f"AVG({col}): if {col} is an integer column, SQL Server returns an integer (73, not 73.33) and DuckDB returns the decimal. Write AVG({col} * 1.0) to get the decimal in both."


# A statement starting a line: T-SQL scripts often leave out the semicolons.
STARTS = re.compile(r"^(?=(?:SELECT|INSERT|UPDATE|DELETE|MERGE|CREATE|DROP|ALTER|TRUNCATE|WITH|DECLARE|SET|EXEC|EXECUTE|PRINT|IF|BEGIN|COMMIT|ROLLBACK)\b)", re.IGNORECASE | re.MULTILINE)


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
    """(text without leading CREATE DATABASE / USE lines, [(keywords, name, the rest of the line)] of those)."""
    names = []
    while True:
        m = _DATABASE_LINE.match(text)
        if not m or (m.group(2).lower() == "use" and not _ONLY_COMMENT.match(m.group(4) or "")):
            return text, names
        names.append((m.group(2), m.group(3).strip("[]\""), m.group(4) or ""))
        text = m.group(1) + text[m.end():]


def _database_entries(dbs, at):
    """The T-SQL tab: one entry per CREATE DATABASE / DROP DATABASE / USE, which Lab runs itself, and what the
    rest of the script is translated with (the current database, the databases there are)."""
    out = []
    for kw, name, rest in dbs:
        words = kw.lower().split()
        op = words[0]
        names = [name]
        if op == "drop":
            while True:
                more = _MORE_NAMES.match(rest)
                if not more:
                    break
                names.append(more.group(1).strip("[]\""))
                rest = rest[more.end():]
        for n in names:
            key = n.lower()
            if op == "create":
                _STATE["databases"].setdefault(key, n)
                note = f"CREATE DATABASE {n}: in Lab a database is a schema of its own, so its tables, procedures and triggers are apart from every other database's."
            elif op == "drop":
                _STATE["databases"].pop(key, None)
                if (_STATE["database"] or "").lower() == key:
                    _STATE["database"] = None
                note = f"DROP DATABASE {n}: Lab drops the database's schema with everything in it."
            else:
                _STATE["database"] = None if key in _SYSTEM_DATABASES else _STATE["databases"].get(key, n)
                note = f"USE {n}: names without a database are looked up in {n} from here on, in this tab." if _STATE["database"] else f"USE {n}: back to the default database (Lab's own tables)."
            shown = n.replace("'", "''")
            guard = ", 'if exists'" if len(words) > 2 else ""
            entry = {"source": f"{kw} {n}", "at": at, "target": f"LAB_DATABASE('{op}', '{shown}'{guard})", "notes": [note], "error": None}
            if op != "drop":
                entry["database"] = n
            out.append(entry)
    return out


_SYSTEM_DATABASES = ("master", "tempdb", "model", "msdb", "main")


def _three_part(tree):
    """db.dbo.table in the T-SQL tab: the table of that database's schema. Returns the SQL that raises SQL Server's
    error when there is no such database."""
    for t in tree.find_all(exp.Table):
        cat = t.args.get("catalog")
        if not cat:
            continue
        # exam.dbo.books: the practice library is the database "exam" (its tables sit in DuckDB's schema exam, found on
        # the search path), unless the user made a database of that name.
        if cat.name.lower() == "exam" and "exam" not in _STATE["databases"] and t.db.lower() in ("", "dbo"):
            t.set("db", None)
            t.set("catalog", None)
            continue
        if not _STATE["databases_on"]:
            # Outside the T-SQL tab there is one database: another one's name is SQL Server's own error, not DuckDB's "Catalog does not exist".
            if t.db.lower() in ("", "dbo"):
                shown = ".".join(x for x in (cat.name, t.db, t.name) if x).replace("'", "''")
                return f"SELECT error('Msg 208: Invalid object name ''{shown}''.')"
            continue
        found =_STATE["databases"].get(cat.name.lower())
        if found is None or t.db.lower() not in ("", "dbo"):
            shown = ".".join(x for x in (cat.name, t.db, t.name) if x).replace("'", "''")
            return f"SELECT error('Msg 208: Invalid object name ''{shown}''.')"
        t.set("db", exp.to_identifier(found, quoted=not found.isidentifier()))
        t.set("catalog", None)
    return None


def _home_schema(tree):
    """The exam page (context "home"): its library is the database's dbo, so dbo.x is the schema's x, and a table or view
    made without a schema (or with dbo) goes there too, where Restore tables drops it. Elsewhere dbo is left out."""
    home = _STATE["home"]
    if not home:
        return
    ident = exp.to_identifier(home)
    for t in tree.find_all(exp.Table):
        if t.args.get("db") and t.db.lower() == "dbo" and not t.args.get("catalog"):
            t.set("db", ident.copy())
    made = []
    if isinstance(tree, exp.Create) and str(tree.args.get("kind") or "").upper() in ("TABLE", "VIEW"):
        made.append(tree.this.this if isinstance(tree.this, exp.Schema) else tree.this)
    # SELECT … INTO new_table
    made.extend(i.this for i in tree.find_all(exp.Into))
    for target in made:
        if isinstance(target, exp.Table) and not target.args.get("db") and not target.args.get("catalog"):
            name = target.name
            if not (name.startswith("#") or name.startswith("__lab_") or target.this.args.get("temporary") or (target.args.get("this") and target.parent and target.parent.args.get("temporary"))):
                target.set("db", ident.copy())


def _drops_stay_home(tree):
    """DROP TABLE t inside a database: DuckDB would go on to main's t when the database has none."""
    if not _STATE["database"] or not isinstance(tree, exp.Drop) or str(tree.args.get("kind") or "").upper() not in ("TABLE", "VIEW", "SEQUENCE", "INDEX"):
        return
    for t in tree.find_all(exp.Table):
        ident = t.this
        temporary = isinstance(ident, exp.Identifier) and (ident.args.get("temporary") or ident.args.get("global_") or ident.name.startswith("#"))
        if not t.args.get("db") and not temporary and not t.name.startswith("__lab_") and ident is not None:
            t.set("db", _current_identifier())


def _current_identifier():
    name = _STATE["database"]
    return exp.to_identifier(name, quoted=not name.isidentifier())


_PLAIN_DROP = re.compile(r"^(DROP (?:TABLE|VIEW|INDEX) IF EXISTS )(\[[^\]]+\]|\"[^\"]+\"|[\w$]+)$")


_TRAN = re.compile(r"(?:\s|--[^\n]*|/\*.*?\*/)*(begin\s+(?:tran|transaction)\b|commit\b|rollback\b)", re.IGNORECASE | re.DOTALL)


def translate(script, pretty_multiline=True, context=None):
    """[{source, at, target, notes, error, database?}] per statement; target is None when it could not be read.
    context (the T-SQL tab passes it): {"ints": True, "columns": {"schema.table": {"column": "INTEGER"}}} turns on
    SQL Server's integer arithmetic (7 / 2 = 3, AVG of an integer column is an integer) for the column types given."""
    _reset(context)
    result = []
    for source, at, batch in _statements(script):
        _STATE["batch"] = batch
        head = _TRAN.match(source)
        if head:
            _STATE["tran"] = head.group(1).lower().startswith("begin")
        whole = source.strip()
        text, dbs = _peel_databases(whole)
        text, identity_lines = _IDENTITY_LINE.subn("", text)
        proc_text = None
        if _powerdesigner(text.strip()) is None:
            p = _proc_start(text)
            if p is not None:
                text, proc_text = text[:p], text[p:]
        text, skipped = _skip_lines(text)
        front = ([_IDENTITY_NOTE] if identity_lines else []) + skipped
        first = len(result)
        note = None
        if dbs and _STATE["databases_on"]:
            result.extend(_database_entries(dbs, at + max(0, source.find(whole))))
            first = len(result)
            dbs = []
        if dbs:
            kw, name = dbs[-1][:2]
            note = f"Lab has one database, so {kw.upper()} {name} is left out. Its nearest thing is a dataset: when a script makes tables, Lab offers {name} as the dataset's name."
            if kw.lower().startswith("drop"):
                note = f"Lab has one database, so {kw.upper()} {name} is left out. Running the script again replaces its tables: the script's own DROP TABLE lines do that."
        if _has_code(text):
            result.extend(_translate_one(text.strip(), at + max(0, source.find(text.strip())), pretty_multiline))
        elif front or dbs:
            shown = whole
            if proc_text is not None and whole.find(proc_text.strip()) > 0:
                shown = whole[: whole.find(proc_text.strip())].strip()
            result.append({"source": shown, "at": at + max(0, source.find(whole)), "target": "", "notes": [], "error": None})
        if len(result) > first:
            result[first]["notes"] = front + result[first]["notes"]
            if dbs:
                named = [d for d in dbs if not d[0].lower().startswith("drop")]
                if named:
                    result[first]["database"] = named[-1][1]
                result[first]["notes"] = [note] + result[first]["notes"]
        if proc_text is not None and _has_code(proc_text):
            shown = proc_text.strip()
            result.append(_procedural(shown, at + max(0, source.find(shown))))
    return result


def _translate_one(text, at, pretty_multiline):
    result = []
    for source, at in [(text, at)]:
        _handler.items = []
        special = _powerdesigner(text) or _create_type(text)
        if special:
            target = special[0]
            drop = _PLAIN_DROP.match(target)
            if drop and _STATE["database"]:
                target = f"{drop.group(1)}{_current_identifier().sql(dialect='duckdb')}.{drop.group(2)}"
            result.append({"source": text, "at": at, "target": target, "notes": special[1], "error": None})
            continue
        readable, clustered_notes = _without_clustered(text)
        readable = _DELETE_FROM_FROM.sub(r"\1", readable)
        top = re.match(r"\s*(delete|update)\s+top\b", _COMMENTS.sub("", readable), re.IGNORECASE)
        if top:
            what = top.group(1).upper()
            result.append({"source": text, "at": at, "target": None, "notes": [], "error": f"{what} TOP (n) is not translated: DuckDB's {what} has no TOP, and SQL Server picks those n rows in no set order. Name the rows by key instead, e.g. {what} … WHERE id IN (SELECT TOP (n) id FROM … ORDER BY …).", "refused": True})
            continue
        readable, altered_view = _ALTER_VIEW.subn(r"\1CREATE OR ALTER\2", readable)
        readable, view_notes = _view_options(readable)
        clustered_notes = clustered_notes + view_notes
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
            skipped = refused = False
            if len(parsed) > 1:
                _handler.items = []
            fks_before = len(_STATE["fks"])
            try:
                pretty = pretty_multiline and "\n" in piece
                identity = []
                before = [seq for t in trees for seq in _sequences(t, notes, identity)]
                sqls = [_duckdb_sql(t, notes, pretty) for t in trees]
                skipped = any(q is None for q in sqls)
                target = ";\n".join(before + [q for q in sqls if q])
                target = re.sub(rf"CONSTRAINT\s+{UNNAMED}\s+", "", target)
                if altered_view:
                    target = _must_exist(target)
                error = None
            except Exception as e:
                target, error = None, str(e)
                refused = isinstance(e, Refused)
            notes = list(dict.fromkeys([_note(n) for n in _handler.items] + notes))
            if target is not None and not target.strip() and not skipped:  # EXEC: nothing left to run
                target, error = None, notes.pop(0) if notes else "This statement has no DuckDB counterpart."
            # The statement as written, not as it was made readable for sqlglot.
            shown = text if piece == readable else re.sub(rf"CONSTRAINT\s+{UNNAMED}\s+", "", piece)
            entry = {"source": shown, "at": at + max(0, source.find(shown)), "target": target, "notes": notes, "error": error}
            if refused:
                entry["refused"] = True
            if error is None and identity:
                entry["identity"] = identity
            made = [fk for fk in _STATE["fks"][fks_before:] if fk.get("script")]
            if error is None and _STATE["cascade"] and made:
                entry["fkActions"] = _fk_actions(made)
            result.append(entry)
    return result


# ALTER VIEW v AS …: DuckDB has no such statement. It is read as CREATE OR ALTER VIEW, after a look at the view that
# fails when there is none to alter, as SQL Server does.
_ALTER_VIEW = re.compile(r"^((?:\s|--[^\n]*\n|/\*.*?\*/)*)alter(\s+view\b)", re.IGNORECASE | re.DOTALL)
_REPLACED_VIEW = re.compile(r'CREATE OR REPLACE VIEW\s+((?:"(?:[^"]|"")*"|[\w$]+)(?:\.(?:"(?:[^"]|"")*"|[\w$]+))*)')


# CREATE [OR ALTER] VIEW v WITH SCHEMABINDING | ENCRYPTION | VIEW_METADATA AS …: sqlglot cannot read the WITH list; the
# options are left out, with a note on what Lab does not do.
_VIEW_OPTIONS = re.compile(
    rf"^((?:\s|--[^\n]*\n|/\*.*?\*/)*create(?:\s+or\s+alter)?\s+view\s+{_NAME}(?:\s*\.\s*{_NAME})*)\s+with\s+((?:schemabinding|encryption|view_metadata)(?:\s*,\s*(?:schemabinding|encryption|view_metadata))*)\s+(as\b)",
    re.IGNORECASE | re.DOTALL,
)


def _view_options(text):
    found = _VIEW_OPTIONS.match(text)
    if not found:
        return text, []
    options = {o.strip().upper() for o in found.group(2).split(",")}
    notes = []
    if "SCHEMABINDING" in options:
        notes.append("WITH SCHEMABINDING is left out: the view is created, but Lab does not stop you from dropping or changing a table it uses (SQL Server refuses that, Msg 3729 or 5074).")
    if "ENCRYPTION" in options:
        notes.append("WITH ENCRYPTION is left out: Lab keeps the view's definition readable.")
    if "VIEW_METADATA" in options:
        notes.append("WITH VIEW_METADATA is left out: it changes what client libraries are told about the view, which Lab does not have.")
    return found.group(1) + " " + found.group(3) + text[found.end():], notes


def _must_exist(target):
    view = _REPLACED_VIEW.search(target)
    return f"SELECT * FROM {view.group(1)} LIMIT 0;\n{target}" if view else target


def _duckdb_sql(tree, notes, pretty):
    """The DuckDB SQL of one statement; None when it is left out on purpose (a note says why).
    Raises with the message to show when the statement cannot run here."""
    drop = _drop_constraints(tree, notes)
    if drop is not None:
        return drop
    missing = _three_part(tree)
    if missing:
        return missing
    _home_schema(tree)
    _identity_functions(tree, notes)
    _database_id(tree, notes)
    tree = _variables(tree)
    _refuse_variables(tree)
    tree = _fix(tree, notes)
    tree = _ci_like(tree)
    tree = _local_now(tree)
    _altered_columns(tree)
    wrong = _identity_insert(tree, notes)
    if wrong:
        return wrong
    _top(tree, notes)
    _ints(tree, notes)
    _divide_by_zero(tree)
    if _index(tree, notes) is None:
        return None
    ci_after = _ci_unique(tree, notes)
    tree = _delete_join(tree, notes)
    _update_join(tree, notes)
    if isinstance(tree, exp.Insert):
        _remember_insert(tree)
    if isinstance(tree, exp.Drop) and str(tree.args.get("kind") or "").upper() == "TABLE" and isinstance(tree.this, exp.Table):
        gone = _key(tree.this)
        _STATE["fks"] = [fk for fk in _STATE["fks"] if gone not in (fk["child"], fk["parent"])]
        _STATE["db_fks"] = [fk for fk in _STATE["db_fks"] if gone not in (fk["child"], fk["parent"])]
    before, tree, after = _cascade_delete(tree, notes)
    before = before + _cascade_update(tree, notes)
    sql = tree.sql(dialect="duckdb", pretty=pretty, unsupported_level=ErrorLevel.WARN)
    return ";\n".join(before + [sql] + after + ci_after)


def _ci_like(tree):
    """Case-insensitive text (context ci: the T-SQL tab, where the page runs DuckDB with default_collation NOCASE): LIKE and
    CHARINDEX are what that setting leaves alone, so LIKE becomes ILIKE and CHARINDEX looks in lower case (SQL Server's
    default collation ignores case)."""
    if not _STATE["ci"]:
        return tree

    def swap(node):
        if isinstance(node, exp.Like):
            like = exp.ILike(this=node.this, expression=node.expression)
            return exp.Not(this=like) if node.args.get("negate") else like
        if isinstance(node, exp.StrPosition) and node.this is not None and node.args.get("substr") is not None:
            # CHARINDEX('NA', 'Ana') is 2 in SQL Server.
            node.set("this", exp.Lower(this=node.this.copy()))
            node.set("substr", exp.Lower(this=node.args["substr"].copy()))
        return node

    return tree.transform(swap)


def _is_text_column_type(name):
    n = str(name or "").upper()
    return n.startswith(("VARCHAR", "CHAR", "TEXT", "STRING", "BPCHAR", "NVARCHAR", "NCHAR"))


def _ci_unique(tree, notes):
    """UNIQUE and PRIMARY KEY over text: SQL Server's default collation sees 'Ana' and 'ana' as the same key, DuckDB's
    constraint indexes compare bytes. After CREATE TABLE a unique index on lower(column) makes the second one a duplicate
    (the key itself stays); a CREATE UNIQUE INDEX over text columns indexes lower(column). [] when nothing applies."""
    if not _STATE["ci"] or not isinstance(tree, exp.Create):
        return []
    kind = str(tree.args.get("kind") or "").upper()
    if kind == "INDEX":
        params = tree.this.args.get("params") if isinstance(tree.this, exp.Index) else None
        table = tree.this.args.get("table") if isinstance(tree.this, exp.Index) else None
        if not tree.args.get("unique") or params is None or not isinstance(table, exp.Table):
            return []
        types = _STATE["ctypes"].get(_key(table), {})
        for i, c in enumerate(list(params.args.get("columns") or [])):
            col = c.this if isinstance(c, exp.Ordered) else c
            if isinstance(col, exp.Column) and _is_text_column_type(types.get(col.name.lower())):
                col.replace(exp.Lower(this=col.copy()))
        return []
    if kind != "TABLE" or not isinstance(tree.this, exp.Schema) or not isinstance(tree.this.this, exp.Table):
        return []
    table = tree.this.this
    types = {}
    groups = []
    for item in tree.this.expressions:
        if isinstance(item, exp.ColumnDef):
            types[item.name.lower()] = _is_text_column_type(item.args.get("kind").sql(dialect="duckdb")) if isinstance(item.args.get("kind"), exp.DataType) else False
            kinds = [c.args.get("kind") for c in item.args.get("constraints") or []]
            if any(isinstance(k, (exp.UniqueColumnConstraint, exp.PrimaryKeyColumnConstraint)) for k in kinds):
                groups.append([item.name.lower()])
    for item in tree.this.expressions:
        for pk in item.find_all(exp.PrimaryKey):
            groups.append([(c.this if isinstance(c, exp.Ordered) else c).name.lower() for c in pk.expressions])
        if isinstance(item, exp.Constraint):
            for u in item.find_all(exp.UniqueColumnConstraint):
                if isinstance(u.this, exp.Schema):
                    groups.append([(c.this if isinstance(c, exp.Ordered) else c).name.lower() for c in u.this.expressions])
    out = []
    seen = set()
    table_sql = table.sql(dialect="duckdb")
    for g in groups:
        if tuple(g) in seen or not any(types.get(c) for c in g):
            continue
        seen.add(tuple(g))
        cols = ", ".join((f"lower({exp.to_identifier(c).sql(dialect='duckdb')})" if types.get(c) else exp.to_identifier(c).sql(dialect="duckdb")) for c in g)
        name = re.sub(r"\W", "_", f"__lab_ci_{table.name}_{'_'.join(g)}")
        out.append(f'CREATE UNIQUE INDEX IF NOT EXISTS "{name}" ON {table_sql} ({cols})')
    if out:
        notes.append("A UNIQUE / PRIMARY KEY over text also gets a unique index on lower(column): SQL Server's default collation treats 'Ana' and 'ana' as the same key, DuckDB's key compares bytes.")
    return out


def _local_now(tree):
    """GETDATE(), SYSDATETIME(), CURRENT_TIMESTAMP: DuckDB's has a time zone, and no DATEADD (+ INTERVAL) or cast to
    DATE works on that without more. SQL Server's datetime has none, so it becomes a plain TIMESTAMP."""

    def swap(node):
        if not isinstance(node, exp.CurrentTimestamp):
            return node
        return exp.Cast(this=node.copy(), to=exp.DataType.build("timestamp", dialect="duckdb"))

    return tree.transform(swap)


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


# ---- What the translation remembers across the statements of one script (reset by translate()) ----
_STATE = {"ints": False, "columns": {}, "tables": {}, "seqs": {}, "batch": 0, "last_insert": None, "params": {}, "table_macros": set(),
          "cascade": False, "fks": [], "db_fks": [], "pks": {}, "db_pks": {}, "snap": 0, "tran": False, "vars": None, "identity": {},
          "databases_on": False, "databases": {}, "database": None, "home": None}


def _reset(context):
    context = context or {}
    _STATE.update(
        ints=bool(context.get("ints")),
        columns={k.lower(): {c.lower(): _type_kind(t) for c, t in v.items()} for k, v in (context.get("columns") or {}).items()},
        tables={},
        seqs={},
        batch=0,
        last_insert=None,
        params={},
        table_macros=set(),
        cascade="fks" in context,
        fks=[],
        db_fks=[_db_fk(fk) for fk in context.get("fks") or []],
        pks={},
        db_pks={k.lower(): v for k, v in (context.get("pks") or {}).items()},
        snap=0,
        tran=bool(context.get("inTransaction")),
        vars=context.get("vars"),
        identity={k.lower(): v for k, v in (context.get("identity") or {}).items()},
        ci=bool(context.get("ci")),
        ctypes={k.lower(): {c.lower(): str(t).upper() for c, t in v.items()} for k, v in (context.get("columns") or {}).items()},
        databases_on="databases" in context,
        databases={n.lower(): n for n in context.get("databases") or []},
        database=context.get("database"),
        home=context.get("home"),
    )


def _db_fk(fk):
    """A key the database holds (from the T-SQL tab: core/fkActions.ts)."""
    child = fk["child"].lower()
    schema, name = child.split(".", 1)
    return {
        "child": child, "childSql": fk.get("childSql") or (_q(name) if schema == "main" else f"{_q(schema)}.{_q(name)}"),
        "columns": fk.get("columns") or [], "parent": fk["parent"].lower(), "refColumns": fk.get("refColumns") or [],
        "onDelete": fk.get("onDelete") or "NO ACTION", "onUpdate": fk.get("onUpdate") or "NO ACTION", "name": fk.get("name"),
    }


def _home(name):
    """The default schema that has a table of this name, looked for in DuckDB's order; None when none is known."""
    for schema in _default_schemas():
        k = f"{schema}.{name.lower()}"
        if k in _STATE["tables"] or k in _STATE["columns"]:
            return schema
    return None


def _key(table):
    """'main.books' for a Table node. No schema (or dbo) is the current database after USE; else the default schema
    that has the table (exam.books for a bare books); else main, which is also where a CREATE puts a new one."""
    db = table.db.lower() if isinstance(table, exp.Table) else ""
    if db in ("", "dbo"):
        created = isinstance(table.parent, exp.Create) or (isinstance(table.parent, exp.Schema) and isinstance(table.parent.parent, exp.Create))
        db = (_STATE["database"] or (None if created else _home(table.name)) or "main").lower()
    return f"{db}.{table.name.lower()}"


def _default_schemas():
    """Where DuckDB looks for a name without a schema."""
    return (_STATE["database"].lower(),) if _STATE["database"] else ("main", "demo", "exam")


INT_KINDS = ("INTEGER", "BIGINT")


def _type_kind(name):
    """INTEGER / BIGINT / other for a DuckDB type name (from the catalog)."""
    n = str(name or "").upper()
    if n in ("BIGINT", "HUGEINT", "UBIGINT", "UHUGEINT", "INT8", "LONG"):
        return "BIGINT"
    if n in ("INTEGER", "INT", "INT4", "SMALLINT", "INT2", "TINYINT", "INT1", "UINTEGER", "USMALLINT", "UTINYINT"):
        return "INTEGER"
    return "other"


def _dt_kind(dt):
    if not isinstance(dt, exp.DataType):
        return None
    if dt.this == exp.DataType.Type.BIGINT:
        return "BIGINT"
    if dt.this in (exp.DataType.Type.INT, exp.DataType.Type.SMALLINT, exp.DataType.Type.TINYINT, exp.DataType.Type.MEDIUMINT, exp.DataType.Type.UTINYINT):
        return "INTEGER"
    return "other"


class Refused(ValueError):
    """Valid T-SQL that Lab will not run: the message says why (and what to do instead). Entries get "refused": True."""


# ---- Procedural T-SQL: DuckDB has no procedures, triggers or variables ----
_WHERE = "Practise this part in SQL Server: SQL Server Express or Developer edition (both free), SQL Server in Docker, or the Azure SQL free tier."
_NO_PROC = "Lab runs on DuckDB, which has no stored procedures, triggers or variables"
# A line that starts procedural T-SQL (comments are blanked first). PRINT of a plain text and SET NOCOUNT are not
# here: _skip_lines leaves them out with a note.
_PROC_LINE = re.compile(
    r"^[ \t]*(?:declare\b|set\s+@|if\b|while\b|print\b(?![ \t]+N?'(?:[^'\n]|'')*'[ \t]*;?[ \t]*$)|break\b|continue\b|return\b|throw\b|raiserror\b|exec(?:ute)?\b"
    r"|begin\s+(?:try|catch)\b|(?:create|alter)\s+(?:or\s+alter\s+)?(?:proc|procedure|function|trigger)\b|drop\s+(?:proc|procedure|function|trigger)\b"
    r"|(?:enable|disable)\s+trigger\b|select\s+@\w+\s*[-+*/]?=)",
    re.IGNORECASE | re.MULTILINE,
)
# Words that start procedural T-SQL only at the start of a statement (inside one, ELSE and END belong to CASE).
_PROC_HEAD = re.compile(r"\A\s*(?:else\b|end\b|begin\b(?!\s+(?:tran|transaction|distributed)\b)(?!\s*;?\s*\Z))", re.IGNORECASE)
_SKIP_LINE = re.compile(
    r"^[ \t]*(?:set[ \t]+(nocount|ansi_nulls|quoted_identifier|xact_abort|ansi_padding|ansi_warnings|arithabort)[ \t]+(?:on|off)|(print)[ \t]+N?'(?:[^'\n]|'')*')[ \t]*;?[ \t]*(?:\r?\n|\Z)",
    re.IGNORECASE | re.MULTILINE,
)
_SKIP_NOTES = {
    "nocount": "SET NOCOUNT left out: in SQL Server it only hides the “(n rows affected)” messages.",
    "xact_abort": "SET XACT_ABORT left out: in Lab a failed statement stops the script, and a transaction left open by it is rolled back.",
    "print": "PRINT left out: SQL Server shows its text in the Messages tab; DuckDB has no messages (SELECT 'text' shows it as a result).",
}


def _blank_comments(text):
    return _COMMENTS.sub(lambda m: re.sub(r"[^\n]", " ", m.group()), text)


def _proc_start(text):
    """Where procedural T-SQL starts in text (an offset), or None."""
    code = _blank_comments(text)
    if _PROC_HEAD.match(code):
        return 0
    m = _PROC_LINE.search(code)
    return m.start() if m else None


def _skip_lines(text):
    """(text without SET NOCOUNT / ANSI_NULLS … ON and PRINT 'text' lines, a note for each kind left out)."""
    notes = []

    def drop(m):
        kind = (m.group(1) or m.group(2)).lower()
        note = _SKIP_NOTES.get(kind, f"SET {kind.upper()} left out: SSMS writes it at the top of a script; DuckDB has no such setting and always works this way.")
        if note not in notes:
            notes.append(note)
        return ""

    return _SKIP_LINE.sub(drop, text), notes


def _procedural(text, at):
    """The entry for a piece of procedural T-SQL: a MACRO for a one-expression function, a DROP that has a
    counterpart, otherwise an error that says why it cannot run here and where to practise it."""
    code = _COMMENTS.sub("", text).strip()
    for answer in (_macro(code), _drop_routine(code)):
        if answer:
            return {"source": text, "at": at, "target": answer[0], "notes": answer[1], "error": None}
    return {"source": text, "at": at, "target": None, "notes": [], "error": _proc_message(code), "refused": True}


def _proc_message(code):
    c = code.lower()
    extra = ""
    if re.search(r"\b(?:create|alter)\s+(?:or\s+alter\s+)?trigger\b|\b(?:enable|disable)\s+trigger\b|\bdrop\s+trigger\b", c):
        what = "A trigger (CREATE TRIGGER, with its inserted and deleted tables)"
    elif re.search(r"\b(?:create|alter)\s+(?:or\s+alter\s+)?proc(?:edure)?\b", c):
        what = "A stored procedure (CREATE PROCEDURE)"
    elif re.search(r"\b(?:create|alter)\s+(?:or\s+alter\s+)?function\b", c):
        what = "This function"
        extra = " Lab makes a DuckDB MACRO only of a function whose body is one RETURN <expression>, or RETURNS TABLE AS RETURN (SELECT …); this one has more than that."
    elif re.match(r"exec(?:ute)?\b", c):
        what = "EXEC (it runs a stored procedure)"
    elif re.match(r"(?:throw|raiserror)\b", c):
        what = "THROW / RAISERROR (raising an error from T-SQL code)"
    else:
        word = re.match(r"\s*(@?\w+)", code)
        what = f"{(word.group(1) if word else 'This').upper()} (T-SQL variables and control flow: DECLARE, SET @, IF, WHILE, PRINT)"
        extra = " To try a query from it here, write the value in place of each @variable."
    return f"{what} cannot run here: {_NO_PROC}. {_WHERE}{extra}"


def _refuse_variables(tree):
    """A statement that uses @variables or @@ROWCOUNT and the like: say so instead of DuckDB's syntax error."""
    for v in tree.walk():
        if isinstance(v, exp.Parameter):
            inner = v.this
            if isinstance(inner, exp.Parameter):
                name = inner.this.name.upper() if inner.this is not None else ""
                raise Refused(f"@@{name} cannot run here: it is SQL Server's own (a system function), and {_NO_PROC}. {_WHERE}")
            name = inner.name if inner is not None else ""
            raise Refused(f"@{name} is a T-SQL variable and cannot run here: {_NO_PROC}. Write the value in its place to try the query, or practise it in SQL Server (SQL Server Express or Developer edition, Docker, or the Azure SQL free tier).")
        if isinstance(v, exp.Var) and v.name.startswith("@"):
            raise Refused(f"{v.name} is a T-SQL variable and cannot run here: {_NO_PROC}. Write the value in its place to try the query.")
    if tree.find(exp.Declare):
        raise Refused(_proc_message("declare"))


# ---- The interpreter's statements (src/core/tsqlRun.ts): context["vars"] names the variables in scope ----


def _variables(tree):
    """@x → CAST(getvariable('__lab_v0_x') AS its declared type), for the variables the interpreter declared.
    Done on the tree, so an @ inside a string stays as it is. An undeclared @x is SQL Server's Msg 137."""
    known = _STATE["vars"]
    if known is None:
        return tree

    def swap(node):
        if not isinstance(node, exp.Parameter):
            return node
        inner = node.this
        if isinstance(inner, exp.Parameter):
            name = "@@" + (inner.this.name if inner.this is not None else "")
        else:
            name = "@" + (inner.name if inner is not None else "")
        v = known.get(name.lower())
        if v is None:
            if name.startswith("@@"):
                return node  # left to _refuse_variables: a system function Lab has no value for
            raise Refused(f'Must declare the scalar variable "{name}".')
        get = exp.Anonymous(this="getvariable", expressions=[exp.Literal.string(v["v"])])
        return exp.Cast(this=get, to=exp.DataType.build(v["t"], dialect="tsql"))

    return tree.transform(swap, copy=False)


def _divide_by_zero(tree):
    """In the interpreter, x / 0 is an error as in SQL Server (Msg 8134), not DuckDB's NULL."""
    if _STATE["vars"] is None:
        return
    for d in list(tree.find_all(exp.Div, exp.IntDiv, exp.Mod)):
        right = d.expression
        if isinstance(right, exp.Literal) and not right.is_string and right.this not in ("0", "0.0"):
            continue
        guard = exp.Case(
            ifs=[exp.If(this=exp.EQ(this=right.copy(), expression=exp.Literal.number(0)),
                        true=exp.Anonymous(this="error", expressions=[exp.Literal.string("Msg 8134: Divide by zero error encountered.")]))],
            default=right.copy(),
        )
        d.set("expression", guard)


def _split_top(text):
    """Split at commas outside brackets."""
    out, depth, cur = [], 0, ""
    for ch in text:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == "," and depth == 0:
            out.append(cur)
            cur = ""
        else:
            cur += ch
    if cur.strip():
        out.append(cur)
    return [p.strip() for p in out]


_FUNC_HEAD = re.compile(r"^create\s+(or\s+alter\s+)?function\s+(" + _NAME + r"(?:\s*\.\s*" + _NAME + r")?)\s*\(", _FLAGS)
_PARAM = re.compile(r"^@(\w+)\s+(.+?)(?:\s*=\s*(.+?))?(?:\s+readonly)?$", _FLAGS)


def _macro(code):
    """(CREATE MACRO …, notes) for CREATE FUNCTION whose body is one RETURN; None for any other."""
    m = _FUNC_HEAD.match(code)
    if not m:
        return None
    i = j = m.end()
    depth = 1
    while j < len(code) and depth:
        depth += {"(": 1, ")": -1}.get(code[j], 0)
        j += 1
    if depth:
        return None
    r = re.match(r"\s*returns\s+(.+?)\s+(?:with\s+\w+(?:\s*,\s*\w+)*\s+)?as\s+(.*)$", code[j:], _FLAGS)
    if not r:
        return None
    returns, body = r.group(1).strip(), r.group(2).strip()
    b = re.match(r"begin\s+return\b\s*(.+?)\s*;?\s*end\s*;?\s*$", body, _FLAGS) or re.match(r"return\b\s*(.+?)\s*;?\s*$", body, _FLAGS)
    if not b:
        return None
    params = []
    for p in _split_top(code[i : j - 1]):
        pm = _PARAM.match(p)
        if not pm:
            return None
        params.append(pm.groups())
    names = {n.lower() for n, _, _ in params}
    expr = re.sub(r"@(\w+)", lambda v: f"[@{v.group(1)}]" if v.group(1).lower() in names else v.group(0), b.group(1))
    if re.search(r"(?<!\[)@", expr):
        return None  # a local variable: more than one RETURN expression
    notes = []
    table = returns.lower() == "table"
    _STATE["params"] = {}
    try:
        for n, typ, _ in params:
            cast = sqlglot.parse_one(f"CAST(NULL AS {typ})", read="tsql")
            _STATE["params"][f"@{n.lower()}"] = _dt_kind(cast.find(exp.DataType))
        if table:
            inner = sqlglot.parse_one(expr, read="tsql")
            if isinstance(inner, exp.Subquery):
                inner = inner.this
            _fix(inner, notes)
            _top(inner, notes)
            _ints(inner, notes)
            body_sql = "TABLE " + inner.sql(dialect="duckdb")
        else:
            sel = sqlglot.parse_one(f"SELECT CAST(({expr}) AS {returns})", read="tsql")
            _fix(sel, notes)
            _top(sel, notes)
            _ints(sel, notes)
            body_sql = sel.expressions[0].sql(dialect="duckdb")
        defaults = []
        for n, _, d in params:
            if d is None:
                defaults.append(f'"@{n}"')
            else:
                dv = sqlglot.parse_one(f"SELECT {d}", read="tsql").expressions[0].sql(dialect="duckdb")
                defaults.append(f'"@{n}" := {dv}')
    except Exception:
        return None
    finally:
        _STATE["params"] = {}
    name = exp.to_table(m.group(2).replace("[", '"').replace("]", '"'), dialect="duckdb")
    if name.args.get("db") and name.db.lower() == "dbo":
        name.set("db", None)
    shown = name.sql(dialect="duckdb")
    if table:
        _STATE["table_macros"].add(shown.lower())
        notes.insert(0, f"CREATE FUNCTION … RETURNS TABLE becomes a table MACRO, DuckDB's nearest thing: use it as SELECT * FROM {shown}(…). Its parameters have no type here.")
    else:
        notes.insert(0, f"CREATE FUNCTION becomes CREATE MACRO, DuckDB's nearest thing: its body is the one RETURN expression, the parameters have no type here, and the result is cast to {returns}. Call it as {shown}(…), with or without dbo.")
    head = "CREATE OR REPLACE MACRO" if m.group(1) else "CREATE MACRO"
    return f"{head} {shown}({', '.join(defaults)}) AS {body_sql}", notes


_DROP_ROUTINE = re.compile(r"^(?:if\s+object_id\s*\(\s*N?'[^']+'(?:\s*,\s*N?'\w+')?\s*\)\s+is\s+not\s+null\s+)?drop\s+(proc|procedure|function|trigger)\s+(if\s+exists\s+)?(.+?)\s*;?\s*$", _FLAGS)


def _drop_routine(code):
    """DROP FUNCTION → DROP MACRO (a function made here is one); DROP PROCEDURE / TRIGGER: nothing to drop."""
    m = _DROP_ROUTINE.match(code)
    if not m:
        return None
    kind = m.group(1).lower()
    if kind == "function":
        out = []
        for n in _split_top(m.group(3)):
            t = exp.to_table(n.replace("[", '"').replace("]", '"'), dialect="duckdb")
            if t.args.get("db") and t.db.lower() == "dbo":
                t.set("db", None)
            shown = t.sql(dialect="duckdb")
            out.append(f"DROP MACRO {'TABLE ' if shown.lower() in _STATE['table_macros'] else ''}IF EXISTS {shown}")
        return ";\n".join(out), ["DROP FUNCTION becomes DROP MACRO IF EXISTS: a function Lab could translate is a MACRO here."]
    what = "stored procedures" if kind.startswith("proc") else "triggers"
    return "", [f"DROP {kind.upper()} left out: DuckDB has no {what}, so there is nothing to drop."]


# ---- SCOPE_IDENTITY(), @@IDENTITY, IDENT_CURRENT('t') ----
def _remember_insert(tree):
    target = tree.this.this if isinstance(tree.this, exp.Schema) else tree.this
    if not isinstance(target, exp.Table):
        return
    key = _key(target)
    if key in _STATE["seqs"] and _STATE["seqs"][key] is None:
        return  # a table of this script without an IDENTITY: SQL Server keeps the last identity value
    cols = [c.name.lower() for c in tree.this.expressions] if isinstance(tree.this, exp.Schema) else None
    seq = _STATE["seqs"].get(key)
    explicit = bool(seq and (cols is None or seq[1] in cols))
    _STATE["last_insert"] = {"key": key, "table": target.copy(), "batch": _STATE["batch"], "explicit": explicit}


def _lookup_identity(table):
    """The last value of the sequence behind a table's IDENTITY column, found at run time."""
    schema = table.db.lower() if table.args.get("db") and table.db.lower() != "dbo" else None
    if schema is None and not _STATE["database"]:
        home = _home(table.name)
        schema = home if home != "main" else None
    where = f"lower(c.table_name) = '{table.name.lower()}'" + (f" AND lower(c.schema_name) = '{schema}'" if schema else " AND c.schema_name = current_schema()")
    return sqlglot.parse_one(
        "(SELECT max(s.last_value) FROM duckdb_columns() AS c JOIN duckdb_sequences() AS s "
        f"ON c.schema_name = s.schema_name AND c.column_default LIKE 'nextval(%' || s.sequence_name || ''')' WHERE {where})",
        read="duckdb",
    )


def _identity_value(last):
    seq = _STATE["seqs"].get(last["key"])
    if seq and not last["explicit"]:
        return exp.func("currval", exp.Literal.string(seq[0]))
    return _lookup_identity(last["table"])


def _identity_functions(tree, notes):
    def null():
        return exp.Cast(this=exp.Null(), to=exp.DataType.build("BIGINT"))

    for node in list(tree.walk()):
        name = None
        if isinstance(node, exp.Anonymous) and node.name.upper() in ("SCOPE_IDENTITY", "IDENT_CURRENT"):
            name = node.name.upper()
        elif isinstance(node, exp.Parameter) and isinstance(node.this, exp.Parameter) and node.this.this is not None and node.this.this.name.upper() == "IDENTITY":
            name = "@@IDENTITY"
        if not name:
            continue
        last = _STATE["last_insert"]
        if name == "IDENT_CURRENT":
            arg = node.expressions[0] if node.expressions else None
            if not isinstance(arg, exp.Literal) or not arg.is_string:
                continue
            t = exp.to_table(arg.name.replace("[", "").replace("]", ""), dialect="tsql")
            node.replace(_lookup_identity(t))
            notes.append(f"IDENT_CURRENT('{arg.name}') becomes the last value of the sequence behind {t.name}'s IDENTITY column (NULL before its first row).")
        elif name == "SCOPE_IDENTITY":
            if last and last["batch"] == _STATE["batch"]:
                node.replace(_identity_value(last))
                notes.append(f"SCOPE_IDENTITY() becomes the last value of {last['table'].name}'s IDENTITY sequence: the id the INSERT into {last['table'].name} before it was given.")
                if last["explicit"]:
                    notes.append("That INSERT wrote the id itself: SQL Server returns the id written, here the sequence's last value may differ.")
            else:
                node.replace(null())
                gone = " (GO started a new batch, which is a new scope)" if last else ""
                notes.append(f"SCOPE_IDENTITY() is NULL here, as in SQL Server: no INSERT into a table with an IDENTITY came before it in this batch{gone}. Run the INSERT and the SELECT together (F5 or a selection), not one by one: each Run is a batch of its own.")
        else:
            if last:
                node.replace(_identity_value(last))
                notes.append(f"@@IDENTITY becomes the last value of {last['table'].name}'s IDENTITY sequence. SQL Server counts any INSERT of the session (a trigger's too); Lab follows the INSERTs of this script.")
            else:
                node.replace(null())
                notes.append("@@IDENTITY is NULL here: Lab follows only the INSERTs of the same script, and none came before it. Run the INSERT and the SELECT together.")


# ---- INSERT without a column list into a table with an IDENTITY column ----
def _identity_of(table):
    """{"column", "others"} of a table's IDENTITY, from this script or the database; None when it has none."""
    key = _key(table)
    if key in _STATE["identity"]:
        return _STATE["identity"][key]
    return None


def _altered_columns(tree):
    """ALTER TABLE … ADD / DROP COLUMN, DROP TABLE: a later INSERT of this script sees the table as it is then."""
    if isinstance(tree, exp.Drop) and str(tree.args.get("kind") or "").upper() == "TABLE" and isinstance(tree.this, exp.Table):
        _STATE["identity"][_key(tree.this)] = None
    if not isinstance(tree, exp.Alter) or not isinstance(tree.this, exp.Table):
        return
    info = _identity_of(tree.this)
    if not info:
        return
    others = list(info["others"])
    for action in tree.args.get("actions") or []:
        if isinstance(action, exp.ColumnDef):
            others.append(action.name)
        elif isinstance(action, exp.Drop) and str(action.args.get("kind") or "").upper() == "COLUMN" and action.this is not None:
            others = [c for c in others if c.lower() != action.this.name.lower()]
    _STATE["identity"][_key(tree.this)] = {"column": info["column"], "others": others}


def _row_width(source):
    """How many values each row of an INSERT's source has; None when only the engine knows (SELECT *)."""
    if isinstance(source, exp.Values):
        first = source.expressions[0] if source.expressions else None
        return len(first.expressions) if isinstance(first, exp.Tuple) else None
    while isinstance(source, (exp.SetOperation, exp.Subquery)):
        source = source.this
    if not isinstance(source, exp.Select) or any(isinstance(e, exp.Star) or (isinstance(e, exp.Column) and isinstance(e.this, exp.Star)) for e in source.expressions):
        return None
    return len(source.expressions)


def _identity_insert(tree, notes):
    """INSERT INTO t VALUES (…) / SELECT …: SQL Server fills every column but the IDENTITY one, DuckDB wants them all,
    so the other columns are named. Returns the SQL that raises SQL Server's error when the values don't fit."""
    if not isinstance(tree, exp.Insert) or not isinstance(tree.this, exp.Table) or tree.expression is None:
        return None
    info = _identity_of(tree.this)
    if not info or not info["others"]:
        return None
    width, want = _row_width(tree.expression), len(info["others"])
    name = tree.this.name.replace("'", "''")
    if width == want + 1:
        return f"SELECT error('Msg 8101: An explicit value for the identity column in table ''{name}'' can only be specified when a column list is used and IDENTITY_INSERT is ON.')"
    if width is not None and width != want:
        return "SELECT error('Msg 213: Column name or number of supplied values does not match table definition.')"
    tree.set("this", exp.Schema(this=tree.this, expressions=[exp.to_identifier(c, quoted=True) for c in info["others"]]))
    notes.append(f"{tree.this.this.name}: without a column list SQL Server fills every column but the IDENTITY one ({info['column']}), so Lab names the others.")
    return None


# ---- DB_ID ----
def _database_id(tree, notes):
    """DB_ID('name') where no database is looked up (practice pages, the translation view): NULL. In a T-SQL tab's
    Run the interpreter answers it before the statement gets here (src/core/tsqlRun.ts)."""
    for node in list(tree.find_all(exp.Anonymous)):
        if node.name.upper() != "DB_ID":
            continue
        node.replace(exp.Cast(this=exp.Null(), to=exp.DataType.build("INT")))
        notes.append("DB_ID(…) is NULL in this translation: a T-SQL tab's Run looks the database up, and practice pages have none.")


# ---- TOP n WITH TIES / TOP n PERCENT ----
def _top(tree, notes):
    for sel in list(tree.find_all(exp.Select)):
        lim = sel.args.get("limit")
        opts = lim.args.get("limit_options") if isinstance(lim, exp.Limit) else None
        if opts is None:
            continue
        ties, pct = bool(opts.args.get("with_ties")), bool(opts.args.get("percent"))
        if not ties and not pct:
            continue
        order = sel.args.get("order")
        n = lim.expression
        shown = n.sql(dialect="tsql")
        if ties and order is None:
            raise Refused("TOP … WITH TIES needs an ORDER BY: SQL Server refuses it without one (the ties are ties of the ORDER BY). Add the ORDER BY whose ties you want to keep.")
        if sel.args.get("distinct"):
            raise Refused("SELECT DISTINCT TOP … WITH TIES / PERCENT is not translated: DuckDB would count the rows before DISTINCT. Write it in two steps: WITH d AS (SELECT DISTINCT …) SELECT TOP … FROM d ORDER BY ….")
        keys = []
        for o in order.expressions if order is not None else []:
            e = o.this
            if isinstance(e, exp.Literal) and not e.is_string and e.name.isdigit() and 0 < int(e.name) <= len(sel.expressions):
                e = sel.expressions[int(e.name) - 1]
                e = e.this if isinstance(e, exp.Alias) else e
            elif isinstance(e, exp.Column) and not e.table:
                for s in sel.expressions:
                    if isinstance(s, exp.Alias) and s.alias.lower() == e.name.lower():
                        e = s.this
                        break
            k = o.copy()
            k.set("this", e.copy())
            keys.append(k)
        win = sqlglot.parse_one(f"{'RANK' if ties else 'ROW_NUMBER'}() OVER ()", read="duckdb")
        if keys:
            win.set("order", exp.Order(expressions=keys))
        bound = n.copy()
        if pct:
            bound = sqlglot.parse_one(f"CEIL(COUNT(*) OVER () * {n.sql(dialect='duckdb')} / 100.0)", read="duckdb")
        sel.set("limit", None)
        sel.set("qualify", exp.Qualify(this=exp.LTE(this=win, expression=bound)))
        if ties and pct:
            notes.append(f"TOP {shown} PERCENT WITH TIES becomes QUALIFY RANK() OVER (ORDER BY …) <= CEIL(COUNT(*) OVER () * {shown} / 100.0): SQL Server rounds the number of rows up and keeps every row tied with the last one.")
        elif ties:
            notes.append(f"TOP {shown} WITH TIES becomes QUALIFY RANK() OVER (ORDER BY …) <= {shown}: DuckDB's LIMIT has no WITH TIES, and RANK() keeps every row tied with the last one, as SQL Server does.")
        else:
            notes.append(f"TOP {shown} PERCENT becomes QUALIFY ROW_NUMBER() OVER (…) <= CEIL(COUNT(*) OVER () * {shown} / 100.0): SQL Server rounds the number of rows up (DuckDB's LIMIT … PERCENT rounds down).")


# ---- DELETE / UPDATE with a join (SQL Server's FROM after the target) ----
_GAP = r"(?:\s|--[^\n]*\n|/\*(?:[^*]|\*(?!/))*\*/)+"
_DELETE_FROM_FROM = re.compile(r"^((?:" + _GAP + r")?delete" + _GAP + r")from(?=" + _GAP + _NAME + r"(?:\s*\.\s*" + _NAME + r")*" + _GAP + r"from\b)", re.IGNORECASE)


def _from_items(src):
    """[(table or subquery, join or None)] of a FROM item and the joins hung on it."""
    base = src.copy()
    base.set("joins", None)
    return [(base, None)] + [(j.this, j) for j in src.args.get("joins") or []]


def _is_outer(join):
    return bool(join is not None and (join.args.get("side") or str(join.args.get("kind") or "").upper() in ("FULL", "OUTER") or join.args.get("using")))


def _target_index(items, spec):
    """Which FROM item the DELETE / UPDATE target names: its alias first, then the table's own name, also when FROM
    gives that table an alias (DELETE t FROM t AS a JOIN … changes a's rows, as in SQL Server)."""
    name = spec.name.lower()
    for i, (t, _) in enumerate(items):
        if t.alias and t.alias.lower() == name:
            return i
    for i, (t, _) in enumerate(items):
        if isinstance(t, exp.Table) and not t.alias and t.name.lower() == name:
            return i
    schema = lambda t: "" if t.db.lower() in ("dbo", "main") else t.db.lower()
    aliased = [i for i, (t, _) in enumerate(items) if isinstance(t, exp.Table) and t.name.lower() == name and (not schema(spec) or not schema(t) or schema(t) == schema(spec))]
    if len(aliased) > 1:
        raise Refused(f"The table '{spec.name}' is ambiguous (SQL Server's error 8154): FROM holds it more than once, so name the alias of the one to change after DELETE or UPDATE.")
    return aliased[0] if aliased else None


def _join_where(items, where):
    conds = [j.args["on"] for _, j in items if j is not None and j.args.get("on") is not None]
    if where is not None:
        conds.append(where)
    return exp.and_(*[c.copy() for c in conds]) if conds else None


def _comma_from(tables):
    first = tables[0].copy()
    first.set("joins", [exp.Join(this=t.copy()) for t in tables[1:]] or None)
    return first


def _delete_join(tree, notes):
    if not isinstance(tree, exp.Delete) or not tree.args.get("tables"):
        return tree
    spec = tree.args["tables"][0]
    src = tree.this
    if not isinstance(src, exp.Expression):
        # DELETE emp WHERE … (no FROM): sqlglot keeps the table under `tables` and leaves `this` empty.
        where = tree.args.get("where")
        return exp.Delete(this=spec.copy(), where=where.copy() if where is not None else None)
    items = _from_items(src)
    where = tree.args["where"].this if tree.args.get("where") else None
    i = _target_index(items, spec)
    if i is None:
        target = spec.copy()
        out = exp.Delete(this=target, using=[src.copy()], where=exp.Where(this=where.copy()) if where is not None else None)
        notes.append(f"DELETE {spec.name} FROM … becomes DuckDB's DELETE FROM {spec.name} USING …: the tables after FROM go to USING.")
        return out
    if any(_is_outer(j) for _, j in items):
        table = items[i][0]
        ref = table.alias_or_name
        plain = table.copy()
        plain.set("alias", None)
        sub = exp.select(exp.column("rowid", table=ref)).from_(src.copy())
        if where is not None:
            sub = sub.where(where.copy())
        notes.append(f"DELETE {spec.name} FROM … LEFT / RIGHT JOIN … becomes DELETE … WHERE rowid IN (the same join as a SELECT): DuckDB's DELETE … USING has no outer joins.")
        return exp.Delete(this=plain, where=exp.Where(this=exp.In(this=exp.column("rowid"), query=exp.Subquery(this=sub))))
    target = items[i][0]
    others = [t for k, (t, _) in enumerate(items) if k != i]
    cond = _join_where(items, where)
    out = exp.Delete(this=target.copy(), using=[_comma_from(others)] if others else None, where=exp.Where(this=cond) if cond is not None else None)
    if others:
        notes.append(f"DELETE {spec.name} FROM … JOIN … becomes DuckDB's DELETE FROM … USING …: the other tables go to USING and the JOIN conditions move into WHERE.")
    return out


def _update_join(tree, notes):
    if not isinstance(tree, exp.Update) or not isinstance(tree.this, exp.Table):
        return
    spec = tree.this
    names = {spec.alias_or_name.lower(), spec.name.lower()}
    f = tree.args.get("from_")
    if f is not None and not spec.alias:
        items = _from_items(f.this) + [(j.this, j) for j in tree.args.get("joins") or []]
        i = _target_index(items, spec)
        if i is not None:
            if any(_is_outer(j) for _, j in items):
                raise Refused(f"UPDATE {spec.name} … FROM with an outer join on the table being changed is not translated: DuckDB repeats no target in FROM. Write it as UPDATE <table> SET col = (SELECT … WHERE … = <table>.key), or with an inner join.")
            target = items[i][0]
            others = [t for k, (t, _) in enumerate(items) if k != i]
            where = tree.args["where"].this if tree.args.get("where") else None
            cond = _join_where(items, where)
            tree.set("this", target.copy())
            tree.set("from_", exp.From(this=_comma_from(others)) if others else None)
            tree.set("joins", None)
            tree.set("where", exp.Where(this=cond) if cond is not None else None)
            names = {target.alias_or_name.lower(), target.name.lower()}
            notes.append(f"UPDATE {spec.name} … FROM {target.sql(dialect='tsql')} JOIN … becomes UPDATE {target.sql(dialect='duckdb')} SET … FROM <the other tables> WHERE <the JOIN conditions>: in DuckDB the table being changed is not repeated in FROM.")
    qualified = False
    for eq in tree.expressions:
        col = eq.this if isinstance(eq, exp.EQ) else None
        if isinstance(col, exp.Column) and col.table and col.table.lower() in names:
            col.set("table", None)
            col.set("db", None)
            qualified = True
    if qualified:
        notes.append("SET alias.column = … is written SET column = …: DuckDB takes no table name on the left of SET.")


# ---- SQL Server's integer arithmetic (only with column types, in the T-SQL tab) ----
def _scope_of(node):
    p = node.parent
    while p is not None and not isinstance(p, (exp.Select, exp.Update, exp.Delete)):
        p = p.parent
    return p


def _sources(scope):
    """alias → table or subquery of a SELECT / UPDATE / DELETE."""
    items = []

    def add(src):
        if src is None:
            return
        items.append(src)
        for j in src.args.get("joins") or []:
            add(j.this)

    if isinstance(scope, exp.Select):
        f = scope.args.get("from_")
        add(f.this if f else None)
        for j in scope.args.get("joins") or []:
            add(j.this)
    elif isinstance(scope, exp.Update):
        add(scope.this)
        f = scope.args.get("from_")
        add(f.this if f else None)
        for j in scope.args.get("joins") or []:
            add(j.this)
    elif isinstance(scope, exp.Delete):
        add(scope.this)
        for u in scope.args.get("using") or []:
            add(u)
    return {s.alias_or_name.lower(): s for s in items if isinstance(s, (exp.Table, exp.Subquery))}


def _cte(table):
    """The CTE a table name refers to, if any."""
    p = table.parent
    while p is not None:
        w = p.args.get("with_")
        if isinstance(w, exp.With):
            for c in w.expressions:
                if c.alias.lower() == table.name.lower():
                    return c.this
        p = p.parent
    return None


_MISSING = "missing"


def _source_column(src, name):
    """Kind of column `name` in a FROM source; _MISSING when the source is known not to have it; None when unknown."""
    sel = None
    if isinstance(src, exp.Table):
        if not src.args.get("db"):
            sel = _cte(src)
        if sel is None:
            key = _key(src)
            cols = _STATE["tables"][key] if key in _STATE["tables"] else _STATE["columns"].get(key)
            if cols is None:
                return None
            return cols.get(name, _MISSING)
    else:
        sel = src.this
    while isinstance(sel, exp.SetOperation):
        sel = sel.this
    if not isinstance(sel, exp.Select):
        return None
    for e in sel.expressions:
        if isinstance(e, exp.Star) or (isinstance(e, exp.Column) and isinstance(e.this, exp.Star)):
            return None
        if e.alias_or_name.lower() == name:
            return _kind(e)
    return _MISSING


def _column_kind(col):
    name = col.name.lower()
    qual = col.table.lower() if col.table else None
    if not qual and name in _STATE["params"]:
        return _STATE["params"][name]
    scope = _scope_of(col)
    while scope is not None:
        srcs = _sources(scope)
        if qual:
            if qual in srcs:
                k = _source_column(srcs[qual], name)
                return None if k == _MISSING else k
        else:
            if isinstance(scope, exp.Select) and col.find_ancestor(exp.Order) is not None:
                for e in scope.expressions:
                    if isinstance(e, exp.Alias) and e.alias.lower() == name:
                        return _kind(e.this)
            found = [_source_column(s, name) for s in srcs.values()]
            found = [k for k in found if k != _MISSING]
            if found:
                return found[0] if len(set(found)) == 1 else None
        scope = _scope_of(scope)
    return None


def _combine(kinds):
    if "other" in kinds:
        return "other"
    if None in kinds or not kinds:
        return None
    return "BIGINT" if "BIGINT" in kinds else "INTEGER"


_INT_FUNCS = tuple(getattr(exp, n) for n in ("Year", "Month", "Day", "DateDiff", "Length", "DayOfWeek", "Week", "Quarter") if hasattr(exp, n))
_RANKS = tuple(getattr(exp, n) for n in ("RowNumber", "Rank", "DenseRank", "Ntile") if hasattr(exp, n))


def _kind(n):
    """INTEGER / BIGINT / other / None (unknown): the type SQL Server gives an expression, as far as it matters for /."""
    if isinstance(n, (exp.Paren, exp.Neg, exp.Alias)):
        return _kind(n.this)
    if isinstance(n, exp.Literal):
        if n.is_string:
            return "other"
        return "INTEGER" if re.fullmatch(r"\d+", n.name) and int(n.name) <= 2147483647 else "other"
    if isinstance(n, exp.Column):
        return _column_kind(n)
    if isinstance(n, (exp.Cast, exp.TryCast)):
        return _dt_kind(n.args.get("to"))
    if isinstance(n, (exp.Add, exp.Sub, exp.Mul, exp.Mod, exp.Div, exp.IntDiv)):
        return _combine([_kind(n.this), _kind(n.expression)])
    if isinstance(n, exp.Count):
        return "INTEGER"
    if isinstance(n, (exp.Sum, exp.Min, exp.Max, exp.Abs, exp.Avg)):
        inner = n.this
        if isinstance(inner, exp.Distinct):
            inner = inner.expressions[0] if inner.expressions else None
        return _kind(inner) if inner is not None else None
    if _INT_FUNCS and isinstance(n, _INT_FUNCS):
        return "INTEGER"
    if isinstance(n, exp.Window):
        return "BIGINT" if _RANKS and isinstance(n.this, _RANKS) else _kind(n.this)
    if isinstance(n, exp.Case):
        values = [i.args.get("true") for i in n.args.get("ifs") or []] + ([n.args["default"]] if n.args.get("default") is not None else [])
        return _combine([_kind(v) for v in values])
    if isinstance(n, exp.Coalesce):
        return _combine([_kind(v) for v in [n.this] + list(n.expressions)])
    if isinstance(n, exp.Subquery) and isinstance(n.this, exp.Select) and len(n.this.expressions) == 1:
        return _kind(n.this.expressions[0])
    return None


def _depth(node):
    n = 0
    while node.parent is not None:
        node, n = node.parent, n + 1
    return n


def _ints(tree, notes):
    """In the T-SQL tab: AVG of an integer column and integer / integer as SQL Server computes them."""
    if not _STATE["ints"]:
        return
    for a in list(tree.find_all(exp.Avg)):
        inner = a.this.expressions[0] if isinstance(a.this, exp.Distinct) and a.this.expressions else a.this
        k = _kind(inner)
        shown = a.sql(dialect="tsql")
        if k in INT_KINDS:
            target = a.parent if isinstance(a.parent, exp.Window) else a
            target.replace(exp.Cast(this=exp.Anonymous(this="TRUNC", expressions=[target.copy()]), to=exp.DataType.build(k)))
            notes.append(f"{shown} of an integer column: SQL Server returns an integer, cut toward zero (73, not 73.33), so it becomes CAST(TRUNC(…) AS {k}). Write AVG(x * 1.0) for the decimal.")
        elif k is None and isinstance(inner, exp.Column):
            notes.append(_avg_note(inner.name))
    divs = sorted(tree.find_all(exp.Div), key=lambda d: -_depth(d))
    done = unsure = None
    for d in divs:
        kinds = [_kind(d.this), _kind(d.expression)]
        if all(k in INT_KINDS for k in kinds):
            done = done or d.sql(dialect="tsql")
            d.replace(exp.IntDiv(this=d.this, expression=d.expression))
        elif "other" not in kinds:
            unsure = unsure or d.sql(dialect="tsql")
    if done:
        notes.append(f"{done}: both sides are integers, so SQL Server divides whole numbers (7 / 2 = 3, not 3.5); here it becomes // (DuckDB's integer division). Multiply by 1.0 for the decimal. A division by 0 is NULL here, an error in SQL Server.")
    if unsure:
        notes.append(f"{unsure}: if both sides are integers, SQL Server divides whole numbers (7 / 2 = 3); Lab could not tell their types here, so DuckDB divides as decimals.")


def _parse_error(e):
    if not isinstance(e, ParseError):
        return str(e).split("\n")[0]
    errors = getattr(e, "errors", None) or []
    if errors:
        first = errors[0]
        text = re.sub(r"<Token token_type: [^,]+, text: ([^,]*),.*?>", r"\1", first.get("description", "Could not read this statement"))
        return f"{text} (line {first.get('line')}, column {first.get('col')})"
    return str(e).split("\n")[0]
