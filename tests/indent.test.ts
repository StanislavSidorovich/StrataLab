import { describe, expect, it } from 'vitest'
import { guideLevels, nextIndent, opensBlock } from '../src/core/indent'

describe('the indent after Enter', () => {
  it('goes one level in after BEGIN and an opening bracket', () => {
    expect(nextIndent('BEGIN')).toBe('  ')
    expect(nextIndent('  IF EXISTS (')).toBe('    ')
    expect(nextIndent('  begin  -- the body')).toBe('    ')
  })
  it('keeps the level otherwise', () => {
    expect(nextIndent('    SELECT 1')).toBe('    ')
    expect(nextIndent('')).toBe('')
  })
  it('does not count a bracket in a text or a comment', () => {
    expect(opensBlock("PRINT '('")).toBe(false)
    expect(opensBlock('x = 1 -- (')).toBe(false)
    expect(opensBlock('MYBEGIN')).toBe(false)
  })
})

describe('the guide lines', () => {
  it('runs through an empty line inside a block only', () => {
    expect(guideLevels(['BEGIN', '  IF (', '', '    1', '  )', '', 'END'])).toEqual([0, 2, 2, 4, 2, 0, 0])
  })
})
