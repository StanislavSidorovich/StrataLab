// Go deeper for the bonus block of the exam prep page (src/data/examPrep/s09-bonus.ts): error handling, which the course slides
// do not have. Not one of DEEP_THEORY (those follow the course sections); `procedures-2-try-catch` keeps the id it had there.
import { annotate } from '../../core/annotated'
import type { DeepSection } from './types'

const TRY = annotate([
  ['BEGIN TRY', 'Start of the protected block.'],
  ['  DELETE FROM authors WHERE author_id = 1;', 'Author 1 has books, so this fails.'],
  ["  PRINT 'Deleted';", 'Skipped: after an error the rest of the block does not run.'],
  ['END TRY', 'End of the protected block.'],
  ['BEGIN CATCH', 'An error in the block jumps here instead of stopping the batch.'],
  ["  PRINT 'Caught error ' + CAST(ERROR_NUMBER() AS VARCHAR(10));", '`ERROR_NUMBER()` is the code of the error. 547 means a key or CHECK refused the change.'],
  ['END CATCH', 'End of the handler.'],
  ["PRINT 'The batch goes on';", 'Runs as usual after the `CATCH`.'],
])

export const DEEP_BONUS: DeepSection = {
  sectionId: 'bonus',
  hard: false,
  minutes: 4,
  steps: [
    {
      id: 'procedures-2-try-catch',
      title: 'TRY / CATCH: catch an error instead of stopping',
      body: [
        'Put the risky statements in `BEGIN TRY … END TRY`. If one of them fails, SQL Server jumps to `BEGIN CATCH … END CATCH`, skipping the rest of the TRY, and the batch carries on after the CATCH.',
        'Inside CATCH, `ERROR_NUMBER()` and `ERROR_MESSAGE()` tell you what happened. A usual CATCH rolls back an open transaction and reports the error. Lab leaves the constraint names out of `ERROR_MESSAGE()`, so test the number: 547 for CHECK and FOREIGN KEY, 2627 for PRIMARY KEY and UNIQUE.',
      ],
      example: {
        id: 'dt-procedures-try-catch',
        title: 'A refused DELETE, caught',
        sql: TRY.code,
        notes: TRY.notes,
        expect: { prints: ['Caught error 547', 'The batch goes on'] },
        sees: 'Author 1 has books, so the DELETE fails with 547. `Deleted` is never printed, and the last PRINT still runs.',
      },
      quizzes: [
        {
          kind: 'output',
          ask: 'What does Messages show after this runs?',
          code: "BEGIN TRY\n  INSERT INTO reviews (member_id, book_id, stars, reviewed_on)\n  VALUES (2, 1, 6, '2026-07-01');\n  PRINT 'Saved';\nEND TRY\nBEGIN CATCH\n  PRINT CONCAT('Err ', ERROR_NUMBER());\nEND CATCH\nPRINT 'Done';",
          expect: { prints: ['Err 547', 'Done'] },
          answer: ['Two lines: `Err 547` and `Done`.', 'Six stars break the CHECK (1 to 5), so the insert fails with 547. `Saved` is skipped, the CATCH runs, and the batch goes on after `END CATCH`.'],
        },
      ],
      mistakes: [{ text: 'Expecting the statement after the failing one inside TRY to run. It is skipped.', taskIds: ['ex7-try'] }],
    },
    {
      id: 'bonus-2-transaction-errors',
      title: 'An error inside a transaction',
      body: [
        'In SQL Server a failed statement undoes only itself: the transaction stays open. To undo everything, put the work in `BEGIN TRY` and `ROLLBACK` in the `CATCH`, or switch on `SET XACT_ABORT ON`, which rolls the whole transaction back on an error.',
        'Until `COMMIT`, other users do not see your changes, and the rows you changed stay locked. Never leave a transaction open: it keeps them waiting.',
      ],
      code: 'BEGIN TRY\n  BEGIN TRANSACTION;\n  UPDATE … ;\n  UPDATE … ;\n  COMMIT;\nEND TRY\nBEGIN CATCH\n  ROLLBACK;\nEND CATCH',
    },
  ],
}
