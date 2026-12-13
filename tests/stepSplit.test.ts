import { describe, expect, it } from 'vitest'
import { SPLIT_DEFAULT, SPLIT_KEY, clampSplit, keySplit, parseSplit, splitAt } from '../src/core/stepSplit'

describe('one by one: the card and the task share the width', () => {
  it('starts at 5:7 and stays between a quarter and three quarters', () => {
    expect(SPLIT_KEY).toBe('lab.practice.stepSplit')
    expect(SPLIT_DEFAULT).toBeCloseTo(41.7)
    expect(clampSplit(5)).toBe(25)
    expect(clampSplit(95)).toBe(75)
    expect(clampSplit(NaN)).toBe(41.7)
  })
  it('junk and out-of-range stored values mean the default', () => {
    for (const raw of [null, '', ' ', 'wide', '24', '76', '-5', 'Infinity']) expect(parseSplit(raw)).toBeNull()
    expect(parseSplit('60')).toBe(60)
  })
  it('the pointer sets the share from its place in the row', () => {
    expect(splitAt(600, 200, 1000, 41.7)).toBe(40)
    expect(splitAt(0, 200, 1000, 41.7)).toBe(25)
    expect(splitAt(5000, 200, 1000, 41.7)).toBe(75)
    expect(splitAt(600, 200, 0, 41.7)).toBe(41.7)
  })
  it('Right widens the card, Left narrows it, other keys do nothing', () => {
    expect(keySplit('ArrowRight', 40)).toBe(43)
    expect(keySplit('ArrowLeft', 40)).toBe(37)
    expect(keySplit('ArrowLeft', 25)).toBe(25)
    expect(keySplit('Home', 40)).toBe(25)
    expect(keySplit('End', 40)).toBe(75)
    expect(keySplit('a', 40)).toBeNull()
  })
})
