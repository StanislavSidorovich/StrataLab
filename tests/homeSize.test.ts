// Text size of the homework screens: the larger of the base and Lab's Aa size, times the header step; the layout follows the zoomed width.
import { describe, expect, it } from 'vitest'
import { BASE_ZOOM, pageZoom, parseSize, SIZE_STEPS, totalZoom, widthClass } from '../src/core/homeSize'

describe('homework text size', () => {
  it('the first step is the base, 20% larger than the first version', () => {
    expect(BASE_ZOOM).toBe(1.2)
    expect(totalZoom(0, 1)).toBe(1.2)
    expect(SIZE_STEPS.map((s) => s.label)).toEqual(['A', 'A+', 'A++'])
  })
  it("takes the larger of the base and Lab's Aa size, then the step", () => {
    expect(totalZoom(1, 1)).toBe(1.44)
    expect(totalZoom(2, 1)).toBe(1.68)
    expect(totalZoom(0, 1.2)).toBe(1.2) // Lab's default 120%: no double enlargement
    expect(totalZoom(0, 1.4)).toBe(1.4) // the owner's 140%
    expect(totalZoom(2, 1.6)).toBe(2.24)
  })
  it('the page zooms itself by what the workbench root (already at Aa) does not', () => {
    expect(pageZoom(0, 1)).toBe(1.2)
    expect(pageZoom(0, 1.2)).toBe(1)
    expect(pageZoom(0, 1.4)).toBe(1)
    expect(pageZoom(1, 1.2)).toBe(1.2)
    expect(pageZoom(0, Number.NaN)).toBe(1.2)
  })
  it('an odd Aa value or step is read as the plain one', () => {
    expect(totalZoom(0, Number.NaN)).toBe(1.2)
    expect(totalZoom(0, 5)).toBe(1.2)
    expect(totalZoom(0, 0)).toBe(1.2)
    expect(totalZoom(9, 1)).toBe(1.68)
    expect(totalZoom(-1, 1)).toBe(1.2)
  })
  it('a stored step comes back; nothing, a damaged value or a step that does not exist is the first', () => {
    expect([parseSize('0'), parseSize('1'), parseSize('2')]).toEqual([0, 1, 2])
    for (const bad of [null, '', '3', '-1', '1.5', 'big']) expect(parseSize(bad)).toBe(0)
  })
  it('the layout class follows the width of the zoomed page, not of the screen', () => {
    expect(widthClass(1280, 1.2)).toBe('l')
    expect(widthClass(1280, 1.68)).toBe('m') // 762
    expect(widthClass(1280, 2.016)).toBe('s') // 635
    expect(widthClass(375, 1.2)).toBe('s')
    expect(widthClass(1000, 1)).toBe('m')
    expect(widthClass(1001, 1)).toBe('l')
    expect(widthClass(700, 1)).toBe('s')
    expect(widthClass(800, 0)).toBe('m') // a zero zoom is read as 1
  })
})
