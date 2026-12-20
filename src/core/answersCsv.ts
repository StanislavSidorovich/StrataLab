// The answer key of an exam bank as one CSV a teacher can skim in Excel (public/for-teachers/dm-bank-answers.csv).
// Pure: no file access. Written by scripts/dm-verify-kit.mjs, kept in step by tests/dmVerifyKit.test.ts.
// Separator `;` (Excel in much of Europe opens it directly), UTF-8 with a BOM, CRLF lines; every field is quoted when it
// holds `;`, `"`, a comma or a line break, and a quote inside is doubled. A field starting with = @ or + - and a non-digit gets a leading
// space so Excel never reads a stem as a formula.

export const ANSWERS_COLUMNS = ['id', 'topic', 'type', 'level', 'calc', 'stem', 'correct_answer', 'source'] as const

type Q = {
  id: string
  topic: string
  kind: 'mcq' | 'tf' | 'essay'
  level?: string
  calc?: boolean
  stem: string
  answer?: boolean
  options?: { text: string; right?: boolean }[]
  modelAnswer?: string
  table?: { caption?: string; columns: string[]; rows: unknown[][] }
  figure?: { src: string; alt: string }
  sourceRef?: string
}
type Bank = { topics?: { id: string; title: string }[]; questions: Q[] }

const cell = (v: string) => {
  const guarded = /^([=@]|[+-][^\d.,\s])/.test(v) ? ` ${v}` : v
  return /[;",\r\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded
}

export function stemWithTable(q: Q): string {
  let s = q.stem
  if (q.table) {
    const t = q.table
    s += `\n[Table${t.caption ? `: ${t.caption}` : ''}]\n${t.columns.join(' | ')}\n${t.rows.map((r) => r.map((x) => String(x ?? '')).join(' | ')).join('\n')}`
  }
  if (q.figure) s += `\n[Figure: ${q.figure.alt}]`
  return s
}

export function correctAnswer(q: Q): string {
  if (q.kind === 'tf') return q.answer ? 'True' : 'False'
  if (q.kind === 'essay') return q.modelAnswer ?? ''
  return (q.options ?? []).filter((o) => o.right).map((o) => o.text).join(' / ')
}

/** `banks`: the public Data Mining banks in the order they merge. */
export function answersCsv(banks: Bank[]): string {
  const title = new Map<string, string>()
  for (const b of banks) for (const t of b.topics ?? []) title.set(t.id, t.title)
  const rows = [ANSWERS_COLUMNS.join(';')]
  for (const b of banks)
    for (const q of b.questions)
      rows.push([q.id, title.get(q.topic) ?? q.topic, q.kind, q.level ?? '', q.calc ? 'yes' : '', stemWithTable(q), correctAnswer(q), q.sourceRef ?? ''].map(cell).join(';'))
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}
