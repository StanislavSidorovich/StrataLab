// The tables of a question pack's schema as the database has them, drawn as a data model: one box per table, one row per column (name,
// type, PK / FK), and a line from each foreign key to the key it points at (rules: src/core/packSchema.ts).
// Kept apart from LessonPlanSlides.tsx, which tests import without the store.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLab } from './store'
import { usePack } from './lessonPackStore'
import { query } from '../db/engine'
import type { SchemaTable } from '../core/lessonSchema'
import { stemParts } from '../core/lesson'
import { onlyPackTables, packCards, packLayers, packOwnTables, scriptColumnTypes, scriptForeignKeys, shortType, staticCards, toNames, type PackCard, type PackConstraint } from '../core/packSchema'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * The pack's tables as loaded, with their keys: from the database's catalog plus the foreign keys of the pack's setup script. Only the
 * open pack's own tables (packOwnTables: what its setup creates and its options name), so a leftover table in the same schema is not
 * drawn; the whole schema when the pack names none, or when the open pack is on another schema.
 */
export function usePackCards(schema: string, setup?: string): { cards: PackCard[]; loaded: boolean } {
  const fromScript = useMemo(() => (setup ? scriptForeignKeys(setup) : []), [setup])
  const tables = useLab((s) => s.tables)
  const pack = usePack((s) => s.pack)
  const own = useMemo(
    () => (pack && (pack.schema ?? 'main') === schema ? packOwnTables(pack.questions.flatMap((q) => [...stemParts(q.question).filter((p) => p.kind === 'code').map((p) => p.text), ...q.options.map((o) => o.sql ?? '')]), pack.setup, schema) : []),
    [pack, schema],
  )
  const mine = useMemo(() => onlyPackTables(tables.filter((t) => t.schema === schema && t.kind === 'table'), own), [tables, schema, own])
  const [cons, setCons] = useState<PackConstraint[] | null>(null)
  const names = mine.map((t) => t.name).join(',')
  useEffect(() => {
    let off = false
    const q = `SELECT table_name, constraint_type, constraint_column_names, referenced_table, referenced_column_names FROM duckdb_constraints() WHERE database_name = current_database() AND schema_name = '${schema.replace(/'/g, "''")}' AND constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY')`
    query(q)
      .then((r) => {
        if (off) return
        setCons(
          r.toArray().map((x) => ({
            table: String(x.table_name),
            type: String(x.constraint_type),
            columns: toNames(x.constraint_column_names),
            refTable: x.referenced_table == null ? null : String(x.referenced_table),
            refColumns: toNames(x.referenced_column_names),
          })),
        )
      })
      .catch(() => !off && setCons([]))
    return () => {
      off = true
    }
  }, [schema, names])
  const cards = useMemo(
    () => packCards(mine.map((t) => ({ name: t.name, columns: t.columns.map((c) => ({ name: c.name, type: c.type })) })), [...(cons ?? []), ...fromScript]),
    [mine, cons, fromScript],
  )
  return { cards, loaded: mine.length > 0 }
}

/** The pack's model on the schema slide: every table of the pack as a box, the foreign keys as lines, scaled to fit the screen. */
export function PackSchema({ schema, setup }: { schema: string; setup?: string }) {
  const { cards, loaded } = usePackCards(schema, setup)
  const ready = useLab((s) => s.engine.status === 'ready')
  // after a reload the saved database opens a moment after the slide: not "not loaded" while the engine is still starting
  if (!loaded && !ready) return <p className="lesson-muted" data-testid="schema-loading">Loading the tables…</p>
  if (!loaded)
    return (
      <p className="lesson-q" data-testid="schema-course">
        The tables of <b className="mono">{schema}</b> are not loaded yet: load the course script (or the pack's setup) and they appear here with their keys.
      </p>
    )
  return <PackModel cards={cards} setup={setup} />
}

interface Line {
  key: string
  d: string
  from: [number, number]
  to: [number, number]
}

/** Lab's own tables (the demo shop or Kaiyo Trading) as the same data model a pack gets: boxes, keys, a line for each link. */
export function LabModel({ tables, schema }: { tables: readonly SchemaTable[]; schema: 'demo' | 'quaera' }) {
  const loaded = useLab((s) => s.tables)
  const cards = useMemo(() => {
    const mine = loaded.filter((t) => t.schema === schema)
    return staticCards(tables, (t, c) => mine.find((x) => x.name === t)?.columns.find((k) => k.name === c)?.type ?? '')
  }, [tables, loaded, schema])
  return <PackModel cards={cards} />
}

function PackModel({ cards, setup }: { cards: PackCard[]; setup?: string }) {
  const types = useMemo(() => (setup ? scriptColumnTypes(setup) : {}), [setup])
  const layers = useMemo(() => packLayers(cards), [cards])
  const byName = (n: string) => cards.find((c) => same(c.name, n))
  // a foreign key gets a line when its table stands in a column left of the one it points at; else the row names the target
  const layerOf = (n: string) => layers?.findIndex((col) => col.some((x) => same(x, n))) ?? -1
  const drawable = (from: string, to: string) => !!layers && layerOf(from) >= 0 && layerOf(to) > layerOf(from)
  const wrap = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [tick, setTick] = useState(0)

  // a column of a box (data-at="TABLE.COLUMN") in the model's own (unscaled) coordinates: rows sit directly in the positioned inner box
  const at = (table: string, col: string) => inner.current?.querySelector<HTMLElement>(`[data-at="${CSS.escape(`${table}.${col}`.toLowerCase())}"]`) ?? null

  useLayoutEffect(() => {
    const el = inner.current
    const box = wrap.current
    if (!el || !box) return
    // lines: from the right edge of the foreign key row to the left edge of the key row it points at (boxes left to right by packLayers)
    const out: Line[] = []
    if (layers) {
      for (const c of cards)
        for (const l of c.links) {
          const target = byName(l.to)
          if (!target || !drawable(c.name, target.name)) continue
          const a = at(c.name, l.columns[0] ?? '')
          const b = at(target.name, l.toColumns[0] ?? target.key[0] ?? target.columns[0]?.name ?? '')
          if (!a || !b) continue
          const x1 = a.offsetLeft + a.offsetWidth
          const y1 = a.offsetTop + a.offsetHeight / 2
          const x2 = b.offsetLeft
          const y2 = b.offsetTop + b.offsetHeight / 2
          const mid = (x2 - x1) / 2
          out.push({ key: `${c.name}.${l.columns.join(',')}>${l.to}`, d: `M ${x1} ${y1} C ${x1 + mid} ${y1}, ${x2 - mid} ${y2}, ${x2} ${y2}`, from: [x1, y1], to: [x2, y2] })
        }
    }
    setLines(out)
    // scale: the natural size against the width of the slide and the height left under it in the window (one screen, no scroll)
    const w = el.scrollWidth
    const h = el.scrollHeight
    setSize({ w, h })
    const r = box.getBoundingClientRect()
    const ratio = box.clientWidth > 0 ? r.width / box.clientWidth : 1 // viewport px per layout px (the board's CSS zoom)
    const availW = box.clientWidth
    const availH = (window.innerHeight - r.top - 12) / ratio
    setScale(Math.max(0.5, Math.min(1, availW / w, availH > 80 ? availH / h : 1)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, layers, tick])

  // the window or the slide's width changed (resize, Board mode, Aa): measure again
  useEffect(() => {
    const f = () => setTick((t) => t + 1)
    window.addEventListener('resize', f)
    const el = wrap.current
    let last = el?.clientWidth ?? 0
    const ro = typeof ResizeObserver === 'undefined' || !el ? null : new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - last) > 4) {
        last = el.clientWidth
        f()
      }
    })
    if (ro && el) ro.observe(el)
    return () => {
      window.removeEventListener('resize', f)
      ro?.disconnect()
    }
  }, [])

  const box = (c: PackCard) => {
    const t = types[c.name.toLowerCase()] ?? {}
    return (
      <section key={c.name} className="pack-box" data-testid={`schema-${c.name}`}>
        <h3 className="mono">{c.name}</h3>
        <ul>
          {c.columns.map((col) => {
            const pk = c.key.some((k) => same(k, col.name))
            const fk = c.links.find((l) => l.columns.some((k) => same(k, col.name)))
            const drawn = fk && drawable(c.name, fk.to)
            return (
              <li key={col.name} data-at={`${c.name}.${col.name}`.toLowerCase()} className={pk ? 'pk' : fk ? 'fk' : undefined} title={fk ? `${c.name}.${col.name} → ${fk.to}${fk.toColumns.length ? `.${fk.toColumns.join(', ')}` : ''}` : undefined}>
                <span className="pack-mark">{pk && fk ? 'PK FK' : pk ? 'PK' : fk ? 'FK' : ''}</span>
                <span className="mono pack-col">{col.name}</span>
                <span className="mono pack-type">{t[col.name.toLowerCase()] ?? shortType(col.type)}</span>
                {fk && !drawn && (
                  <span className="mono pack-to" data-testid="schema-link">
                    → {fk.to}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    )
  }

  return (
    <div ref={wrap} className="pack-model-wrap" style={size ? { height: Math.ceil(size.h * scale) } : undefined} data-testid="pack-schema" data-scale={scale.toFixed(2)}>
      <div ref={inner} className={`pack-model${layers ? '' : ' grid'}`} style={{ transform: scale < 1 ? `scale(${scale})` : undefined }}>
        {layers
          ? layers.map((col, i) => (
              <div key={i} className="pack-layer">
                {col.map((n) => box(byName(n)!))}
              </div>
            ))
          : cards.map(box)}
        {lines.length > 0 && size && (
          <svg className="pack-lines" width={size.w} height={size.h} aria-hidden="true">
            {lines.map((l) => (
              <g key={l.key} data-testid="schema-link">
                <path d={l.d} />
                <circle cx={l.from[0]} cy={l.from[1]} r={3} />
                <path className="pack-arrow" d={`M ${l.to[0] - 7} ${l.to[1] - 4} L ${l.to[0]} ${l.to[1]} L ${l.to[0] - 7} ${l.to[1] + 4}`} />
              </g>
            ))}
          </svg>
        )}
      </div>
    </div>
  )
}
