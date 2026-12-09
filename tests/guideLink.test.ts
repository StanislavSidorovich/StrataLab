import { describe, expect, it } from 'vitest'
import { guideFromHash, guideUrl, hasGuidePart, hashWithoutGuide } from '../src/core/guideLink'

describe('#guide= links', () => {
  it('reads a known guide, alone or next to other parts', () => {
    expect(guideFromHash('#guide=course-script')).toBe('course-script')
    expect(guideFromHash('#GUIDE=Course-Script')).toBe('course-script')
    expect(guideFromHash('#ds=northwind&guide=course-script')).toBe('course-script')
    expect(guideFromHash('#guide=course%2Dscript')).toBe('course-script')
    expect(guideFromHash('#guide=tsql')).toBe('tsql')
  })

  it('ignores an unknown, empty or broken guide and other hashes', () => {
    expect(guideFromHash('#guide=xyz')).toBeNull()
    expect(guideFromHash('#guide=')).toBeNull()
    expect(guideFromHash('#guide=%E0%A4%A')).toBeNull()
    expect(guideFromHash('')).toBeNull()
    expect(guideFromHash('#practice=exam')).toBeNull()
    expect(guideFromHash('#xguide=course-script')).toBeNull()
    expect(hasGuidePart('#guide=xyz')).toBe(true)
    expect(hasGuidePart('#practice=sql')).toBe(false)
  })

  it('drops only the guide part from the address', () => {
    expect(hashWithoutGuide('#guide=course-script')).toBe('')
    expect(hashWithoutGuide('#ds=northwind&guide=course-script')).toBe('#ds=northwind')
    expect(hashWithoutGuide('#guide=xyz&ds=chinook')).toBe('#ds=chinook')
  })

  it('shares the live address', () => {
    expect(guideUrl('course-script')).toBe('https://lab.quaera.app/#guide=course-script')
  })
})
