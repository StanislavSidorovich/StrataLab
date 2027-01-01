import { describe, expect, it } from 'vitest'
import { FABRIC_ROWS } from '../src/core/biFabric'
import { BLOCKS, LEVELS, type BlockId } from '../src/core/biPipeline'

describe('Where this is in Fabric', () => {
  it('has one row for every kind of block of every level', () => {
    for (const id of LEVELS.flatMap((l) => l.blocks)) {
      expect(FABRIC_ROWS.filter((r) => r.blocks.includes(id)).length, id).toBe(1)
    }
    expect(FABRIC_ROWS.flatMap((r) => r.blocks).sort()).toEqual((Object.keys(BLOCKS) as BlockId[]).sort())
  })

  it('names in each row the activity type its blocks show', () => {
    for (const r of FABRIC_ROWS) for (const id of r.blocks) expect(r.fabric, `${r.id} ${id}`).toContain(BLOCKS[id].type)
  })

  it('has no empty cell, no repeated id and no long dash', () => {
    expect(new Set(FABRIC_ROWS.map((r) => r.id)).size).toBe(FABRIC_ROWS.length)
    for (const r of FABRIC_ROWS) {
      for (const cell of [r.step, r.fabric, r.path, r.check]) {
        expect(cell.trim(), r.id).not.toBe('')
        expect(cell, r.id).not.toMatch(/[—–]|strata/i)
      }
    }
  })
})
