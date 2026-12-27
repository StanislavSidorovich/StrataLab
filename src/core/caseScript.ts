// "Copy for SQL Server": a case of a trigger project as a script for SSMS, run after "Download .sql" has made the database and the
// triggers. The statement and the SELECT are the case's own; each run is rolled back, so the database stays as it was. A ROLLBACK
// inside a trigger ends the batch (Msg 3609), which is why the SELECT and the clean-up are batches of their own. Pure.
import type { ProjectCase, ProjectStep, TriggerProject } from '../data/triggerProject/types'
import { expectedRows } from './triggerProject'

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
/** a statement ends with `;`, also after a comment on its last line */
const ended = (sql: string) => {
  const s = sql.trim()
  return s.endsWith(';') ? s : /--[^\n]*$/.test(s) ? `${s}\n;` : `${s};`
}

function expectedComment(c: ProjectCase): string {
  const rows = expectedRows(c.expect)
  const head = c.fails ? '-- Expected: the statement is refused with an error, and then' : '-- Expected'
  return [`${head} (${c.columns.join(' | ')}):`, ...(rows.length ? rows.map((r) => `--   ${r.map(oneLine).join(' | ')}`) : ['--   no rows'])].join('\n')
}

function block(c: ProjectCase): string {
  return [
    `-- Case ${c.id}: ${oneLine(c.what)}`,
    'BEGIN TRAN;',
    'GO',
    ended(c.do),
    'GO',
    ended(c.look),
    expectedComment(c),
    'GO',
    'IF @@TRANCOUNT > 0 ROLLBACK;',
    'GO',
  ].join('\n')
}

const header = (project: TriggerProject) => [
  `-- Run "Download .sql" first: it makes the database ${project.database}, its rows and your triggers.`,
  `USE ${project.database};`,
  'GO',
].join('\n')

export const caseScript = (project: TriggerProject, c: ProjectCase) => `${header(project)}\n\n${block(c)}\n`

export const allCasesScript = (project: TriggerProject, step: ProjectStep) => `${header(project)}\n\n${step.cases.map(block).join('\n\n')}\n`
