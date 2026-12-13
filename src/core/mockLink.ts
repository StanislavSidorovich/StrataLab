// The address of the mock exam page: `#mock=<course>`, and on an attempt `&exam=<id>&seed=<n>` (the seed is shown, so a variant
// can be shared). `&bank=<title>` names a private bank of the course (a file the learner opened); `&retry=1` is "Retry wrong only".
export interface MockRoute {
  course: string
  exam: string | null
  seed: number | null
  /** the title of a private bank, null for Lab's own */
  bank: string | null
  retry: boolean
}

export function mockFromHash(hash: string): MockRoute | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const course = p.get('mock')?.toLowerCase() ?? ''
  if (!/^[a-z0-9-]+$/.test(course)) return null
  const seed = p.get('seed')
  return { course, exam: p.get('exam') || null, seed: seed && /^\d{1,9}$/.test(seed) ? Number(seed) : null, bank: p.get('bank') || null, retry: p.get('retry') === '1' }
}

export function mockHash(r: Partial<MockRoute> & { course: string }): string {
  const p = new URLSearchParams()
  p.set('mock', r.course)
  if (r.exam) p.set('exam', r.exam)
  if (r.exam && r.seed != null) p.set('seed', String(r.seed))
  if (r.bank) p.set('bank', r.bank)
  if (r.retry) p.set('retry', '1')
  return '#' + p.toString()
}
