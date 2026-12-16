import { describe, expect, it } from 'vitest'
import { taskType } from '../src/core/taskType'

describe('taskType', () => {
  it('is write without a starting query or options', () => {
    expect(taskType({})).toBe('write')
  })
  it('is fix with a starting query, even an empty one', () => {
    expect(taskType({ start: 'SELECT 1' })).toBe('fix')
    expect(taskType({ start: '' })).toBe('fix')
  })
  it('is choose with options, which win over a starting query', () => {
    expect(taskType({ choice: [{}] })).toBe('choose')
    expect(taskType({ choice: [{}], start: 'SELECT 1' })).toBe('choose')
  })
})
