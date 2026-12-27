import { describe, expect, it } from 'vitest'
import { copyFileName, projectCopy, splitCopy } from '../src/core/projectCopy'
import { readProjectFile } from '../src/core/projectFile'
import { progressFile } from '../src/core/projectProgress'
import { addVersion, lostMuch, parseVersions, VERSIONS_PER_STEP, whenText, type Version } from '../src/core/projectVersions'
import { tinyLevels } from './helpers/tinyLevels'

const file = tinyLevels()
const text = JSON.stringify(file, null, 2)
const id = file.project.id
const raw = { 'loan-1': { draft: 'CREATE TRIGGER x', hints: 1 }, 'an-unknown-step': { draft: 'kept' } }
const at = new Date(2026, 11, 27, 14, 32)
const idOf = (f: unknown) => (f as { project?: { id?: string } }).project?.id ?? null

describe('a saved copy', () => {
  it('holds the project and the progress, and comes apart again', () => {
    const copy = projectCopy('\uFEFF' + text, id, raw, at)
    const parts = splitCopy(copy, idOf)
    expect(parts.progress?.raw).toEqual(raw)
    expect(parts.progress?.savedAt).toBe(at.toISOString())
    expect(parts.problem).toBeNull()
    expect(readProjectFile(parts.project).ok).toBe(true)
    expect(JSON.parse(parts.project).progress).toBeUndefined()
  })
  it('opens as a project also where the progress is not known (an older Lab reads the same file)', () => {
    expect(readProjectFile(projectCopy(text, id, raw, at)).ok).toBe(true)
  })
  it('an old project file, broken JSON and progress of a newer Lab', () => {
    expect(splitCopy(text, idOf)).toEqual({ project: text, progress: null, problem: null })
    expect(splitCopy('{oops', idOf).project).toBe('{oops')
    const newer = JSON.stringify({ ...file, progress: { ...JSON.parse(progressFile(id, raw, at)), version: 9 } })
    expect(splitCopy(newer, idOf)).toMatchObject({ progress: null, problem: expect.stringContaining('newer Lab') })
  })
  it('is named after what it holds', () => {
    expect(copyFileName('stand', at, true)).toBe('stand-copy-2026-12-27.project.json')
    expect(copyFileName('kayaks', at, false)).toBe('kayaks-progress-2026-12-27.json')
  })
})

describe('earlier versions', () => {
  const v = (n: number, draft = `code ${n}`): Version => ({ at: n, why: 'start-again', draft })
  it('keeps the last ten, newest first, and no empty or repeated one', () => {
    let list: Version[] = []
    for (let n = 1; n <= 12; n++) list = addVersion(list, v(n))
    expect(list).toHaveLength(VERSIONS_PER_STEP)
    expect(list[0].draft).toBe('code 12')
    expect(addVersion(list, v(13, 'code 12'))).toHaveLength(VERSIONS_PER_STEP)
    expect(addVersion([], v(1, '  '))).toEqual([])
    expect(addVersion([], { at: 1, why: 'load', levels: { lines: { answers: { a: ' ' } } } })).toEqual([])
    expect(addVersion([], { at: 1, why: 'load', levels: { lines: { answers: { a: 'FROM x' } } } })).toHaveLength(1)
  })
  it('reads what was kept and leaves out what does not fit', () => {
    expect(parseVersions(null)).toEqual({})
    expect(parseVersions('[1]')).toEqual({})
    expect(parseVersions('{bad')).toEqual({})
    expect(parseVersions(JSON.stringify({ a: [v(1), { at: 'x', why: 'load' }, { at: 2, why: 'nonsense' }], b: 5 }))).toEqual({ a: [v(1)] })
  })
  it('a large deletion is half of a long text gone', () => {
    const long = 'x'.repeat(100)
    expect(lostMuch(long, 'x'.repeat(49))).toBe(true)
    expect(lostMuch(long, 'x'.repeat(60))).toBe(false)
    expect(lostMuch('short', '')).toBe(false)
  })
  it('says the day only when it is another one, and nothing for a broken clock', () => {
    const now = new Date(2026, 11, 27, 18).getTime()
    expect(whenText(at.getTime(), now)).toBe('14:32')
    expect(whenText(new Date(2026, 11, 26, 9, 5).getTime(), now)).toBe('26 Dec, 09:05')
    expect(whenText(NaN, now)).toBe('')
  })
})
