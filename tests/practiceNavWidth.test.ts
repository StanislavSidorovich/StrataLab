import { describe, expect, it } from 'vitest'
import { NAV_DEFAULT, NAV_KEY, NAV_MAX, NAV_MIN, clampNavWidth, keyNavWidth, maxNavWidth, parseNavWidth } from '../src/core/practiceNavWidth'

describe('practice section list width', () => {
  it('18rem by default, 12rem to 28rem', () => {
    expect(NAV_KEY).toBe('lab.practice.navWidth')
    expect([NAV_MIN, NAV_DEFAULT, NAV_MAX]).toEqual([192, 288, 448])
    expect(clampNavWidth(10, 1536)).toBe(192)
    expect(clampNavWidth(900, 1536)).toBe(448)
    expect(clampNavWidth(NaN, 1536)).toBe(288)
  })

  it('the text column keeps 28rem, the list never goes under its minimum', () => {
    expect(maxNavWidth(1536)).toBe(448)
    expect(maxNavWidth(1280 - 320)).toBe(448)
    expect(maxNavWidth(800)).toBe(352)
    expect(maxNavWidth(500)).toBe(192)
    expect(maxNavWidth(0)).toBe(448)
  })

  it('junk and out-of-range stored values mean the default', () => {
    for (const raw of [null, '', ' ', 'wide', '191', '449', '-5', 'Infinity']) expect(parseNavWidth(raw)).toBeNull()
    expect(parseNavWidth('320')).toBe(320)
    expect(parseNavWidth('320.4')).toBe(320)
  })

  it('Right widens, Left narrows, other keys do nothing', () => {
    expect(keyNavWidth('ArrowRight', 288, 1536)).toBe(304)
    expect(keyNavWidth('ArrowLeft', 288, 1536)).toBe(272)
    expect(keyNavWidth('ArrowLeft', 192, 1536)).toBe(192)
    expect(keyNavWidth('End', 288, 800)).toBe(352)
    expect(keyNavWidth('Enter', 288, 1536)).toBeNull()
  })
})
