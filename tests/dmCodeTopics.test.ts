// Every example and task of the Data Mining Code tab names the bank topic it belongs to (`topic`, an id of
// src/data/examBanks/dm.bank.json, the same id `#course=dm&topic=` takes). The map below is the contract: the ids
// of the cells may not change (a swapped dataset keeps them), and each keeps its topic. A topic renamed in the bank,
// or a cell without one, fails here. A topic may be any topic of the bank part (chapter) the cell sits in: profiling
// cells of the `eval` group belong to clust-07, the ARI cells of `hier` to eval-01 (v0.169.0). Whole project cells
// (src/data/dmProject) are out of scope.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import bank from '../src/data/examBanks/dm.bank.json'
import expected from './fixtures/dmCodeTopics.json'

const DIR = 'src/data/dmCode'
interface Cell { kind: string; id: string; topic?: string; level?: string; chapter: string }
const cells: Cell[] = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => (JSON.parse(readFileSync(join(DIR, f), 'utf8')) as { chapter: string; blocks: Cell[] }[]).flatMap((c) => c.blocks.map((b) => ({ ...b, chapter: c.chapter }))))
  .filter((b) => b.kind === 'task' || b.kind === 'example')
const topicIds = new Set(bank.topics.map((t) => t.id))
const partOf = new Map(bank.topics.map((t) => [t.id, t.part]))
/** the duplicate-rows cells sit in the Preprocessing chapter of the Code tab but belong to prep-14 (Data Reduction, part `reduct`: duplicates are its first item) */
const CROSS_PART = new Set(['dm-code-prep-ex1', 'dm-code-prep-01'])

describe('DM Code tab: topic of every cell', () => {
  it('gives every example and task a topic', () => {
    expect(cells.filter((c) => !c.topic).map((c) => c.id)).toEqual([])
  })
  it('names only topics of the bank', () => {
    expect(cells.filter((c) => c.topic && !topicIds.has(c.topic)).map((c) => `${c.id}: ${c.topic}`)).toEqual([])
  })
  it('keeps the topic in the bank part of the cell (a cell of the clust chapter takes a clust topic: kmeans-, hier-, dbscan-, eval-, clust-)', () => {
    expect(cells.filter((c) => c.topic && !CROSS_PART.has(c.id) && partOf.get(c.topic!) !== c.chapter).map((c) => `${c.id}: ${c.topic} is in part ${partOf.get(c.topic!)}, not ${c.chapter}`)).toEqual([])
  })
  it('moves profiling to clust-07 and the agreement of two partitions to eval-01', () => {
    const topic = Object.fromEntries(cells.map((c) => [c.id, c.topic]))
    for (const id of ['eval-ex2', 'eval-03', 'eval-04', 'eval-05', 'eval-06']) expect(topic[`dm-code-${id}`]).toBe('clust-07')
    for (const id of ['hier-05', 'hier-06']) expect(topic[`dm-code-${id}`]).toBe('eval-01')
  })
  it('keeps every id, once, and its topic', () => {
    const ids = cells.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual(Object.keys(expected).sort())
    expect(Object.fromEntries(cells.map((c) => [c.id, c.topic]))).toEqual(expected)
  })
})
