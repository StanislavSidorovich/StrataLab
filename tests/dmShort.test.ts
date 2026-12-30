// "Theory in short": the address, the moves between tabs and chapters, what counts as read, and the written data.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { chapterCount, isRead, markSeen, parseSeen, placeOf, stepFrom, tabsOf, type ShortChapter } from '../src/core/dmShort'
import { mergeBanks, type ExamBank } from '../src/core/examBank'
import { CARD_TOPIC } from '../src/data/dmCards'

const chapters = JSON.parse(readFileSync('src/data/dmShort/chapters.json', 'utf8')) as ShortChapter[]
const DIR = 'src/data/dmShort/figures'
const figure = (name: string) => readFileSync(`${DIR}/${name}.svg`, 'utf8')
const banks = readdirSync('src/data/examBanks').filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort()
const bank = mergeBanks(banks.map((f) => JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')) as ExamBank)).bank
const textOf = (c: ShortChapter) => c.ideas + c.topics.map((t) => t.html).join('') + c.mix.map((m) => m.x + m.y).join('') + (c.mixIntro ?? '') + (c.reminder ?? '') + (c.extra ?? '')
const marks = (s: string) => [...s.matchAll(/<!--fig:([\w-]+)-->/g)].map((m) => m[1])

describe('the address', () => {
  it('goes there and back', () => {
    const hash = courseHash({ course: 'dm', theory: 'clust', tab: 'dbscan' })
    expect(hash).toBe('#course=dm&theory=clust&tab=dbscan')
    expect(courseFromHash(hash)).toMatchObject({ course: 'dm', theory: 'clust', tab: 'dbscan' })
    expect(courseFromHash('#course=dm&theory=1')).toMatchObject({ theory: '1' })
  })
  it('keeps a mistyped one in the section', () => {
    expect(courseFromHash('#course=dm&theory=No%20Such&tab=%3Cb%3E')).toMatchObject({ theory: 'unknown', tab: 'unknown' })
  })
})

describe('places', () => {
  const last = chapters.length - 1
  it('opens the start, a chapter, a tab', () => {
    expect(placeOf(chapters, '1')).toEqual({ chapter: 0, tab: 0 })
    expect(placeOf(chapters, 'clust', 'dbscan')).toEqual({ chapter: 6, tab: 2 })
  })
  it('says what it does not have and opens the start', () => {
    expect(placeOf(chapters, 'nope')).toEqual({ chapter: 0, tab: 0, unknown: { what: 'chapter', value: 'nope' } })
    expect(placeOf(chapters, 'som', 'nope')).toEqual({ chapter: 7, tab: 0, unknown: { what: 'tab', value: 'nope' } })
  })
  it('steps over the chapter ends and stops at the ends of the section', () => {
    expect(stepFrom(chapters, { chapter: 0, tab: 0 }, -1)).toBeNull()
    expect(stepFrom(chapters, { chapter: 0, tab: tabsOf(chapters[0]).length - 1 }, 1)).toEqual({ chapter: 1, tab: 0 })
    expect(stepFrom(chapters, { chapter: 1, tab: 0 }, -1)).toEqual({ chapter: 0, tab: tabsOf(chapters[0]).length - 1 })
    expect(stepFrom(chapters, { chapter: last, tab: tabsOf(chapters[last]).length - 1 }, 1)).toBeNull()
  })
})

describe('read marks', () => {
  it('needs every tab, and survives rubbish', () => {
    let seen = parseSeen('not json')
    expect(seen).toEqual({})
    expect(parseSeen('[1]')).toEqual({})
    expect(parseSeen('{"a":1,"b":["x",2]}')).toEqual({ b: ['x'] })
    for (const t of tabsOf(chapters[0]).slice(1)) seen = markSeen(seen, chapters[0].id, t.id)
    expect(isRead(seen, chapters[0])).toBe(false)
    seen = markSeen(seen, chapters[0].id, 'ideas')
    expect(isRead(seen, chapters[0])).toBe(true)
    expect(markSeen(seen, chapters[0].id, 'ideas')).toBe(seen)
  })
})

describe('the data', () => {
  it('has nine chapters in the order of the course, 69 minutes', () => {
    expect(chapters.map((c) => c.id)).toEqual(['intro', 'vis', 'prep', 'reduct', 'assoc', 'rfm', 'clust', 'som', 'superv'])
    expect(chapters.map((c) => c.id)).toEqual([...new Set(bank.topics.map((t) => t.part))])
    expect(chapters.reduce((n, c) => n + c.minutes, 0)).toBe(69)
  })
  it('has tab ids of its own in each chapter', () => {
    for (const c of chapters) expect(new Set(tabsOf(c).map((t) => t.id)).size).toBe(tabsOf(c).length)
  })
  it('links only to topics that have a card', () => {
    const topics = new Set(Object.values(CARD_TOPIC))
    const bad = chapters.flatMap((c) => c.links.filter((l) => !topics.has(l.topic)).map((l) => `${c.id}: ${l.topic}`))
    expect(bad).toEqual([])
    expect(chapters.find((c) => c.id === 'clust')!.links.map((l) => l.topic)).toEqual(expect.arrayContaining(['hdbscan-01', 'spect-01', 'dbscan-03', 'eval-05', 'eval-08']))
  })
  it('uses every figure file and names no missing one', () => {
    const used = chapters.flatMap((c) => marks(textOf(c)))
    expect([...used].sort()).toEqual(readdirSync(DIR).map((f) => f.replace(/\.svg$/, '')).sort())
  })
  it('gives each picture of chapters 3 to 9 a question, a Notice line and a text alternative', () => {
    for (const c of chapters.slice(2)) {
      const html = textOf(c)
      const shown = html.split('<div class="th-shown">').slice(1)
      expect(shown.length, `${c.id} has no picture with a question`).toBeGreaterThan(0)
      for (const s of shown) {
        expect(s, c.id).toMatch(/^<h3 class="th-h3">[^<]*\?[^<]*<\/h3>/)
        expect(s, c.id).toContain('<p class="th-notice"><b>Notice:</b> ')
      }
      for (const name of marks(html)) expect(figure(name), name).toMatch(/aria-label="[^"]{10,}"/)
    }
  })
  it('marks every centre with a star and a label in words', () => {
    for (const k of [1, 2, 3, 4]) {
      const s = figure(`clust-kmeans-${k}`)
      expect(s.match(/<polygon[^>]*class="cen[ab]"/g)).toHaveLength(2)
      expect(s).toContain('centre A')
    }
    expect(figure('clust-ways').match(/<polygon[^>]*class="cen[ab]"/g)).toHaveLength(2)
    expect(readdirSync(DIR).some((f) => /<line[^>]*class="cen/.test(figure(f.replace(/\.svg$/, ''))))).toBe(false)
  })
})

describe('chapterCount', () => {
  it('counts a chapter in two parts once, and unnumbered ones one each', () => {
    expect(chapterCount([{ num: '1' }, { num: '3a' }, { num: '3b' }])).toBe(2)
    expect(chapterCount([{}, {}])).toBe(2)
    expect(chapterCount([])).toBe(0)
  })
})
