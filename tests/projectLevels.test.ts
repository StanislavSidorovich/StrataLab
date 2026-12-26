// "How much is on you" (src/core/projectLevels.ts): the code made from answers, tiles, hints, and what the reader of a project file
// says about blanks and read steps; what a passed level does to the student's file.
import { describe, expect, it } from 'vitest'
import { assemble, bankOf, blanksOf, cleanAnswer, ghost, hintCount, hintsFor, knownAnswers, levelAdvice, levelCode, levelDots, levelsOf, missingText, tilesOf, continuationProblems, differing, keptHints } from '../src/core/projectLevels'
import { openingStage, STAGES } from '../src/core/projectStages'
import { readProjectFile } from '../src/core/projectFile'
import { fileSections, missingBefore, passStep, projectFile, readProgress, startFromHere, stepDone, type Progress } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { KAYAK_LESSONS } from '../src/data/triggerProject/lessons'
import type { ProjectStep, Question, StepLesson } from '../src/data/triggerProject/types'
import { LONG_TRIGGER, longLevels } from './helpers/longLevels'
import { LEVEL_TRIGGER, tinyLevels } from './helpers/tinyLevels'
import { tinyProject } from './helpers/tinyProject'

const read = (p: unknown) => {
  const r = readProjectFile(JSON.stringify(p))
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r.bundle
}
const { project, lessons } = read(tinyLevels())
const [map, loan, docks] = project.steps
const lesson = lessons['loan-1']!
const right = (level: 'tiles' | 'type' | 'lines') => {
  const code = levelCode(loan, lesson, level)
  return { code, blanks: blanksOf(code), answers: Object.fromEntries(blanksOf(code).map((b) => [b.key, b.text])) }
}

describe('the levels of a step', () => {
  it('come from its notes and blanks; without them there is only the editor', () => {
    expect(levelsOf(loan, lesson)).toEqual(['see', 'tiles', 'type', 'lines', 'blank'])
    expect(levelsOf(docks, lessons['docks-2']!)).toEqual(['blank'])
    const old = read(tinyProject())
    expect(levelsOf(old.project.steps[0], old.lessons['loan-1']!)).toEqual(['see', 'lines', 'blank'])
    // a rule without notes and blanks: the editor only
    expect(levelsOf(KAYAKS.steps.find((s) => s.id === 'twice')!, { ...KAYAK_LESSONS.twice!, gaps: undefined, solutionNotes: undefined })).toEqual(['blank'])
    expect(levelDots('type')).toBe('●●●○○')
  })
  it('the right answers of every level make the solution', () => {
    for (const l of ['tiles', 'type', 'lines'] as const) expect(assemble(right(l).code, right(l).answers)).toEqual({ code: LEVEL_TRIGGER, missing: [] })
    expect([right('tiles'), right('type'), right('lines')].map((x) => x.blanks.length)).toEqual([3, 4, 6])
  })
  it('numbers the blanks from top to bottom, whatever their order in the file', () => {
    expect(right('type').blanks.map((b) => [b.n, b.line])).toEqual([[1, 2], [2, 4], [3, 6], [4, 7]])
  })
  it('two blanks in one line keep their order', () => {
    const two = { ...lesson, gaps: [{ line: 5, text: 'i.rider', level: 'tiles' as const, means: 'x' }, { line: 5, text: 'i.bike_id', level: 'tiles' as const, means: 'y' }] }
    const code = levelCode(loan, two, 'tiles')
    expect(blanksOf(code).map((b) => b.text)).toEqual(['i.bike_id', 'i.rider'])
    expect(assemble(code, Object.fromEntries(blanksOf(code).map((b) => [b.key, b.text]))).code).toBe(LEVEL_TRIGGER)
  })
  it('names the empty blanks, spaces count as empty', () => {
    const { code, answers, blanks } = right('type')
    const some = { ...answers, [blanks[1].key]: '  \n ' }
    delete some[blanks[3].key]
    const { missing } = assemble(code, some)
    expect(missingText(missing, 'type')).toBe('Blanks 2 and 4 are still empty.')
    expect(missingText(missing.slice(0, 1), 'lines')).toBe('Line 2 is still empty.')
    expect(assemble(code, undefined).missing).toHaveLength(4)
  })
  it('takes spaces, line breaks and curly quotes of a phone', () => {
    expect(cleanAnswer('  \u2018In\u2019\u00a0x\r\n')).toBe("'In' x")
    const { code, answers, blanks } = right('lines')
    expect(assemble(code, { ...answers, [blanks[5].key]: '\n WHERE b.broken\n  = 0; ' }).code).toContain('  WHERE b.broken\n    = 0;\nEND')
  })
})

describe('tiles and hints', () => {
  it('the bank holds the right tiles and the extra ones; a used tile is gone, two equal ones are two', () => {
    const { blanks } = right('tiles')
    const tiles = tilesOf(blanks)
    expect(tiles).toEqual(['AFTER INSERT', 'b.broken = 0', 'deleted', 'inserted', 'INSTEAD OF INSERT'])
    expect(bankOf(tiles, blanks, { [blanks[0].key]: 'deleted' })).toEqual([true, true, false, true, true])
    const twice = [{ ...blanks[0], key: 'a', text: 'x' }, { ...blanks[1], key: 'b', text: 'x' }]
    expect(tilesOf(twice).filter((t) => t === 'x')).toHaveLength(2)
    expect(bankOf(['x', 'x'], twice, { a: 'x' })).toEqual([false, true])
  })
  it('an updated file drops only the answers that no longer belong', () => {
    const { blanks, answers } = right('tiles')
    expect(knownAnswers(blanks, { ...answers, '9:gone': 'x' }, tilesOf(blanks))).toEqual(answers)
    expect(knownAnswers(blanks, { [blanks[0].key]: 'no such tile' }, tilesOf(blanks))).toEqual({})
    expect(knownAnswers(blanks, { [blanks[0].key]: 'typed' })).toEqual({ [blanks[0].key]: 'typed' })
  })
  it('hints: the meaning, the first letters, the answer; a line has its note already', () => {
    expect(ghost('INSERT INTO b.bike_id = 0')).toBe('I····· I··· b.b···_i· = 0')
    expect(hintsFor(right('type').blanks[0]).map((h) => h.kind)).toEqual(['means', 'ghost', 'answer'])
    expect(hintsFor(right('lines').blanks[0]).map((h) => h.kind)).toEqual(['ghost', 'answer'])
    const { blanks } = right('type')
    expect(hintCount(blanks, { [blanks[0].key]: 3, [blanks[1].key]: 1, [blanks[2].key]: 99, gone: 3 })).toEqual({ answers: 2, other: 5 })
  })
  it('more than one answer opened: once more; else the next level; after Blank nothing', () => {
    const all = levelsOf(loan, lesson)
    expect(levelAdvice(all, 'tiles', 1)).toEqual({ level: 'type', again: false })
    expect(levelAdvice(all, 'tiles', 2)).toEqual({ level: 'tiles', again: true })
    expect(levelAdvice(all, 'blank', 0)).toBeNull()
  })
})

describe('the reader', () => {
  const errors = (f: (p: ReturnType<typeof tinyLevels>) => void) => {
    const p = tinyLevels()
    f(p)
    const r = readProjectFile(JSON.stringify(p))
    return r.ok ? '' : r.errors.join('\n')
  }
  const quizOf = (p: ReturnType<typeof tinyLevels>) => (p.project.steps[0] as unknown as { read: { quiz: Question[] } }).read.quiz
  const gap = (g: object) => errors((p) => void Object.assign(p.lessons['loan-1'].gaps[0], g))
  it('a blank must stand in its line exactly once', () => {
    expect(gap({ text: 'INSTEAD  OF' })).toContain('gaps[1] "INSTEAD  OF" should be in line 2 exactly once, it is there 0 times')
    expect(gap({ line: 5, text: 'i.' })).toContain('it is there 2 times')
    expect(gap({ line: 40 })).toContain('points at line 40: the solution has 8 lines')
    expect(gap({ level: 'see' })).toContain('level "tiles" or "type"')
    expect(gap({ line: 6, text: 'inserted i' })).toContain('overlaps')
    expect(gap({ line: 1.5 })).toContain('whole number')
  })
  it('a read step needs questions with a right option, and has no lesson', () => {
    expect(map.solution).toEqual([])
    expect(errors((p) => void quizOf(p)[0].options.forEach((o) => (o.right = false)))).toContain('"map-0": read.quiz[1] has no right option')
    expect(errors((p) => void quizOf(p).splice(0))).toContain('read.quiz needs at least 1 entry')
    expect(errors((p) => void Object.assign(p.lessons, { 'map-0': p.lessons['docks-2'] }))).toContain('this step is only read')
  })
})

describe('progress and the file', () => {
  const own = (code: string, level?: 'tiles' | 'blank') => ({ passed: { code, from: 'own' as const, ...(level ? { level } : {}) } })
  it('See gives the solution and does not finish the step; a lower level never takes a higher one away', () => {
    const see = passStep(loan, undefined, 'x', 'see')
    expect(see).toEqual({ levels: { see: { done: true } }, passed: { code: 'x', from: 'solution', level: 'see' } })
    expect(stepDone(loan, see)).toBe(false)
    expect(passStep(loan, see, 'T', 'tiles').passed?.code).toBe('T')
    const tiles = passStep(loan, undefined, 'T', 'tiles')
    expect(tiles.passed).toEqual({ code: 'T', from: 'own', level: 'tiles' })
    const blank = { ...tiles, ...passStep(loan, tiles, 'B', 'blank') }
    expect(blank.passed).toEqual({ code: 'B', from: 'own', level: 'blank' })
    expect(passStep(loan, blank, 'T2', 'tiles').passed).toBeUndefined()
    expect(passStep(loan, { passed: { code: 'G', from: 'given' } }, 'T', 'tiles').passed?.code).toBe('T')
    // code of the time before the levels came from the editor
    expect(passStep(loan, own('old'), 'T', 'tiles').passed).toBeUndefined()
  })
  it('without levels a pass is kept as before', () => {
    expect(passStep(loan, { draft: 'd' }, 'c')).toEqual({ draft: 'd', passed: { code: 'c', from: 'own' } })
    expect(passStep(loan, { solutionSeen: true }, LEVEL_TRIGGER)).toEqual({ draft: LEVEL_TRIGGER, passed: { code: LEVEL_TRIGGER, from: 'solution' } })
  })
  it('a read step is done when every question has an answer, and is never missing code', () => {
    expect(stepDone(map, { quiz: [0] })).toBe(false)
    expect(stepDone(map, { quiz: [1, -1] })).toBe(false)
    expect(stepDone(map, { quiz: [1, 0] })).toBe(true)
    expect(missingBefore(project.steps, {}, 'docks-2').map((s) => s.id)).toEqual(['loan-1'])
    expect(Object.keys(startFromHere(project.steps, {}, 'docks-2'))).toEqual(['loan-1'])
  })
  it('says the level in the study file', () => {
    const p: Progress = { 'loan-1': own('CREATE TRIGGER t', 'tiles'), 'docks-2': own('CREATE TABLE d', 'blank') }
    expect(projectFile(project, p)).toContain('(my own, level Tiles)')
    expect(fileSections(project.steps, p).map((s) => s.level)).toEqual(['tiles', 'blank'])
  })
  it('what was saved comes back, broken parts are left out', () => {
    const good = { level: 'type', levels: { type: { answers: { a: 'x' }, hints: { a: 2 }, done: true } }, defence: { q: { text: 'me', open: true } } }
    expect(readProgress(JSON.stringify({ 'loan-1': good }), ['loan-1'])).toEqual({ 'loan-1': good })
    const bad = { level: 'top', levels: { type: { answers: { a: 1, b: 'y' }, hints: 'no' }, lines: 3, other: {} }, defence: [1], passed: { code: 'c', from: 'own', level: 'x' } }
    expect(readProgress(JSON.stringify({ 'loan-1': bad }), ['loan-1'])).toEqual({ 'loan-1': { levels: { type: { answers: { b: 'y' }, hints: {} } }, passed: { code: 'c', from: 'own' } } })
  })
})

describe('the map and the parts of the code', () => {
  const errors = (change: (p: ReturnType<typeof tinyLevels>) => void) => {
    const p = tinyLevels()
    change(p)
    const r = readProjectFile(JSON.stringify(p))
    return r.ok ? [] : r.errors
  }
  it('have seven stages, and a step opens where the work stands', () => {
    expect(STAGES.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect([openingStage(false, false), openingStage(false, true), openingStage(true, true)]).toEqual([1, 5, 7])
    expect(map.read!.stage).toBe(2)
  })
  it('refuses a stage that is not on the map', () => {
    for (const stage of [0, 8, 1.5]) expect(errors((p) => void (p.project.steps[0] = { ...p.project.steps[0], read: { ...map.read!, stage } } as never))).toEqual(['project.steps[1].read.stage should be a stage of the map, 1 to 7.'])
  })
  it('keeps the parts, and names a part outside the code, backwards or over another one', () => {
    expect(lesson.blocks).toHaveLength(3)
    const part = (from: number, to: number) => ({ from, to, question: 'q', why: 'w' })
    const said = (...blocks: ReturnType<typeof part>[]) => errors((p) => void (p.lessons['loan-1'].blocks = blocks))
    expect(said()).toEqual([])
    expect(said(part(0, 2))).toEqual(['lessons.loan-1.blocks[1] is lines 0 to 2: the solution has lines 1 to 8.'])
    expect(said(part(7, 9))).toHaveLength(1)
    expect(said(part(3, 2))).toHaveLength(1)
    expect(said(part(1, 3), part(3, 4))).toEqual(['lessons.loan-1.blocks[2] starts at line 3, but the part before it ends at line 3.'])
    expect(said({ ...part(1, 2), why: '' })).toEqual(['lessons.loan-1.blocks[1].why is missing: it should be text.'])
  })
})

describe('answers that differ from the sample', () => {
  const blank = (key: string, text: string) => ({ key, n: 1, line: 1, text, means: '', decoys: [] })
  const blanks = [blank('a', 'WHERE l.LOCKER_ID = i.LOCKER_ID'), blank('b', 'IF (SELECT COUNT(*) FROM deleted) > 0'), blank('c', 'SET NOCOUNT ON;'), blank('d', 'FROM inserted i')]
  it('ignores case, spaces and a semicolon left out, not a letter or a semicolon added', () => {
    const answers = { a: 'where l.lockers_id=i.lockers_id', b: 'if(select count( * )from deleted)>0', c: 'set nocount on', d: 'from inserted i;' }
    expect(differing(blanks, answers).map((b) => b.key)).toEqual(['a', 'd'])
  })
})

describe('commands over several lines on Lines (continues)', () => {
  const p = longLevels()
  const step = p.project.steps[1] as ProjectStep
  const lesson = p.lessons['loan-1'] as unknown as StepLesson
  // the file as it was: a note and a field at every one of these lines
  const separate = levelCode(step, { ...lesson, continues: undefined, solutionNotes: lesson.solutionNotes!.map((n, i) => n ?? (lesson.continues!.includes(i + 1) ? 'Goes on.' : null)) }, 'lines')
  const merged = levelCode(step, lesson, 'lines')

  it('makes one field of a command and keeps the code', () => {
    expect(blanksOf(merged)).toHaveLength(blanksOf(separate).length - 4)
    const b = blanksOf(merged).find((x) => x.parts)!
    expect(b.text).toBe('INSERT INTO loans\n    (bike_id,\n     rider)')
    expect(b.parts).toHaveLength(3)
    const right = Object.fromEntries(blanksOf(merged).map((x) => [x.key, x.text]))
    // every line of a field of several lines stands at its own indent again
    expect(assemble(merged, right).code).toBe(LONG_TRIGGER)
    expect(differing(blanksOf(merged), right)).toEqual([])
  })

  it('joins what was written line by line, and the hints with it', () => {
    const old = blanksOf(separate)
    const answers = Object.fromEntries(old.map((b) => [b.key, b.text]))
    const b = blanksOf(merged).find((x) => x.parts)!
    const kept = knownAnswers(blanksOf(merged), answers)
    expect(kept[b.key]).toBe(b.parts!.map((k) => answers[k]).join('\n'))
    expect(assemble(merged, kept).missing).toEqual([])
    expect(knownAnswers(blanksOf(merged), { [b.parts![1]]: 'bike_id,' })[b.key]).toBe('bike_id,')
    expect(knownAnswers(blanksOf(merged), { ...answers, [b.key]: '' })[b.key]).toBe('')
    expect(keptHints(blanksOf(merged), { [b.parts![0]]: 2 })[b.key]).toBe(1)
    expect(keptHints(blanksOf(merged), Object.fromEntries(b.parts!.map((k) => [k, 2])))[b.key]).toBe(2)
    expect(keptHints(blanksOf(merged), {})[b.key]).toBeUndefined()
  })

  it('refuses a continuation that belongs to nothing', () => {
    expect(continuationProblems(step, lesson)).toEqual([])
    for (const n of [1, 99, 4, 11]) expect(continuationProblems(step, { ...lesson, continues: [n] }), `line ${n}`).toHaveLength(1)
  })
})

describe('an equality written either way round is not a difference', () => {
  const blank = { key: '1:a', n: 1, text: 'k.kayak_id = i.kayak_id' } as Parameters<typeof differing>[0][number]
  it('on Tiles and Type', () => {
    for (const got of ['i.kayak_id = k.kayak_id', 'I.KAYAK_ID=K.KAYAK_ID']) expect(differing([blank], { '1:a': got }), got).toEqual([])
    expect(differing([blank], { '1:a': 'i.kayak_id = k.customer_id' })).toHaveLength(1)
  })
})
