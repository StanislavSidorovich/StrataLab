// The addresses of the homework test (hidden, no menu links to it):
//   #home=new[&set=starter]          the lecturer makes a test
//   #home=K7M2P                      a student's page
//   #home=K7M2P&key=<uuid>           the lecturer's page (the key is the only password)
// Pure. The code uses the same alphabet as the lesson rooms.
import { normaliseRoomCode } from './voting'
import { HOME_LIMITS } from './homeApi'

export type HomeRoute =
  | { kind: 'new'; set: string | null }
  | { kind: 'test'; code: string; key: string | null }
  | { kind: 'bad'; raw: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const param = (hash: string, name: string) => new RegExp(`(?:^#|&)${name}=([^&]*)`, 'i').exec(hash)?.[1]

/** Is this an address of the homework test? (decided before anything else reads the fragment) */
export const isHomeHash = (hash: string): boolean => /(?:^#|&)home(?:=|&|$)/i.test(hash.trim())

/** The route in an address, or null when the address is not a homework one. A damaged code or key is `bad`, never a guess. */
export function homeFromHash(hash: string): HomeRoute | null {
  if (!isHomeHash(hash)) return null
  let raw = param(hash, 'home') ?? ''
  try {
    raw = decodeURIComponent(raw)
  } catch {
    return { kind: 'bad', raw }
  }
  if (raw.toLowerCase() === 'new') return { kind: 'new', set: param(hash, 'set')?.toLowerCase() || null }
  const code = normaliseRoomCode(raw)
  if (!code) return { kind: 'bad', raw }
  const key = param(hash, 'key')
  if (key !== undefined && !UUID.test(key)) return { kind: 'bad', raw }
  return { kind: 'test', code, key: key ? key.toLowerCase() : null }
}

export const homeHashFor = (code: string, key?: string | null): string => `#home=${code}${key ? `&key=${key}` : ''}`
export const homeNewHash = (set = 'starter'): string => `#home=new&set=${set}`

/** The full address of a link, for copying (the origin and path of this page, then the fragment). */
export const homeUrl = (base: string, code: string, key?: string | null): string => base + homeHashFor(code, key)

/** The fragment without the homework parts ('' when nothing else is left). */
export function hashWithoutHome(hash: string): string {
  const rest = hash.replace(/^#/, '').split('&').filter((p) => p && !/^(home|key|set)=/i.test(p))
  return rest.length ? '#' + rest.join('&') : ''
}

/** The last day as the end of that day in this browser's time, never beyond the 90 days the server allows. */
export function closesAtFor(day: string, now = Date.now()): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 0)
  if (Number.isNaN(d.getTime()) || d.getTime() <= now) return null
  return new Date(Math.min(d.getTime(), now + HOME_LIMITS.maxDays * 86400_000 - 60_000))
}

/** A small .html page holding the two links, to keep the lecturer's key in a file. */
export function linksFile(title: string, student: string, teacher: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(title)}: links</title><body style="font:16px system-ui;max-width:42rem;margin:2rem auto;padding:0 1rem"><h1>${esc(title)}</h1><p>Students' link (send this):</p><p><a href="${esc(student)}">${esc(student)}</a></p><p>Lecturer's link (keep it private: the key in it is the only password, and it cannot be recovered):</p><p><a href="${esc(teacher)}">${esc(teacher)}</a></p></body></html>\n`
}
