import { describe, expect, it } from 'vitest'
import { chaptersRead, continueOf, COURSE_IDS, dbmsAlias, isCoursesHash, pageHash, parseCourseLast, placeOfHash, progressWords, testsHash, theoryHash } from '../src/core/courses'
import { courseFromHash } from '../src/core/courseLink'
import { dbmsShortFromHash } from '../src/core/dbmsShort'
import { parseSeen, tabsOf, type ShortChapter } from '../src/core/dmShort'
import { mockFromHash } from '../src/core/mockLink'
import { CHAPTERS as BPM } from '../src/data/bpmShort/chapters'
import { CHAPTERS as DG } from '../src/data/dgShort/chapters'

const readAll = (chapters: ShortChapter[]) => Object.fromEntries(chapters.map((c) => [c.id, tabsOf(c).map((t) => t.id)]))

describe('the five courses', () => {
  it('every kind of page of every course is an address the app reads as that page', () => {
    for (const id of COURSE_IDS) {
      const theory = theoryHash(id)
      expect(id === 'dbms' ? !!dbmsShortFromHash(theory) : courseFromHash(theory)?.theory === '1').toBe(true)
      expect(mockFromHash(pageHash(id, 'mock'))?.course).toBe(id)
      expect(placeOfHash(testsHash(id))).toMatchObject({ course: id, kind: 'tests' })
    }
  })
  it('#course=dbms is the DBMS theory, other addresses are left alone', () => {
    expect(dbmsAlias('#course=dbms&theory=1')).toBe('#practice=exam&theory=1')
    expect(dbmsAlias('#course=dbms&theory=ch2&tab=mix')).toBe('#practice=exam&theory=ch2&tab=mix')
    expect(dbmsAlias('#course=dbms')).toBe('#practice=exam&theory=1')
    expect(dbmsAlias('#course=dm&theory=1')).toBeNull()
    expect(dbmsAlias('#practice=exam')).toBeNull()
  })
  it('#courses', () => {
    expect(isCoursesHash('#courses')).toBe(true)
    expect(isCoursesHash('#course=dm')).toBe(false)
    expect(isCoursesHash('')).toBe(false)
  })
})

describe('the last course page', () => {
  it('names course pages and nothing else', () => {
    expect(placeOfHash('#course=dg&theory=ch3')).toMatchObject({ course: 'dg', kind: 'theory', chapter: 'ch3' })
    expect(placeOfHash('#mock=bi&exam=preset-quick&seed=4')).toMatchObject({ course: 'bi', kind: 'mock', hash: '#mock=bi' })
    expect(placeOfHash('#project=dm')).toMatchObject({ course: 'dm', kind: 'project' })
    for (const not of ['', '#courses', '#practice=python', '#practice=exam&class=1', '#course=dm&class=1', '#build=kaiyo-sales', '#mock=zzz']) expect(placeOfHash(not), not).toBeNull()
  })
  it('broken or foreign storage is no place', () => {
    for (const raw of [null, '', '{', '[]', '"x"', '{"hash":3}', '{"hash":"#practice=python"}']) expect(parseCourseLast(raw), String(raw)).toBeNull()
    expect(parseCourseLast('{"hash":"#course=dg&theory=ch3"}')?.chapter).toBe('ch3')
  })
  it('says where it goes; a chapter or topic that is gone is left out', () => {
    expect(continueOf(placeOfHash('#course=dg&theory=ch3')!, DG).label).toBe('Continue: Data Governance, chapter 3')
    expect(continueOf(placeOfHash('#course=bpm&theory=ch3b')!, BPM).label).toBe('Continue: Business Process Management, chapter 3b')
    expect(continueOf(placeOfHash('#course=dg&theory=sprint')!, DG).label).toBe('Continue: Data Governance, Exam sprint')
    expect(continueOf(placeOfHash('#course=dg&theory=ch99')!, DG)).toEqual({ label: 'Continue: Data Governance, theory', href: '#course=dg&theory=1' })
    expect(continueOf(placeOfHash('#course=dm&topic=gone-01')!, [], [])).toEqual({ label: 'Continue: Data Mining, study cards', href: '#course=dm' })
  })
})

describe('chapters read', () => {
  it('counts a chapter in two parts once, only when both are read, and never the sprint page', () => {
    const none = chaptersRead(BPM, {})
    expect(none).toEqual({ read: 0, total: 8 })
    expect(chaptersRead(BPM, readAll(BPM))).toEqual({ read: 8, total: 8 })
    const half = readAll(BPM.filter((c) => c.id !== 'ch3b'))
    expect(chaptersRead(BPM, half).read).toBe(7)
    expect(chaptersRead(DG, readAll(DG)).total).toBe(6)
  })
  it('broken storage is nothing read, and the words never show an empty count as a fault', () => {
    expect(chaptersRead(DG, parseSeen('{oops')).read).toBe(0)
    expect(progressWords({ read: 0, total: 6 })).toBe('No chapter read yet')
    expect(progressWords({ read: 3, total: 7 })).toBe('3 of 7 chapters read')
    expect(progressWords({ read: 6, total: 6 })).toBe('All 6 chapters read')
  })
})
