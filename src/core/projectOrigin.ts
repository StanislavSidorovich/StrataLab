// The chain of a project from an empty server to its checked triggers, counted from the project itself. Pure.
import type { ProjectStep } from '../data/triggerProject/types'
import type { splitSetup } from './projectTimeline'

export interface Link {
  title: string
  run: string
  result: string
  code?: string
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export function originOf(database: string, parts: ReturnType<typeof splitSetup>, steps: readonly ProjectStep[]): Link[] {
  const inserts = parts.rows.match(/\binsert\s+into\b/gi)?.length ?? 0
  const rules = steps.filter((s) => !s.read)
  const cases = rules.reduce((n, s) => n + s.cases.length, 0)
  return [
    { title: '1. The database', run: `CREATE DATABASE ${database}`, result: 'an empty database' },
    { title: '2. The tables', run: 'the tables script', result: `${count(parts.count, 'table')}, all empty`, code: parts.tables },
    { title: '3. Test rows', run: parts.rows ? `${count(inserts, 'INSERT command')} written for this project` : 'nothing', result: parts.rows ? 'rows to try the rules on. They are invented, not real data' : 'the tables stay empty', code: parts.rows || undefined },
    { title: '4. Triggers', run: 'your code, one rule at a time', result: `${count(rules.length, 'rule')} the database keeps by itself` },
    { title: '5. Cases', run: `${count(cases, 'command')} that try to keep and to break the rules`, result: 'each says what must be saved and what must not; the tables are made again for every one' },
  ]
}
