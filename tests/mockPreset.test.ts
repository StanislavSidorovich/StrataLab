// The one-click papers of the mock page: levels, counts, the same seed giving the same paper, shortfall, the address, and the
// slide references of "What to review".
import { describe, expect, it } from 'vitest'
import { drawPaper } from '../src/core/examBank'
import { mockFromHash, mockHash } from '../src/core/mockLink'
import { chosenUnits, drawPreset, parseChoice, parsePresetExamId, presetExam, presetExamId, presetSize, presetUnits, DM_REAL_EXAM } from '../src/core/mockPreset'
import { slideRefs } from '../src/core/slideRefs'
import { loadPublicBank } from '../src/data/examBanks'

const dbms = (await loadPublicBank('dbms'))!
const dm = (await loadPublicBank('dm'))!
const q = new Map([...dbms.questions, ...dm.questions].map((x) => [x.id, x]))

describe('units', () => {
  it('lists the DBMS lectures and the Data Mining chapters in course order', () => {
    expect(presetUnits(dbms).map((u) => u.id)).toEqual(['1', '2', '3', '4', '5', '9', '10', '11', '12', '13'])
    expect(presetUnits(dm).map((u) => u.id)).toEqual(['intro', 'vis', 'prep', 'assoc', 'rfm', 'clust', 'som', 'reduct', 'superv'])
    for (const u of [...presetUnits(dbms), ...presetUnits(dm)]) expect(u.count).toBeGreaterThan(0)
  })
  it('keeps only units that exist, and null means all', () => {
    const u = presetUnits(dm)
    expect(chosenUnits(u, null)).toHaveLength(9)
    expect(chosenUnits(u, ['som', 'nope'])).toEqual(['som'])
    expect(chosenUnits(u, [])).toEqual([])
    expect(presetSize(u, 'quick', [])).toBe(0)
  })
})

describe.each([['dbms', dbms], ['dm', dm]] as const)('the draw, %s', (_, bank) => {
  it('takes the wanted number of different pick-one questions, Basic and Core only in a quick check', () => {
    for (const [preset, n] of [['quick', 10], ['standard', 20], ['exam', 30]] as const) {
      const ids = drawPreset(bank, preset, null, 7)
      expect(ids).toHaveLength(n)
      expect(new Set(ids).size).toBe(n)
      expect(ids.every((id) => q.get(id)!.kind === 'mcq')).toBe(true)
    }
    expect(drawPreset(bank, 'quick', null, 7).some((id) => q.get(id)!.level === 'exam')).toBe(false)
  })
  it('mixes the levels of a standard paper', () => {
    for (let seed = 1; seed < 20; seed++) expect(new Set(drawPreset(bank, 'standard', null, seed).map((id) => q.get(id)!.level)).size).toBe(3)
  })
  it('gives the same paper for the same seed, another for another', () => {
    expect(drawPreset(bank, 'standard', null, 5)).toEqual(drawPreset(bank, 'standard', null, 5))
    expect(drawPreset(bank, 'standard', null, 5)).not.toEqual(drawPreset(bank, 'standard', null, 6))
    const id = presetExamId('standard', null)
    expect(drawPaper(bank, presetExam(bank, id, 5)!, 5)).toEqual(drawPaper(bank, presetExam(bank, id, 5)!, 5))
  })
})

describe('the draw, topics', () => {
  it('stays inside the chosen units and spreads over them', () => {
    const topics = new Map(dm.topics.map((t) => [t.id, t.part]))
    const parts = drawPreset(dm, 'standard', ['som', 'rfm'], 3).map((id) => topics.get(q.get(id)!.topic))
    expect(new Set(parts)).toEqual(new Set(['som', 'rfm']))
    expect(parts.filter((p) => p === 'som')).toHaveLength(10)
  })
  it('takes what there is when the units are small, and says so through the size', () => {
    // one topic of the chapter only: the whole chapter holds more than a quick check asks for
    const small = { ...dm, questions: dm.questions.filter((x) => x.topic === 'assoc-01') }
    const units = presetUnits(small)
    const have = units.find((u) => u.id === 'assoc')!.easy
    expect(have).toBeLessThan(10)
    expect(drawPreset(small, 'quick', ['assoc'], 1)).toHaveLength(have)
    expect(presetSize(units, 'quick', ['assoc'])).toBe(have)
  })
  it('draws nothing for no unit', () => {
    expect(drawPreset(dm, 'quick', [], 1)).toEqual([])
    expect(presetExam(dm, presetExamId('quick', ['nope']), 1)).toBeNull()
  })
  it('ignores the topic choice for the exam-like paper', () => {
    expect(drawPreset(dbms, 'exam', ['1'], 2)).toEqual(drawPreset(dbms, 'exam', null, 2))
  })
  it('sets the clock: none for quick, 1.5 minutes a question for standard, 45 for exam-like', () => {
    expect(presetExam(dbms, 'preset-quick', 1)!.minutes).toBe(0)
    expect(presetExam(dbms, 'preset-standard', 1)!.minutes).toBe(30)
    expect(presetExam(dbms, 'preset-exam', 1)!.minutes).toBe(45)
    expect(dm.exams.find((e) => e.id === DM_REAL_EXAM)!.minutes).toBe(45)
  })
})

describe('the address of a preset paper', () => {
  it('round trips', () => {
    const exam = presetExamId('quick', ['prep', 'som'])
    const hash = mockHash({ course: 'dm', exam, seed: 12 })
    expect(hash).toBe('#mock=dm&preset=quick&topics=prep.som&seed=12')
    expect(mockFromHash(hash)).toEqual({ course: 'dm', exam, seed: 12, bank: null, retry: false })
    expect(mockFromHash('#mock=dbms&preset=standard&seed=1&timer=off')).toMatchObject({ exam: 'preset-standard', untimed: true })
    expect(parsePresetExamId('dbms-sample')).toBeNull()
  })
})

describe('the last choice', () => {
  it('falls back to all topics, timer on', () => {
    for (const bad of [null, '', 'x', '[1]']) expect(parseChoice(bad)).toEqual({ units: null, timer: true, preset: null })
    expect(parseChoice('{"units":["1",2],"timer":false,"preset":"quick"}')).toEqual({ units: ['1'], timer: false, preset: 'quick' })
  })
})

describe('slideRefs', () => {
  it('names the lecture and joins the slides', () => {
    expect(slideRefs(['Class 9.pdf, slide 11', 'Class 9.pdf, slides 15–16', 'Class 9.pdf, slides 13, 14'])).toEqual(['Lecture 9, slides 11, 13–16'])
    expect(slideRefs(['Class10_without_solutions (2).pdf, slide 3'])).toEqual(['Lecture 10, slide 3'])
    expect(slideRefs(['Class03_without_solutions.pdf, p. 11 (printed slide 15); Class04_without_solutions.pdf, p. 5'])).toEqual(['Lecture 3, p. 11', 'Lecture 4, p. 5'])
  })
  it('names a Data Mining deck', () => {
    expect(slideRefs(['08_ClusteringI_MGIDMI2526.pdf, pp. 3–7'])).toEqual(['Deck 8 (Clustering I), pp. 3–7'])
  })
  it('leaves out past papers, digests, scripts and cards', () => {
    expect(slideRefs(['_digest/03-exam-format.md §2–3 (exam 2024.pdf)', 'card rfm-04', 'DM Exam 2.pdf, p. 3', 'Triggers_Exercises.sql, lines 1–2', 'Lab #practice=exam, task ex1-not-lisbon; lesson 9 slides'])).toEqual([])
  })
  it('finds a reference for most questions of both banks that cite a file', () => {
    // the questions written from a study card (`card som-03`, AG-10 and AG-11) name no slide
    for (const bank of [dbms, dm]) {
      const cited = bank.questions.filter((x) => !/^card /.test(x.sourceRef))
      expect(cited.filter((x) => slideRefs([x.sourceRef]).length).length / cited.length).toBeGreaterThan(0.6)
    }
  })
})

describe('questions marked `mock: false`', () => {
  const out = dm.questions.filter((x) => x.mock === false).map((x) => x.id)
  it('stay in their topic but never come into a paper, preset or exam', () => {
    expect(out.length).toBeGreaterThan(0)
    for (let seed = 1; seed <= 30; seed++) {
      for (const preset of ['quick', 'standard', 'exam'] as const) expect(drawPreset(dm, preset, null, seed).filter((id) => out.includes(id))).toEqual([])
      for (const e of dm.exams.filter((x) => !x.fixed)) expect(drawPaper(dm, e, seed).items.filter((i) => out.includes(i.id))).toEqual([])
    }
    for (const e of dm.exams) expect(drawPaper(dm, e, 1).short, e.id).toBe(0)
  })
})
