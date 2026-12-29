// The last section of the exam prep page: what Lab teaches that the course slides do not have (no TRY/CATCH anywhere in them,
// checked 2026-12-29). It is not one of SECTIONS, so section tests, /class, /lesson and mock exams never see it, and it is not
// counted in the page's progress (`bonus`). Task and example ids are the ones they had in section 7: solved tasks stay solved.
import type { PracticeSection } from '../practiceBook'

export const BONUS: PracticeSection = {
  id: 'bonus',
  n: 9,
  bonus: true,
  title: 'Bonus: not in the course slides',
  lead: "Not in this year's slides. Skip it before the exam, useful at work.",
  blocks: [
    {
      kind: 'note',
      topic: 'TRY and CATCH',
      text: 'An error inside `BEGIN TRY … END TRY` jumps to `BEGIN CATCH … END CATCH` instead of reaching Messages; there `ERROR_NUMBER()`, `ERROR_MESSAGE()` and `ERROR_LINE()` say what happened. The statement that failed changed nothing; the ones before it in the TRY stay done unless a transaction is rolled back.',
      syntax: "BEGIN TRY\n  …\nEND TRY\nBEGIN CATCH\n  PRINT 'Failed: ' + ERROR_MESSAGE();\nEND CATCH",
    },
    {
      kind: 'example',
      id: 'ex-proc-try',
      title: 'An error caught',
      code: 'BEGIN TRY\n  INSERT INTO shelves (shelf_id, label, floor_no) VALUES (1, \'Z9\', 0);\n  PRINT \'Saved\';\nEND TRY\nBEGIN CATCH\n  PRINT CONCAT(\'Failed with error \', ERROR_NUMBER());\nEND CATCH',
      sees: 'Shelf 1 exists already, so the INSERT jumps to CATCH: error 2627, and `Saved` is never printed.',
    },
    {
      kind: 'task',
      id: 'ex7-try',
      title: 'Catch a broken rule',
      level: 'basic',
      question:
        "In a TRY, add a review: member 2, book 1, 6 stars, reviewed '2026-07-01'. In the CATCH, PRINT `Not saved, error ` followed by `ERROR_NUMBER()`. After END CATCH, PRINT `Done`. Checked by Messages and by `reviews` (unchanged).",
      ordered: false,
      hints: ['`stars` has `CHECK (stars BETWEEN 1 AND 5)`: the INSERT fails with error 547.', "In the CATCH: `PRINT CONCAT('Not saved, error ', ERROR_NUMBER());`"],
      solution: `BEGIN TRY
  INSERT INTO reviews (member_id, book_id, stars, reviewed_on)
  VALUES (2, 1, 6, '2026-07-01');
END TRY
BEGIN CATCH
  PRINT CONCAT('Not saved, error ', ERROR_NUMBER());
END CATCH
PRINT 'Done';`,
      writes: ['reviews'],
      prints: true,
      why: 'Without TRY the INSERT would put Msg 547 in Messages and the script would go on anyway (an error ends only its statement). TRY/CATCH lets the script decide what to do. `ERROR_MESSAGE()` gives the text of the error; in SQL Server it names the constraint, the database and the column, which Lab cannot (DuckDB does not say them), so this task prints the number.',
    },
  ],
}
