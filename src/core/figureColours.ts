// The words of a figure question must agree with the colours of its picture. scripts/dm-figures-colours.json says, per figure
// with a colour scale, which colours mean high and which low (scripts/dm-figures.py asserts the drawn colormap matches);
// checkFigureColours reads every text of every question that shows that figure and reports a colour paired with the opposite
// meaning ("dark ridge", "bright = close", "blue = positive"). A figure not declared there must not describe a colour scale.
// Run by npm run bank:check (scripts/bankCheck.ts). Pure: no file access.

export type ColourScale = { cmap: string; scale: 'sequential' | 'diverging'; high: string; low: string }
export type ColourDeclaration = Record<string, ColourScale>

type Side = 'high' | 'low'
/** Colour words; a sequential scale is declared as bright/dark, a diverging one by its hues. */
const COLOUR_WORDS: Record<string, string[]> = {
  bright: ['bright', 'brighter', 'brightest', 'light', 'lighter', 'lightest', 'pale', 'paler', 'yellow', 'yellowish', 'white'],
  dark: ['dark', 'darker', 'darkest', 'black', 'blackish'],
  red: ['red', 'reddish', 'redder'],
  blue: ['blue', 'bluish', 'bluer'],
}
/** What a colour may be said to mean. Sequential: value, distance, ridge or valley; diverging: the sign. */
const MEANING: Record<ColourScale['scale'], Record<Side, string[]>> = {
  sequential: {
    high: ['high', 'higher', 'highest', 'far', 'farther', 'further', 'distant', 'ridge', 'ridges', 'boundary', 'boundaries', 'gap', 'gaps', 'large', 'larger', 'largest'],
    low: ['low', 'lower', 'lowest', 'close', 'closer', 'closest', 'near', 'nearby', 'valley', 'valleys', 'similar', 'small', 'smaller', 'smallest'],
  },
  diverging: { high: ['positive', 'plus'], low: ['negative', 'minus'] },
}
/** Words within this many of a colour word (same sentence or clause) count as what it means. */
const WINDOW = 6

type Q = {
  id?: string
  kind?: string
  stem?: string
  answer?: boolean
  why?: string
  figure?: { src?: string; alt?: string; caption?: string }
  options?: { text?: string; why?: string; right?: boolean }[]
}

/** The figure's name: `figures/dm/som-planes.svg` → `som-planes`. */
export const figureName = (src: string) => src.replace(/^.*\//, '').replace(/\.(svg|png)$/, '')

/** Lower-case words; numbers dropped (so 0.69 is not a sentence end); `.`, `;`, `:`, `!`, `?` kept as clause ends. */
export function tokens(text: string): string[] {
  return text.toLowerCase().replace(/[-+−]?\d+([.,]\d+)?/g, ' ').match(/[a-z]+|[.;:!?]/g) ?? []
}

const END = new Set(['.', ';', ':', '!', '?'])

/** Each colour word of `colours` with the nearest meaning word in its clause (within WINDOW words), and that word's side. */
export function pairings(text: string, colours: Record<string, string[]>, meaning: Record<Side, string[]>) {
  const t = tokens(text)
  const side = new Map<string, Side>()
  for (const s of ['high', 'low'] as Side[]) for (const w of meaning[s]) side.set(w, s)
  const colourOf = new Map<string, string>()
  for (const [c, ws] of Object.entries(colours)) for (const w of ws) colourOf.set(w, c)
  const out: { colour: string; word: string; meaning: string; side: Side }[] = []
  t.forEach((w, i) => {
    const colour = colourOf.get(w)
    if (!colour) return
    for (let d = 1; d <= WINDOW; d++) {
      // the nearer of the two sides wins; after first, so "bright = far" and "darker low-distance" pair forwards
      let hit: string | undefined
      for (const j of [i + d, i - d]) {
        if (j < 0 || j >= t.length) continue
        const between = j > i ? t.slice(i + 1, j) : t.slice(j + 1, i)
        if (between.some((x) => END.has(x)) || END.has(t[j])) continue
        if (side.has(t[j])) { hit = t[j]; break }
      }
      if (hit) { out.push({ colour, word: w, meaning: hit, side: side.get(hit)! }); return }
    }
  })
  return out
}

/** The texts of a question that state facts about its picture. A wrong option's text is a false claim by design, and so is
 *  the stem of a false true/false question: neither is read. Every why is read (it explains, so it must be right). */
export function statedTexts(q: Q): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = []
  const add = (where: string, text: unknown) => typeof text === 'string' && text && out.push({ where, text })
  if (!(q.kind === 'tf' && q.answer === false)) add('stem', q.stem)
  add('figure.alt', q.figure?.alt)
  add('figure.caption', q.figure?.caption)
  add('why', q.why)
  ;(q.options ?? []).forEach((o, i) => {
    if (o.right) add(`option ${i + 1} text`, o.text)
    add(`option ${i + 1} why`, o.why)
  })
  return out
}

/** `decl` names figures under `dir` (scripts/dm-figures-colours.json: public/figures/dm). */
export function checkFigureColours(raw: unknown, decl: ColourDeclaration, dir = 'figures/dm/'): string[] {
  const qs = (raw as { questions?: unknown })?.questions
  if (!Array.isArray(qs)) return []
  const errors: string[] = []
  for (const q of qs as Q[]) {
    const src = q?.figure?.src
    if (typeof src !== 'string') continue
    const name = figureName(src)
    const d = src.startsWith(dir) ? decl[name] : undefined
    for (const { where, text } of statedTexts(q)) {
      if (!d) {
        // no colour scale declared: any bright/dark said to mean something is a scale the script does not vouch for
        for (const p of pairings(text, { bright: COLOUR_WORDS.bright, dark: COLOUR_WORDS.dark }, MEANING.sequential))
          errors.push(`${q.id}: ${where} reads "${p.word} … ${p.meaning}", but ${name} has no colour scale in scripts/dm-figures-colours.json; declare it or reword.`)
        continue
      }
      const colours = { [d.high]: COLOUR_WORDS[d.high] ?? [d.high], [d.low]: COLOUR_WORDS[d.low] ?? [d.low] }
      for (const p of pairings(text, colours, MEANING[d.scale])) {
        const expected: Side = p.colour === d.high ? 'high' : 'low'
        if (p.side !== expected)
          errors.push(`${q.id}: ${where} reads "${p.word} … ${p.meaning}", but in ${name} (${d.cmap}) ${p.word} means ${expected} (${d.high} = high, ${d.low} = low).`)
      }
    }
  }
  return errors
}
