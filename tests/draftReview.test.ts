// "Review my draft" (src/core/draftReview.ts): no false claims on any right solution of River Kayaks, and what it says about a
// draft full of the usual mistakes.
import { describe, expect, it } from 'vitest'
import { REVIEW_MAX, reviewDraft, skeletonLine, withoutParts } from '../src/core/draftReview'
import { ownSolution } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'

const steps = KAYAKS.steps.filter((s) => !s.read)
const review = (n: number, draft: string) => reviewDraft({ draft, sample: ownSolution(steps[n]), trigger: steps[n].trigger })
const said = (n: number, draft: string) => review(n, draft).notes.map((x) => `${x.kind} ${x.line} ${x.question}`)

/** the same code, written otherwise */
const rewrites: [string, (sql: string) => string][] = [
  ['as it is', (s) => s],
  ['lower case', (s) => s.replace(/'[^']*'|[^']+/g, (m) => (m.startsWith("'") ? m : m.toLowerCase()))],
  ['one line', (s) => s.replace(/\s+/g, ' ')],
  ['dbo, brackets, comments', (s) => s.replace(/\brentals\b/g, 'dbo.[rentals]').replace(/BEGIN/, 'BEGIN -- go\n/* here */')],
  ['INSERT without INTO, INNER JOIN, ISNULL, no semicolons', (s) => s.replace(/INSERT INTO/g, 'INSERT').replace(/(?<!LEFT )\bJOIN\b/g, 'INNER JOIN').replace(/COALESCE/g, 'ISNULL').replace(/;/g, '')],
  ['CREATE only, AS before a short name', (s) => s.replace('CREATE OR ALTER', 'CREATE').replace(/(FROM|JOIN) (\w+) (?!AS\b|ON\b|SET\b)(\w)\b/g, '$1 $2 AS $3')],
  ['other short names', (s) => s.replace(/\bi\./g, 'new_rows.').replace(/inserted i\b/g, 'inserted new_rows')],
  ['sides of = swapped', (s) => s.replace(/ON (\w+\.\w+) = (\w+\.\w+)/g, 'ON $2 = $1')],
]

describe('no claim about a right solution', () => {
  for (const [n, step] of steps.entries())
    for (const [how, f] of rewrites)
      it(`${step.id}: the solution ${how}`, () => {
        const out = review(n, f(ownSolution(step)))
        expect(out.notes, JSON.stringify(out.notes)).toEqual([])
        expect(out.parts.map((p) => p.state)).toEqual(out.parts.map(() => 'ready'))
      })

  // every later version of a trigger passes the cases of the earlier steps too
  for (const [n, step] of steps.entries())
    for (const later of steps.slice(n + 1).filter((x) => x.trigger === step.trigger))
      it(`${step.id}: the solution of ${later.id} is never called wrong`, () => {
        expect(review(n, ownSolution(later)).notes.filter((x) => x.kind === 'wrong')).toEqual([])
      })

  it('brackets lost around an OR are said', () => {
    const sql = ownSolution(steps[2]).replace('(r.valid_to IS NULL OR r.valid_to >= CAST(i.start_at AS DATE))', 'r.valid_to IS NULL OR r.valid_to >= CAST(i.start_at AS DATE)')
    expect(said(2, sql).join()).toContain('AND is applied before OR')
  })
  it('an INSERT list and its SELECT in another order', () => {
    const sql = ownSolution(steps[0]).replace('(kayak_id, customer_id,', '(customer_id, kayak_id,').replace('SELECT i.kayak_id, i.customer_id,', 'SELECT i.customer_id, i.kayak_id,')
    expect(said(0, sql)).toEqual([])
  })
})

// a draft in the shape of a beginner's: the name, no ON, no AS BEGIN END, NOCOUNT alone, a short name nobody gives, the wrong table
// in EXISTS, @@ROWCOUNT without IF against the wrong table, no PRINT
const SAMPLE = `CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals
INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO rentals (kayak_id, customer_id, hours)
  SELECT i.kayak_id, i.customer_id, i.hours
  FROM inserted i
  WHERE i.kayak_id IS NULL
     OR EXISTS (SELECT 1 FROM kayaks k
                WHERE k.kayak_id = i.kayak_id
                  AND k.kind = i.kind);
  IF @@ROWCOUNT < (SELECT COUNT(*) FROM inserted)
    PRINT 'Some rentals were not saved.';
END`
const DRAFT = `create or alter trigger trg_kayak_rent

NOCOUNT

instead of insert

insert into rentals (KAYAK_ID, CUSTOMER_ID, HOURS)
select i.KAYAK_ID, i.CUSTOMER_ID, i.HOURS
from inserted i
where k.kayak_id is NULL
or exists (select 1 from rentals where k.kayak_id=i.kayak_id and k.kind = i.kind)
  @@rowcount < (select count(*) from rentals)`

describe('a draft with the usual mistakes', () => {
  const out = reviewDraft({ draft: DRAFT, sample: SAMPLE, trigger: 'trg_rentals_insert' })
  const at = (answer: string) => out.notes.find((n) => n.answer.includes(answer))!

  it('says first what is right', () => {
    expect(out.parts.map((p) => [p.title, p.state])).toEqual([
      ['When does the code run?', 'differs'], ['What is changed?', 'ready'], ['Which rows come in?', 'ready'], ['Which rows are good?', 'differs'], ['What is said afterwards?', 'differs'],
    ])
  })
  it('one note per line of the sample, in code order', () => {
    expect(out.notes.map((n) => n.answer.split('\n')[0].trim())).toEqual([
      'CREATE OR ALTER TRIGGER trg_rentals_insert ON rentals',
      'AS',
      'SET NOCOUNT ON;',
      'WHERE i.kayak_id IS NULL',
      'OR EXISTS (SELECT 1 FROM kayaks k',
      'IF @@ROWCOUNT < (SELECT COUNT(*) FROM inserted)',
      "PRINT 'Some rentals were not saved.';",
    ])
  })
  it('each says what it is about', () => {
    expect(at('TRIGGER').question).toContain('called')
    expect(at('TRIGGER').question).toContain('Which table')
    expect(at('BEGIN')).toMatchObject({ kind: 'wrong' })
    expect(at('BEGIN').answer).toContain('END')
    expect(at('NOCOUNT')).toMatchObject({ kind: 'wrong', line: 3 })
    expect(at('WHERE i.kayak_id IS NULL').question).toContain('`k`')
    expect(at('FROM kayaks k').question).toContain('looks in `rentals`')
    expect(at('IF @@ROWCOUNT').question).toContain('stands on its own')
    expect(at('PRINT')).toMatchObject({ kind: 'missing', line: null })
  })
  it('the two conditions inside EXISTS are right', () => {
    expect(out.notes.some((n) => n.answer.includes('k.kind = i.kind'))).toBe(false)
  })
  it('the ghost has no names of the answer', () => {
    expect(at('FROM kayaks k').ghost).not.toMatch(/kayaks/)
    expect(skeletonLine("  WHERE k.status = 'In';")).toBe('  WHERE ____ = ____;')
    expect(skeletonLine('IF @@ROWCOUNT < (SELECT COUNT(*) FROM inserted)')).toBe('IF @@ROWCOUNT < (SELECT COUNT(*) FROM ____)')
  })
})

describe('borders', () => {
  it('empty, only a comment, one line, another code', () => {
    expect(review(0, '').status).toBe('empty')
    expect(review(0, '-- later\n').status).toBe('empty')
    expect(review(0, 'CREATE').status).toBe('done')
    expect(review(0, 'SELECT 1').notes.length).toBeGreaterThan(2)
    expect(review(0, 'int main() { return "x; }').notes.length).toBeGreaterThan(0)
  })
  it('a bracket, a string, a comment left open', () => {
    const sql = ownSolution(steps[0])
    expect(said(0, sql.replace('k.kayak_id = i.kayak_id', '(k.kayak_id = i.kayak_id'))[0]).toContain('never closed')
    expect(said(0, sql.replace("'In'", "'In")).join()).toContain('quotes')
    expect(said(0, `${sql}\n/* x`).join()).toContain('comment')
  })
  it('count of columns and values', () => {
    expect(said(0, ownSolution(steps[0]).replace('SELECT i.kayak_id, ', 'SELECT ')).join()).toContain('5 columns and the SELECT gives 4')
  })
  it('two triggers: the one asked for is reviewed', () => {
    const out = review(0, `CREATE TRIGGER other ON kayaks AFTER INSERT AS SELECT 1\nGO\n${ownSolution(steps[0])}`)
    expect(out.aside).toContain('trg_rentals_insert')
    expect(out.notes).toEqual([])
  })
  it('a very long text is not reviewed, a long one is', () => {
    expect(review(0, 'a'.repeat(REVIEW_MAX + 1)).status).toBe('long')
    expect(review(0, 'SELECT 1;\n'.repeat(1500)).status).toBe('done')
  })
  it('a script step has no trigger rules', () => {
    const sample = 'CREATE TABLE docks (dock_id INT PRIMARY KEY, slot INT NOT NULL);'
    expect(reviewDraft({ draft: sample, sample }).notes).toEqual([])
  })
})

describe('write the missed parts again', () => {
  it('takes the named part out and keeps the rest', () => {
    const sql = ownSolution(steps[0])
    const input = { draft: sql, sample: sql, trigger: 'trg_rentals_insert' }
    const where = reviewDraft(input).parts.find((p) => p.title === 'Which rows are good?')!
    const out = withoutParts(input, [where.key])
    expect(out).toContain('-- Write again: Which rows are good?')
    expect(out).not.toContain("'In'")
    expect(out).toContain('FROM inserted i')
    expect(out).toContain('END')
    expect(withoutParts(input, [])).toBe(sql)
  })
})

describe('the words of a message are the writer\'s own', () => {
  const said = (text: string) => reviewDraft({ draft: SAMPLE.replace("'Some rentals were not saved.'", text), sample: SAMPLE, trigger: 'trg_rentals_insert' }).notes
  it('other words, a variable or two parts are not a difference', () => {
    for (const text of ["'No.'", "N'Not all of them'", '@message', "'Left out: ' + CAST(@n AS VARCHAR(10))"]) expect(said(text), text).toEqual([])
  })
  it('an empty message gets a soft note', () => {
    expect(said("''").map((n) => [n.kind, n.question])).toEqual([['differs', 'The message is empty: say in a few words what happened.']])
  })
  it('a message left out is still said, and a text that is data is still compared', () => {
    expect(reviewDraft({ draft: SAMPLE.replace("    PRINT 'Some rentals were not saved.';\n", ''), sample: SAMPLE, trigger: 'trg_rentals_insert' }).notes.length).toBeGreaterThan(0)
    const step = steps.findIndex((s) => ownSolution(s).includes("= 'In'"))
    expect(review(step, ownSolution(steps[step]).replace("= 'In'", "= 'Out'")).notes.length).toBeGreaterThan(0)
  })
  it('the sides of = in a condition', () => {
    expect(said("'x'")).toEqual([])
    const swapped = SAMPLE.replace('WHERE k.kayak_id = i.kayak_id', 'WHERE i.kayak_id = k.kayak_id').replace('AND k.kind = i.kind', 'AND i.kind = k.kind')
    expect(reviewDraft({ draft: swapped, sample: SAMPLE, trigger: 'trg_rentals_insert' }).notes).toEqual([])
  })
})
