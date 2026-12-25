// "Open project file…" (src/core/projectFile.ts): what is refused and how it is said, a file that round-trips, where its progress
// is kept, and the invented project run on the interpreter (a table other than `rentals`, a script step, a refused statement).
import { beforeAll, describe, expect, it } from 'vitest'
import { openedWhen, fileProgressKey, PROJECT_MAX_BYTES, readProjectFile } from '../src/core/projectFile'
import { projectFile, projectFromHash, readProgress } from '../src/core/triggerProject'
import type { ProjectDb } from '../src/db/projectRun'
import { PROJECT_KEY } from '../src/ui/project/projectStore'
import { openProjectDb } from './helpers/projectDb'
import { TINY_SCRIPT, TINY_TRIGGER, tinyProject } from './helpers/tinyProject'

const errorsOf = (text: string) => {
  const r = readProjectFile(text)
  return r.ok ? [] : r.errors
}
const changed = (f: (p: ReturnType<typeof tinyProject>) => void) => {
  const p = tinyProject()
  f(p)
  return errorsOf(JSON.stringify(p))
}

describe('reading a project file', () => {
  it('reads what was written, also with a byte order mark', () => {
    const p = tinyProject()
    const r = readProjectFile('\uFEFF' + JSON.stringify(p))
    expect(r.ok && r.bundle).toEqual({ project: p.project, lessons: p.lessons })
  })
  it('says why a file is not opened', () => {
    expect(errorsOf('  ')).toEqual(['This file is empty.'])
    expect(errorsOf('{')[0]).toMatch(/^This is not a JSON file/)
    expect(errorsOf('[]')[0]).toMatch(/not a trigger project file/)
    expect(errorsOf('{"format":"quaera-lesson-pack"}')[0]).toMatch(/not a trigger project file/)
    expect(errorsOf('x'.repeat(PROJECT_MAX_BYTES + 1))[0]).toMatch(/too large/)
    expect(changed((p) => void (p.version = 2))[0]).toMatch(/newer Lab/)
  })
  it('lists every problem at once', () => {
    const errors = changed((p) => {
      p.project.title = ''
      p.project.database = 'x; DROP'
      delete (p.project.steps[0] as { cases?: unknown }).cases
      p.lessons['loan-1'].hints = ['one']
    })
    expect(errors).toHaveLength(4)
    expect(errors.join(' ')).toContain('project.steps[1].cases')
    expect(errors.join(' ')).toContain('lessons.loan-1.hints')
  })
  it('finds duplicate ids and lessons that point nowhere', () => {
    expect(changed((p) => void (p.project.steps[1].id = 'loan-1')).join(' ')).toContain('"loan-1" is there twice')
    expect(changed((p) => void (p.project.steps[1].cases[0].id = '1a')).join(' ')).toContain('"1a" is there twice')
    expect(changed((p) => void (p.lessons['loan-1'].mistake.wrong = 'none')).join(' ')).toContain('no wrong answer "none"')
    expect(changed((p) => void Object.assign(p.lessons, { nope: p.lessons['loan-1'] })).join(' ')).toContain('no step with this id')
    expect(changed((p) => void p.lessons['loan-1'].quiz!.forEach((q) => q.options.forEach((o) => (o.right = false)))).join(' ')).toContain('no right option')
  })
  it('keeps progress per project, apart from River Kayaks', () => {
    expect(PROJECT_KEY).toBe('stratalab.project-kayaks.v1')
    expect(fileProgressKey('bike-stand')).toBe('stratalab.project-file.bike-stand.v1')
    expect(projectFromHash('#project=file&step=docks-2')).toEqual({ project: 'file', step: 'docks-2' })
    // an updated file without a step keeps what belongs to the steps it has
    expect(readProgress(JSON.stringify({ 'loan-1': { quiz: [1, -1] }, gone: { draft: 'x' } }), ['loan-1'])).toEqual({ 'loan-1': { quiz: [1, -1] } })
  })
})

describe('the invented project on the interpreter', { timeout: 60_000 }, () => {
  const { project } = tinyProject()
  const [loan, docks] = project.steps
  let db: ProjectDb
  beforeAll(async () => {
    db = await openProjectDb(project.database)
  }, 120_000)
  const caught = async (step: typeof loan | typeof docks, sql: string) => {
    const out: string[] = []
    for (const c of step.cases) if (!(await db.runCase(project, [sql], c)).ok) out.push(c.id)
    return out
  }
  it('a trigger on its own table', async () => {
    expect(await db.tryDraft(project, [], TINY_TRIGGER, loan)).toBeNull()
    expect(await caught(loan, TINY_TRIGGER)).toEqual([])
    expect(await caught(loan, loan.wrong[0].sql[0])).toEqual(['1a'])
    expect((await db.tryDraft(project, [], TINY_TRIGGER.replace('ON loans', 'ON bikes'), loan))?.kind).toBe('table')
  })
  it('a script step: constraints refuse the whole batch', async () => {
    expect(await db.tryDraft(project, [], TINY_SCRIPT, docks)).toBeNull()
    expect(await caught(docks, TINY_SCRIPT)).toEqual([])
    expect(await caught(docks, docks.wrong[0].sql[0])).toEqual(['2b', '2c'])
    expect((await db.tryDraft(project, [], 'CREATE TABLE docks (', docks))?.kind).toBe('error')
  })
  it('the downloaded file names both sections', () => {
    const out = projectFile(project, { 'loan-1': { passed: { code: TINY_TRIGGER, from: 'own' } }, 'docks-2': { passed: { code: TINY_SCRIPT, from: 'own' } } })
    expect(out).toContain('USE bike_stand;')
    expect(out).toContain('docks_rules')
  })
})

describe('openedWhen', () => {
  it('says the day and the minute, and nothing for what is not a time', () => {
    expect(openedWhen(String(new Date(2026, 11, 25, 9, 5).getTime()))).toBe('25 Dec 2026, 09:05')
    expect([openedWhen(null), openedWhen(''), openedWhen('soon'), openedWhen(-1), openedWhen(1e20)]).toEqual(['', '', '', '', ''])
  })
})
