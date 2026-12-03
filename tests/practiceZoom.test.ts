import { describe, expect, it } from 'vitest'
import { DEFAULT_ZOOM, fitZoom, parseZoom, savedZoom, sensibleZoom, zoomLabel } from '../src/core/practiceZoom'

describe('workbench text size (Aa)', () => {
  it('keeps a known step', () => {
    expect(parseZoom('1')).toBe(1)
    expect(parseZoom('1.05')).toBe(1.05)
    expect(parseZoom('1.2')).toBe(1.2)
    expect(parseZoom('1.4')).toBe(1.4) // the owner's choice survives the new default
    expect(parseZoom('1.6')).toBe(1.6)
  })
  it('nothing stored, or garbage, is the default 120%', () => {
    expect(DEFAULT_ZOOM).toBe(1.2)
    for (const bad of [null, '', ' ', 'abc', '3', '0', '-1', '1.3', 'NaN', 'Infinity']) expect(parseZoom(bad)).toBe(1.2)
  })
  it('tells a stored choice from none', () => {
    expect(savedZoom(null)).toBe(null)
    expect(savedZoom('')).toBe(null)
    expect(savedZoom('1.25')).toBe(null)
    expect(savedZoom('1')).toBe(1)
    expect(savedZoom('1.4')).toBe(1.4)
  })
  it('a size read back from CSS is held to 1..2', () => {
    expect(sensibleZoom(1.4)).toBe(1.4)
    expect(sensibleZoom(Number.NaN)).toBe(1)
    expect(sensibleZoom(0.5)).toBe(1)
    expect(sensibleZoom(3)).toBe(1)
  })
  it('a narrow window lowers the zoom so the layout keeps its width, never under 100%', () => {
    expect(fitZoom(1.6, 1366)).toBe(1.6) // 854 px: the desktop layout fits
    expect(fitZoom(1.6, 1920)).toBe(1.6)
    expect(fitZoom(1.6, 1000)).toBe(1.3) // 769 px
    expect(fitZoom(1.2, 768)).toBe(1)
    expect(fitZoom(1.2, 375)).toBe(1) // a phone: the header needs all 375 px
    expect(fitZoom(1.6, 430)).toBe(1.14)
    expect(fitZoom(1.05, 414)).toBe(1.05)
    expect(fitZoom(1.4, 320)).toBe(1)
    expect(fitZoom(1.4, 0)).toBe(1.4)
    expect(fitZoom(1.4, Number.NaN)).toBe(1.4)
  })
  it('labels as a percentage', () => {
    expect(zoomLabel(1.05)).toBe('105%')
    expect(zoomLabel(1.6)).toBe('160%')
  })
})
