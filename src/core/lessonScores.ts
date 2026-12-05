// Student numbers in lesson voting and the teacher's scores CSV (supabase/0007_lesson_student_number.sql). Pure: no fetch, no storage.
// The teacher may ask for a NOVA student number when starting phone voting; then the phones give it once and the results slide can
// download one row per number. The server keeps no answer key: the score is worked out here against the plan's ResultItem list.
import { letterInRange, parseLetter } from './voting'
import { allRight } from './lessonFill'
import { CSV_SEP, csvField } from './homeStats'
import type { Letter } from './lesson'
import type { ResultItem } from './lessonResults'

// ------------------------------------------------------------------ the number

/** NOVA student numbers: 8 digits starting with the year's "20" (e.g. 20260259). */
export const STUDENT_NUMBER_RE = /^20\d{6}$/

/** What was typed, without spaces (a number read off a card is often typed "2026 0259"). */
export const cleanStudentNumber = (raw: string): string => raw.replace(/\s+/g, '')

export const isStudentNumber = (raw: string): boolean => STUDENT_NUMBER_RE.test(cleanStudentNumber(raw))

/** Why a typed number is not accepted yet, or null when it is fine (or nothing was typed). */
export function numberProblem(raw: string): string | null {
  const t = cleanStudentNumber(raw)
  if (!t) return null
  if (!/^\d+$/.test(t)) return 'Digits only.'
  if (!t.startsWith('20')) return 'It starts with 20, e.g. 20260259.'
  if (t.length !== 8) return `8 digits, you have ${t.length}.`
  return null
}

export type NumberResult = 'ok' | 'locked' | 'not_asked' | 'room_full' | 'unknown' | 'invalid'
export const parseNumberResult = (r: unknown): NumberResult =>
  r === 'ok' || r === 'locked' || r === 'not_asked' || r === 'room_full' || r === 'invalid' ? r : 'unknown'

// ------------------------------------------------------------------ what `lesson_scores` gives

export interface DeviceAnswers {
  device: number
  number: string
  joined: number
  votes: { q: string; a: Letter; at: number }[]
  fills: { q: string; a: string[]; at: number }[]
}

export interface ScoresData {
  askNumber: boolean
  /** revealed questions: key → when */
  closed: Record<string, number>
  devices: DeviceAnswers[]
}

const time = (v: unknown): number => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN
  return Number.isNaN(t) ? 0 : t
}
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []) as Record<string, unknown>[]

/** The server's answer made safe; null for an unknown room or a wrong secret (or anything that is not that shape). */
export function parseScores(raw: unknown): ScoresData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const closed: Record<string, number> = {}
  for (const c of arr(r.closed)) if (typeof c.q === 'string') closed[c.q] = time(c.at)
  const devices: DeviceAnswers[] = []
  for (const s of arr(r.students)) {
    if (typeof s.number !== 'string' || !STUDENT_NUMBER_RE.test(s.number)) continue
    const votes = arr(s.votes).flatMap((v) => {
      const a = parseLetter(v.a)
      return typeof v.q === 'string' && a ? [{ q: v.q, a, at: time(v.at) }] : []
    })
    const fills = arr(s.fills).flatMap((f) => (typeof f.q === 'string' && Array.isArray(f.a) && f.a.every((x) => typeof x === 'string') ? [{ q: f.q, a: f.a as string[], at: time(f.at) }] : []))
    devices.push({ device: typeof s.device === 'number' ? s.device : devices.length + 1, number: s.number, joined: time(s.joined), votes, fills })
  }
  return { askNumber: r.ask_number === true, closed, devices }
}

// ------------------------------------------------------------------ the score

export interface ScoreRow {
  number: string
  /** per scored item, in plan order: true right, false wrong or seen without an answer, null not seen (joined after it closed) */
  steps: (boolean | null)[]
  correct: number
  answered: number
  seen: number
  /** whole percent of the steps seen; null when none was seen */
  pct: number | null
  /** phones that gave this number (2 or more is flagged for the lecturer) */
  devices: number
}

/**
 * One row per student number, in order of arrival. The stored answer of a phone is its last one before Reveal (the server refuses
 * answers once a question is revealed). ✱ When one number answered from two phones, the later answer of the two counts for that step.
 * A step is seen when the student answered it, or it was revealed after the student first gave the number; a step not seen is blank
 * and left out of the denominator (a late joiner is not marked down for what came before). A step never revealed that the student did
 * not answer is blank too. A fill question is right only when every gap is right. A vote for a letter beyond the question's options
 * (a stale phone, a crafted request) is ignored: as if it was never sent, not wrong.
 */
export function computeScores(items: readonly ResultItem[], data: ScoresData): ScoreRow[] {
  const byNumber = new Map<string, DeviceAnswers[]>()
  for (const d of [...data.devices].sort((a, b) => a.joined - b.joined || a.device - b.device)) {
    const list = byNumber.get(d.number)
    if (list) list.push(d)
    else byNumber.set(d.number, [d])
  }
  const rows: ScoreRow[] = []
  for (const [number, devs] of byNumber) {
    const joined = Math.min(...devs.map((d) => d.joined))
    const steps = items.map((it): boolean | null => {
      let right: boolean | null = null
      let at = -Infinity
      for (const d of devs) {
        if (it.fill) {
          for (const f of d.fills) if (f.q === it.key && f.at >= at) ((at = f.at), (right = allRight(it.fill, f.a)))
        } else {
          for (const v of d.votes) if (v.q === it.key && letterInRange(v.a, it.options) && v.at >= at) ((at = v.at), (right = v.a === it.right))
        }
      }
      if (right !== null) return right
      const closedAt = data.closed[it.key]
      return closedAt !== undefined && closedAt >= joined ? false : null
    })
    const answered = items.filter((it) => devs.some((d) => (it.fill ? d.fills.some((f) => f.q === it.key) : d.votes.some((v) => v.q === it.key && letterInRange(v.a, it.options))))).length
    const seen = steps.filter((s) => s !== null).length
    const correct = steps.filter((s) => s === true).length
    rows.push({ number, steps, correct, answered, seen, pct: seen > 0 ? Math.round((correct / seen) * 100) : null, devices: devs.length })
  }
  return rows
}

/** The scores as a CSV the lecturer opens in Excel: `;`, every field quoted, UTF-8 with a BOM, CRLF (as the homework gradebook). */
export function scoresCsv(items: readonly ResultItem[], rows: readonly ScoreRow[]): string {
  const line = (cells: readonly string[]) => cells.map(csvField).join(CSV_SEP)
  const head = ['Student number', 'Correct', 'Answered', 'Seen', 'Percent', ...items.map((it) => `Step ${it.step} (${it.key})`), 'Same number on 2+ phones']
  const lines = [line(head)]
  for (const r of rows)
    lines.push(line([r.number, String(r.correct), String(r.answered), String(r.seen), r.pct === null ? '' : String(r.pct), ...r.steps.map((s) => (s === null ? '' : s ? '1' : '0')), r.devices > 1 ? `yes (${r.devices})` : '']))
  return '﻿' + lines.join('\r\n') + '\r\n'
}

/** The file name: `lesson-K7M2P-scores-2026-12-09.csv`. */
export const scoresFileName = (code: string, now = new Date()): string => `lesson-${code}-scores-${now.toISOString().slice(0, 10)}.csv`
