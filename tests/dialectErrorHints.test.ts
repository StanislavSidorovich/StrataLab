// Hints added after an engine error: a table that lives in another schema, and WHERE / GROUP BY / HAVING after ORDER BY.
import { describe, expect, it } from 'vitest'
import { clauseOrderHint, sqlNameHint } from '../src/core/dialect'

const tables = [
  { schema: 'exam', name: 'books' },
  { schema: 'exam', name: 'authors' },
  { schema: 'demo', name: 'Books' },
  { schema: 'main', name: 'notes' },
]
const duck = (w: string) => `Catalog Error: Table with name ${w} does not exist!`

describe('sqlNameHint', () => {
  it('names the table in another schema, case-insensitive', () => {
    expect(sqlNameHint(duck('authors'), tables)).toMatch(/^Did you mean `exam\.authors`\? The practice tables live in the schema `exam`, like `dbo`/)
    expect(sqlNameHint(duck('AUTHORS'), tables)).toMatch(/exam\.authors/)
    expect(sqlNameHint("Msg 208: Invalid object name 'Authors'.", tables)).toMatch(/exam\.authors/)
  })
  it('lists every candidate when several schemas have the name', () => {
    const h = sqlNameHint(duck('books'), tables)!
    expect(h).toContain('exam.books')
    expect(h).toContain('demo.Books')
    expect(h).toMatch(/exam and demo/)
  })
  it('stays silent when the table is nowhere, is in main, or is already written with a schema', () => {
    expect(sqlNameHint(duck('ghosts'), tables)).toBeNull()
    expect(sqlNameHint(duck('notes'), tables)).toBeNull()
    expect(sqlNameHint(duck('exam.ghosts'), tables)).toBeNull()
    expect(sqlNameHint(duck('books') + '\nDid you mean "exam.books"?', [{ schema: 'exam', name: 'books' }])).toBeNull()
    expect(sqlNameHint('Parser Error: syntax error at or near "where"', tables)).toBeNull()
    expect(sqlNameHint(duck('books'), [])).toBeNull()
  })
})

const syntax = 'Parser Error: syntax error at or near "where"'
describe('clauseOrderHint', () => {
  it("catches the owner's slip", () => {
    const h = clauseOrderHint(syntax, "select title, genre, price from exam.books order by title where price<15 and genre in ('Crime','History')")!
    expect(h).toContain('WHERE comes after ORDER BY')
    expect(h).toContain('SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY')
  })
  it('catches GROUP BY and HAVING after ORDER BY, in any case and layout', () => {
    expect(clauseOrderHint(syntax, 'SELECT a FROM t\nORDER   BY a\nGROUP\nBY a')).toContain('GROUP BY comes after')
    expect(clauseOrderHint(syntax, 'select a, count(*) from t group by a order by a having count(*) > 1')).toContain('HAVING comes after')
  })
  it('ignores correct queries, brackets, strings, comments and the next statement', () => {
    expect(clauseOrderHint(syntax, 'select a from t where b = 1 order by a')).toBeNull()
    expect(clauseOrderHint(syntax, 'select a, row_number() over (order by a) from t where b = 1')).toBeNull()
    expect(clauseOrderHint(syntax, 'select * from (select a from t order by a offset 0 rows) x where a > 1')).toBeNull()
    expect(clauseOrderHint(syntax, "select 'order by x where y' from t")).toBeNull()
    expect(clauseOrderHint(syntax, 'select a from t order by a -- where it ends\n')).toBeNull()
    expect(clauseOrderHint(syntax, 'select a from t order by a; select b from u where b = 1')).toBeNull()
    expect(clauseOrderHint(syntax, 'select a from t order by a\nselect b from u where b = 1')).toBeNull()
  })
  it('only after a syntax error', () => {
    expect(clauseOrderHint('Catalog Error: Table with name t does not exist!', 'select a from t order by a where a = 1')).toBeNull()
    expect(clauseOrderHint('Msg 102, Incorrect syntax near the keyword WHERE', 'select a from t order by a where a = 1')).not.toBeNull()
  })
})
