// The "Why this topic" card's fold state: remembered per section, open when storage does not work.
import { describe, expect, it } from 'vitest'
import { readWhyHidden, whyKey, writeWhyHidden } from '../src/core/whyIntro'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const broken = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
}

describe('why card state', () => {
  it('has no choice until the learner makes one, then keeps it per section', () => {
    const s = memory()
    expect(readWhyHidden('why.joins', s)).toBeNull()
    writeWhyHidden('why.joins', true, s)
    expect(readWhyHidden('why.joins', s)).toBe(true)
    expect(readWhyHidden('why.procedures', s)).toBeNull()
    writeWhyHidden('why.joins', false, s)
    expect(readWhyHidden('why.joins', s)).toBe(false)
  })
  it('is simply open when storage is missing or throws', () => {
    expect(readWhyHidden('why.joins', null)).toBeNull()
    expect(readWhyHidden('why.joins', broken)).toBeNull()
    expect(() => writeWhyHidden('why.joins', true, broken)).not.toThrow()
    expect(() => writeWhyHidden('why.joins', true, null)).not.toThrow()
  })
  it('a part of a long section shares its section\'s key', () => {
    expect(whyKey({ id: 'procedures-vars', parent: 'procedures' })).toBe('why.procedures')
    expect(whyKey({ id: 'joins' })).toBe('why.joins')
  })
})
