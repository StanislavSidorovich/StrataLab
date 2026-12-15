// The "Checked against SQL Server 2025" page: its numbers add up and agree with the check's own record, the address parses, and
// everything it links to is shipped and clean (English, no machine or user names).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sqlserverFromHash, SQLSERVER_HASH } from '../src/core/sqlserverLink'
import { CATEGORIES, DIFFERENCES, FILES, HAND_CHECKS, TOTALS } from '../src/data/sqlserverCheck'

const summary = JSON.parse(readFileSync('docs/sqlserver/full-check-summary.json', 'utf8'))

describe('numbers', () => {
  it('the categories add up to the totals', () => {
    const sum = (k: 'scripts' | 'identical' | 'formatting' | 'undefinedOrder' | 'differ') => CATEGORIES.reduce((a, c) => a + c[k], 0)
    expect(sum('scripts')).toBe(TOTALS.total)
    expect(sum('identical')).toBe(TOTALS.identical)
    expect(sum('formatting')).toBe(TOTALS.formatting)
    expect(sum('undefinedOrder')).toBe(TOTALS.undefinedOrder)
    expect(sum('differ')).toBe(TOTALS.differ)
    for (const c of CATEGORIES) expect(c.identical + c.formatting + c.undefinedOrder + c.differ).toBe(c.scripts)
    expect(TOTALS.identical + TOTALS.formatting + TOTALS.undefinedOrder + TOTALS.differ).toBe(TOTALS.total)
  })
  it('agree with the record of the check', () => {
    const s = summary.summary
    expect([s.total, s.identical, s.formattingOnly, s.undefinedOrder, s.differences]).toEqual([TOTALS.total, TOTALS.identical, TOTALS.formatting, TOTALS.undefinedOrder, TOTALS.differ])
    const by = s.byKind
    const rows = [by.solution, by.start, by.trap, by.option, by.deep, by.bank, by.error]
    rows.forEach((r: any, i: number) => expect([r.total, r.identical, r.formattingOnly, r.undefinedOrder, r.differences]).toEqual([CATEGORIES[i].scripts, CATEGORIES[i].identical, CATEGORIES[i].formatting, CATEGORIES[i].undefinedOrder, CATEGORIES[i].differ]))
  })
  it('lists exactly the cases the record calls different', () => {
    const real = summary.cases.filter((c: any) => c.verdict === 'differ').map((c: any) => c.id).sort()
    expect(DIFFERENCES.map((d) => d.id).sort()).toEqual(real)
    expect(DIFFERENCES).toHaveLength(TOTALS.differ)
  })
})

describe('address', () => {
  it('parses', () => {
    expect(sqlserverFromHash(SQLSERVER_HASH)).toBe(true)
    expect(sqlserverFromHash('#sqlserver=check&x=1')).toBe(true)
    expect(sqlserverFromHash('#practice=exam')).toBe(false)
    expect(sqlserverFromHash('')).toBe(false)
  })
})

describe('shipped files', () => {
  const dir = 'public/sqlserver'
  it('the downloads and every picture exist', () => {
    for (const f of Object.values(FILES)) expect(existsSync(`public/${f.href}`), f.href).toBe(true)
    for (const c of HAND_CHECKS) for (const i of [...c.ssms, ...c.lab]) expect(existsSync(`public/${i.img}`), i.img).toBe(true)
  })
  it('the SQL files are English and the hand check is the library plus the checks, unchanged in its code', () => {
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql'))) {
      const text = readFileSync(`${dir}/${f}`, 'utf8')
      expect(text, f).not.toMatch(/[\u0400-\u04FF]/)
      expect(readFileSync(`docs/sqlserver/${f}`, 'utf8'), `${f} in docs and public are the same`).toBe(text)
    }
  })
  it('no machine or user name in anything the page ships', () => {
    const files = readdirSync(dir).filter((n) => /\.(sql|webp|png)$/.test(n))
    for (const f of files) expect(readFileSync(`${dir}/${f}`).toString('latin1'), f).not.toMatch(/DESKTOP-|gl502/i)
    for (const f of ['src/ui/SqlServerCheck.tsx', 'src/data/sqlserverCheck.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/DESKTOP-|gl502/i)
  })
  it('no long dashes in the page text', () => {
    for (const f of ['src/ui/SqlServerCheck.tsx', 'src/data/sqlserverCheck.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/[\u2013\u2014]/)
  })
})
