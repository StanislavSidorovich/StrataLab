// The two SQL practice books side by side: `#practice=sql` (Kaiyo Trading) and `#practice=exam` (T-SQL on a small library for
// SQL Server learners). Which one the learner picked last is remembered, so the "SQL practice" entries open it again; a direct
// link always wins, so nothing here is read when an address names a page.

export type SqlChoice = 'sql' | 'exam'

export const SQL_CHOICE_KEY = 'stratalab.sql-practice-choice'

/** A stored value that is not one of the two books (an old or edited value) is no choice. */
export function parseSqlChoice(raw: string | null | undefined): SqlChoice | null {
  return raw === 'sql' || raw === 'exam' ? raw : null
}

/** The remembered choice, or null: nothing stored, a value that is not a book, or storage that cannot be read. */
export function readSqlChoice(storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): SqlChoice | null {
  try {
    return parseSqlChoice(storage?.getItem(SQL_CHOICE_KEY))
  } catch {
    return null
  }
}

/** Remembers the choice; with storage that refuses (private mode, blocked) the choice still works for this visit. */
export function writeSqlChoice(choice: SqlChoice, storage: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  try {
    storage?.setItem(SQL_CHOICE_KEY, choice)
  } catch {
    /* not remembered */
  }
}
