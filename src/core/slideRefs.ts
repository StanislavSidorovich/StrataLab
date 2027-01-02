// "Lecture 9, slides 11, 15–16" from the `sourceRef` of bank questions ("Class 9.pdf, slide 11"), for "What to review". Plain
// text only: the course slides are not ours to host. Anything that is not a course deck (a past exam paper, a digest, a script,
// a notebook, a study card) is left out. Pure.

interface Deck {
  name: string
  /** the number the decks are ordered by */
  order: number
}

/** The course deck a file name stands for, or null. */
function deckOf(file: string): Deck | null {
  const f = file.trim().replace(/\s*\(\d+\)(?=\.pdf$|$)/, '')
  let m = /^Class\s*0*(\d+)(?:[_-]without_solutions)?\.pdf$/i.exec(f)
  if (m) return { name: `Lecture ${m[1]}`, order: Number(m[1]) }
  // Data Mining: "08_ClusteringI_MGIDMI2526.pdf", "02_Data_Visualization.pptx"
  m = /^0?(\d+)_(.+?)(?:_MGIDMI\d+(?:_Moodle|_revised)?)?\.(?:pdf|pptx)$/i.exec(f)
  if (m) return { name: `Deck ${m[1]} (${m[2].replace(/_/g, ' ').replace(/([a-z])([A-Z]+)$/, '$1 $2')})`, order: Number(m[1]) }
  // the decks of the second year: "DMI_Density_and_Soft_Clustering_2627.pdf"
  m = /^(?:DMI_(?=.)|(?=Data_Visualization_))(.+?)_2627\.pdf$/i.exec(f)
  if (m) return { name: `Deck "${m[1].replace(/_/g, ' ')}"`, order: 101 }
  if (/^(SOM|DBSCAN and Supervised Learning)\.pdf$/i.test(f)) return { name: `Deck "${f.replace(/\.pdf$/i, '')}"`, order: 100 }
  return null
}

type Unit = 'slide' | 'p.'

/** "11, 15–16" → [[11,11],[15,16]] */
function ranges(text: string): [number, number][] {
  const out: [number, number][] = []
  for (const m of text.matchAll(/(\d+)(?:\s*[–-]\s*(\d+))?/g)) {
    const a = Number(m[1])
    out.push([a, m[2] ? Math.max(a, Number(m[2])) : a])
  }
  return out
}

function join(list: [number, number][]): { text: string; many: boolean } {
  const merged: [number, number][] = []
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
    const last = merged.at(-1)
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  return { text: merged.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', '), many: merged.length > 1 || merged.some(([a, b]) => b > a) }
}

/** One line per deck, the decks in course order, the slides of all the references together. */
export function slideRefs(sourceRefs: readonly string[]): string[] {
  const by = new Map<string, { deck: Deck; unit: Unit; list: [number, number][] }>()
  for (const ref of sourceRefs) {
    // "p. 11 (printed slide 15)" is page 11
    for (const piece of ref.replace(/\([^()]*(?:slide|exam|PREP|VIS)[^()]*\)/g, '').split(';')) {
      const m = /^\s*(.+?\.(?:pdf|pptx))\s*,?\s*(slides?|pp?\.)\s*((?:[\d\s,–-]|pp?\.)+)/i.exec(piece)
      const deck = m && deckOf(m[1])
      if (!m || !deck) continue
      const unit: Unit = m[2].toLowerCase().startsWith('slide') ? 'slide' : 'p.'
      const key = `${deck.name}|${unit}`
      const have = by.get(key) ?? { deck, unit, list: [] }
      have.list.push(...ranges(m[3]))
      by.set(key, have)
    }
  }
  return [...by.values()]
    .filter((x) => x.list.length)
    .sort((a, b) => a.deck.order - b.deck.order || a.deck.name.localeCompare(b.deck.name) || a.unit.localeCompare(b.unit))
    .map(({ deck, unit, list }) => {
      const j = join(list)
      return `${deck.name}, ${unit === 'slide' ? (j.many ? 'slides' : 'slide') : j.many ? 'pp.' : 'p.'} ${j.text}`
    })
}
