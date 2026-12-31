import { describe, expect, it } from 'vitest'
import { HANGING_MAX, hangingIndent } from '../src/core/hangingIndent'

describe('a wrapped line of code continues under itself', () => {
  it('two characters past its own indent', () => {
    expect(hangingIndent('labels = model.fit_predict(X)')).toBe(2)
    expect(hangingIndent('    inertia.append(km.inertia_)')).toBe(6)
  })
  it('never so far that no room is left', () => {
    expect(hangingIndent(' '.repeat(40) + 'x')).toBe(HANGING_MAX)
    expect(hangingIndent('')).toBe(2)
  })
})
