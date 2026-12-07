// supabase/0008_lesson_nickname.sql on PGlite after 0001, 0003 and 0007: the phone's nickname (trimmed, 1 to 20 characters, locked
// after the first answer, the same name on two phones stays two people), the probe the teacher's browser uses, the number path
// left as it was, and a re-run of 0007 afterwards undoing nothing.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { computeScores, parseScores } from '../src/core/lessonScores'
import type { ResultItem } from '../src/core/lessonResults'

const sql = (f: string) => readFileSync(`supabase/${f}`, 'utf8')
const TOKEN = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

describe('0008_lesson_nickname.sql', () => {
  let db: PGlite
  let code = ''
  let secret = ''
  const one = async <T = unknown>(q: string, params: unknown[] = []) => ((await db.query<{ v: T }>(`select ${q} as v`, params)).rows[0]?.v) as T
  const name = (token: string, n: string) => one<string>('public.lesson_set_nickname($1, $2::uuid, $3)', [code, token, n])
  const number = (token: string, n: string) => one<string>('public.lesson_set_number($1, $2::uuid, $3)', [code, token, n])
  const vote = (token: string, key: string, l: string) => one<string>('public.lesson_cast_vote($1, $2, $3::uuid, $4)', [code, key, token, l])
  const scores = async () => parseScores(await one('public.lesson_scores($1, $2::uuid)', [code, secret]), 'nickname')!

  beforeAll(async () => {
    db = new PGlite()
    await db.exec('create role anon; create role authenticated;')
    for (const f of ['0001_lesson_voting.sql', '0003_lesson_fill.sql', '0007_lesson_student_number.sql', '0008_lesson_nickname.sql']) await db.exec(sql(f))
    const room = await one<{ code: string; secret: string }>('public.lesson_create_room()')
    code = room.code
    secret = room.secret
    await db.query('select public.lesson_set_ask_number($1, $2::uuid, true)', [code, secret])
  }, 60_000)

  it('is safe to run again, and 0007 run afterwards does not undo it', async () => {
    await db.exec(sql('0008_lesson_nickname.sql'))
    await db.exec(sql('0007_lesson_student_number.sql'))
    await db.exec(sql('0008_lesson_nickname.sql'))
    expect(await name(TOKEN(50), 'Still works')).toBe('ok')
    await db.query('delete from public.lesson_students')
  })

  it('answers the probe with nulls', async () => {
    expect(await one('public.lesson_set_nickname(null, null, null)')).toBe('invalid')
  })

  it('trims and collapses; refuses empty, blank and more than 20 characters', async () => {
    expect(await name(TOKEN(1), '  Ana   Maria ')).toBe('ok')
    expect((await scores()).devices[0].number).toBe('Ana Maria')
    for (const bad of ['', '   ', '\t\n', 'x'.repeat(21)]) expect(await name(TOKEN(2), bad), JSON.stringify(bad)).toBe('invalid')
    expect(await name(TOKEN(1), 'Ana')).toBe('ok') // changed before any answer
    expect(await name(TOKEN(2), 'x'.repeat(20))).toBe('ok')
    expect(await name(TOKEN(2), '🦊'.repeat(20))).toBe('ok') // characters, not bytes
    expect(await name(TOKEN(2), 'Ana')).toBe('ok')
    expect(await name(TOKEN(3), 'ana')).toBe('ok')
  })

  it('locks after the first answer; the same name on two phones stays two people', async () => {
    await db.query('select public.lesson_set_question($1, $2::uuid, $3, $4)', [code, secret, 'd7', 'Step'])
    expect(await vote(TOKEN(1), 'd7', 'B')).toBe('ok')
    expect(await vote(TOKEN(2), 'd7', 'A')).toBe('ok')
    expect(await name(TOKEN(1), 'Bruno')).toBe('locked')
    expect(await name(TOKEN(1), 'Ana')).toBe('ok')
    const items: ResultItem[] = [{ step: 1, key: 'd7', text: '', right: 'B' }]
    expect(computeScores(items, await scores(), 'nickname').map((r) => [r.number, r.correct])).toEqual([
      ['Ana', 1],
      ['Ana (2)', 0],
      ['ana', 0],
    ])
  })

  it('the number path still takes numbers only', async () => {
    expect(await number(TOKEN(4), 'Ana')).toBe('invalid')
    expect(await number(TOKEN(4), '2026 0001')).toBe('ok')
  })
})
