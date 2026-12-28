// The Data Mining course page: the card-to-topic map against the public bank, titles without LaTeX, the address.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mergeBanks, type ExamBank } from '../src/core/examBank'
import { courseFromHash, courseHash } from '../src/core/courseLink'
import { checkMap, courseParts, plainTitle, topicQuestions } from '../src/core/dmCourse'
import { CARD_TOPIC, DM_CARDS } from '../src/data/dmCards'

const DIR = 'src/data/examBanks'
const files = readdirSync(DIR).filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort()
const bank = mergeBanks(files.map((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as ExamBank)).bank

describe('card to topic map', () => {
  const r = checkMap(bank, DM_CARDS, CARD_TOPIC)
  it('has 102 cards with unique ids', () => {
    expect(DM_CARDS).toHaveLength(102)
    expect(new Set(DM_CARDS.map((c) => c.id)).size).toBe(102)
  })
  it('maps every card to an existing topic', () => expect(r.badCards).toEqual([]))
  it('leaves no topic of the bank without a card', () => expect(r.topicsWithoutCard).toEqual([]))
  it('has questions for every card', () => {
    // since v0.133.0 every card has questions (the ten topics of the second bank pass included); a topic that loses all of them shows its card alone
    expect(r.cardsWithoutQuestions).toEqual([])
    for (const id of ['intro-06', 'intro-08', 'intro-09', 'vis-07', 'rfm-04', 'clust-05', 'clust-06', 'clust-09', 'eval-04', 'sup-02']) {
      const qs = topicQuestions(bank, id)
      expect(qs.length, id).toBe(5)
      expect(new Set(qs.map((q) => q.level)).size, `${id} levels`).toBe(3)
    }
  })
  it('lists each card under a part, in the bank order', () => {
    const parts = courseParts(bank, DM_CARDS, CARD_TOPIC)
    expect(parts.flatMap((p) => p.topics).filter((t) => t.card)).toHaveLength(102)
    expect(parts.map((p) => p.id)).toEqual(['intro', 'vis', 'prep', 'reduct', 'assoc', 'rfm', 'clust', 'som', 'superv'])
  })
  it('counts the questions of a topic', () => {
    const t = courseParts(bank, DM_CARDS, CARD_TOPIC).flatMap((p) => p.topics).find((x) => x.topic.id === 'clust-01')!
    expect(t.questions).toBe(topicQuestions(bank, 'clust-01').length)
    expect(t.questions).toBeGreaterThan(0)
  })
})

describe('card text', () => {
  it('states the quartile method in prep-07 and vis-06, with the pandas default', () => {
    for (const id of ['prep-07', 'vis-06']) {
      const text = DM_CARDS.find((c) => c.id === id)!.example.join(' ')
      expect(text).toMatch(/medians of the lower and upper halves|lower-half median/)
      expect(text).toContain('IQR = 6')
      expect(text).toMatch(/\[[−-]4, 20\]/)
    }
  })
  it('says the Titanic r values cannot be recomputed here', () => {
    expect(DM_CARDS.find((c) => c.id === 'vis-13')!.example.join(' ')).toContain('cannot recompute these r values')
  })
  it('has no lecture-slide references (public content)', () => {
    for (const c of DM_CARDS) expect(JSON.stringify(c), c.id).not.toMatch(/\bL\d{2}\b|p\. ?\d+|slide/i)
  })
  it('has no LaTeX and no empty field', () => {
    for (const c of DM_CARDS) {
      expect(JSON.stringify(c), c.id).not.toMatch(/\$|\\[a-z]+\{/)
      expect(c.oneLine && c.trap && c.formula.length && c.example.length, c.id).toBeTruthy()
    }
  })
})

describe('plainTitle', () => {
  it('turns the LaTeX of bank titles into plain text', () => {
    expect(plainTitle('Pearson Correlation Coefficient ($r_{xy}$)')).toBe('Pearson Correlation Coefficient (r_xy)')
    expect(plainTitle('Spearman Rank Correlation Coefficient ($\\rho$)')).toBe('Spearman Rank Correlation Coefficient (ρ)')
    expect(plainTitle('Choosing $K$ (Elbow)')).toBe('Choosing K (Elbow)')
    expect(plainTitle('DBSCAN Hyperparameters ($\\varepsilon$ and $\\text{minPts}$)')).toBe('DBSCAN Hyperparameters (ε and minPts)')
    expect(plainTitle('SOM Evaluation Metrics ($q_e, t_e$, Entropy)')).toBe('SOM Evaluation Metrics (q_e, t_e, Entropy)')
    expect(plainTitle('No math here')).toBe('No math here')
  })
})

describe('course address', () => {
  it('reads and writes #course=dm&topic=<id>', () => {
    expect(courseFromHash('#course=dm&topic=kmeans-01')).toEqual({ course: 'dm', topic: 'kmeans-01', q: null, gen: null, seed: null })
    expect(courseFromHash('#course=DM')).toEqual({ course: 'dm', topic: null, q: null, gen: null, seed: null })
    expect(courseHash({ course: 'dm', topic: 'prep-07' })).toBe('#course=dm&topic=prep-07')
    expect(courseHash({ course: 'dm' })).toBe('#course=dm')
    // the project path's own address; the long one still works
    expect(courseFromHash('#project=dm')).toEqual({ course: 'dm', topic: null, q: null, gen: null, seed: null, projectHome: true })
    expect(courseFromHash('#project=DM&stage=clean&t=2')).toEqual({ course: 'dm', topic: null, q: null, gen: null, seed: null, projectHome: true, project: 'clean', t: 2 })
    expect(courseFromHash('#project=dm&stage=x9')).toMatchObject({ projectHome: true, project: 'unknown', t: null })
    expect(courseFromHash('#project=dm&stage=clean&t=0')).toMatchObject({ project: 'clean', t: null })
    expect(courseFromHash('#project=nope')).toBeNull()
    expect(courseFromHash('#course=dm&project=clean&t=3')).toMatchObject({ project: 'clean', t: 3 })
    expect(courseFromHash('#course=dm&project=clean&t=3')?.projectHome).toBeUndefined()
    expect(courseHash({ course: 'dm', projectHome: true })).toBe('#project=dm')
    expect(courseHash({ course: 'dm', project: 'clean', t: 3 })).toBe('#course=dm&project=clean&t=3')
    expect(courseFromHash('#course=dm&topic=prep-07&q=3')).toEqual({ course: 'dm', topic: 'prep-07', q: 3, gen: null, seed: null })
    expect(courseHash({ course: 'dm', topic: 'prep-07', q: 3 })).toBe('#course=dm&topic=prep-07&q=3')
    // a question number alone, or a bad one, means nothing
    expect(courseFromHash('#course=dm&q=3')?.q).toBeNull()
    for (const bad of ['0', '-1', 'x', '1.5', '1000']) expect(courseFromHash(`#course=dm&topic=prep-07&q=${bad}`)?.q).toBeNull()
    expect(courseHash({ course: 'dm', q: 3 })).toBe('#course=dm')
  })
  it('reads and writes the calculation generators: #course=dm&gen=<id>&seed=<n>', () => {
    expect(courseFromHash('#course=dm&gen=scaling&seed=4821')).toEqual({ course: 'dm', topic: null, q: null, gen: 'scaling', seed: 4821 })
    expect(courseHash({ course: 'dm', gen: 'scaling', seed: 4821 })).toBe('#course=dm&gen=scaling&seed=4821')
    expect(courseHash({ course: 'dm', gen: 'all', seed: 5 })).toBe('#course=dm&gen=all')
    expect(courseFromHash('#course=dm&gen=all&seed=5')?.seed).toBeNull()
    for (const bad of ['0', '-3', 'x', '1.5', '1234567890', '']) expect(courseFromHash(`#course=dm&gen=lie-factor&seed=${bad}`)?.seed, bad).toBeNull()
    expect(courseFromHash('#course=dm&gen=a b<x>')?.gen).toBeNull()
  })
  it('refuses another course, nothing and a odd topic', () => {
    expect(courseFromHash('#course=xyz')).toBeNull()
    expect(courseFromHash('#mock=dm')).toBeNull()
    expect(courseFromHash('')).toBeNull()
    expect(courseFromHash('#course=dm&topic=a b<script>')).toEqual({ course: 'dm', topic: null, q: null, gen: null, seed: null })
  })
})
