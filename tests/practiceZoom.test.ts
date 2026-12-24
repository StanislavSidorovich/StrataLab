import { describe, expect, it } from 'vitest'
import { DEFAULT_ZOOM, fitZoom, loadZoom, migrateOldZoom, OLD_ZOOM_KEY, parseZoom, savedZoom, sensibleZoom, ZOOM_KEY, ZOOM_STEPS, zoomLabel } from '../src/core/practiceZoom'

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
}

describe('workbench text size (Aa)', () => {
  it('has nine steps, labelled 83..200% (real zoom = label x 1.2)', () => {
    expect(ZOOM_STEPS.map(zoomLabel)).toEqual(['83%', '90%', '100%', '110%', '125%', '140%', '160%', '180%', '200%'])
    expect(DEFAULT_ZOOM).toBe(1.2)
  })
  it('keeps a known step; nothing stored, or garbage, is the default', () => {
    for (const z of ZOOM_STEPS) expect(parseZoom(String(z))).toBe(z)
    for (const bad of [null, '', ' ', 'abc', '3', '0', '-1', '1.3', '1.05', 'NaN', 'Infinity']) expect(parseZoom(bad)).toBe(1.2)
    expect(savedZoom(null)).toBe(null)
    expect(savedZoom('1.25')).toBe(null)
  })
  it('moves an old value to the nearest step, once', () => {
    expect(migrateOldZoom('1')).toBe(1.2)
    expect(migrateOldZoom('1.05')).toBe(1.2)
    expect(migrateOldZoom('1.2')).toBe(1.2)
    expect(migrateOldZoom('1.4')).toBe(1.32)
    expect(migrateOldZoom('1.6')).toBe(1.68)
    expect(migrateOldZoom('abc')).toBe(null)
    const s = mem({ [OLD_ZOOM_KEY]: '1.6' })
    expect(loadZoom(s)).toBe(1.68)
    expect(s.m.get(ZOOM_KEY)).toBe('1.68')
    expect(s.m.has(OLD_ZOOM_KEY)).toBe(false)
    expect(loadZoom(s)).toBe(1.68)
    expect(loadZoom(mem())).toBe(null)
    expect(loadZoom(mem({ [ZOOM_KEY]: '2.4', [OLD_ZOOM_KEY]: '1.2' }))).toBe(2.4) // v2 wins
  })
  it('a size read back from CSS is held to 1..2.5', () => {
    expect(sensibleZoom(2.4)).toBe(2.4)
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
    expect(zoomLabel(1.2)).toBe('100%')
    expect(zoomLabel(1.92)).toBe('160%')
  })
})
