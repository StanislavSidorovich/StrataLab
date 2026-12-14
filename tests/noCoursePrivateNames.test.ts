// A lecturer's schema (his Music Festivals tables) is his course material and stays out of everything Lab ships until an
// agreement says otherwise. Owners still load their private packs: this only guards the public banks and the app's own text.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Case matters: Chinook's own `Artist` table and ordinary words like "edition" or "stages" are fine.
const FORBIDDEN = /festival|bons[ _-]?sons|v_lineup|music_fest|\b(CONCERTS?|ARTISTS|EDITIONS|Concerts)\b|IDARTIST|IDMAINARTIST|IDINVITEDARTIST|IDCONCERT|IDEDITION|IDFESTIVAL|IDSTAGE/

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(tsx?|json|py|css|html)$/.test(name)) out.push(p)
  }
  return out
}

describe('no course-private schema names in public content', () => {
  const files = walk('src')
  it('scans a sensible number of files', () => expect(files.length).toBeGreaterThan(100))
  it('src/ holds none of the lecturer\'s table or festival names', () => {
    const hits: string[] = []
    for (const f of files) {
      readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
        if (FORBIDDEN.test(line)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`)
      })
    }
    expect(hits).toEqual([])
  })
  it('public/ text files hold none either', () => {
    const hits: string[] = []
    for (const f of walk('public')) if (FORBIDDEN.test(readFileSync(f, 'utf8'))) hits.push(f)
    expect(hits).toEqual([])
  })
})
