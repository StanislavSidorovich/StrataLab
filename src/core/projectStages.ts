// The map "How a database rule is built": the seven stages every rule goes through, the same on every step of every trigger project.
// The cards of a step belong to a stage (data-stage in ProjectPage.tsx); the map says where the student is. Pure, no React.
export interface Stage {
  n: number
  name: string
  /** a few words for the head of the stage: what I do here */
  does: string
  /** one line: what we do and why */
  what: string
  /** a little more, for the open map */
  detail: string
}

export const STAGES: readonly Stage[] = [
  { n: 1, name: 'Read the rule', does: 'Say the rule in your own words', what: 'Say it in your own words, because code for a misread rule is wrong however well it runs.', detail: 'Who or what is it about? What must happen, and what must never be in the tables?' },
  { n: 2, name: 'Find the place', does: 'Name the table and the event', what: 'Name the table and the event, because the rule can only be broken there.', detail: 'Which table changes, and by INSERT, UPDATE or DELETE? Which other tables hold what you need to decide?' },
  { n: 3, name: 'List the cases', does: 'Say what comes in and what comes out', what: 'Write down what may come in and what should come out, so you know when the code is right.', detail: 'A right row, a wrong row, a value on the boundary, several rows at once, NULL.' },
  { n: 4, name: 'Choose the tool', does: 'Pick the simplest tool that is enough', what: 'Take the simplest tool that is enough, because less code breaks less often.', detail: 'CHECK, UNIQUE or a foreign key when one row, or one key, is enough to decide. Else a trigger: AFTER acts on rows already saved, INSTEAD OF decides what is saved.' },
  { n: 5, name: 'Write it', does: 'Build the code part by part', what: 'Build the code in parts, because each part answers one question.', detail: 'Which rows came in? What do we compare them with? Which are good? What do we save?' },
  { n: 6, name: 'Check', does: 'Run every case', what: 'Run every case, because code that runs can still give wrong rows.', detail: 'One row, several rows in one command, then the rules you made before: a new rule must not break them.' },
  { n: 7, name: 'Export', does: 'Take the file you hand in', what: 'Take the clean file and run it from scratch, because that is what you hand in.', detail: 'Only the objects, in order, each with GO after it. Run it twice: the second run must give no errors.' },
]

export const stageName = (n: number) => STAGES[n - 1].name

/** Where the map stands when a step opens: passed, at the end; begun, at the code; new, at the rule. */
export const openingStage = (passed: boolean, begun: boolean) => (passed ? 7 : begun ? 5 : 1)
