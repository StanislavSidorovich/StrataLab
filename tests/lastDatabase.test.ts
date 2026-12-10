// The database a new T-SQL tab starts in (src/core/databases.ts): the one last used, if it is still there.
import { describe, expect, it } from 'vitest'
import { lastDatabaseAfter, newTabDatabase, runDatabaseOp, type DatabaseEngine, type DbSession } from '../src/core/databases'

describe('lastDatabaseAfter', () => {
  it('is where the run ended', () => {
    expect(lastDatabaseAfter(null, { current: 'Fest', chosen: true })).toBe('Fest')
    // a run in a tab that is already in a database counts as using it
    expect(lastDatabaseAfter('Other', { current: 'Fest' })).toBe('Fest')
  })
  it('is forgotten only when the run chose master', () => {
    expect(lastDatabaseAfter('Fest', { current: null, chosen: true })).toBeNull()
    expect(lastDatabaseAfter('Fest', { current: null })).toBe('Fest')
    expect(lastDatabaseAfter(null, { current: null })).toBeNull()
  })
})

describe('newTabDatabase', () => {
  it('takes the last one used, spelled as it is now', () => {
    expect(newTabDatabase('fest', ['Other', 'Fest'])).toBe('Fest')
  })
  it('falls back to master when there is none, or it was dropped', () => {
    expect(newTabDatabase(null, ['Fest'])).toBeNull()
    expect(newTabDatabase('Fest', [])).toBeNull()
    expect(newTabDatabase('Fest', ['Other'])).toBeNull()
  })
  it('keeps the name while the databases are not known yet (the first run checks)', () => {
    expect(newTabDatabase('Fest', null)).toBe('Fest')
  })
})

describe('a USE marks the session', () => {
  const engine: DatabaseEngine = { rows: async (sql) => (/FROM duckdb_schemas/.test(sql) ? [['Fest']] : []), inTransaction: async () => false }
  it('into a database and back to master', async () => {
    const session: DbSession = { current: null }
    await runDatabaseOp({ op: 'use', name: 'fest', ifExists: false }, session, engine)
    expect(session).toEqual({ current: 'Fest', chosen: true })
    const back: DbSession = { current: 'Fest' }
    await runDatabaseOp({ op: 'use', name: 'master', ifExists: false }, back, engine)
    expect(back).toEqual({ current: null, chosen: true })
  })
})
