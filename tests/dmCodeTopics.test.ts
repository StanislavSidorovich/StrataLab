// Every example and task of the Data Mining Code tab names the bank topic it belongs to (`topic`, an id of
// src/data/examBanks/dm.bank.json, the same id `#course=dm&topic=` takes). The map below is the contract: the ids
// of the cells may not change (a swapped dataset keeps them), and each keeps its topic. A topic renamed in the bank,
// or a cell without one, fails here. Whole project cells (src/data/dmProject) are out of scope.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import bank from '../src/data/examBanks/dm.bank.json'
import expected from './fixtures/dmCodeTopics.json'

const DIR = 'src/data/dmCode'
interface Cell { kind: string; id: string; topic?: string; level?: string }
const cells: Cell[] = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => (JSON.parse(readFileSync(join(DIR, f), 'utf8')) as { blocks: Cell[] }[]).flatMap((c) => c.blocks))
  .filter((b) => b.kind === 'task' || b.kind === 'example')
const topicIds = new Set(bank.topics.map((t) => t.id))
const group = (id: string) => id.replace(/^dm-code-/, '').replace(/-(ex)?\d+$/, '')

describe('DM Code tab: topic of every cell', () => {
  it('gives every example and task a topic', () => {
    expect(cells.filter((c) => !c.topic).map((c) => c.id)).toEqual([])
  })
  it('names only topics of the bank', () => {
    expect(cells.filter((c) => c.topic && !topicIds.has(c.topic)).map((c) => `${c.id}: ${c.topic}`)).toEqual([])
  })
  it('keeps the topic in the group of the cell (kmeans-… for a kmeans cell)', () => {
    expect(cells.filter((c) => c.topic && !c.topic.startsWith(`${group(c.id)}-`)).map((c) => `${c.id}: ${c.topic}`)).toEqual([])
  })
  it('keeps every id, once, and its topic', () => {
    const ids = cells.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual(Object.keys(expected).sort())
    expect(Object.fromEntries(cells.map((c) => [c.id, c.topic]))).toEqual(expected)
  })
})
