// A name or a word of SQL written wrong: not one the code, the tables or T-SQL know, and close to one they do. Said at the place,
// while Check stays the judge of everything else, so only a near miss is ever named: a right answer must get no mark.

export interface Typo {
  /** as it is written */
  word: string
  /** from 0, in the text that was looked at */
  from: number
  /** what it is probably meant to be; null: a short name before a dot that nothing defines */
  near: string | null
  message: string
}

type Table = { name: string; columns: string }

const KEYWORDS = `abs add after all alter and any apply as asc avg begin between bigint bit break by cascade case cast catch ceiling char
charindex check close coalesce column commit concat constraint continue convert count create cross current cursor date dateadd
datediff datefromparts datename datepart datetime datetime2 day deallocate decimal declare default delete deleted desc distinct
drop else end error_message error_number except exec execute exists fetch float floor for foreign format from full function getdate
go goto group having identity if iif in index inner insert inserted instead intersect int into is isnull join key left len like
lower ltrim max merge min money month nchar next nocount not null nullif numeric nvarchar object_id of off on open or order outer
output over partition primary print proc procedure raiserror real references replace return returns right rollback round row
rowcount rows rtrim save savepoint scope_identity select set smalldatetime smallint some substring sum sysdatetime table then
throw time tinyint top tran transaction trigger trim truncate try try_cast try_convert uncommitted union unique update upper use
using values varchar view when where while with xact_abort year dbo trancount fetch_status sys objects uniqueidentifier`.split(/\s+/)

/** Comments and strings blanked out, the places of everything else kept. */
const bare = (code: string) => code.replace(/--[^\n]*|\/\*[\s\S]*?(\*\/|$)|'(?:[^']|'')*('|$)|\[[^\]\n]*\]/g, (m) => m.replace(/[^\n]/g, ' '))

/** Edits between two words, two letters swapped counted as one. */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

/** The closest of `known` that `word` can be a slip for: one edit in a short word, two in a long one. */
function nearest(word: string, known: Iterable<string>): string | null {
  const w = word.toLowerCase()
  const most = w.length >= 6 ? 2 : w.length >= 3 ? 1 : 0
  let best: string | null = null
  let score = most + 1
  for (const k of known) {
    if (Math.abs(k.length - w.length) > most) continue
    const s = distance(w, k.toLowerCase())
    if (s < score) [best, score] = [k, s]
  }
  return best
}

/** `text` is what the student wrote; `context` the whole code around it, and the sample's, for the names they give. */
export function findTypos(text: string, context: string, tables: readonly Table[]): Typo[] {
  const columns = new Map(tables.map((t) => [t.name.toLowerCase(), t.columns.split(',').map((c) => c.trim().split(/\s/)[0]).filter(Boolean)]))
  const around = bare(`${context}\n${text}`)
  // what the code itself names: triggers, variables, short names, named columns and subqueries
  const own = /\btrigger\s+[\w.]+\s+on\s+(?:dbo\.)?(\w+)/i.exec(around)?.[1]?.toLowerCase()
  const aliases = new Map<string, string | null>()
  for (const t of columns.keys()) aliases.set(t, t)
  aliases.set('inserted', own ?? null).set('deleted', own ?? null)
  const reserved = new Set(KEYWORDS)
  for (const [, table, alias] of around.matchAll(/\b(?:from|join|update|into)\s+(?:dbo\.)?(\w+)(?:\s+(?:as\s+)?(?!(?:on|where|join|inner|left|set|values|select|with)\b)([A-Za-z_]\w*))?/gi)) {
    const real = aliases.get(table.toLowerCase()) ?? null
    if (alias && !reserved.has(alias.toLowerCase())) aliases.set(alias.toLowerCase(), real)
  }
  // `) AS x`, `x AS (` and `CREATE … name`
  const named = [...around.matchAll(/\bas\s+([A-Za-z_]\w*)|\b([A-Za-z_]\w*)\s+as\s*\(|\)\s*([A-Za-z_]\w*)|\b(?:trigger|procedure|proc|function|view|table|constraint)\s+(?:dbo\.)?([A-Za-z_]\w*)/gi)]
    .map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4]).toLowerCase()).filter((n) => !reserved.has(n))
  for (const n of named) if (!aliases.has(n)) aliases.set(n, null)
  const variables = new Set([...bare(context).matchAll(/@(\w+)/g)].map((m) => m[1].toLowerCase()))

  const names = [...tables.map((t) => t.name), ...[...columns.values()].flat()]
  const lower = new Set([...names.map((n) => n.toLowerCase()), ...aliases.keys()])
  const out: Typo[] = []
  const body = bare(text)
  for (const m of body.matchAll(/(?<![\w#$])(@{0,2})([A-Za-z_]\w*)(\s*\.\s*(?=[A-Za-z_]))?/g)) {
    const [, at, word, dot] = m
    const from = m.index + at.length
    const w = word.toLowerCase()
    const before = /([A-Za-z_]\w*)\s*\.\s*$/.exec(body.slice(0, from))?.[1]?.toLowerCase()
    const say = (near: string, message: string) => out.push({ word: text.slice(from, from + word.length), from, near, message })
    if (at) {
      const near = at === '@' && !variables.has(w) ? nearest(w, variables) : null
      if (near) say(near, `No variable @${word}. Did you mean @${near}?`)
      continue
    }
    if (before && before !== 'dbo') {
      const table = aliases.get(before)
      const has = table ? columns.get(table) : undefined
      if (!has || has.some((c) => c.toLowerCase() === w)) continue
      const near = nearest(w, has)
      if (near) say(near, `${table!.toUpperCase()} has no column ${word}. Did you mean ${near}?`)
      continue
    }
    if (dot) {
      if (w === 'dbo' || w === 'sys' || aliases.has(w)) continue
      const near = nearest(w, aliases.keys())
      if (w.length >= 3 && near) say(near, `Nothing is called ${word} here. Did you mean ${near}?`)
      else out.push({ word, from, near: null, message: `Nothing is called ${word} here: the short names are those written after FROM and JOIN.` })
      continue
    }
    if (reserved.has(w) || lower.has(w)) continue
    const near = nearest(w, [...names, ...KEYWORDS])
    if (!near) continue
    const shown = names.includes(near) ? near : near.toUpperCase()
    say(shown, `Unknown word ${word}. Did you mean ${shown}?`)
  }
  return out
}
