// The tables of a question pack's schema as the database has them: columns, primary key, foreign keys (rules: src/core/packSchema.ts).
// Kept apart from LessonPlanSlides.tsx, which tests import without the store.
import { useEffect, useMemo, useState } from 'react'
import { useLab } from './store'
import { query } from '../db/engine'
import { packCards, packLinkText, scriptForeignKeys, toNames, type PackCard, type PackConstraint } from '../core/packSchema'


/** The pack's tables as loaded (the course script or the pack's setup): columns, primary key, foreign keys. `only` keeps those names. */
export function PackSchema({ schema, only, setup }: { schema: string; only?: readonly string[]; setup?: string }) {
  const fromScript = useMemo(() => (setup ? scriptForeignKeys(setup) : []), [setup])
  const tables = useLab((s) => s.tables)
  const mine = useMemo(() => tables.filter((t) => t.schema === schema && t.kind === 'table'), [tables, schema])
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
  if (mine.length === 0)
    return (
      <p className="lesson-q" data-testid="schema-course">
        The tables of <b className="mono">{schema}</b> are not loaded yet: load the course script (or the pack's setup) and they appear here with their keys.
      </p>
    )
  const cards: PackCard[] = packCards(
    mine.map((t) => ({ name: t.name, columns: t.columns.map((c) => ({ name: c.name, type: c.type })) })),
    [...(cons ?? []), ...fromScript],
  ).filter((c) => !only || only.some((n) => n.toLowerCase() === c.name.toLowerCase()))
  return (
    <div className="lesson-schema" data-testid="pack-schema">
      {cards.map((t) => (
        <section key={t.name} className="lesson-fold lesson-schema-card" data-testid={`schema-${t.name}`}>
          <h3 className="mono">{t.name}</h3>
          <div className="lesson-cols">
            {t.columns.map((c) => {
              const key = t.key.some((k) => k.toLowerCase() === c.name.toLowerCase())
              const fk = t.links.some((l) => l.columns.some((k) => k.toLowerCase() === c.name.toLowerCase()))
              return (
                <span key={c.name} className={`mono lesson-col${key ? ' key' : ''}`} title={c.type}>
                  {c.name}
                  {key ? ' · key' : fk ? ' · →' : ''}
                </span>
              )
            })}
          </div>
          {t.links.map((l) => (
            <div key={l.columns.join(',') + l.to} className="mono lesson-schema-link" data-testid="schema-link">
              {packLinkText(t.name, l)}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

