// "Build a quiz" makes the whole plan (v0.98.1): the schema slide, the built questions, Results. Items of another source are removed,
// not kept, so a plan never mixes the demo shop's tables with a pack's questions by accident. Hand ticking still mixes on purpose.
import type { PlanItem } from './lesson'

/** Where an item comes from: `p:<pack id>`, `shop` (d, f), `kaiyo` (w, v), `tasks` (t); null for the slides (s, r), which belong to any plan. */
export function sourceOf(it: PlanItem): string | null {
  if (it.kind === 'p') return `p:${it.pack}`
  if (it.kind === 'd' || it.kind === 'f' || it.kind === 'x') return 'shop'
  if (it.kind === 'w' || it.kind === 'v') return 'kaiyo'
  if (it.kind === 't') return 'tasks'
  return null
}

/** The sources in `items` other than `own`, in order of first appearance (slides count for none). */
export function foreignSources(items: readonly PlanItem[], own: ReadonlySet<string>): string[] {
  const out: string[] = []
  for (const it of items) {
    const s = sourceOf(it)
    if (s !== null && !own.has(s) && !out.includes(s)) out.push(s)
  }
  return out
}

/** The whole plan a build makes: the schema slide, the built questions (within the cap), Results. No built question: the plan is unchanged. */
export function buildWhole(prev: readonly PlanItem[], built: readonly PlanItem[], max: number): PlanItem[] {
  if (built.length === 0) return [...prev]
  return [{ kind: 's' }, ...built.slice(0, Math.max(0, max - 2)), { kind: 'r' }]
}

const NAMES: Record<string, string> = { shop: 'Demo shop', kaiyo: 'Kaiyo Trading', tasks: 'Write code' }

/** A source's name for a sentence; a pack by its title when it is the open one, else by its id. */
export function sourceName(key: string, pack: { id: string; title: string } | null): string {
  if (key.startsWith('p:')) {
    const id = key.slice(2)
    return pack && pack.id === id ? pack.title : id
  }
  return NAMES[key] ?? key
}

/** "the Demo shop lesson", "the Demo shop and Kaiyo Trading lessons" */
export function lessonsText(keys: readonly string[], pack: { id: string; title: string } | null): string {
  const names = keys.map((k) => sourceName(k, pack))
  return names.length === 1 ? `the ${names[0]} lesson` : `the ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} lessons`
}

/** The line above the item codes: what Start will open. */
export function planLine(items: readonly PlanItem[], pack: { id: string; title: string } | null, minutes: (items: readonly PlanItem[]) => number): string {
  const real = items.filter((x) => sourceOf(x) !== null)
  const sources = foreignSources(items, new Set())
  if (items.length === 0) return ''
  if (sources.length === 0) return `Slides only · ${items.length} step${items.length === 1 ? '' : 's'}`
  if (sources.length === 1) {
    const key = sources[0]
    const name = sourceName(key, pack)
    if (key.startsWith('p:')) return `${name} quiz · ${real.length} question${real.length === 1 ? '' : 's'} · ≈${minutes(real)} min`
    return `${name} · ${items.length} step${items.length === 1 ? '' : 's'} · ≈${minutes(items)} min`
  }
  return `Mixed plan: ${sources.map((k) => sourceName(k, pack)).join(', ')} · ${items.length} items · ≈${minutes(items)} min`
}
