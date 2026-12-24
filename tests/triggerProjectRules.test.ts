// The rules of a trigger project that need no database (src/core/triggerProject.ts): the address, what is said about a draft, the
// student's file, what is kept between visits.
import { describe, expect, it } from 'vitest'
import { courseFromHash } from '../src/core/courseLink'
import { bare, commonError, draftProblem, errorText, expectedRows, fileSections, missingBefore, otherTriggers, ownSolution, passedFrom, projectFile, projectFromHash, projectHash, readProgress, rowsText, startFromHere, startText, triggerName, type Progress } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'

const [s1, s2, s3, , s5, s6] = KAYAKS.steps.filter((s) => !s.read)
const ids = KAYAKS.steps.map((s) => s.id)

describe('address', () => {
  it('opens the project and a step', () => {
    expect(projectFromHash('#project=kayaks')).toEqual({ project: 'kayaks', step: null })
    for (const id of ids) expect(projectFromHash(projectHash('kayaks', id))).toEqual({ project: 'kayaks', step: id })
    expect(projectFromHash('#project=kayaks&step=<b>')).toEqual({ project: 'kayaks', step: null })
  })
  it('never meets the Data Mining addresses, in either direction', () => {
    for (const h of ['#project=dm', '#project=dm&stage=clean', '#course=dm&project=kayaks', '#practice=exam', '']) expect(projectFromHash(h)).toBeNull()
    expect(courseFromHash('#project=kayaks&step=only-in')).toBeNull()
    expect(courseFromHash('#project=dm')).not.toBeNull()
  })
})

describe('a draft before it runs', () => {
  const kind = (sql: string) => draftProblem(sql, 'trg_rentals_insert')?.kind ?? null
  it('empty, only comments, blanks left, no trigger, another name', () => {
    expect(kind('  \n')).toBe('empty')
    expect(kind('-- CREATE TRIGGER trg_rentals_insert\n/* later */')).toBe('empty')
    expect(kind('CREATE TRIGGER trg_rentals_insert ON rentals AFTER INSERT AS SELECT ____')).toBe('blank')
    expect(kind('SELECT 1')).toBe('no-trigger')
    expect(kind('CREATE TRIGGER trg_mine ON rentals AFTER INSERT AS SELECT 1')).toBe('name')
  })
  it('takes the name with a schema, brackets, any case', () => {
    for (const n of ['trg_rentals_insert', 'dbo.trg_rentals_insert', '[dbo].[TRG_Rentals_Insert]', '"trg_rentals_insert"']) expect(kind(`create or alter trigger ${n} on rentals after insert as select 1`)).toBeNull()
    expect(triggerName("-- create trigger a on b\nCREATE TRIGGER c ON d AFTER INSERT AS SELECT 1")).toBe('c')
  })
  it('a blank in a comment or a string is not a blank', () => {
    expect(bare("a -- ____\n'____'").includes('____')).toBe(false)
  })
})

describe('what a case says', () => {
  it('rows as text and back', () => {
    expect(rowsText([[1, null], [2, 'x']])).toBe('1|NULL;2|x')
    expect(rowsText([])).toBe('')
    expect(expectedRows('')).toEqual([])
    expect(expectedRows('1|1;3|3')).toEqual([['1', '1'], ['3', '3']])
  })
  it('an error: the text first, one line number', () => {
    expect(errorText('Msg 102, Level 15, State 1, Procedure t, Line 5\nUnexpected token (line 2, column 7)')).toBe('Unexpected token (Msg 102, line 6)')
    expect(errorText('Msg 50000, Level 16, State 1, Line 3\nNo table')).toBe('No table (in the command that begins on line 3)')
    expect(errorText('Lab stopped the loop.')).toBe('Lab stopped the loop.')
  })
  it('the same error in every case is said once', () => {
    const r = (id: string, ...errors: string[]) => ({ id, ok: !errors.length, rows: [], errors })
    expect(commonError([r('a', 'x'), r('b', 'x')])).toBe('x')
    expect(commonError([r('a', 'x'), r('b')])).toBeNull()
    expect(commonError([r('a', 'x'), r('b', 'y')])).toBeNull()
  })
})

describe('progress and the file', () => {
  const own = (code: string) => ({ passed: { code, from: 'own' as const } })
  const progress: Progress = { [s1.id]: own('-- one'), [s2.id]: own('-- two'), [s5.id]: own('-- five') }
  it('keeps the latest passed version of each trigger; passing step 1 again takes nothing away', () => {
    expect(fileSections(KAYAKS.steps, progress).map((s) => [s.trigger, s.code])).toEqual([['trg_rentals_insert', '-- two'], ['trg_rentals_update', '-- five']])
    expect(fileSections(KAYAKS.steps, { ...progress, [s1.id]: own('-- again') })[0].code).toBe('-- two')
    expect(otherTriggers(KAYAKS.steps, progress, s6)).toEqual(['-- two', '-- five'])
    expect(otherTriggers(KAYAKS.steps, progress, s2)).toEqual([])
  })
  it('the editor starts with the draft, else the step before, else the skeleton', () => {
    expect(startText(KAYAKS.steps, progress, s3, 'skeleton')).toBe('-- two')
    expect(startText(KAYAKS.steps, { ...progress, [s3.id]: { draft: '' } }, s3, 'skeleton')).toBe('')
    expect(startText(KAYAKS.steps, progress, s6, 'skeleton')).toBe('skeleton')
  })
  it('Start from here fills only what is missing, marked as given', () => {
    expect(missingBefore(KAYAKS.steps, progress, s5.id).map((s) => s.id)).toEqual(['price', 'twice'])
    expect(missingBefore(KAYAKS.steps, {}, s1.id)).toEqual([])
    const next = startFromHere(KAYAKS.steps, progress, s5.id)
    expect(next[s1.id].passed!.from).toBe('own')
    expect(next[s3.id].passed).toEqual({ code: ownSolution(s3), from: 'given' })
    expect(fileSections(KAYAKS.steps, next, s5.id)[0].from).toBe('given')
  })
  it('the solution is marked only when it was opened and copied', () => {
    expect(passedFrom(s1, ownSolution(s1), undefined)).toBe('own')
    expect(passedFrom(s1, `${ownSolution(s1)}\n`, { solutionSeen: true })).toBe('solution')
    expect(passedFrom(s1, '-- mine', { solutionSeen: true })).toBe('own')
  })
  it('the downloaded file: contents, GO between batches, marks, nothing without a trigger', () => {
    const file = projectFile(KAYAKS, startFromHere(KAYAKS.steps, { [s1.id]: own('CREATE TRIGGER mine') }, s2.id))
    expect(file).toContain('--   2. trg_rentals_insert, as of step 3 (my own)')
    expect(file).toMatch(/\nCREATE TRIGGER mine\nGO\n$/)
    expect(file).toContain('USE river_kayaks;\nGO')
    expect(projectFile(KAYAKS, startFromHere(KAYAKS.steps, {}, s2.id))).toContain('taken from the reference (Start from here)')
    expect(projectFile(KAYAKS, {})).toContain('(no trigger passed yet)')
  })
  it('reads what was saved and drops what does not fit', () => {
    expect(readProgress(JSON.stringify(progress), ids)).toEqual(progress)
    for (const bad of [null, '', '{', '[]', '7', 'null']) expect(readProgress(bad, ids)).toEqual({})
    expect(readProgress(JSON.stringify({ [s1.id]: { draft: 5, passed: { code: 'x', from: 'magic' }, hints: 99, guess: [1] }, other: { draft: 'x' } }), ids)).toEqual({ [s1.id]: { hints: 3 } })
  })
})
