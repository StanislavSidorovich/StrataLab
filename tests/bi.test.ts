// Business Intelligence: the two imports, what is in the repository, the addresses and the mock papers.
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BI_CHAPTER_NAMES, BI_CHAPTER_TITLES, BI_LONG_TITLE } from '../src/core/biCourse'
import { BI_TOPIC_TITLES, biCountErrors, biSourceErrors, parseBiSource, splitStem, toBiBank, type BiSource, type BiSourceQuestion } from '../src/core/biBankImport'
import { parseForbidden, textProblems } from '../src/core/biImportShared'
import { SHORT_FORMS, shortFormsLine, shortFormsOf } from '../src/core/biShortForms'
import { BI_SIZE, inline, parseBiTheory, stripSources, whereToRead, type BiChapter } from '../src/core/biTheoryImport'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { testChapters } from '../src/core/courseTest'
import { checkBank, type ExamBank } from '../src/core/examBank'
import { mockFromHash, mockHash } from '../src/core/mockLink'
import { drawPreset, presetExam } from '../src/core/mockPreset'
import { reviewLinks } from '../src/core/mockReview'
import { parseSprint } from '../src/core/sprint'
import { CHAPTERS } from '../src/data/biShort/chapters'
import sprint from '../src/data/biShort/sprint.json'
import theory from '../src/data/biShort/theory.json'
import bankFile from '../src/data/examBanks/bi.bank.json'
import openFile from '../src/data/examBanks/bi-open.bank.json'

const bank = bankFile as unknown as ExamBank
const sampleTheory = readFileSync('scripts/bi-sample-theory.md', 'utf8')

const question = (id: string, chapter: number, kind: 'mcq' | 'multi', level = 'core'): BiSourceQuestion => ({
  id, chapter, topic: `bi-topic-${chapter}`, kind, level, stem: `Question ${id}?`,
  options: (kind === 'mcq' ? [1, 0, 0, 0] : [1, 1, 0, 0, 0]).map((r, i) => ({ text: `answer ${i}`, ...(r && { right: true }), why: 'because' })),
  why: 'idea', source: 'own', sourceRef: 't1-slides.txt, p. 6',
})
/** the planned bank: 16 pick-one and 4 select-all in each of seven chapters */
const full: BiSource = {
  questions: [1, 2, 3, 4, 5, 6, 7].flatMap((c) => Array.from({ length: 20 }, (_, i) => question(`bi-${c}-${i}`, c, i < 16 ? 'mcq' : 'multi', ['basic', 'core', 'exam+'][i % 3]))),
}

describe('the bank import', () => {
  it('takes the planned bank, keeps no source note and passes the checker', () => {
    const out = toBiBank(full)
    expect(biCountErrors(full)).toEqual([])
    expect(checkBank(out, true).errors).toEqual([])
    expect(JSON.stringify(out)).not.toContain('slides')
    expect(out.questions[0].sourceRef).toBe('Chapter 1')
    expect(new Set(out.questions.map((q) => q.level))).toEqual(new Set(['basic', 'core', 'exam']))
  })

  it('names every fault of a source', () => {
    const bad = question('bi-1-1', 9, 'mcq')
    bad.options[1].right = true
    bad.options[2].why = ''
    const errors = biSourceErrors({ questions: [bad, question('bi-1-2', 1, 'multi'), { ...question('bi-1-2', 1, 'mcq'), why: 'a \u2014 b', stem: 'Who is Smith?' }] }, ['smith']).join('\n')
    for (const part of ['chapter must be', 'exactly one right option (has 2)', 'option C has no why', 'duplicate question id', 'an em dash', 'a forbidden name ("smith")']) expect(errors).toContain(part)
    expect(biCountErrors({ questions: [] })).toHaveLength(7)
  })

  it('reads a fenced file and refuses an empty one', () => {
    expect(parseBiSource('```json\n{"questions":[]}\n```').questions).toEqual([])
    expect(() => parseBiSource('  ')).toThrow('empty')
    expect(() => parseBiSource('{"questions":')).toThrow('not JSON')
  })

  it('turns a table and code of a stem into the question fields', () => {
    expect(splitStem('A **library** keeps:\n| book | loans |\n|---|---|\n| A | 3 |\nHow many?')).toEqual({ stem: 'A library keeps:\nHow many?', table: { columns: ['book', 'loans'], rows: [['A', '3']] } })
    expect(splitStem('Run:\n```sql\nSELECT 1\n```\nResult?')).toEqual({ stem: 'Run:\nResult?', code: 'SELECT 1' })
    const two = splitStem('Before\n| a |\n|---|\n| 1 |\nAfter\n| a |\n|---|\n| 2 |')
    expect(two.table).toBeUndefined()
    expect(two.code).toBe('a\n1\n\na\n2')
  })

  it('does not take a short forbidden word inside another word', () => {
    expect(textProblems('x', 'claims and renovation', parseForbidden('IMS\nNOVA # comment'))).toEqual([])
    expect(textProblems('x', 'at IMS, p. 3', ['IMS'])).toHaveLength(2)
  })
})

describe('the theory import', () => {
  const read = parseBiTheory(sampleTheory)

  it('reads the sample: seven chapters with every part, and says how it differs from the planned size', () => {
    expect(read.errors).toEqual([])
    expect(read.chapters.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7])
    const c = read.chapters[0]
    expect(c.ideas).toHaveLength(2)
    expect(c.tabs[0]).toMatchObject({ id: 'tab1', label: 'A table' })
    expect(c.tabs[0].html).toContain('<td data-h="What it is">PLACEHOLDER</td>')
    expect(c.tabs[0].html).toContain('data-fig="ch1-tab1"')
    expect(c.mix[0]).toMatchObject({ a: 'This', b: 'That' })
    expect(c.mix[0].y).not.toBe('')
    expect(c.tasks[0].parts[0]).toMatchObject({ answer: 'One box', options: ['One day', 'One box', 'One shelf', 'One year'] })
    expect(c.tasks[0].lead).toContain('food bank')
    expect(read.sprint.facts).toHaveLength(2)
    expect(read.counts.join('\n')).toContain('sprint cards: 2, expected 36.')
    // neither the source note nor the description of a picture ships
    expect(JSON.stringify(read.chapters)).not.toMatch(/slides|Picture|One box\./)
  })

  it('reports a missing chapter, a wrong option mark and a course word', () => {
    const broken = sampleTheory.replace('## Chapter 7', '## Seventh').replace('- **B) One box** *(correct)*', '- B) One box').replace('A food bank', 'In class a food bank')
    const errors = parseBiTheory(broken).errors.join('\n')
    for (const part of ['chapter 7: missing', 'exactly one option marked', 'points at the course']) expect(errors).toContain(part)
  })

  it('cleans a line', () => {
    expect(stripSources('A claim. (`t1-slides.txt`, p.6-7; `t2-notes.txt`, p.25)')).toBe('A claim.')
    expect(stripSources('Online processing (OLTP).')).toBe('Online processing (OLTP).')
    expect(inline('**a** `count(*) < 2` x<br>y *z*')).toBe('<b>a</b> <code>count(*) &lt; 2</code> x<br>y <i>z</i>')
    expect(inline('**Rows of `fact`:** *why two `Wait`?*')).toBe('<b>Rows of <code>fact</code>:</b> <i>why two <code>Wait</code>?</i>')
  })
})

describe('the theory in the repository', () => {
  const chapters = theory as BiChapter[]

  it('has seven chapters of the planned size, a picture for every idea, and no source note', () => {
    expect(chapters.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(chapters.map((c) => c.title)).toEqual(BI_CHAPTER_TITLES)
    for (const c of chapters) {
      expect(c.ideas).toHaveLength(BI_SIZE.ideas[1])
      expect(c.title.split(' ').length).toBeLessThanOrEqual(5)
      for (const t of c.tabs) expect(t.label.split(' ').length, t.label).toBeLessThanOrEqual(3)
      c.ideas.forEach((_, i) => expect(existsSync(`src/data/biShort/figures/ch${c.n}-idea${i + 1}.svg`), `ch${c.n}-idea${i + 1}`).toBe(true))
      expect(textProblems(`ch${c.n}`, { ...c, read: '' }, [])).toEqual([])
      expect(c.read).toMatch(/^(Topic|Lab)/)
      expect(c.read).not.toMatch(/txt|sql|\bt\d-/)
    }
    expect(sprint.facts).toHaveLength(BI_SIZE.facts)
    expect(sprint.signals).toHaveLength(BI_SIZE.signals)
  })

  it('leaves no abbreviation unexplained on a tab', () => {
    const known = new Set([...Object.keys(SHORT_FORMS), 'IT', 'SQL', 'URL', 'ID', 'IDS', 'EUR', 'CSVS'])
    const words = /\b(?:OK|FAIL|NULL|NOT|INT|DATE|EN|PT|ST|FAO|LIS|OPO|MAD|JOIN|SUM|AVG|COUNT|INNER|SELECT|INSERT|UPDATE|DELETE|WHERE|TABLE|ACTIVE|NEW|NEVER|LEFT)\b/g
    const text = JSON.stringify(chapters.map((c) => [c.why, c.ideas, c.tabs, c.howto, c.mix, c.tasks, c.reminder])).replace(/<code>.*?<\/code>|<pre.*?<\/pre>/g, ' ').replace(/<[^>]+>/g, ' ').replace(words, ' ')
    const unknown = [...new Set(text.match(/\b[A-Z]{2,5}\b/g))].filter((a) => !known.has(a))
    expect(unknown).toEqual([])
  })
})

describe('the bank in the repository', () => {
  it('has 20 questions a chapter, 4 of them select-all, a readable name for every topic and no source note', () => {
    expect(checkBank(bank, true)).toMatchObject({ errors: [], warnings: [] })
    for (let n = 1; n <= 7; n++) {
      const of = bank.questions.filter((q) => q.lesson === n)
      expect([of.length, of.filter((q) => q.kind === 'multi').length], `chapter ${n}`).toEqual([20, 4])
      expect(of.every((q) => q.sourceRef === `Chapter ${n}` && q.source === 'own')).toBe(true)
    }
    for (const t of bank.topics) expect(t.title, t.id).toBe(BI_TOPIC_TITLES[t.id])
    // log and column names of the course are replaced in the source, as in the theory
    expect(JSON.stringify(bank)).not.toMatch(/etl_|id_check|log_quality|[\w-]+\.(?:txt|pdf|sql)\b|\u2014/i)
  })
})

describe('the short forms of a tab', () => {
  it('names what the tab does not spell out, once', () => {
    expect(shortFormsOf('<p>A DW and a DW, with SKs and <code>BK</code>.</p>')).toEqual(['DW', 'SK'])
    expect(shortFormsOf('<p>A data warehouse (DW) and slowly-changing dimension (SCD).</p>')).toEqual([])
    expect(shortFormsLine('<p>ETL</p>')).toContain('<b>ETL</b> = extract, transform, load.')
    expect(shortFormsLine('<p>plain words</p>')).toBe('')
  })
})

describe('where to read', () => {
  it('gives topic and page, never a file name', () => {
    expect(whereToRead(['- A: `t1-slides.txt`, p.4-7; `t2-notes.txt`, p.3', '- B: `t1-slides.txt`, p.6-9, 25', '- C: `sql-X_2026.sql.txt`, lines 1-3; `course-presentation.txt`, p.12', '- D: `fabric-guide-steps.txt`, steps 40-58']))
      .toBe('Topic 1, p. 4-9, 25; Topic 2 notes, p. 3; Lab guide, steps 40-58')
  })
})

describe('the course', () => {
  it('has addresses for its theory, tests and mock', () => {
    expect(courseFromHash('#course=bi')).toMatchObject({ course: 'bi', theory: '1' })
    expect(courseFromHash(courseHash({ course: 'bi', theory: 'ch7', tab: 'howto' }))).toMatchObject({ theory: 'ch7', tab: 'howto' })
    expect(courseFromHash('#course=bi&sprint=1&print=45')).toMatchObject({ theory: 'sprint', print: 45 })
    expect(courseFromHash('#course=bi&tests=1')).toMatchObject({ tests: true })
    expect(mockFromHash(mockHash({ course: 'bi' }))).toMatchObject({ course: 'bi' })
  })

  it('has seven chapters and the sprint, and a test for each chapter of the bank', () => {
    expect(CHAPTERS.map((c) => c.id)).toEqual(['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'sprint'])
    expect(parseSprint(sprint, { answerOnly: true }).problems).toEqual([])
    const chapters = testChapters('bi', CHAPTERS.filter((c) => !c.single), toBiBank(full))
    expect(chapters.map((c) => c.id)).toEqual(['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7'])
    expect(checkBank(bank, true).errors).toEqual([])
    expect(reviewLinks('bi', 'bi-x', 'ch2')[0].href).toBe(courseHash({ course: 'bi', theory: 'ch2' }))
  })

  it('draws papers of 10, 20 and 30 over all chapters, a fifth of them select-all', () => {
    const out = toBiBank(full)
    for (const [preset, size] of [['quick', 10], ['standard', 20], ['exam', 30]] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const ids = drawPreset(out, preset, null, seed)
        const drawn = ids.map((id) => out.questions.find((q) => q.id === id)!)
        expect(new Set(ids).size).toBe(size)
        expect(new Set(drawn.map((q) => q.lesson)).size).toBe(7)
        expect(drawn.filter((q) => q.kind === 'multi')).toHaveLength(size / 5)
        if (preset === 'quick') expect(drawn.some((q) => q.level === 'exam')).toBe(false)
      }
    }
    expect(presetExam(out, 'preset-exam', 1)!.title).toBe(BI_LONG_TITLE)
    expect(BI_CHAPTER_NAMES.ch1).toContain('Chapter 1: ')
  })
})

// The sample texts and questions are there to see the screens; a deploy from main stops while they are in.
it.runIf(process.env.GITHUB_REF === 'refs/heads/main')('no placeholder reaches main', () => {
  for (const file of [theory, sprint, bankFile, openFile, BI_CHAPTER_TITLES]) expect(JSON.stringify(file)).not.toContain('PLACEHOLDER')
})
