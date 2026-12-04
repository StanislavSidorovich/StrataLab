import { describe, expect, it } from 'vitest'
import { BOARD_MIN_ZOOM, BOARD_ZOOM, boardZoom } from '../src/core/boardZoom'

describe('board zoom (lesson slides on a projector)', () => {
  it('is 1.4 on the 1366x768 screen it was made on, and on bigger screens', () => {
    expect(boardZoom(1366, 768)).toBe(BOARD_ZOOM)
    expect(boardZoom(1920, 1080)).toBe(BOARD_ZOOM)
  })

  it('shrinks with Windows scaling so the slide keeps its size on the wall: 125% and 150% of 1366x768', () => {
    expect(boardZoom(1093, 614)).toBe(1.12) // 1.25 x 1.12 = 1.4
    expect(boardZoom(911, 512)).toBe(0.93) // 1.5 x 0.93 = 1.4
  })

  it('follows the tighter side: a wide but short window, a tall but narrow one', () => {
    expect(boardZoom(1366, 614)).toBe(1.12)
    expect(boardZoom(1093, 900)).toBe(1.12)
  })

  it('never goes under the readable minimum', () => {
    expect(boardZoom(800, 400)).toBe(BOARD_MIN_ZOOM)
  })

  it('leaves phone widths and nonsense sizes at 1.4', () => {
    expect(boardZoom(375, 812)).toBe(BOARD_ZOOM)
    expect(boardZoom(760, 400)).toBe(BOARD_ZOOM)
    expect(boardZoom(0, 0)).toBe(BOARD_ZOOM)
    expect(boardZoom(Number.NaN, 768)).toBe(BOARD_ZOOM)
    expect(boardZoom(Number.POSITIVE_INFINITY, 768)).toBe(BOARD_ZOOM)
  })
})
