// "What do you need to do now?": the usual moves of a trigger, one per question, shown beside the editor on Blank and Lines.
// The same for every project. A skeleton has only general names (your_table, parent_table, key_id) and `____`, so it never
// solves a step. Each one is run in tests/recipes.test.ts, with the names of a small school schema put in.

export interface Recipe {
  id: string
  question: string
  /** the move in one sentence */
  idea: string
  /** where the skeleton goes */
  where: string
  /** each line of the skeleton with its note */
  lines: [code: string, note: string][]
  mistake: string
}

const CONDITION = 'A condition: put it after `WHERE` or `AND`.'
const BODY = 'A whole command: put it between `BEGIN` and `END`.'

export const RECIPES: Recipe[] = [
  {
    id: 'keep-good',
    question: 'Let only the good rows through',
    idea: 'In `INSTEAD OF INSERT`, save from `inserted` only the rows that pass the test.',
    where: BODY,
    lines: [
      ['INSERT INTO your_table (key_id, your_column)', 'Name the columns you save. Leave the `IDENTITY` column out.'],
      ['SELECT i.key_id, i.your_column', 'The same columns, in the same order, from the new rows.'],
      ['FROM inserted AS i', '`inserted` holds every row of the command, one or many.'],
      ['WHERE ____;', 'Your test. A row is saved only when it is true.'],
    ],
    mistake: 'Reading one value into a variable and testing that: a command with five rows then tests only one of them.',
  },
  {
    id: 'parent',
    question: 'Compare a row with its parent table',
    idea: '`EXISTS` is true when the parent table has a row that belongs to this new row and passes your test.',
    where: CONDITION,
    lines: [
      ['EXISTS (SELECT *', 'True when the query below finds at least one row.'],
      ['        FROM parent_table AS p', 'The table the new row points at.'],
      ['        WHERE p.key_id = i.key_id', 'The link: the parent of this new row, not any parent.'],
      ['          AND p.____)', 'What has to be true about the parent.'],
    ],
    mistake: 'Leaving the link out: then one good parent anywhere in the table lets every new row through.',
  },
  {
    id: 'allow-null',
    question: 'Let a NULL through',
    idea: 'A row with no value passes at once; a row with a value has to pass the test.',
    where: CONDITION,
    lines: [
      ['(i.your_column IS NULL', 'No value: nothing to test.'],
      [' OR ____)', 'With a value: your test.'],
    ],
    mistake: 'Writing `= NULL`, which is never true. Or leaving out the outer brackets, so `OR` also skips the other conditions.',
  },
  {
    id: 'exists-already',
    question: 'Is there already such a row?',
    idea: '`NOT EXISTS` keeps a new row only when the table has no row like it yet.',
    where: CONDITION,
    lines: [
      ['NOT EXISTS (SELECT *', 'True when the query below finds nothing.'],
      ['            FROM your_table AS t', 'The rows that are saved already.'],
      ['            WHERE t.key_id = i.key_id', 'The same owner as the new row.'],
      ['              AND ____)', 'What else makes two rows "the same".'],
    ],
    mistake: 'Looking only at the table: two equal rows in one command are not there yet, so both get in.',
  },
  {
    id: 'exclude-self',
    question: 'Leave the row itself out of the search',
    idea: 'A row that is in the table already always matches itself, so skip the row with its own id.',
    where: CONDITION,
    lines: [
      ['NOT EXISTS (SELECT *', 'True when no other row is in the way.'],
      ['            FROM your_table AS t', 'All saved rows, the changed one among them.'],
      ['            WHERE t.your_id <> i.your_id', 'Every row but this one. `your_id` is the primary key.'],
      ['              AND ____)', 'What makes another row clash.'],
    ],
    mistake: 'Using it in `INSTEAD OF INSERT`: there the `IDENTITY` id of a new row is not given yet (it is 0).',
  },
  {
    id: 'same-command',
    question: 'Compare the rows of one command with each other',
    idea: 'Count the rows of `inserted` that clash with this row. A row finds itself, so 1 means it is alone.',
    where: CONDITION,
    lines: [
      ['(SELECT COUNT(*)', 'How many new rows clash with this one.'],
      [' FROM inserted AS j', '`inserted` once more, under a second name.'],
      [' WHERE j.key_id = i.key_id', 'Only rows of the same owner.'],
      ['   AND ____) = 1', 'What makes two rows clash. 1: nobody but the row itself.'],
    ],
    mistake: 'Comparing only with the table: two clashing rows of one command do not see each other there.',
  },
  {
    id: 'overlap',
    question: 'Do two periods overlap?',
    idea: 'Two periods overlap when each one starts before the other one ends.',
    where: CONDITION,
    lines: [
      ['NOT EXISTS (SELECT *', 'True when no saved period is in the way.'],
      ['            FROM your_table AS t', 'The periods that are saved already.'],
      ['            WHERE t.key_id = ____', 'Whose periods may not overlap.'],
      ['              AND t.start_col < i.end_col', 'The old one starts before the new one ends.'],
      ['              AND i.start_col < t.end_col)', 'And the new one starts before the old one ends.'],
    ],
    mistake: 'Writing `<=` when two periods may touch: one that ends at 12 and one that starts at 12 are then refused.',
  },
  {
    id: 'valid-on-date',
    question: 'Is it valid on a date?',
    idea: 'The date has to be on or after the first day and, when there is a last day, not after it.',
    where: CONDITION,
    lines: [
      ['EXISTS (SELECT *', 'True when some period covers the date.'],
      ['        FROM parent_table AS p', 'The table with the periods.'],
      ['        WHERE p.key_id = i.key_id', 'The periods of this row.'],
      ['          AND p.start_col <= ____', 'It has started. Write the date you ask about.'],
      ['          AND (p.end_col IS NULL OR ____ <= p.end_col))', 'It has not ended. `NULL` means it has no end.'],
    ],
    mistake: 'Forgetting the open end: `NULL` compared with a date is not true, so a period without an end never counts.',
  },
  {
    id: 'update-by-key',
    question: 'Change the rows that were updated',
    idea: 'In `INSTEAD OF UPDATE` nothing changes by itself: join the table to `inserted` by the key and write the new values.',
    where: BODY,
    lines: [
      ['UPDATE t', 'Change the table under the name `t`.'],
      ['SET t.your_column = i.your_column', 'The new value. List every column that may change.'],
      ['FROM your_table AS t', 'The saved rows.'],
      ['JOIN inserted AS i ON i.your_id = t.your_id', 'Each saved row with its new values, by the primary key.'],
      ['WHERE ____;', 'Your test: only these changes are written.'],
    ],
    mistake: 'Leaving the key out of the join: rows get the new values of other rows.',
  },
  {
    id: 'change-other',
    question: 'Change another table',
    idea: 'Update the other table for every key that appears in `inserted`.',
    where: BODY,
    lines: [
      ['UPDATE p', 'Change the other table under the name `p`.'],
      ['SET p.your_column = ____', 'The new value.'],
      ['FROM parent_table AS p', 'The other table.'],
      ['WHERE p.key_id IN (SELECT i.key_id FROM inserted AS i);', 'All keys of the command, not just one.'],
    ],
    mistake: 'Putting the key into a variable first: with several rows only one of them is handled.',
  },
  {
    id: 'column-changed',
    question: 'React only when a column changed',
    idea: 'In an `UPDATE` trigger, `deleted` has the old row and `inserted` the new one: compare them by the key.',
    where: BODY,
    lines: [
      ['IF EXISTS (SELECT *', 'Is there at least one row that really changed?'],
      ['           FROM inserted AS i', 'The rows after the change.'],
      ['           JOIN deleted AS d ON d.your_id = i.your_id', 'The same rows before the change.'],
      ['           WHERE i.your_column <> d.your_column)', 'Old and new value differ. With `NULL` this is not true.'],
      ['BEGIN', 'Runs once for the whole command.'],
      ['  ____', 'What to do then. Filter its rows the same way if only the changed ones count.'],
      ['END', 'The end of that part.'],
    ],
    mistake: 'Thinking that an `UPDATE` of another column does not start the trigger. It does, so compare old and new.',
  },
]

export const skeletonOf = (r: Recipe) => r.lines.map(([code]) => code).join('\n')
