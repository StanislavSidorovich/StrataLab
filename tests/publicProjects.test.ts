// What every trigger project published in this repo owes its reader (research notes: the list for a new project). A failure
// names the field. The values said about the database are read back from it: `have` must be made of phrases this file knows,
// so nothing in it goes unchecked. A new public project adds itself to PROJECTS, with the phrases of its own tables.
import { beforeAll, describe, expect, it } from 'vitest'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'
import type { ProjectStep, Situation, StepLesson, TheoryPoint, TriggerProject } from '../src/data/triggerProject/types'
import { rowsText } from '../src/core/triggerProject'
import type { ProjectDb } from '../src/db/projectRun'
import { openProjectDb } from './helpers/projectDb'

const PROJECTS: { project: TriggerProject; lessons: Partial<Record<string, StepLesson>> }[] = [{ project: KAYAKS, lessons: KAYAK_LESSONS }]

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAY = `\\d{1,2} (?:${MONTHS.join('|')})`
const AT = `${DAY} \\d\\d:\\d\\d`
/** "1 July 09:00" as the database writes it: 2026-07-01 09:00 */
const iso = (said: string) => {
  const [d, m, t] = said.split(' ')
  return `2026-${String(MONTHS.indexOf(m) + 1).padStart(2, '0')}-${d.padStart(2, '0')}${t ? ` ${t}` : ''}`
}
const plain = (text: string) => text.replace(/\[\[|\]\]/g, '')
const all = (text: string, pattern: string) => [...text.matchAll(new RegExp(pattern, 'g'))]

/** A phrase of `have`, and the query that must give `want` if the phrase is true. */
const PHRASES: [string, (m: RegExpMatchArray) => { sql: string; want: string }][] = [
  [`Rental (\\d+): (\\w+), (\\d+) h, from (${AT}), (?:not returned|returned (${AT}))`, (m) => ({
    sql: `SELECT k.name, r.hours, CONVERT(VARCHAR(16), r.start_at, 120), CONVERT(VARCHAR(16), r.returned_at, 120) FROM rentals r JOIN kayaks k ON k.kayak_id = r.kayak_id WHERE r.rental_id = ${m[1]}`,
    want: `${m[2]}|${m[3]}|${iso(m[4])}|${m[5] ? iso(m[5]) : 'NULL'}`,
  })],
  [`(single|double|sea) rate (\\d+\\.\\d\\d) an hour, (${DAY}) to (no end|${DAY})`, (m) => ({
    sql: `SELECT COUNT(*) FROM rates WHERE kind = '${m[1]}' AND price_per_hour = ${m[2]} AND valid_from = '${iso(m[3])}' AND ${m[4] === 'no end' ? 'valid_to IS NULL' : `valid_to = '${iso(m[4])}'`}`,
    want: '1',
  })],
  ['No kayak is a (\\w+)', (m) => ({ sql: `SELECT COUNT(*) FROM kayaks WHERE kind = '${m[1]}'`, want: '0' })],
  ['(\\w+) is (In|Out|Repair)', (m) => ({ sql: `SELECT status FROM kayaks WHERE name = '${m[1]}'`, want: m[2] })],
  ['([A-Z]+\\d+) is (\\d+)% off', (m) => ({ sql: `SELECT percent_off FROM vouchers WHERE code = '${m[1]}'`, want: m[2] })],
  ['([A-Z]+\\d+) is not a voucher', (m) => ({ sql: `SELECT COUNT(*) FROM vouchers WHERE code = '${m[1]}'`, want: '0' })],
]

const KAYAK_IDS: Record<string, string> = { Otter: '1', Heron: '2', Seal: '3', Pike: '4', Manta: '5', Eel: '6' }
const CUSTOMER_IDS: Record<string, string> = { Rita: '1', Tomas: '2', Ines: '3' }

/** `tries` against the statement it describes: row by row for VALUES, value by value for an UPDATE. */
function triesProblems(statement: string, said: Situation[], field: (i: number) => string): string[] {
  const out: string[] = []
  const rows = all(statement, "\\((\\d+),(\\d+),'([^']+)',(\\d+),(NULL|'\\w+')\\)")
  if (/\bVALUES\b/.test(statement)) {
    if (rows.length !== said.length) return [`${field(0)}: the statement has ${rows.length} rows, the situation ${said.length}`]
    rows.forEach(([, kayak, customer, start, hours, voucher], i) => {
      const t = plain(said[i].tries)
      const who = t.match(/(\w+) for (\w+)/)
      if (!who || KAYAK_IDS[who[1]] !== kayak || CUSTOMER_IDS[who[2]] !== customer) out.push(`${field(i)}.tries: kayak ${kayak} for customer ${customer} is not said`)
      if (!t.includes(`${hours} h`)) out.push(`${field(i)}.tries: ${hours} h is not said`)
      const when = all(t, AT).map((m) => iso(m[0]))
      if (when[0] !== start.slice(0, 16).replace('T', ' ')) out.push(`${field(i)}.tries: the start is ${start}`)
      const code = t.match(/[A-Z]+\d+/)?.[0]
      if ((code ?? 'NULL') !== voucher.replace(/'/g, '')) out.push(`${field(i)}.tries: the voucher is ${voucher}`)
    })
    return out
  }
  said.forEach((s, i) => {
    const t = plain(s.tries)
    for (const m of all(t, AT)) if (!statement.includes(iso(m[0]).replace(' ', 'T'))) out.push(`${field(i)}.tries: ${m[0]} is not in the statement`)
    const checks: [RegExp, string][] = [[/hours to (\d+)/, 'hours = $1'], [/add (\d+) to hours/, 'hours = hours + $1'], [/kayak_id to (\d+)/, 'kayak_id = $1'], [/price to (\d+)/, 'price = $1'], [/returned_at to NULL/, 'returned_at = NULL'], [/(\w+) to Repair/, "status = 'Repair'"]]
    for (const [re, sql] of checks) {
      const m = t.match(re)
      if (m && !statement.includes(sql.replace('$1', m[1] ?? ''))) out.push(`${field(i)}.tries: "${m[0]}" is not in the statement`)
    }
  })
  return out
}

for (const { project, lessons } of PROJECTS) {
  const steps = project.steps.filter((s) => !s.read)
  describe(`public project ${project.id}`, () => {
    let db: ProjectDb
    beforeAll(async () => {
      db = await openProjectDb(project.database)
    }, 120_000)

    const value = async (sql: string) => rowsText((await db.run(sql)).table!.rows)

    /** `have` is true and `result` comes out, at the statement the entry is about. */
    async function caseProblems(step: ProjectStep, c: ProjectStep['cases'][number]): Promise<string[]> {
      const at = `steps.${step.id}.cases.${c.id}`
      const said = c.situation
      if (!said?.length) return [`${at}.situation is missing`]
      const field = (i: number) => `${at}.situation[${i}]`
      const statements = c.do.split(/;[ \t]*\n/)
      // several commands: one entry per command, held to the database before and after it; one command: one entry per row
      const many = statements.length > 1
      if (many && said.length !== statements.length) return [`${at}.situation: ${statements.length} commands, ${said.length} entries`]
      const out = many ? statements.flatMap((s, i) => triesProblems(s, [said[i]], () => field(i))) : triesProblems(c.do, said, field)
      await db.fresh(project.setup, step.solution)
      const have = async (s: Situation, i: number) => {
        let rest = plain(s.have)
        for (const [pattern, fact] of PHRASES) {
          for (const m of all(rest, pattern)) {
            const { sql, want } = fact(m)
            const got = await value(sql)
            if (got !== want) out.push(`${field(i)}.have: "${m[0]}", the database says ${got || 'no such row'}`)
          }
          rest = rest.replace(new RegExp(pattern, 'g'), '')
        }
        if (rest === plain(s.have) || /[^\s.;]/.test(rest)) out.push(`${field(i)}.have: nothing checks "${rest.trim()}"`)
      }
      const result = async (s: Situation, i: number) => {
        for (const m of all(s.result ?? '', '(\\w+) (?:becomes|stays) (In|Out|Repair)')) {
          const got = await value(`SELECT status FROM kayaks WHERE name = '${m[1]}'`)
          if (got !== m[2]) out.push(`${field(i)}.result: "${m[0]}", the database says ${got}`)
        }
      }
      for (const [k, statement] of statements.entries()) {
        if (many) await have(said[k], k)
        else for (const [i, s] of said.entries()) await have(s, i)
        const run = await db.run(statement)
        if (run.errors.length) out.push(`${at}.do: ${run.errors[0]}`)
        if (many) await result(said[k], k)
        else for (const [i, s] of said.entries()) await result(s, i)
      }
      // what the outcome says, against the rows the case expects
      const expected = c.expect.split(';').filter(Boolean)
      const cells = expected.flatMap((r) => r.split('|'))
      said.forEach((s, i) => {
        for (const m of all(s.result ?? '', 'price (\\d+\\.\\d\\d)|saved with ([A-Z]+\\d+)')) if (!cells.includes(m[1] ?? m[2])) out.push(`${field(i)}.result: "${m[0]}" is not among the expected rows`)
      })
      if (/WHERE rental_id > 2/.test(c.look) && said.filter((s) => s.ok && !s.result?.startsWith('no rows')).length !== expected.length) out.push(`${at}.situation: ${said.filter((s) => s.ok && !s.result?.startsWith('no rows')).length} entries are ok, ${expected.length} rows are expected`)
      return out
    }

    for (const step of steps) {
      it(`${step.id}: every case says its situation, and the database agrees`, { timeout: 120_000 }, async () => {
        const out: string[] = []
        for (const c of step.cases) out.push(...await caseProblems(step, c))
        expect(out).toEqual([])
      })

      it(`${step.id}: the rule in four lines, the skeleton, another story`, () => {
        const lesson = lessons[step.id]!
        for (const k of ['task', 'wrong', 'need', 'how'] as const) expect(lesson.brief?.[k]?.trim(), `lessons.${step.id}.brief.${k}`).toBeTruthy()
        const outline = (lesson.theory ?? []).filter((p): p is TheoryPoint => typeof p !== 'string' && !!p.outline)
        expect(outline.length, `lessons.${step.id}.theory: no point with outline: true`).toBeGreaterThan(0)
        const code = outline.map((p) => p.code ?? '').join('\n')
        expect(code, `lessons.${step.id}.theory: the outline is not of ${step.trigger}`).toContain(`TRIGGER ${step.trigger} `)
        // the skeleton asks, it does not answer: no condition of a blank is written in it
        for (const g of lesson.gaps ?? []) if (/=| IS /.test(g.text)) expect(code, `lessons.${step.id}.theory: the outline gives away "${g.text}"`).not.toContain(g.text)
        expect(lesson.story?.pairs.length, `lessons.${step.id}.story`).toBeGreaterThan(0)
      })
    }

    it('the rows of a table are described in short lines', () => {
      const texts = [
        ...project.tables.map((t) => [`project.tables.${t.name}.about`, t.about] as const),
        ...project.steps.flatMap((s) => Object.entries(s.about ?? {}).map(([t, v]) => [`steps.${s.id}.about.${t}`, v] as const)),
      ]
      expect(texts.flatMap(([field, v]) => v.split('\n').filter((l) => l.length > 160).map((l) => `${field}: a line of ${l.length} characters`))).toEqual([])
      for (const s of steps) for (const t of s.tables) expect(s.about?.[t], `steps.${s.id}.about.${t} is missing`).toBeTruthy()
    })
  })
}
