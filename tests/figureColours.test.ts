// The words of a figure question agree with its colours (src/core/figureColours.ts, declaration scripts/dm-figures-colours.json).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkFigureColours, pairings, statedTexts, tokens, type ColourDeclaration } from '../src/core/figureColours'

const DECL = (JSON.parse(readFileSync('scripts/dm-figures-colours.json', 'utf8')) as { figures: ColourDeclaration }).figures
const U = 'figures/dm/som-umatrix-hits.svg'
const HEAT = 'figures/dm/corr-heatmap.svg'
const q = (src: string, extra: Record<string, unknown> = {}) => ({
  id: 'q', kind: 'mcq', stem: 'Which one?', why: 'Because.', figure: { src, alt: 'A picture.' },
  options: [{ text: 'Right one', why: 'Yes.', right: true }, { text: 'Wrong one', why: 'No.' }], ...extra,
})
const errs = (...qs: unknown[]) => checkFigureColours({ questions: qs }, DECL)

describe('the shipped banks', () => {
  for (const f of readdirSync('src/data/examBanks').filter((f) => f.endsWith('.bank.json'))) {
    it(`${f}: no text pairs a colour with the opposite meaning`, () => {
      expect(checkFigureColours(JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')), DECL)).toEqual([])
    })
  }
  it('every declared figure exists', () => {
    for (const name of Object.keys(DECL)) expect(existsSync(`public/figures/dm/${name}.svg`), name).toBe(true)
  })
})

describe('sequential scale (U-matrix, magma_r: dark = high)', () => {
  it('accepts the right pairing however it is phrased', () => {
    expect(errs(q(U, { figure: { src: U, alt: 'Three lighter low-distance regions separated by dark high-distance ridges.', caption: 'dark purple = prototypes far from their neighbours, a ridge; light yellow = close, a group' } }))).toEqual([])
    expect(errs(q(U, { stem: 'What does a dark, high-value cell mean?' }))).toEqual([])
  })
  it('refuses the opposite pairing: a picture drawn one way and described the other', () => {
    expect(errs(q(U, { figure: { src: U, alt: 'x', caption: 'dark = close, a valley; bright = far, a ridge' } }))).toHaveLength(2)
    expect(errs(q(U, { stem: 'On the bright ridges between clusters?' }))[0]).toMatch(/q: stem reads "bright … ridges".*means low \(dark = high, bright = low\)/)
    expect(errs(q(U, { why: 'Inside the dark valleys.' }))[0]).toMatch(/why reads "dark … valleys"/)
  })
  it('reads the right option and every why, not a wrong option text', () => {
    const wrongText = { options: [{ text: 'Right', why: 'Yes.', right: true }, { text: 'The bright ridges', why: 'Ridges are dark.' }] }
    expect(errs(q(U, wrongText))).toEqual([])
    const wrongWhy = { options: [{ text: 'Right', why: 'Yes.', right: true }, { text: 'x', why: 'Those are bright ridges.' }] }
    expect(errs(q(U, wrongWhy))[0]).toMatch(/option 2 why/)
    expect(errs(q(U, { options: [{ text: 'A bright ridge', why: 'y', right: true }] }))[0]).toMatch(/option 1 text/)
  })
  it('skips the stem of a false true/false question, reads a true one', () => {
    const tf = (answer: boolean) => ({ id: 'q', kind: 'tf', answer, stem: 'A dark cell is a valley.', why: 'w', figure: { src: U, alt: 'a' } })
    expect(errs(tf(false))).toEqual([])
    expect(errs(tf(true))).toHaveLength(1)
  })
  it('does not pair across a sentence or clause end', () => {
    expect(pairings('The map is bright. Low values sit elsewhere.', { bright: ['bright'] }, { high: ['high'], low: ['low'] })).toEqual([])
  })
})

describe('diverging scale (correlation heatmap, RdBu_r: red = positive, blue = negative)', () => {
  it('accepts blue for negative, also next to a number, and dark words are not read there', () => {
    expect(errs(q(HEAT, { why: 'The cell for this pair is the most negative (-0.69), the darkest blue.' }))).toEqual([])
    expect(errs(q(HEAT, { why: 'Red cells are positive, dark ones close to one.' }))).toEqual([])
  })
  it('refuses blue for positive', () => {
    expect(errs(q(HEAT, { why: 'Blue = positive correlation.' }))[0]).toMatch(/blue means low/)
  })
})

describe('figures without a colour scale', () => {
  it('a question that names no colour passes, and class colours (blue, orange, red point) are free', () => {
    expect(errs(q('figures/dm/knn-panels.svg', { stem: 'The red point P is far from the blue groups.' }))).toEqual([])
  })
  it('a bright/dark meaning on an undeclared figure must be declared first', () => {
    expect(errs(q('figures/dm/knn-panels.svg', { why: 'Dark = high density.' }))[0]).toMatch(/no colour scale/)
  })
})

it('numbers do not end a sentence; texts read', () => {
  expect(tokens('r = -0.69. Next')).toEqual(['r', '.', 'next'])
  expect(statedTexts({ kind: 'tf', answer: false, stem: 's', why: 'w' }).map((t) => t.where)).toEqual(['why'])
})
