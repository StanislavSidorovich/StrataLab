// The DBMS "Theory in short": the address, the eight chapters and their minutes, figures, and "Read more" links that exist.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dbmsShortFromHash, dbmsShortHash } from '../src/core/dbmsShort'
import { placeOf, tabsOf } from '../src/core/dmShort'
import { hashWithoutPractice, practiceFromHash } from '../src/core/sqlPractice'
import { CHAPTERS } from '../src/data/dbmsShort/chapters'
import { DBMS_SHORT_CHAPTERS, DBMS_SHORT_MINUTES } from '../src/data/dbmsShort/meta'
import { PAGE_SECTIONS } from '../src/data/examPrep'

const DIR = 'src/data/dbmsShort/figures'
const all = JSON.stringify(CHAPTERS)

describe('the address', () => {
  it('goes there and back, inside the exam page', () => {
    const hash = dbmsShortHash('select', 'joins')
    expect(hash).toBe('#practice=exam&theory=select&tab=joins')
    expect(dbmsShortFromHash(hash)).toEqual({ theory: 'select', tab: 'joins' })
    expect(dbmsShortFromHash(dbmsShortHash())).toEqual({ theory: '1' })
    expect(practiceFromHash(hash)?.kind).toBe('exam')
    expect(dbmsShortFromHash('#practice=sql&theory=1')).toBeNull()
    expect(dbmsShortFromHash('#course=dm&theory=1')).toBeNull()
  })
  it('keeps a mistyped one in the section', () => {
    expect(dbmsShortFromHash('#practice=exam&theory=No%20Such&tab=%3Cb%3E')).toEqual({ theory: 'unknown', tab: 'unknown' })
    expect(placeOf(CHAPTERS, 'nope')).toMatchObject({ chapter: 0, unknown: { what: 'chapter' } })
    expect(placeOf(CHAPTERS, 'views', 'nope')).toMatchObject({ chapter: 7, tab: 0, unknown: { what: 'tab' } })
  })
  it('is left behind by the other practice addresses', () => {
    expect(hashWithoutPractice('#practice=exam&theory=er&tab=mix')).toBe('')
  })
})

describe('the data', () => {
  it('has eight chapters, 60 to 65 minutes, as the exam page says', () => {
    expect(CHAPTERS.map((c) => c.id)).toEqual(['er', 'pdm', 'select', 'group', 'change', 'program', 'triggers', 'views'])
    expect(CHAPTERS).toHaveLength(DBMS_SHORT_CHAPTERS)
    const minutes = CHAPTERS.reduce((n, c) => n + c.minutes, 0)
    expect(minutes).toBe(DBMS_SHORT_MINUTES)
    expect(minutes).toBeGreaterThanOrEqual(60)
    expect(minutes).toBeLessThanOrEqual(65)
  })
  it('gives each chapter its own tab ids, a how-to, mix-ups and a task with a rule beside it', () => {
    for (const c of CHAPTERS) {
      const ids = tabsOf(c).map((t) => t.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids, c.id).toContain('howto')
      expect(c.mix.length, c.id).toBeGreaterThanOrEqual(3)
      expect(c.question && c.answer && c.reminder, c.id).toBeTruthy()
    }
  })
  it('links only to sections of the exam page', () => {
    const sections = new Set(PAGE_SECTIONS.map((s) => s.id))
    expect(CHAPTERS.flatMap((c) => c.links.filter((l) => !sections.has(l.topic)).map((l) => `${c.id}: ${l.topic}`))).toEqual([])
    for (const c of CHAPTERS) expect(c.links.length, c.id).toBeGreaterThan(0)
  })
  it('uses every figure file and names no missing one', () => {
    const used = [...all.matchAll(/<!--fig:([\w-]+)-->/g)].map((m) => m[1])
    expect([...new Set(used)].sort()).toEqual(readdirSync(DIR).map((f) => f.replace(/\.svg$/, '')).sort())
  })
  it('keeps the figures as the script draws them', () => {
    for (const f of readdirSync(DIR)) expect(readFileSync(`${DIR}/${f}`, 'utf8')).toMatch(/viewBox="0 0 400 \d+" role="img" aria-label="/)
  })
  it('has no long dash and nothing the course did not teach', () => {
    expect(all).not.toMatch(/\u2014/)
    expect(all).not.toMatch(/TRY\b|CATCH\b|\bMERGE\b|\bOVER \(|CREATE (UNIQUE )?INDEX/)
  })
})
