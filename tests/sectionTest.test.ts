// The end-of-section test (src/core/sectionTest.ts, data in src/data/examPrep/sectionTests.ts): which questions a section draws, the
// shortage cases, the class quiz pack, and that every id the data names exists.
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { drawPaper, mergeBanks, type ExamBank } from '../src/core/examBank'
import { readPack } from '../src/core/lessonPack'
import { SECTION_NAMES } from '../src/core/mockReview'
import { hashWithoutTest, inlineTestFromHash, inlineTestHash, CLASS_REVIEW, classSectionOf, classTest, classTestExamId, classTopics, isClassExam, classPackId, classPackText, classQuizHash, sectionOfExam, sectionReviewLinks, sectionTest, sectionTestFromHash, sectionTestHash, shareQuestions, testSectionOf, withSectionTests, partTitleOf, deeperFromHash } from '../src/core/sectionTest'
import { SECTION_TESTS } from '../src/data/examPrep/sectionTests'
import { SUBSECTION_DEFS } from '../src/data/examPrep/subsectionDefs'
import { deepStepById } from '../src/data/deepTheory'
import { PAGE_SECTIONS, SECTIONS } from '../src/data/examPrep'
import { tasksOf } from '../src/data/practiceBook'
import { classHomeIds, classHomeOrder } from '../src/core/classHome'

const dir = 'src/data/examBanks'
const bank: ExamBank = mergeBanks(readdirSync(dir).filter((f) => /^dbms(-.*)?\.bank\.json$/.test(f)).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))).bank

describe('shareQuestions', () => {
  it('shares one at a time, never above what a topic has', () => {
    expect(shareQuestions(7, [3, 3, 4, 3, 3])).toEqual([2, 2, 1, 1, 1])
    expect(shareQuestions(7, [1, 0, 1])).toEqual([1, 0, 1])
    expect(shareQuestions(5, [0, 9])).toEqual([0, 5])
    expect(shareQuestions(3, [])).toEqual([])
    expect(shareQuestions(0, [4])).toEqual([0])
  })
})

describe('the data', () => {
  it('names real sections, parts, steps and bank topics', () => {
    const topics = new Set(bank.topics.map((t) => t.id))
    for (const [section, def] of Object.entries(SECTION_TESTS)) {
      expect(SECTION_NAMES[section], section).toBeTruthy()
      for (const t of def.topics) {
        expect(topics.has(t.topic), t.topic).toBe(true)
        const parts = (SUBSECTION_DEFS[section] ?? []).map((d) => d.id)
        expect(parts.length ? parts.includes(t.part) : t.part === section, `${t.topic} part ${t.part}`).toBe(true)
        if (t.step) {
          expect(deepStepById(t.step)?.section.sectionId, `${t.topic} step ${t.step}`).toBe(section)
          const part = SUBSECTION_DEFS[section]?.find((d) => d.id === t.part)
          if (part) expect(part.stepIds, `${t.step} is a step of ${t.part}`).toContain(t.step)
        }
      }
    }
  })
})

describe('section 7', () => {
  const info = sectionTest(bank, 'procedures')
  it('has 7 questions from five topics, every part asked', () => {
    expect(info.count).toBe(7)
    expect(info.note).toBeNull()
    expect(info.shares.map((s) => s.take)).toEqual([2, 2, 1, 1, 1])
    expect(info.shares.every((s) => s.available >= s.take)).toBe(true)
    const paper = drawPaper(bank, info.exam!, 1)
    expect(paper.items).toHaveLength(7)
    expect(paper.short).toBe(0)
    const parts = new Set(paper.items.map((it) => SECTION_TESTS.procedures.topics.find((t) => t.topic === bank.questions.find((q) => q.id === it.id)!.topic)!.part))
    expect(parts.size).toBe(4)
  })
  it('is the same for the same seed and differs for another', () => {
    const a = drawPaper(bank, info.exam!, 1).items.map((i) => i.id)
    expect(drawPaper(bank, info.exam!, 1).items.map((i) => i.id)).toEqual(a)
    const others = [2, 3, 4, 5].map((s) => drawPaper(bank, info.exam!, s).items.map((i) => i.id).join())
    expect(others.some((o) => o !== a.join())).toBe(true)
  })
  it('is added to the bank as an exam, once', () => {
    const b = withSectionTests(bank)
    expect(b.exams.filter((e) => e.id === 'sect-procedures')).toHaveLength(1)
    expect(withSectionTests(b).exams.filter((e) => e.id === 'sect-procedures')).toHaveLength(1)
  })
})

describe('a thin bank', () => {
  const thin: ExamBank = { ...bank, questions: bank.questions.filter((q) => q.kind === 'mcq' && q.topic === 'trg-after-vs-instead-of').slice(0, 2) }
  it('offers nothing under 5 questions', () => {
    const i = sectionTest(thin, 'procedures')
    expect(i.count).toBe(2)
    expect(i.exam).toBeNull()
    expect(withSectionTests(thin).exams).toHaveLength(thin.exams.length)
  })
  it('from 5 up it gives what there is and says so', () => {
    const five: ExamBank = { ...bank, questions: bank.questions.filter((q) => q.kind === 'mcq' && ['trg-after-vs-instead-of', 'trg-reject-nest-vs-constraint'].includes(q.topic)).slice(0, 5) }
    const i = sectionTest(five, 'procedures')
    expect(i.count).toBe(5)
    expect(i.note).toMatch(/Only 5 test questions/)
    expect(drawPaper(five, i.exam!, 1).items).toHaveLength(5)
  })
  it('gives no exam when there is nothing', () => {
    const i = sectionTest({ ...bank, questions: [] }, 'procedures')
    expect(i.exam).toBeNull()
    expect(i.note).toMatch(/no test questions/)
    expect(withSectionTests({ ...bank, questions: [] }).exams).toHaveLength(bank.exams.length)
  })
  it('a section with no test is empty, not an error', () => {
    expect(sectionTest(bank, 'library').exam).toBeNull()
  })
})

describe('addresses', () => {
  it('reads and writes them', () => {
    expect(sectionTestHash('procedures', 3)).toBe('#mock=dbms&exam=sect-procedures&seed=3')
    expect(sectionOfExam('sect-procedures')).toBe('procedures')
    expect(sectionOfExam('dbms-sample')).toBeNull()
    expect(sectionOfExam(null)).toBeNull()
    expect(sectionTestFromHash('#practice=exam&section=procedures&test=1')).toBe('procedures')
    expect(sectionTestFromHash('#practice=exam&at=procedures&test=1')).toBe('procedures')
    expect(sectionTestFromHash('#practice=exam&section=procedures')).toBeNull()
    expect(sectionTestFromHash('#practice=sql&section=procedures&test=1')).toBeNull()
    // inside the page
    expect(inlineTestHash('procedures', 2)).toMatch(/^#practice=exam&at=procedures-[a-z-]+&test=1&seed=2$/)
    expect(inlineTestHash('joins')).toBe('#practice=exam&at=joins&test=1&seed=1')
    expect(inlineTestHash('joins', 3, true)).toBe('#practice=exam&at=joins&test=1&seed=3&retry=1')
    expect(inlineTestFromHash('#practice=exam&at=procedures-vars&test=1&seed=4&retry=1')).toEqual({ section: 'procedures', seed: 4, retry: true })
    expect(inlineTestFromHash('#practice=exam&section=joins&test=1')).toEqual({ section: 'joins', seed: 1, retry: false })
    expect(inlineTestFromHash('#practice=exam&at=joins&test=1&seed=0')?.seed).toBe(1)
    expect(inlineTestFromHash('#practice=exam&at=joins&test=1&seed=x')?.seed).toBe(1)
    expect(inlineTestFromHash('#practice=exam&at=joins')).toBeNull()
    expect(inlineTestFromHash('#practice=exam&at=library&test=1')).toBeNull() // a section with no test
    expect(inlineTestFromHash('#practice=sql&at=joins&test=1')).toBeNull()
    expect(hashWithoutTest('#practice=exam&at=joins&test=1&seed=2&retry=1&x=1')).toBe('#practice=exam&at=joins&x=1')
    expect(hashWithoutTest('#practice=exam&at=joins')).toBe('#practice=exam&at=joins')
    expect(deeperFromHash('#practice=exam&at=x&deeper=procedures-4-inserted-deleted')).toBe('procedures-4-inserted-deleted')
    expect(deeperFromHash('#practice=exam&deeper=<script>')).toBeNull()
    expect(testSectionOf('procedures-vars')).toBe('procedures')
    expect(testSectionOf('procedures')).toBe('procedures')
    expect(testSectionOf('library')).toBeNull()
  })
  it('links a missed question to its part and its Go deeper step', () => {
    const l = sectionReviewLinks('procedures', 'trg-inserted-deleted-sets', partTitleOf, (id) => deepStepById(id)?.step.title)
    expect(l).toHaveLength(2)
    expect(l[0].href).toBe('#practice=exam&at=procedures-trigger-basics')
    expect(l[0].label).toBe('Part: Trigger basics')
    expect(l[1].href).toBe('#practice=exam&at=procedures-trigger-basics&deeper=procedures-4-inserted-deleted')
    expect(sectionReviewLinks('procedures', 'nope', partTitleOf, () => undefined)).toEqual([])
  })
})

describe('the class quiz', () => {
  const info = sectionTest(bank, 'procedures')
  const paper = drawPaper(bank, info.exam!, 1)
  const pack = classPackText(bank, paper, 'procedures', 1)
  it('is a lesson pack Lab opens, in the order and letters of the test', () => {
    const r = readPack(pack.text)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.pack.id).toBe('sect-procedures-1')
    expect(r.pack.questions).toHaveLength(7)
    r.pack.questions.forEach((q, i) => {
      const src = bank.questions.find((b) => b.id === paper.items[i].id)!
      const order = paper.items[i].order
      expect(q.options.map((o) => o.text)).toEqual(order.map((oi) => src.options![oi].text.trim()))
      expect(q.options[q.right].text).toBe(src.options!.find((o) => o.right)!.text.trim())
    })
  })
  it('keeps the pack id and the room key short enough', () => {
    expect(classPackId('triggers-views', 9999).length).toBeLessThanOrEqual(32)
    expect(classPackId('x'.repeat(60), 1).length).toBeLessThanOrEqual(32)
    const h = classQuizHash(pack.id, pack.count)
    expect(h).toBe('#lesson=sql&plan=' + Array.from({ length: 7 }, (_, i) => `p:sect-procedures-1:${i + 1}`).join(',') + ',r')
    for (const k of h.split('plan=')[1].split(',')) expect(k.length).toBeLessThanOrEqual(40)
  })
  it('is the same text for the same test (one plan, one room)', () => {
    expect(classPackText(bank, drawPaper(bank, info.exam!, 1), 'procedures', 1).text).toBe(pack.text)
  })
})

describe('code in a class quiz question', () => {
  it('a T-SQL block (WHILE, PRINT, BREAK) is one code block under the question', async () => {
    const { stemParts } = await import('../src/core/lesson')
    const q = 'Which numbers does this loop print?\n\nDECLARE @i int = 1;\nWHILE @i <= 5\nBEGIN\n  SET @i += 1;\n  IF @i = 3 CONTINUE;\n  IF @i = 5 BREAK;\n  PRINT @i;\nEND'
    const parts = stemParts(q)
    expect(parts.map((p) => p.kind)).toEqual(['text', 'code'])
    expect(parts[1].text.startsWith('DECLARE @i int = 1;\nWHILE @i <= 5')).toBe(true)
    expect(parts[1].text.endsWith('END')).toBe(true)
  })
})

describe('every section with tasks', () => {
  // the library's warm-up (section 0) has no test: the bank has no question that is not already one of section 1's
  const withTasks = SECTIONS.filter((s) => tasksOf(s).length > 0 && s.id !== 'library')
  it.each(withTasks.map((s) => s.id))('%s has a test of 5 to 8 different questions that are in the banks', (id) => {
    expect(SECTION_TESTS[id], id).toBeTruthy()
    const info = sectionTest(bank, id)
    expect(info.note, id).toBeNull()
    const known = new Set(bank.questions.map((q) => q.id))
    for (const seed of [1, 2, 3, 4, 5]) {
      const ids = drawPaper(bank, info.exam!, seed).items.map((i) => i.id)
      expect(ids.length).toBeGreaterThanOrEqual(5)
      expect(ids.length).toBeLessThanOrEqual(8)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids.every((q) => known.has(q))).toBe(true)
    }
    expect(new Set(SECTION_TESTS[id].topics.map((t) => t.topic)).size).toBe(SECTION_TESTS[id].topics.length)
    expect(classPackText(bank, drawPaper(bank, info.exam!, 1), id, 1).count).toBe(info.count)
    expect(readPack(classPackText(bank, drawPaper(bank, info.exam!, 1), id, 1).text).ok).toBe(true)
  })
  it('has no test without tasks, and none for the library warm-up', () => {
    for (const s of SECTIONS.filter((x) => !tasksOf(x).length || x.id === 'library')) expect(SECTION_TESTS[s.id]).toBeUndefined()
  })
})

describe('in class and at home', () => {
  it('puts Basic then Core first, Exam+ last, keeping the order inside a level', () => {
    expect(classHomeOrder(['core', 'exam', 'basic', undefined, 'basic', 'exam'])).toEqual({ order: [2, 4, 0, 3, 1, 5], inClass: 4 })
    expect(classHomeOrder([])).toEqual({ order: [], inClass: 0 })
    expect(classHomeOrder(['exam'])).toEqual({ order: [0], inClass: 0 })
    expect(classHomeOrder(['basic', 'core'])).toEqual({ order: [0, 1], inClass: 2 })
  })
  it('walks every task of every exam section once', () => {
    for (const s of PAGE_SECTIONS) {
      const ids = tasksOf(s).map((t) => t.id)
      expect([...classHomeIds(tasksOf(s))].sort()).toEqual([...ids].sort())
    }
  })
})

describe('the class test', () => {
  const parts = ['procedures-trigger-basics', 'procedures-trigger-rules']
  const topicOf = (id: string) => bank.questions.find((q) => q.id === id)!.topic

  it('asks only about the class parts, 7 questions, under its own id', () => {
    const info = classTest(bank, parts)
    expect(info.count).toBe(7)
    expect(info.note).toBeNull()
    expect(info.exam!.title).toBe('Class test: Trigger basics, Trigger rules')
    const own = classTopics(parts).map((t) => t.topic)
    expect(own).toHaveLength(3)
    for (const seed of [1, 2, 3]) {
      const paper = drawPaper(bank, info.exam!, seed)
      expect(paper.items).toHaveLength(7)
      expect(paper.items.every((it) => own.includes(topicOf(it.id)))).toBe(true)
    }
    expect(info.exam!.id).toBe(classTestExamId(parts))
    expect(isClassExam(info.exam!.id)).toBe(true)
    expect(sectionOfExam(info.exam!.id)).toBeNull()
    expect(classTestExamId(['procedures-vars'])).not.toBe(info.exam!.id)
  })

  it('leaves the section test as it was, and is added to the bank once', () => {
    const b = withSectionTests(withSectionTests(bank))
    expect(b.exams.filter((e) => isClassExam(e.id))).toHaveLength(1)
    expect(b.exams.find((e) => e.id === 'sect-procedures')).toEqual(sectionTest(bank, 'procedures').exam)
  })

  it('falls back to the section’s test when the class topics have under 5 questions; no topics at all, the same', () => {
    const own = new Set(classTopics(parts).map((t) => t.topic))
    let kept = 0
    const thin: ExamBank = { ...bank, questions: bank.questions.filter((q) => !own.has(q.topic) || kept++ < 4) }
    const info = classTest(thin, parts)
    expect(info.exam!.id).toBe(classTestExamId(parts))
    expect(info.exam!.title).toBe(sectionTest(bank, 'procedures').exam!.title)
    expect(info.exam!.draw).toEqual(sectionTest(thin, 'procedures').exam!.draw)
    expect(classTest(bank, []).exam).toBeNull()
    expect(classSectionOf([])).toBeNull()
  })

  it('is a lesson pack with its own short id and title, not the section test’s room', () => {
    const b = withSectionTests(bank)
    const paper = drawPaper(b, classTest(b, parts).exam!, 999999999)
    const pack = classPackText(b, paper, 'procedures', 999999999)
    expect(pack.id.startsWith('class-')).toBe(true)
    expect(pack.id.length).toBeLessThanOrEqual(32)
    const read = readPack(pack.text)
    expect(read.ok).toBe(true)
    expect(JSON.parse(pack.text).title).toBe('Class test: Trigger basics, Trigger rules')
  })

  it('links a missed question to the class part', () => {
    const links = sectionReviewLinks(CLASS_REVIEW, 'trg-after-vs-instead-of', partTitleOf, (s) => s)
    expect(links[0].href).toBe('#practice=exam&at=procedures-trigger-basics')
    expect(links[0].label).toBe('Part: Trigger basics')
  })
})
