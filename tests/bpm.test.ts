// BPM, the third course: the theory address and data, the exam format, the links between them and the bank import.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BPM_EXAM, BPM_FORMAT, BPM_SHORT_EXAM, TOPIC_PLACE, bpmQuotas, bpmTheoryPlace, withBpmExams } from '../src/core/bpmExam'
import { checkValue, parseBpmSource, publicRef, reportBpm, showsValue, toBpmBank } from '../src/core/bpmBankImport'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { placeOf, tabsOf } from '../src/core/dmShort'
import { checkBank, drawPaper, inMock, type ExamBank } from '../src/core/examBank'
import { mockFromHash, mockHash } from '../src/core/mockLink'
import { drawPreset, presetUnits } from '../src/core/mockPreset'
import { reviewLinks } from '../src/core/mockReview'
import { CHAPTERS } from '../src/data/bpmShort/chapters'

const DIR = 'src/data/bpmShort/figures'
const all = JSON.stringify(CHAPTERS)
const bank = JSON.parse(readFileSync('src/data/examBanks/bpm.bank.json', 'utf8')) as ExamBank
const full = withBpmExams(bank)
const CHAPTER_IDS = ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8']

describe('the theory address', () => {
  it('goes there and back', () => {
    const hash = courseHash({ course: 'bpm', theory: 'ch3a', tab: 'gateways' })
    expect(hash).toBe('#course=bpm&theory=ch3a&tab=gateways')
    expect(courseFromHash(hash)).toMatchObject({ course: 'bpm', theory: 'ch3a', tab: 'gateways' })
    // what Quaera Flow links to
    expect(courseFromHash('#course=bpm&theory=1')).toMatchObject({ course: 'bpm', theory: '1' })
    expect(courseFromHash('#course=bpm')).toMatchObject({ course: 'bpm', theory: '1' })
    expect(courseFromHash('#course=BPM&topic=x')).toMatchObject({ course: 'bpm', theory: '1' })
    expect(courseFromHash('#project=bpm')).toBeNull()
  })
  it('keeps a mistyped one in the section', () => {
    expect(courseFromHash('#course=bpm&theory=No%20Such&tab=%3Cb%3E')).toMatchObject({ theory: 'unknown', tab: 'unknown' })
    expect(placeOf(CHAPTERS, 'nope')).toMatchObject({ chapter: 0, unknown: { what: 'chapter' } })
    expect(placeOf(CHAPTERS, 'ch4', 'nope')).toMatchObject({ tab: 0, unknown: { what: 'tab' } })
  })
})

describe('the theory data', () => {
  it('has chapters 1 to 8, with 3 and 6 in two parts', () => {
    expect(CHAPTERS.map((c) => c.id)).toEqual(['ch1', 'ch2', 'ch3a', 'ch3b', 'ch4', 'ch5', 'ch6a', 'ch6b', 'ch7', 'ch8'])
    expect(CHAPTERS.map((c) => c.num)).toEqual(['1', '2', '3a', '3b', '4', '5', '6a', '6b', '7', '8'])
  })
  it('gives each chapter its own tab ids, mix-ups and a task with an answer', () => {
    for (const c of CHAPTERS) {
      const ids = tabsOf(c).map((t) => t.id)
      expect(new Set(ids).size, c.id).toBe(ids.length)
      expect(c.mix.length, c.id).toBeGreaterThanOrEqual(3)
      expect(c.question && c.answer && c.reminder, c.id).toBeTruthy()
    }
  })
  it('uses every figure file and names no missing one', () => {
    const used = [...all.matchAll(/<!--fig:([\w-]+)-->/g)].map((m) => m[1])
    expect([...new Set(used)].sort()).toEqual(readdirSync(DIR).map((f) => f.replace(/\.svg$/, '')).sort())
  })
  it('links every chapter to its questions, and has no long dash', () => {
    for (const c of CHAPTERS) expect(c.links.map((l) => l.topic), c.id).toEqual([`ch${c.num![0]}`])
    expect(all).not.toMatch(/\u2014/)
  })
})

describe('the footprint example of chapter 8', () => {
  it('is what its four traces give', () => {
    const tab = CHAPTERS.find((c) => c.id === 'ch8')!.topics.find((t) => t.id === 'footprint')!
    const traces = /data-traces="1">([a-f· ]+)</.exec(tab.html)![1].split('·').map((t) => t.trim())
    expect(traces).toEqual(['abcde', 'acbde', 'abcdf', 'acbdf'])
    const next = new Set(traces.flatMap((t) => [...t].slice(1).map((y, i) => t[i] + y)))
    const names = [...new Set(traces.join(''))].sort()
    const sign = (x: string, y: string) => (next.has(x + y) ? (next.has(y + x) ? '||' : '→') : next.has(y + x) ? '←' : '#')
    const rows = [...tab.html.matchAll(/<tr>(.*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[dh]>(.*?)<\/t[dh]>/g)].map((c) => c[1]))
    expect(rows).toEqual([['', ...names], ...names.map((x) => [x, ...names.map((y) => sign(x, y))])])
  })
})

describe('from a question to its chapter', () => {
  it('names a chapter and a tab that exist for every topic of the bank', () => {
    for (const t of bank.topics) {
      const [chapter, tab] = bpmTheoryPlace(t.id, t.part)!
      expect(placeOf(CHAPTERS, chapter, tab).unknown, t.id).toBeFalsy()
      expect(chapter.slice(0, 3), t.id).toBe(t.part)
    }
    const ids = new Set(bank.topics.map((t) => t.id))
    expect(Object.keys(TOPIC_PLACE).filter((id) => !ids.has(id))).toEqual([])
  })
  it('gives the link of the review, and none for a topic it cannot place', () => {
    expect(reviewLinks('bpm', 'bpm-littles-law', 'ch6')).toEqual([{ label: 'Theory in short: chapter 6a', href: '#course=bpm&theory=ch6a&tab=little' }])
    expect(reviewLinks('bpm', 'someone-elses', undefined)).toEqual([])
    expect(reviewLinks('bpm', 'constructor', undefined)).toEqual([])
  })
})

describe('the exam format', () => {
  const count = (exam: string, seed: number) => {
    const p = drawPaper(full, full.exams.find((e) => e.id === exam)!, seed)
    const topicOf = new Map(full.questions.map((q) => [q.id, q.topic]))
    const partOf = new Map(full.topics.map((t) => [t.id, t.part!]))
    const by: Record<string, number> = {}
    for (const i of p.items) by[partOf.get(topicOf.get(i.id)!)!] = (by[partOf.get(topicOf.get(i.id)!)!] ?? 0) + 1
    return { p, by }
  }
  it('is 30 pick-one questions in 45 minutes, chapters in the shares of the bank, held questions never', () => {
    expect(BPM_FORMAT).toMatchObject({ questions: 30, minutes: 45, short: { questions: 10 } })
    const held = new Set(bank.questions.filter((q) => !inMock(q)).map((q) => q.id))
    expect(held.size).toBeGreaterThan(0)
    for (const seed of [1, 2, 3, 4821]) {
      const { p, by } = count(BPM_EXAM, seed)
      expect(p.short).toBe(0)
      expect(p.items).toHaveLength(30)
      expect(new Set(p.items.map((i) => i.id)).size).toBe(30)
      expect(p.items.some((i) => held.has(i.id))).toBe(false)
      expect(by).toEqual({ ch1: 3, ch2: 4, ch3: 6, ch4: 3, ch5: 3, ch6: 6, ch7: 3, ch8: 2 })
    }
  })
  it('has a short paper of 10', () => {
    expect(count(BPM_SHORT_EXAM, 1).p.items).toHaveLength(10)
  })
  it('passes the checker with its exams added, and adds them once', () => {
    expect(checkBank(full, true).errors).toEqual([])
    expect(withBpmExams(full).exams).toHaveLength(2)
  })
  it('gives the places of a missing chapter to the others, and no paper for an empty bank', () => {
    const without = { ...bank, questions: bank.questions.filter((q) => q.lesson !== 3) }
    const q = bpmQuotas(without, 30)
    expect(q.get('ch3') ?? 0).toBe(0)
    expect([...q.values()].reduce((a, b) => a + b, 0)).toBe(30)
    expect(withBpmExams({ ...bank, questions: [] }).exams).toEqual([])
  })
  it('offers each chapter as a topic, and the link from a chapter draws ten of its questions', () => {
    expect(presetUnits(full).map((u) => u.id)).toEqual(CHAPTER_IDS)
    const ids = drawPreset(full, 'quick', ['ch3'], 1)
    expect(ids).toHaveLength(10)
    for (const id of ids) expect(full.questions.find((q) => q.id === id)!.lesson).toBe(3)
    expect(mockFromHash(mockHash({ course: 'bpm', exam: 'preset-quick~ch3', seed: 1 }))).toMatchObject({ course: 'bpm', exam: 'preset-quick~ch3', seed: 1 })
  })
})

describe('the bank', () => {
  it('passes the checker, holds own questions only and every check gives its right option', () => {
    expect(checkBank(bank, true).errors).toEqual([])
    const r = reportBpm(bank)
    expect(r.checked).toBeGreaterThan(0)
    expect(r.failed).toEqual([])
    expect(r.twins).toEqual([])
    expect(r.unchecked).toEqual([])
    expect(r.duplicateStems).toEqual([])
    expect(r.longDashes).toEqual([])
    expect(JSON.stringify(bank)).not.toMatch(/slides-ch|\.txt/)
  })
})

describe('the import', () => {
  const source = {
    topics: [{ id: 't', title: 'T', chapter: 6 }],
    questions: [{ id: 'q1', topic: 't', chapter: 6, kind: 'mcq', level: 'core', calc: true, check: '10 / 4', stem: 'Ten over four?', options: [{ text: '2.5 days', right: true, why: 'w' }, { text: '4 days', why: 'w' }, { text: '6 days', why: 'w' }, { text: '40 days', why: 'w' }], why: 'w', source: 'own', sourceRef: 'slides-ch6.txt, p. 2; exercises-ch6-solutions.txt, p. 1' }],
  }
  it('reads fenced JSON, and says when there is nothing to read', () => {
    expect(parseBpmSource('```json\n' + JSON.stringify(source) + '\n```').questions).toHaveLength(1)
    expect(() => parseBpmSource('  ')).toThrow(/empty/)
    expect(() => parseBpmSource('{}')).toThrow(/topics/)
  })
  it('turns the source into a bank', () => {
    const b = toBpmBank(parseBpmSource(JSON.stringify(source)))
    expect(b.topics).toEqual([{ id: 't', title: 'T', part: 'ch6', lesson: 6 }])
    expect(b.questions[0]).toMatchObject({ lesson: 6, sourceRef: 'Chapter 6, p. 2' })
    expect(b.questions[0]).not.toHaveProperty('chapter')
    expect(checkBank(b, true).errors).toEqual([])
    expect(publicRef('reading-hammer-1990.txt, p. 3')).toBe('Hammer (1990), p. 3')
  })
  it('recomputes a check, and refuses anything but arithmetic', () => {
    expect(checkValue('10 / 4')).toBe(2.5)
    expect(checkValue('2 ** 3')).toBe(8)
    for (const bad of ['process.exit()', '1 / 0', '', '(1']) expect(checkValue(bad), bad).toBeNull()
    expect(showsValue('About 1,234 cases', 1234.2)).toBe(true)
    expect(showsValue('11.9%', 0.1189)).toBe(true)
    expect(showsValue('3 days', 2.4)).toBe(false)
  })
  it('reports a check that does not match', () => {
    const wrong = toBpmBank(parseBpmSource(JSON.stringify({ ...source, questions: [{ ...source.questions[0], check: '10 / 2' }] })))
    expect(reportBpm(wrong).failed).toEqual(['q1'])
  })
})
