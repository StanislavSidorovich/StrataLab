// "Course coverage" of the Data Mining course: counted from the real cards, bank and task files.
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dmCoverage, hasPractice, DM_COVERAGE_RULE } from '../src/core/dmCoverage'
import { courseParts } from '../src/core/dmCourse'
import { readCodeBook } from '../src/core/dmCode'
import { generatorsForTopic } from '../src/core/dmGen'
import { PROJECT_TASK_TOPIC, PROJECT_IDS } from '../src/core/dmProject'
import { loadPublicBank } from '../src/data/examBanks'
import { CARD_TOPIC, DM_CARDS } from '../src/data/dmCards'

const bank = (await loadPublicBank('dm'))!
const read = (dir: string, chapters: string[]) => readCodeBook(readdirSync(dir).sort().map((name) => ({ name, chapters: JSON.parse(readFileSync(`${dir}/${name}`, 'utf8')) })), chapters).sections
const parts = courseParts(bank, DM_CARDS, CARD_TOPIC)
const code = read('src/data/dmCode', parts.map((p) => p.id))
const project = read('src/data/dmProject', PROJECT_IDS)
const rows = dmCoverage(bank, parts, code, project)
const codeTopics = new Set(readdirSync('src/data/dmCode').flatMap((f) => (JSON.parse(readFileSync(`src/data/dmCode/${f}`, 'utf8')) as { blocks: { kind: string; topic?: string }[] }[]).flatMap((c) => c.blocks.filter((b) => b.kind === 'task').map((b) => b.topic))))

describe('course coverage', () => {
  it('has a row for every chapter and counts every topic of the bank once', () => {
    expect(rows.map((r) => r.id)).toEqual([...new Set(bank.topics.map((t) => t.part))])
    expect(rows.reduce((n, r) => n + r.topics, 0)).toBe(bank.topics.length)
    for (const r of rows) {
      expect(r.without.length, r.id).toBe(r.topics - r.practice)
      for (const k of [r.cards, r.tests, r.practice]) expect(k).toBeLessThanOrEqual(r.topics)
    }
  })
  it('agrees with the task files, the generators and the project map on which topics have practice', () => {
    const inProject = new Set(Object.values(PROJECT_TASK_TOPIC))
    const without = bank.topics.filter((t) => !codeTopics.has(t.id) && !generatorsForTopic(t.id).length && !inProject.has(t.id)).map((t) => t.id)
    expect(rows.flatMap((r) => r.without.map((t) => t.id)).sort()).toEqual(without.sort())
    expect(without.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.without.every((t) => !hasPractice(t)))).toBe(true)
  })
  it('says its rule without long dashes', () => {
    expect(DM_COVERAGE_RULE).not.toMatch(/[–—]/)
  })
})
