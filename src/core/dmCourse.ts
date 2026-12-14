// The Data Mining course page's rules, kept out of React: titles without LaTeX, the parts in order, and the check of the
// card-to-topic map against the bank. Pure TypeScript; tests/dmCourse.test.ts.
import type { ExamBank, BankTopic, BankQuestion } from './examBank'
import type { DmCard } from '../data/dmCards/types'

/** A topic title as plain text: the bank writes some with LaTeX (`$r_{xy}$`, `$\rho$`, `$\text{minPts}$`). */
export function plainTitle(title: string): string {
  const GREEK: Record<string, string> = { rho: 'ρ', varepsilon: 'ε', epsilon: 'ε', alpha: 'α', beta: 'β', sigma: 'σ', mu: 'μ', lambda: 'λ' }
  return title.replace(/\$([^$]*)\$/g, (_, m: string) =>
    m
      .replace(/\\text\{([^}]*)\}/g, '$1')
      .replace(/\\([a-zA-Z]+)/g, (_x, w: string) => GREEK[w] ?? w)
      .replace(/_\{([^}]*)\}/g, '_$1')
      .replace(/\s+/g, ' ')
      .trim(),
  )
}

export const PART_NAMES: Record<string, string> = {
  intro: 'Introduction',
  vis: 'Data understanding and visualisation',
  prep: 'Data preparation',
  reduct: 'Data reduction',
  assoc: 'Association rules',
  rfm: 'RFM segmentation',
  clust: 'Clustering and its evaluation',
  som: 'Self-organising maps',
  superv: 'Supervised learning',
}
export const partName = (part: string) => PART_NAMES[part] ?? part

export interface CoursePart {
  id: string
  name: string
  topics: { topic: BankTopic; title: string; card: DmCard | null; questions: number }[]
}

/** The parts in the bank's order, each with its topics (bank order), the card of each and how many questions it has. */
export function courseParts(bank: ExamBank, cards: DmCard[], cardTopic: Record<string, string>): CoursePart[] {
  const byTopic = new Map<string, DmCard>()
  for (const c of cards) if (cardTopic[c.id]) byTopic.set(cardTopic[c.id], c)
  const count = new Map<string, number>()
  for (const q of bank.questions) count.set(q.topic, (count.get(q.topic) ?? 0) + 1)
  const parts: CoursePart[] = []
  for (const t of bank.topics) {
    const id = t.part ?? 'other'
    let part = parts.find((p) => p.id === id)
    if (!part) parts.push((part = { id, name: partName(id), topics: [] }))
    part.topics.push({ topic: t, title: plainTitle(t.title), card: byTopic.get(t.id) ?? null, questions: count.get(t.id) ?? 0 })
  }
  return parts
}

export const topicQuestions = (bank: ExamBank, topic: string): BankQuestion[] => bank.questions.filter((q) => q.topic === topic)

export interface MapReport {
  /** cards whose mapped topic is not in the bank (or that have no entry) */
  badCards: string[]
  /** bank topics no card maps to */
  topicsWithoutCard: string[]
  /** cards whose topic has no question: shown as a card only */
  cardsWithoutQuestions: string[]
}

export function checkMap(bank: ExamBank, cards: DmCard[], cardTopic: Record<string, string>): MapReport {
  const ids = new Set(bank.topics.map((t) => t.id))
  const asked = new Set(bank.questions.map((q) => q.topic))
  const mapped = new Set<string>()
  const badCards: string[] = []
  const cardsWithoutQuestions: string[] = []
  for (const c of cards) {
    const t = cardTopic[c.id]
    if (!t || !ids.has(t)) {
      badCards.push(c.id)
      continue
    }
    mapped.add(t)
    if (!asked.has(t)) cardsWithoutQuestions.push(c.id)
  }
  return { badCards, topicsWithoutCard: bank.topics.filter((t) => !mapped.has(t.id)).map((t) => t.id), cardsWithoutQuestions }
}
