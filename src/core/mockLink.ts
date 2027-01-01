// The address of the mock exam page: `#mock=<course>`, and on an attempt `&exam=<id>&seed=<n>` (the seed is shown, so a variant
// can be shared). A one-click paper (src/core/mockPreset.ts) is `&preset=quick|standard|exam` with `&topics=a.b` and, for an
// untimed one, `&timer=off`, instead of `&exam=`; in the route it is the exam id that preset stands for. `&bank=<title>` names a private bank of the course (a file the learner opened); `&retry=1` is "Retry wrong only".
import { BI_FORMAT_EXAM, BI_PRACTICE_EXAM } from './biExamFormat'
import { DBMS_FORMAT_EXAM, DEFAULT_OPEN, parseOpenCount } from './dbmsExamFormat'
import { parsePresetExamId, presetExamId, PRESET_IDS, type PresetId } from './mockPreset'

export interface MockRoute {
  course: string
  exam: string | null
  seed: number | null
  /** the title of a private bank, null for Lab's own */
  bank: string | null
  retry: boolean
  /** `timer=off`: a paper the learner asked to take without a clock */
  untimed?: boolean
  /** `open=1|2`: how many open questions the DBMS or BI Exam format asks; left out it is 3 (an old link) */
  open?: number
  /** `timer=on`: a paper that has no clock unless asked for (BI Exam format) */
  timed?: boolean
}

/** The exams whose number of open questions the learner chooses. */
export const hasOpenChoice = (exam: string | null | undefined) => exam === DBMS_FORMAT_EXAM || exam === BI_FORMAT_EXAM || exam === BI_PRACTICE_EXAM

export function mockFromHash(hash: string): MockRoute | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const course = p.get('mock')?.toLowerCase() ?? ''
  if (!/^[a-z0-9-]+$/.test(course)) return null
  const seed = p.get('seed')
  const preset = p.get('preset') as PresetId
  const exam = PRESET_IDS.includes(preset) ? presetExamId(preset, p.get('topics')?.split('.').filter((t) => /^[a-z0-9-]+$/.test(t)) ?? null) : p.get('exam') || null
  return { course, exam, seed: seed && /^\d{1,9}$/.test(seed) ? Number(seed) : null, bank: p.get('bank') || null, retry: p.get('retry') === '1', ...(p.get('timer') === 'off' && { untimed: true }), ...(p.get('timer') === 'on' && { timed: true }), ...(p.get('open') && { open: parseOpenCount(p.get('open')) }) }
}

export function mockHash(r: Partial<MockRoute> & { course: string }): string {
  const p = new URLSearchParams()
  p.set('mock', r.course)
  const preset = parsePresetExamId(r.exam)
  if (preset) {
    p.set('preset', preset.preset)
    if (preset.units) p.set('topics', preset.units.join('.'))
  } else if (r.exam) p.set('exam', r.exam)
  if (r.exam && r.seed != null) p.set('seed', String(r.seed))
  if (r.bank) p.set('bank', r.bank)
  if (r.retry) p.set('retry', '1')
  if (r.untimed) p.set('timer', 'off')
  if (r.timed) p.set('timer', 'on')
  if (r.open && r.open !== DEFAULT_OPEN && hasOpenChoice(r.exam)) p.set('open', String(r.open))
  return '#' + p.toString()
}
