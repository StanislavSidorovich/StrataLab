// Pulls every runnable piece of T-SQL out of the three DBMS exam banks (answers, model answers, code in stems).
// Used by scripts/dbms-bank-run.mjs (audit) and scripts/make-dbms-check-sql.mjs (teacher kit).
// A case is { id, qid, file, role, label, code, ordered }. Everything runs on the exam library (docs/sqlserver/library-sqlserver.sql).
import { readFileSync } from 'node:fs'

export const BANK_FILES = ['dbms', 'dbms-slides', 'dbms-open']
export const loadBank = (f) => JSON.parse(readFileSync(`src/data/examBanks/${f}.bank.json`, 'utf8'))

// case-sensitive on purpose: an option that starts with the word "Select columns, ..." is prose, not SQL
const START = /^\s*(SELECT|INSERT|UPDATE|DELETE|WITH|MERGE|TRUNCATE|CREATE|ALTER|DROP|EXEC|DECLARE|BEGIN|SET)\b/
const hasOrder = (c) => /\border\s+by\b/i.test(c)

// Pieces that are not runnable on the exam library (they use the slides' own schemas, or are a batch whose trigger is
// not part of the code block); the claims in claims.mjs cover the questions where a check is possible.
export const NOT_RUNNABLE = {
  'dbms-l09-013#code': "uses the slides' own Movies/Ratings tables",
  'dbms-l09-015#code': "uses the slides' own pizza tables (claims.mjs builds them)",
  'dbms-procedures-004#stem1': 'the batch of the question without its trigger (claims.mjs runs both)',
  'dbms-open-011#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-012#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-013#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-014#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-015#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-016#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-023#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-024#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-025#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-026#model': 'run by its claims in claims.mjs, which take the code from the bank',
  'dbms-open-027#model': 'run by its claims in claims.mjs, which take the code from the bank',
}

export function extractCases(files = BANK_FILES) {
  const out = []
  for (const file of files) {
    for (const q of loadBank(file).questions) {
      const add = (suffix, role, label, code) => NOT_RUNNABLE[`${q.id}${suffix}`] || out.push({ id: `${q.id}${suffix}`, qid: q.id, file, role, label, code: code.trim(), ordered: hasOrder(code) })
      if (q.kind === 'mcq') {
        q.options.forEach((o, i) => {
          const text = o.text.trim()
          if (START.test(text) && !/\.\.\./.test(text) && !/^`/.test(text)) add(`#opt${i + 1}${o.right ? '*' : ''}`, o.right ? 'right-option' : 'wrong-option', `option ${'ABCD'[i]}${o.right ? ' (key)' : ''}`, text.replace(/;?\s*$/, ';'))
        })
      }
      // code blocks written in the stem
      let n = 0
      for (const m of q.stem.matchAll(/```\n?([\s\S]*?)```/g)) add(`#stem${++n}`, 'stem-code', `code in the question${n > 1 ? ' #' + n : ''}`, m[1])
      if (q.code) add('#code', 'stem-code', 'code shown in the question', q.code)
      if (q.modelCode) add('#model', 'model-answer', 'model answer', q.modelCode)
    }
  }
  return out
}
