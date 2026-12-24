// The English texts a project file may carry beside its Russian ones (`translation`, the shape of docs/trigger-project-format.md):
// per path of a string, the English text and the first 10 characters of the SHA-256 of the Russian one it was made from. A string
// without a key, or changed since it was translated, stays Russian. Only texts change: nothing progress is kept by. Pure.
import type { ProjectBundle } from './projectFile'

export interface Translation {
  lang: 'en'
  text: Record<string, string>
  source: Record<string, string>
}

export type ProjectLang = 'en' | 'ru'

/** What was saved of the choice; anything else is English. */
export const langChoice = (saved: string | null): ProjectLang => (saved === 'ru' ? 'ru' : 'en')

const CYRILLIC = /[Ѐ-ӿ]/

/** The `lang` of a text of a project: said only for the Russian ones, the page itself is English. */
export const langOf = (text: string): 'ru' | undefined => (CYRILLIC.test(text) ? 'ru' : undefined)

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]

/** The first 10 hex characters of the SHA-256 of a text in UTF-8. Written out here: `crypto.subtle` only answers later, and only on https. */
export function fingerprint(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const blocks = new Uint8Array((((bytes.length + 8) >> 6) + 1) << 6)
  blocks.set(bytes)
  blocks[bytes.length] = 0x80
  const view = new DataView(blocks.buffer)
  view.setUint32(blocks.length - 8, Math.floor(bytes.length / 0x20000000))
  view.setUint32(blocks.length - 4, (bytes.length * 8) >>> 0)
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
  const w = new Uint32Array(64)
  const ror = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let at = 0; at < blocks.length; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(at + i * 4)
    for (let i = 16; i < 64; i++) w[i] = w[i - 16] + (ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10))
    let [a, b, c, d, e, f, g, k] = h
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0
      const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      k = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    ;[a, b, c, d, e, f, g, k].forEach((v, i) => (h[i] = (h[i] + v) >>> 0))
  }
  return h.map((v) => v.toString(16).padStart(8, '0')).join('').slice(0, 10)
}

/**
 * The project and the lessons with the English texts put in by path (`project.steps.<id>.cases.<id>.what`: an entry of a list is
 * named by its id, else by its number from 0). The bundle given is not changed.
 */
export function translateBundle(bundle: ProjectBundle, { text, source }: Translation): ProjectBundle {
  const own = (o: Record<string, string>, k: string) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
  const walk = (v: unknown, path: string): unknown => {
    if (typeof v === 'string') {
      if (!CYRILLIC.test(v)) return v
      const english = own(text, path)
      return english && own(source, path) === fingerprint(v) ? english : v
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}.${x && typeof x === 'object' && typeof x.id === 'string' ? x.id : i}`))
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, path ? `${path}.${k}` : k)]))
    return v
  }
  return walk({ project: bundle.project, lessons: bundle.lessons }, '') as ProjectBundle
}
