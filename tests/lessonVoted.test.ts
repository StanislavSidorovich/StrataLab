// Before Reveal the projector says only how many voted, never the split (v0.103.0).
import { describe, expect, it } from 'vitest'
import { votedText } from '../src/core/voting'

describe('votedText', () => {
  it('says only the count when the room asks for no nickname', () => {
    expect(votedText(0)).toBe('Voted: 0')
    expect(votedText(12)).toBe('Voted: 12')
  })
  it('says of how many when phones gave nicknames', () => {
    expect(votedText(0, 24)).toBe('Voted: 0 of 24')
    expect(votedText(7, 24)).toBe('Voted: 7 of 24')
    expect(votedText(0, 0)).toBe('Voted: 0')
  })
  it('never says more voted than joined (a late joiner heard in the vote before the list)', () => {
    expect(votedText(5, 4)).toBe('Voted: 5 of 5')
  })
})
