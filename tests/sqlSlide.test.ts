import { describe, expect, it } from 'vitest'
import { clauseLines, optionSql, stemSql } from '../src/core/sqlSlide'

describe('SQL on a projector slide', () => {
  it('puts each clause on its own line', () => {
    expect(clauseLines("SELECT b.title FROM exam.books b JOIN exam.loans l ON b.book_id = l.book_id WHERE m.city = 'Lisbon' GROUP BY b.title HAVING COUNT(*) > 1 ORDER BY b.title;")).toBe(
      "SELECT b.title\nFROM exam.books b\nJOIN exam.loans l\n  ON b.book_id = l.book_id\nWHERE m.city = 'Lisbon'\nGROUP BY b.title\nHAVING COUNT(*) > 1\nORDER BY b.title;",
    )
  })
  it('keeps a join with its first words, set operators, UPDATE SET and DELETE FROM', () => {
    expect(clauseLines('SELECT * FROM a LEFT OUTER JOIN b ON a.id = b.id')).toBe('SELECT *\nFROM a\nLEFT OUTER JOIN b\n  ON a.id = b.id')
    expect(clauseLines('SELECT id FROM a EXCEPT SELECT id FROM b;')).toBe('SELECT id\nFROM a\nEXCEPT\nSELECT id\nFROM b;')
    expect(clauseLines('UPDATE t SET a = b, b = a WHERE id = 11')).toBe('UPDATE t\nSET a = b, b = a\nWHERE id = 11')
    expect(clauseLines('DELETE FROM person; DELETE FROM eats;')).toBe('DELETE FROM person;\nDELETE FROM eats;')
  })
  it('indents a long subquery and leaves a short one, a function and a string alone', () => {
    expect(clauseLines('SELECT title FROM exam.books WHERE pages >= ALL (SELECT pages FROM exam.books WHERE pages IS NOT NULL);')).toBe(
      'SELECT title\nFROM exam.books\nWHERE pages >= ALL (\n  SELECT pages\n  FROM exam.books\n  WHERE pages IS NOT NULL);',
    )
    expect(clauseLines("SELECT YEAR(d) FROM t WHERE x IN (SELECT y FROM u) AND z = 'from here'")).toBe("SELECT YEAR(d)\nFROM t\nWHERE x IN (SELECT y FROM u) AND z = 'from here'")
  })
  it('leaves a text with its own lines as written', () => {
    expect(clauseLines('SELECT a\n  FROM t WHERE x = 1')).toBe('SELECT a\n  FROM t WHERE x = 1')
  })
  it('knows a query option from a sentence', () => {
    expect(optionSql('SELECT genre FROM exam.books ORDER BY genre;')).toBe('SELECT genre FROM exam.books ORDER BY genre;')
    expect(optionSql('`HAVING COUNT(*) = (SELECT MAX(book_id) FROM exam.books)`')).toBe('HAVING COUNT(*) = (SELECT MAX(book_id) FROM exam.books)')
    expect(optionSql('`DELETE` statements require integer primary keys')).toBeNull()
    expect(optionSql('DROP TABLE removes data and structure')).toBeNull()
    expect(optionSql('`3.25`')).toBeNull()
    expect(optionSql('')).toBeNull()
  })
  it('takes a long query out of a sentence, keeps a short one in it', () => {
    expect(stemSql('In `SELECT * FROM Movies`, what does `*` select?')).toEqual([{ kind: 'text', text: 'In `SELECT * FROM Movies`, what does `*` select?' }])
    const q = 'SELECT author_id FROM exam.books WHERE pages > 200 GROUP BY author_id'
    expect(stemSql(`What happens if you run \`${q}\`?`)).toEqual([
      { kind: 'text', text: 'What happens if you run the query below?' },
      { kind: 'sql', text: q },
    ])
    expect(stemSql(`Are \`${q}\` and \`${q}\` equivalent?`)[0]).toEqual({ kind: 'text', text: 'Are query 1 and query 2 equivalent?' })
  })
})
