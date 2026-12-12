// The practice opened last, for the Practice menu's Continue row: what is kept, and what happens with no storage or a bad value.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PRACTICE_LAST_KEY, readLastPractice, writeLastPractice } from '../src/core/practiceLast'

function stubStorage(initial: Record<string, string> = {}) {
  const data = { ...initial }
  vi.stubGlobal('localStorage', { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) })
  return data
}

afterEach(() => vi.unstubAllGlobals())

describe('the last practice', () => {
  it('is none before anything was opened, and with no storage at all', () => {
    expect(readLastPractice()).toBeNull() // node has no localStorage: the same as a browser that blocks it
    stubStorage()
    expect(readLastPractice()).toBeNull()
  })
  it('keeps the book and the section', () => {
    stubStorage()
    writeLastPractice('exam', 'joins')
    expect(readLastPractice()).toEqual({ kind: 'exam', at: 'joins' })
    writeLastPractice('powerbi', null)
    expect(readLastPractice()).toEqual({ kind: 'powerbi', at: null })
  })
  it('does not throw when storage refuses to write', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('blocked') } })
    expect(() => writeLastPractice('sql', null)).not.toThrow()
  })
  it('ignores a value it does not know', () => {
    for (const bad of ['', 'nope', '{', '[]', '{"kind":"cobol"}', '{"kind":7}', 'null']) {
      stubStorage({ [PRACTICE_LAST_KEY]: bad })
      expect(readLastPractice(), bad).toBeNull()
    }
    stubStorage({ [PRACTICE_LAST_KEY]: '{"kind":"sql","at":5}' })
    expect(readLastPractice()).toEqual({ kind: 'sql', at: null })
  })
})
