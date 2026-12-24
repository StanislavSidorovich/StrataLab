// The clean .sql of a trigger project ("Export SQL"): the code that passed Check, one object after another, and nothing of Lab's in
// it. Comments are taken out by reading the T-SQL, not by a pattern: `--` inside a string is text. Pure.
import type { ProjectStep, TriggerProject } from '../data/triggerProject/types'
import { bare, fileSections, type Progress } from './triggerProject'

/** The end of a quoted piece that starts at `i`; a doubled closing quote stays inside. */
function quotedEnd(sql: string, i: number): number {
  const close = sql[i] === '[' ? ']' : sql[i]
  let j = i + 1
  while (j < sql.length) {
    if (sql[j] !== close) j++
    else if (sql[j + 1] === close) j += 2
    else return j + 1
  }
  return sql.length
}

/** The end of the comment that starts at `i`: block comments nest in T-SQL. */
function commentEnd(sql: string, i: number): number {
  if (sql[i] === '-') {
    const end = sql.indexOf('\n', i)
    return end < 0 ? sql.length : end
  }
  let depth = 1
  let j = i + 2
  while (j < sql.length && depth) {
    const two = sql.slice(j, j + 2)
    if (two === '/*' || two === '*/') {
      depth += two === '/*' ? 1 : -1
      j += 2
    } else j++
  }
  return j
}

/** T-SQL without its comments. A line that was only a comment goes, everything else stays as it was written. */
export function stripComments(source: string): string {
  const sql = source.replace(/\r\n?/g, '\n')
  let out = ''
  let i = 0
  while (i < sql.length) {
    const c = sql[i]
    if (c === "'" || c === '"' || c === '[') {
      const end = quotedEnd(sql, i)
      out += sql.slice(i, end)
      i = end
    } else if ((c === '-' && sql[i + 1] === '-') || (c === '/' && sql[i + 1] === '*')) {
      const end = commentEnd(sql, i)
      let k = end
      while (sql[k] === ' ' || sql[k] === '\t') k++
      if (k >= sql.length || sql[k] === '\n') {
        out = out.replace(/[ \t]+$/, '')
        i = out === '' || out.endsWith('\n') ? k + 1 : k
      } else {
        // the comment stood between two words: they must not grow together
        if (out && !/\s$/.test(out) && !/\s/.test(sql[end])) out += ' '
        i = end
      }
    } else {
      out += c
      i++
    }
  }
  return out.trim()
}

/** CREATE TRIGGER as CREATE OR ALTER TRIGGER, so the file can be run again. Procedures, functions and views too. */
export function repeatable(sql: string): string {
  const m = /\bcreate(?=\s+(?:trigger|proc|procedure|function|view)\b)/i.exec(bare(sql))
  if (!m) return sql
  const end = m.index + m[0].length
  return `${sql.slice(0, end)}${m[0] === 'create' ? ' or alter' : ' OR ALTER'}${sql.slice(end)}`
}

/** Code put in by "Start from here" never passed a Check: it is not exported. */
const checked = (progress: Progress): Progress => Object.fromEntries(Object.entries(progress).filter(([, p]) => p.passed && p.passed.from !== 'given'))

/** The steps with code that are not in the export yet. */
export const notExported = (steps: readonly ProjectStep[], progress: Progress): ProjectStep[] => {
  const p = checked(progress)
  return steps.filter((s) => !s.read && !p[s.id])
}

/** The clean file: USE, then every object once (its last passed version) in the order of the steps, GO after each. */
export function exportSql(project: TriggerProject, progress: Progress, keepComments = false): string {
  const objects = fileSections(project.steps, checked(progress)).map((s) => repeatable(keepComments ? s.code.replace(/\r\n?/g, '\n').trim() : stripComments(s.code)))
  return [`USE ${project.exportDatabase ?? project.database};`, 'GO', ...objects.flatMap((o) => ['', o, 'GO'])].join('\n') + '\n'
}

export const exportName = (project: TriggerProject) => `${project.exportDatabase ?? project.database}_export.sql`
