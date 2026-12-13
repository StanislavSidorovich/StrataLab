// The starter DBMS bank (src/data/examBanks/dbms.bank.json) is made from the pick-one tasks (`choice`) of the exam practice
// page, so a fix to a task's options or `why` has to reach the bank too. tests/starterBank.test.ts builds the bank again
// from the tasks with this function and fails when the file differs; `UPDATE_BANK=1 npx vitest run tests/starterBank.test.ts`
// rewrites the file. Questions are numbered per section in task order, so adding a choice task in the middle renumbers.
import type { ExamBank, BankQuestion } from '../src/core/examBank'
import { SECTIONS } from '../src/data/examPrep'
import { EXAM_COLUMNS } from '../src/data/examPrep/schema'
import { tasksOf } from '../src/data/practiceBook'

const LESSON: Record<string, number> = { 'select-null': 9, joins: 10, subqueries: 10, 'group-by': 10, change: 11, constraints: 12, procedures: 12, 'triggers-views': 13 }
/** a wrong option that gives the same rows today on purpose ("right today by luck"), so the checker must not run this one */
const NO_SQL_RUN = new Set(['dbms-subqueries-002'])

export function starterBank(): ExamBank {
  const topics: ExamBank['topics'] = []
  const questions: BankQuestion[] = []
  for (const s of SECTIONS) {
    if (!tasksOf(s).some((t) => t.choice)) continue
    topics.push({ id: `sql-${s.id}`, title: s.title, lesson: LESSON[s.id]!, part: 'sql', practice: `#practice=exam&at=${s.id}` })
    let note = ''
    let n = 0
    for (const b of s.blocks) {
      if (b.kind === 'note') note = b.topic ?? ''
      if (b.kind !== 'task' || !b.choice) continue
      const o = b.choice
      if (o.length !== 4 || o.filter((x) => x.right).length !== 1) throw new Error(`${b.id}: a starter question needs 4 options and one right`)
      n++
      const lesson = /cursor|switching a trigger/i.test(note) ? 13 : LESSON[s.id]
      const id = `dbms-${s.id}-${String(n).padStart(3, '0')}`
      questions.push({
        id,
        topic: `sql-${s.id}`,
        lesson,
        kind: 'mcq',
        level: b.level ?? 'core',
        stem: b.question,
        options: o.map((x) => ({ text: x.text, ...(x.code ? { code: true } : {}), ...(x.right ? { right: true } : {}), why: x.why })),
        why: b.why ?? '',
        ...(o.every((x) => x.code) && !b.look && !b.then && !NO_SQL_RUN.has(id) ? { sql: { dataset: 'library', options: true } } : {}),
        source: 'own',
        sourceRef: `Lab #practice=exam, task ${b.id}; lesson ${lesson} slides`,
      })
    }
  }
  // the right answer's place spread evenly over A to D (the page shuffles per attempt anyway)
  questions.forEach((q, i) => {
    const r = q.options!.findIndex((o) => o.right)
    const t = (i * 3 + 1) % 4
    ;[q.options![r], q.options![t]] = [q.options![t], q.options![r]]
  })
  return {
    format: 'quaera-exam-bank',
    version: 1,
    course: 'dbms',
    title: 'Database Management Systems (NOVA IMS)',
    reference: { title: 'Tables of the exam library', text: Object.entries(EXAM_COLUMNS).map(([t, c]) => `exam.${t} (${c.join(', ')})`).join('\n') },
    topics,
    questions,
    exams: [{ id: 'dbms-sample', title: 'Sample: the pick-one tasks of the exam practice', minutes: 15, part: 'sql', draw: [{ kind: 'mcq', count: questions.length, points: 1 }], penalty: 0, skip: false, seeds: [1, 2] }],
  }
}
