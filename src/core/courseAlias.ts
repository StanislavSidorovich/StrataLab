// `#course=dbms…` is the DBMS theory, which lives on the exam practice page. No imports: main.tsx uses it before anything loads.

/** The address a `#course=dbms` one stands for, or null. */
export function dbmsAlias(hash: string): string | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  if (p.get('course')?.toLowerCase() !== 'dbms') return null
  const theory = p.get('theory') ?? '1'
  const tab = p.get('tab')
  const word = (v: string) => (/^[a-z0-9-]{1,20}$/.test(v) ? v : 'unknown')
  return `#practice=exam&theory=${word(theory)}${tab ? `&tab=${word(tab)}` : ''}`
}
