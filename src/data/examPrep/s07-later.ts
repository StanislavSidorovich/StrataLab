import type { PracticeSection } from '../practiceBook'

export const LATER: PracticeSection = {
  id: 'procedures',
  n: 7,
  title: 'Procedures and triggers',
  blocks: [
    {
      kind: 'note',
      text: 'Coming after the interpreter lands: variables, IF and WHILE, stored procedures, functions and triggers need a T-SQL interpreter that Lab does not have yet. Until then, practise them in SQL Server itself.',
    },
  ],
}
