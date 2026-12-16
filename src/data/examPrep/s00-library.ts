import type { PracticeSection } from '../practiceBook'

export const LIBRARY: PracticeSection = {
  id: 'library',
  n: 0,
  title: 'The library',
  coverage: { percent: 100, note: 'Not a lesson of its own: these are the tables every task uses.' },
  blocks: [
    {
      kind: 'note',
      text: 'Six small tables and an empty log, all in the schema `exam`, which plays the part of `dbo` in SQL Server: `books` and `exam.books` both work when you use a table, and the answers write `exam.`, as Microsoft recommends naming the schema (a new table, view or procedure needs `exam.` here, or it goes to `main`). A book has one author and maybe a shelf; a loan is one book lent to one member, with `returned_at` NULL while it is out; a review is one member\'s stars for one book. The log is where the triggers of sections 7 and 8 write.',
    },
    {
      kind: 'tables',
      tables: [
        { name: 'shelves', row: 'a shelf (5)', columns: ['shelf_id', 'label', 'floor_no'] },
        { name: 'authors', row: 'an author (8)', columns: ['author_id', 'full_name', 'country'] },
        { name: 'books', row: 'a book (16)', columns: ['book_id', 'title', 'author_id', 'shelf_id', 'genre', 'published_year', 'pages', 'price'] },
        { name: 'members', row: 'a member (11)', columns: ['member_id', 'full_name', 'email', 'city', 'joined_on', 'referred_by'] },
        { name: 'loans', row: 'a book lent to a member (24)', columns: ['loan_id', 'book_id', 'member_id', 'loaned_at', 'due_on', 'returned_at', 'fine'] },
        { name: 'reviews', row: 'a member\'s stars for a book (15)', columns: ['member_id', 'book_id', 'stars', 'reviewed_on'] },
        { name: 'log', row: 'something a trigger wrote down (empty at first)', columns: ['log_id', 'event', 'book_id', 'member_id', 'note'] },
      ],
      keys: [
        'members.referred_by → members.member_id (who brought them; no key on it)',
        'loans.member_id → members: ON DELETE SET NULL',
        'loans.book_id, reviews.book_id → books: ON DELETE CASCADE',
      ],
    },
    {
      kind: 'note',
      text: '`book_id`, `member_id`, `loan_id` and `log_id` are IDENTITY columns: leave them out of an INSERT and the next number is used. `pages`, `price`, `fine` and `stars` have CHECK constraints; `shelves.label` and `members.email` are UNIQUE.',
      trap: 'Lab translates SQL Server syntax; when in doubt, check the behaviour in SQL Server.',
    },
    {
      kind: 'example',
      id: 'ex-lib-loans',
      title: 'Every loan, newest first',
      code: 'SELECT loan_id, book_id, member_id, loaned_at, due_on, returned_at, fine\nFROM exam.loans\nORDER BY loaned_at DESC;',
      sees: 'Loans still out have NULL in `returned_at`; most loans have no fine (NULL), one has a fine of 0.00.',
    },
  ],
}
