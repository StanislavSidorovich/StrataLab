// A lesson question pack (`*.lesson-pack.json`, docs/lesson-pack-spec.md): a lecturer's own vote questions in a file the teacher
// keeps, opened in lesson mode's plan builder, by drag-and-drop or by a `#lesson=sql&pack=<deflate+base64url>` link. The questions
// are never in Lab's code or on a server: phones get only the step's key (`p:<packId>:<n>`) and send back a letter. Pure.
//
// "Private" means not in the open code and not searchable. Whoever has the file or the link can read questions and answers.
import { packText, unpackText, TooLarge } from './ddlLink'
import { BLANK_RE, WORDS_MAX, plainLines, type Level, type QuestionLength, type WarmOption, type WarmQuestion } from './lesson'

export const PACK_FORMAT = 'quaera-lesson-pack'
export const PACK_VERSION = 1
/** Where the open pack is kept on this device (its text, checked again when read). */
export const PACK_STORE_KEY = 'stratalab.lessonPack.v1'
/** A file over this size is refused before it is read. */
export const PACK_MAX_BYTES = 2_000_000
export const PACK_MAX_QUESTIONS = 200
/** A pack link longer than this is not offered: the file is. */
export const PACK_LINK_MAX = 30_000
/**
 * ✱ A pack id has at most 32 characters (the spec's key rule says 40): the room key of a step is `p:<packId>:<n>`, and Supabase keeps
 * a room key of 40 characters at most (supabase/0001: `char_length(q_key) between 1 and 40`), so 2 + 32 + 1 + 3 (n ≤ 200) = 38 fits.
 */
export const PACK_ID_RE = /^[a-z0-9-]{1,32}$/
export const QUESTION_ID_RE = /^[a-z0-9-]{1,40}$/
const SCHEMA_RE = /^[a-z_][a-z0-9_]{0,62}$/

export interface PackQuestion extends WarmQuestion {
  /** for a right option without a query ("3"): the one query whose result the answer page shows (src/core/lessonAnswer.ts) */
  answerSql?: string
  /** ticked by itself when the pack opens in the plan builder */
  star: boolean
}

export interface LessonPack {
  id: string
  title: string
  author?: string
  /** the schema the questions run on (`library`, `demo`); absent: Lab's own tables or names the queries qualify */
  schema?: string
  /** a T-SQL script that creates and fills the tables (run like a course script) */
  setup?: string
  questions: PackQuestion[]
  /** what the pack holds that v1 does not use, said once when it opens (practice tasks) */
  unused: string[]
}

export type PackRead = { ok: true; pack: LessonPack } | { ok: false; errors: string[] }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): v is string => typeof v === 'string'
const LEVEL_OF: Record<string, Level> = { easy: 'easy', medium: 'medium', hard: 'tricky', tricky: 'tricky' }
const LENGTH_OF: Record<string, QuestionLength> = { short: 'short', quick: 'short', medium: 'medium', long: 'long' }
/** A question's `section` (the plan builder's heading for it) holds at most this many characters. */
export const SECTION_MAX = 40

/** The pack in a file's text, checked: every problem found, as one list a teacher can read; nothing opens when there is any. */
export function readPack(text: string): PackRead {
  const body = text.replace(/^﻿/, '')
  if (!body.trim()) return { ok: false, errors: ['This file is empty.'] }
  let raw: unknown
  try {
    raw = JSON.parse(body)
  } catch (e) {
    return { ok: false, errors: [`This is not a JSON file (${e instanceof Error ? e.message.split('\n')[0] : 'it could not be read'}).`] }
  }
  if (!isObj(raw)) return { ok: false, errors: ['This is not a lesson question pack: the file holds no object.'] }
  if (raw.format !== PACK_FORMAT) return { ok: false, errors: [`This is not a lesson question pack: "format" should be "${PACK_FORMAT}".`] }
  if (typeof raw.version === 'number' && Number.isInteger(raw.version) && raw.version > PACK_VERSION)
    return { ok: false, errors: [`This pack was made by a newer Lab (version ${raw.version}; this Lab reads version ${PACK_VERSION}). Reload Lab to update it.`] }
  const errors: string[] = []
  if (raw.version !== PACK_VERSION) errors.push(`"version" should be ${PACK_VERSION}.`)
  const id = str(raw.id) ? raw.id.trim().toLowerCase() : ''
  if (!PACK_ID_RE.test(id)) errors.push('"id" should be 1 to 32 characters: letters a-z, digits and "-" (for example "my-quiz").')
  const title = str(raw.title) ? raw.title.trim() : ''
  if (!title) errors.push('"title" is missing.')
  else if (title.length > 120) errors.push('"title" is longer than 120 characters.')
  if (raw.author !== undefined && !str(raw.author)) errors.push('"author" should be text.')
  const schema = str(raw.schema) ? raw.schema.trim().toLowerCase() : undefined
  if (raw.schema !== undefined && !(schema && SCHEMA_RE.test(schema))) errors.push('"schema" should be a schema name: letters, digits and "_" (for example "library").')
  if (raw.setup !== undefined && !str(raw.setup)) errors.push('"setup" should be the text of a T-SQL script.')
  const unused: string[] = []
  const tasks = raw.tasks
  if (tasks !== undefined) {
    if (!Array.isArray(tasks)) errors.push('"tasks" should be a list.')
    else if (tasks.length) unused.push(`${tasks.length} practice task${tasks.length === 1 ? '' : 's'} (not used by this Lab yet: lesson questions only)`)
  }
  const qs = raw.questions
  if (qs === undefined && Array.isArray(tasks) && tasks.length)
    return { ok: false, errors: ['This pack has practice tasks only. This Lab opens lesson questions ("questions"); practice tasks come later.'] }
  const questions: PackQuestion[] = []
  if (!Array.isArray(qs)) errors.push('"questions" should be a list of questions.')
  else if (qs.length === 0) errors.push('The pack has no questions.')
  else if (qs.length > PACK_MAX_QUESTIONS) errors.push(`The pack has ${qs.length} questions; a pack holds at most ${PACK_MAX_QUESTIONS}.`)
  else {
    const ids = new Set<string>()
    qs.forEach((q, i) => {
      const at = `Question ${i + 1}`
      if (!isObj(q)) return void errors.push(`${at}: not an object.`)
      const qid = str(q.id) ? q.id.trim().toLowerCase() : ''
      const name = qid ? `${at} (${qid})` : at
      if (!QUESTION_ID_RE.test(qid)) errors.push(`${name}: "id" should be 1 to 40 characters: letters a-z, digits and "-".`)
      else if (ids.has(qid)) errors.push(`${name}: the id "${qid}" is used twice.`)
      ids.add(qid)
      const question = str(q.question) ? plainLines(q.question) : ''
      if (!question) errors.push(`${name}: the question text is missing.`)
      else if (question.length > 2000) errors.push(`${name}: the question is longer than 2000 characters.`)
      if (q.topic !== undefined && !str(q.topic)) errors.push(`${name}: "topic" should be text.`)
      const level = q.level === undefined ? 'medium' : str(q.level) ? LEVEL_OF[q.level.trim().toLowerCase()] : undefined
      if (!level) errors.push(`${name}: "level" should be easy, medium or hard.`)
      const length = q.length === undefined ? undefined : str(q.length) ? LENGTH_OF[q.length.trim().toLowerCase()] : undefined
      if (q.length !== undefined && !length) errors.push(`${name}: "length" should be short, medium or long.`)
      const section = str(q.section) ? q.section.trim().replace(/\s+/g, ' ') : ''
      if (q.section !== undefined && !str(q.section)) errors.push(`${name}: "section" should be text.`)
      else if (section.length > SECTION_MAX) errors.push(`${name}: "section" is longer than ${SECTION_MAX} characters.`)
      if (q.star !== undefined && typeof q.star !== 'boolean') errors.push(`${name}: "star" should be true or false.`)
      if (q.why !== undefined && !str(q.why)) errors.push(`${name}: "why" should be text.`)
      if (q.dialect !== undefined && q.dialect !== 'tsql') errors.push(`${name}: "dialect" can only be "tsql".`)
      if (q.answerSql !== undefined && !str(q.answerSql)) errors.push(`${name}: "answerSql" should be text.`)
      else if (str(q.answerSql) && q.answerSql.length > 20_000) errors.push(`${name}: "answerSql" is longer than 20000 characters.`)
      const opts = q.options
      const options: WarmOption[] = []
      if (!Array.isArray(opts)) errors.push(`${name}: "options" should be a list.`)
      else if (opts.length < 2 || opts.length > 4) errors.push(`${name}: ${opts.length} option${opts.length === 1 ? '' : 's'}; a question has 2 to 4 (A to D).`)
      else
        opts.forEach((o, j) => {
          const letter = 'ABCD'[j]
          if (!isObj(o)) return void errors.push(`${name}, option ${letter}: not an object.`)
          const text = str(o.text) ? o.text.trim() : ''
          if (!text) errors.push(`${name}, option ${letter}: the text is missing.`)
          else if (text.length > 1000) errors.push(`${name}, option ${letter}: the text is longer than 1000 characters.`)
          for (const f of ['sql', 'mssql', 'why'] as const) if (o[f] !== undefined && !str(o[f])) errors.push(`${name}, option ${letter}: "${f}" should be text.`)
          if (str(o.sql) && o.sql.length > 20_000) errors.push(`${name}, option ${letter}: the query is longer than 20000 characters.`)
          if (BLANK_RE.test(question) && str(o.sql) && o.sql.trim() && text.length > WORDS_MAX)
            errors.push(`${name}, option ${letter}: the question has a blank (____), so the slide shows this text in place of the query until Reveal; it is longer than ${WORDS_MAX} characters. Shorten it to the words that fill the blank.`)
          options.push({ text, why: str(o.why) ? o.why : '', ...(str(o.sql) && o.sql.trim() ? { sql: o.sql } : {}), ...(str(o.mssql) && o.mssql.trim() ? { mssql: o.mssql } : {}), ...(o.mssqlOnly === true ? { mssqlOnly: true } : {}) })
        })
      const right = q.right
      if (!(typeof right === 'number' && Number.isInteger(right))) errors.push(`${name}: "right" should be the number of the right option (0 for A, 1 for B, ...).`)
      else if (Array.isArray(opts) && (right < 0 || right >= opts.length)) errors.push(`${name}: "right" is ${right}, but the options are 0 to ${opts.length - 1}.`)
      questions.push({
        id: qid,
        topic: str(q.topic) ? q.topic.trim() : '',
        level: level ?? 'medium',
        question,
        options,
        right: typeof right === 'number' ? right : 0,
        why: str(q.why) ? q.why : '',
        star: q.star === true,
        ...(length ? { length } : {}),
        ...(section ? { section } : {}),
        ...(q.dialect === 'tsql' ? { dialect: 'tsql' as const } : {}),
        ...(str(q.answerSql) && q.answerSql.trim() ? { answerSql: q.answerSql } : {}),
      })
    })
  }
  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    pack: {
      id,
      title,
      ...(str(raw.author) && raw.author.trim() ? { author: raw.author.trim() } : {}),
      ...(schema ? { schema } : {}),
      ...(str(raw.setup) && raw.setup.trim() ? { setup: raw.setup } : {}),
      questions,
      unused,
    },
  }
}

/** A file's size checked before it is read (a 2 GB file would hang the tab while it is read as text). */
export const fileTooLarge = (bytes: number): string | null => (bytes > PACK_MAX_BYTES ? `This file is ${(bytes / 1_000_000).toFixed(1)} MB; a question pack is at most 2 MB.` : null)

/** The plan key of question n (1-based) of a pack. */
/**
 * What the lesson header names before the pack's title: "Data Mining" for the phone test of the DM class (its id is `class-dm-…`, made by
 * `dmPhonePack`), "SQL" for every other pack. The links stay `#lesson=sql&plan=…`: phones and QR codes already hold them.
 */
export const packCourseLabel = (packId: string): string => (/^class-dm-/.test(packId) ? 'Data Mining' : 'SQL')

export const packItemKey = (packId: string, n: number): string => `p:${packId}:${n}`

// ------------------------------------------------------------------ the link: `#lesson=sql&pack=<data>`

export const PACK_PARAM = 'pack'

/** The pack's text packed for a link (same codec as `#ddl=` and Flow's share links). */
export const encodePack = (text: string): Promise<string> => packText(text)

/** The pack's text back from a link; a damaged one throws "This pack link is damaged". */
export async function decodePack(data: string): Promise<string> {
  try {
    return await unpackText(data, PACK_MAX_BYTES)
  } catch (e) {
    if (e instanceof TooLarge) throw new Error('The pack in this link is larger than 2 MB.')
    throw new Error('This pack link is damaged (it may have been cut when it was copied).')
  }
}

/** The `pack` data of a lesson address, or null. */
export const packDataFromHash = (hash: string): string | null => /(?:^#|&)pack=([^&]*)/i.exec(hash)?.[1] || null

/** The address without its `pack=` part. */
export const hashWithoutPack = (hash: string): string => {
  const rest = hash.replace(/^#/, '').split('&').filter((p) => p && !/^pack=/i.test(p))
  return rest.length ? '#' + rest.join('&') : ''
}

/** The text a link carries: the pack written again, compact (no file formatting), so the link is as short as it can be. */
export function packLinkText(p: LessonPack): string {
  return JSON.stringify({
    format: PACK_FORMAT,
    version: PACK_VERSION,
    id: p.id,
    title: p.title,
    ...(p.author ? { author: p.author } : {}),
    ...(p.schema ? { schema: p.schema } : {}),
    ...(p.setup ? { setup: p.setup } : {}),
    questions: p.questions.map((q) => ({
      id: q.id,
      ...(q.topic ? { topic: q.topic } : {}),
      level: q.level,
      ...(q.star ? { star: true } : {}),
      ...(q.length ? { length: q.length } : {}),
      ...(q.section ? { section: q.section } : {}),
      ...(q.dialect ? { dialect: q.dialect } : {}),
      ...(q.answerSql ? { answerSql: q.answerSql } : {}),
      question: q.question,
      right: q.right,
      why: q.why,
      options: q.options.map((o) => ({ text: o.text, ...(o.sql ? { sql: o.sql } : {}), ...(o.mssql ? { mssql: o.mssql } : {}), ...(o.mssqlOnly ? { mssqlOnly: true } : {}), why: o.why })),
    })),
  })
}

// ------------------------------------------------------------------ in the plan

/**
 * The plan with its pack items in file order: they keep the places the teacher's ticks gave them among the built-in items, but
 * the pack's questions fill those places in the order of the file.
 */
export function packInFileOrder<T extends { kind: string }>(items: readonly T[], n: (it: T) => number | null): T[] {
  const pack = items.filter((it) => n(it) !== null).sort((a, b) => n(a)! - n(b)!)
  let k = 0
  return items.map((it) => (n(it) !== null ? pack[k++] : it))
}

/** A pack option that changes rows runs inside a transaction that is rolled back, so the class's tables stay as they were. */
export const isWriteSql = (sql: string): boolean => /^\s*(?:insert|update|delete|merge|truncate)\b/i.test(sql.replace(/^(?:\s*(?:--[^\n]*\n|\/\*[\s\S]*?\*\/))*/, ''))

export function rolledBack(sql: string): string {
  return `BEGIN TRANSACTION;\n${sql.trim().replace(/;\s*$/, '')};\nROLLBACK;`
}

/**
 * A plan with a pack open starts on the model slide and ends on the results slide: `s` first and `r` last are added when missing
 * (the teacher can untick them). `max` is the plan's size limit: the slides are only added when they fit.
 */
export function withPackSlides<T extends { kind: string }>(items: readonly T[], s: T, r: T, max: number): T[] {
  let out = [...items]
  if (!out.some((x) => x.kind === 's') && out.length < max) out = [s, ...out]
  if (!out.some((x) => x.kind === 'r') && out.length < max) out = [...out, r]
  return out
}

/** New items go before a results slide that ends the plan, so Results stays the last step; else at the end. */
export function addBeforeResults<T extends { kind: string }>(items: readonly T[], add: readonly T[]): T[] {
  if (items.length > 0 && items[items.length - 1].kind === 'r') return [...items.slice(0, -1), ...add, items[items.length - 1]]
  return [...items, ...add]
}
