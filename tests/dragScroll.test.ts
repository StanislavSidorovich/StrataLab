import { describe, expect, it } from 'vitest'
import { EDGE_SPEED, edgeStep } from '../src/core/dragScroll'

describe('edgeStep', () => {
  const none = { top: false, bottom: false }
  it('does not move in the middle, and arms both edges there', () => {
    expect(edgeStep(400, 800, none)).toEqual({ by: 0, armed: { top: true, bottom: true } })
  })
  it('does not move at an edge the drag started at', () => {
    expect(edgeStep(790, 800, none)).toEqual({ by: 0, armed: { top: true, bottom: false } })
  })
  it('moves faster nearer the edge, never faster than the limit', () => {
    const armed = { top: true, bottom: true }
    expect(edgeStep(750, 800, armed).by).toBeGreaterThan(0)
    expect(edgeStep(799, 800, armed).by).toBeGreaterThan(edgeStep(750, 800, armed).by)
    expect(edgeStep(2000, 800, armed).by).toBe(EDGE_SPEED)
    expect(edgeStep(-50, 800, armed).by).toBe(-EDGE_SPEED)
    expect(edgeStep(20, 800, armed).by).toBeLessThan(0)
  })
})
