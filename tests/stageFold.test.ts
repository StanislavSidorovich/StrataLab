import { describe, expect, it } from 'vitest'
import { foldOnMove, toggleStage } from '../src/core/foldStages'
import { DEFAULT_STAGE_LOOK, focusOnCode, parseStageLook, STAGE_COLORS, STAGE_STRENGTHS } from '../src/core/stageLook'
import { readProgress } from '../src/core/triggerProject'

describe('folding on a move', () => {
  it('folds what was read before the stage moved to, and nothing opened by hand', () => {
    expect(foldOnMove(5)).toEqual([1, 2, 3, 4])
    expect(foldOnMove(3)).toEqual([1, 2])
    expect(foldOnMove(5, [1], [2])).toEqual([1, 3, 4])
    expect(foldOnMove(1)).toBeNull()
    expect(foldOnMove(5, [1, 2, 3, 4])).toBeNull()
  })
  it('a press on a head: folded by hand, or opened and then left alone', () => {
    expect(toggleStage(2)).toEqual({ folded: [2], opened: [] })
    expect(toggleStage(2, [1, 2])).toEqual({ folded: [1], opened: [2] })
    expect(toggleStage(2, [1], [2])).toEqual({ folded: [1, 2], opened: [] })
  })
  it('old progress without "opened" reads as before, and a broken one is left out', () => {
    expect(readProgress(JSON.stringify({ a: { folded: [1] } }), ['a']).a).toEqual({ folded: [1] })
    expect(readProgress(JSON.stringify({ a: { opened: [9] } }), ['a']).a).toEqual({})
  })
})

const channel = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const lum = (c: number[]) => 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2])
const contrast = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
const mix = (a: number[], b: number[], part: number) => a.map((v, i) => v * part + b[i] * (1 - part))

describe('the look of the stages', () => {
  it('reads what was kept, and takes the default for anything else', () => {
    expect(parseStageLook(null)).toEqual(DEFAULT_STAGE_LOOK)
    expect(parseStageLook('{nonsense')).toEqual(DEFAULT_STAGE_LOOK)
    expect(parseStageLook('null')).toEqual(DEFAULT_STAGE_LOOK)
    expect(parseStageLook('{"color":"sea","strength":22,"shade":false}')).toEqual({ color: 'sea', strength: 22, shade: false })
    // the shade is on unless switched off; the choice kept before it was on by default is not read
    expect(parseStageLook('{"color":"sea","focus":false}').shade).toBe(true)
    expect(parseStageLook('{"color":"pink","strength":50,"shade":"yes"}')).toEqual(DEFAULT_STAGE_LOOK)
  })
  it('text reads at 4.5:1 or more on every colour and strength, light and dark', () => {
    // the text and panel of both themes (src/index.css)
    const themes = [{ panel: '#ffffff', text: '#1d2330' }, { panel: '#1b1f27', text: '#e4e7ee' }]
    for (const c of STAGE_COLORS) {
      expect(contrast(rgb('#ffffff'), rgb(c.hex)), `${c.id}: white on the badge and Check`).toBeGreaterThanOrEqual(4.5)
      for (const s of STAGE_STRENGTHS)
        for (const t of themes) expect(contrast(rgb(t.text), mix(rgb(c.hex), rgb(t.panel), s / 100)), `${c.id} ${s}% ${t.panel}`).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('focus on the code has two thresholds, so it does not flicker', () => {
    expect(focusOnCode(false, 0.5)).toBe(false)
    expect(focusOnCode(false, 0.55)).toBe(true)
    expect(focusOnCode(true, 0.45)).toBe(true)
    expect(focusOnCode(true, 0.39)).toBe(false)
  })
})
