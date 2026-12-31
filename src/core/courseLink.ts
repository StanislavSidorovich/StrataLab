// The address of a course study page: `#course=dm`, and on a topic `&topic=<topic id>` (`#course=dm&topic=kmeans-01`), and `&q=<n>` for the n-th question of that topic.
// The topic id is a bank topic id of that course (src/data/examBanks/<course>.bank.json). `dm` has the full study page;
// `bpm`, `dg` and `bi` have "Theory in short" (`#course=bpm&theory=<chapter>&tab=<tab>`, `#course=bpm` = its start) and short tests:
// the list (`&tests=1`), a chapter's or a topic's test (`&test=<chapter or topic id>`) and "My mistakes" (`&mistakes=1`).
// `bi` also has "Build the pipeline" (`&build=1`, `&level=<n>`, src/core/biPipeline.ts).
export interface CourseRoute {
  course: string
  /** null: the list of parts */
  topic: string | null
  /** 1-based question number inside the topic; null: where the learner left off */
  q: number | null
  /** a calculation generator page: `all` (the list) or a generator id; topic and q are null then */
  gen: string | null
  /** the generator's (or a test's) seed (1 to 9 digits); null: a new one is drawn (a test: set 1) */
  seed: number | null
  /** a test: a chapter id, a topic id, `mix` or `pick` (the chooser of chapters); only set on a test address */
  test?: string
  /** the chapters of a `mix` */
  parts?: string[]
  /** a chapter's overview (`&chapter=prep`), shown before its first topic */
  chapter?: string
  /** the Code tab of this chapter (`&code=prep`), and its task, 1-based (`&t=3`) */
  code?: string
  t?: number | null
  /** the Whole project chapter: a stage id (`&project=clean`); `t` is its task (src/core/dmProject.ts) */
  project?: string
  /**
   * The short address of the same path, `#project=dm` (`&stage=<id>&t=<n>`): the project's own entry point. With no `stage` it is
   * the project's home (its head and the stage list); a `stage` that is not one of the six still opens the project, at stage 1
   * (the page resolves it: this file does not know the stages). `project` holds the stage id then, when there is one.
   */
  projectHome?: boolean
  /** on a project stage: the topic the learner came from (`&from=prep-05`), for the way back */
  from?: string
  /** the number of questions of a `mix` */
  n?: number | null
  /** "My mistakes" (`&mistakes=1`, src/core/dmMistakes.ts), and the question on screen there (`&at=<question id>`) */
  mistakes?: boolean
  at?: string
  /** "Exam sprint" (`&sprint=1`, src/core/sprint.ts); `print`: its sheet for that many minutes (`&print=45`) */
  sprint?: boolean
  print?: number
  /** "Theory in short" (`&theory=<chapter id>`, `1` = the start, `&tab=<tab id>`, src/core/dmShort.ts) */
  theory?: string
  tab?: string
  /** the list of short tests of a theory course (`&tests=1`) */
  tests?: boolean
  /** "Build the pipeline" of Business Intelligence (`&build=1`); `level` 1 to 3, else the page picks one */
  build?: boolean
  level?: number
}

export const COURSE_PAGES = ['dm']
/** Courses whose page is "Theory in short" with its short tests (BPM, Data Governance, Business Intelligence; src/ui/CourseTheory.tsx). */
export const THEORY_COURSES = ['bpm', 'dg', 'bi']

export function courseFromHash(hash: string): CourseRoute | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  // `#project=dm[&stage=<id>][&t=<n>]`: the project path on its own. `course=` wins when both are there (the long form is older).
  if (!p.has('course') && COURSE_PAGES.includes((p.get('project') ?? '').toLowerCase())) {
    const course = (p.get('project') ?? '').toLowerCase()
    const st = (p.get('stage') ?? '').toLowerCase()
    const at = /^[1-9][0-9]{0,2}$/.test(p.get('t') ?? '') ? Number(p.get('t')) : null
    return { course, topic: null, q: null, gen: null, seed: null, projectHome: true, ...(/^[a-z]{1,20}$/.test(st) ? { project: st, t: at } : st ? { project: 'unknown', t: null } : {}) }
  }
  const course = p.get('course')?.toLowerCase() ?? ''
  if (THEORY_COURSES.includes(course)) {
    // every address of the course is its theory; a value that cannot be an id stays an address: the section says so
    const word = (v: string) => (/^[a-z0-9-]{1,20}$/.test(v) ? v : 'unknown')
    const tab = p.get('tab')
    // `&sprint=1`, as in Data Mining, is the "Exam sprint" page; `&print=45` its print view
    const theory = p.get('sprint') === '1' && !p.has('theory') ? 'sprint' : p.get('theory')
    const print = theory === 'sprint' && /^(30|45|60)$/.test(p.get('print') ?? '') ? { print: Number(p.get('print')) } : {}
    // `theory=` wins: an address of the theory stays one whatever else it carries
    if (theory === null) {
      const none = { course, topic: null, q: null, gen: null, seed: null }
      if (course === 'bi' && p.get('build') === '1') {
        const level = /^[1-3]$/.test(p.get('level') ?? '') ? { level: Number(p.get('level')) } : {}
        return { ...none, build: true, ...level }
      }
      if (p.get('mistakes') === '1') return { ...none, mistakes: true }
      const test = p.get('test') ?? ''
      if (/^[a-z0-9-]{1,40}$/.test(test)) return { ...none, test }
      if (p.get('tests') === '1') return { ...none, tests: true }
    }
    return { course, topic: null, q: null, gen: null, seed: null, theory: word(theory ?? '1'), ...(tab ? { tab: word(tab) } : {}), ...print }
  }
  if (!COURSE_PAGES.includes(course)) return null
  const topic = p.get('topic') ?? ''
  const q = /^[1-9][0-9]{0,2}$/.test(p.get('q') ?? '') ? Number(p.get('q')) : null
  const okTopic = /^[a-z0-9-]{1,40}$/i.test(topic) ? topic : null
  const theory = p.get('theory')
  if (theory !== null) {
    // a value that cannot be an id stays a theory address: the section says that there is no such chapter or tab
    const word = (v: string) => (/^[a-z0-9-]{1,20}$/.test(v) ? v : 'unknown')
    const tab = p.get('tab')
    return { course, topic: null, q: null, gen: null, seed: null, theory: word(theory), ...(tab ? { tab: word(tab) } : {}) }
  }
  if (p.get('sprint') === '1') {
    const pr = /^(30|45|60)$/.test(p.get('print') ?? '') ? Number(p.get('print')) : null
    return { course, topic: null, q: null, gen: null, seed: null, sprint: true, ...(pr ? { print: pr } : {}) }
  }
  if (p.get('mistakes') === '1') {
    const at = p.get('at') ?? ''
    return { course, topic: null, q: null, gen: null, seed: null, mistakes: true, ...(/^[a-z0-9-]{1,60}$/i.test(at) ? { at } : {}) }
  }
  const pj = p.get('project') ?? ''
  if (/^[a-z]{1,20}$/.test(pj)) {
    const at = /^[1-9][0-9]{0,2}$/.test(p.get('t') ?? '') ? Number(p.get('t')) : null
    const from = p.get('from') ?? ''
    return { course, topic: null, q: null, gen: null, seed: null, project: pj, t: at, ...(/^[a-z0-9-]{1,40}$/.test(from) ? { from } : {}) }
  }
  const c = p.get('code') ?? ''
  if (/^[a-z]{1,20}$/.test(c)) {
    const at = /^[1-9][0-9]{0,2}$/.test(p.get('t') ?? '') ? Number(p.get('t')) : null
    return { course, topic: okTopic, q: null, gen: null, seed: null, code: c, t: at }
  }
  const g = p.get('gen') ?? ''
  const gen = /^[a-z0-9-]{1,30}$/i.test(g) ? g.toLowerCase() : null
  const sd = /^[0-9]{1,9}$/.test(p.get('seed') ?? '') ? Number(p.get('seed')) : null
  const t = p.get('test') ?? ''
  if (/^[a-z0-9-]{1,40}$/i.test(t)) {
    const parts = [...new Set((p.get('parts') ?? '').split(',').filter((x) => /^[a-z]{1,20}$/.test(x)))]
    const n = /^[1-9][0-9]{0,2}$/.test(p.get('n') ?? '') ? Number(p.get('n')) : null
    return { course, topic: null, q: null, gen: null, seed: sd || null, test: t, ...(t === 'mix' || t === 'pick' ? { parts, n } : {}) }
  }
  const ch = p.get('chapter') ?? ''
  if (!gen && !topic && /^[a-z]{1,20}$/.test(ch)) return { course, topic: null, q: null, gen: null, seed: null, chapter: ch }
  // `&topic=<id>&gen=<id>`: the calculation as a task of that topic's page
  if (gen) return { course, topic: gen === 'all' ? null : okTopic, q: null, gen, seed: gen === 'all' || !sd ? null : sd }
  return { course, topic: okTopic, q: okTopic ? q : null, gen: null, seed: null }
}

export function courseHash(r: { course: string; topic?: string | null; q?: number | null; gen?: string | null; seed?: number | null; test?: string | null; parts?: readonly string[] | null; n?: number | null; code?: string | null; t?: number | null; project?: string | null; projectHome?: boolean; from?: string | null; chapter?: string | null; sprint?: boolean; print?: number | null; theory?: string | null; tab?: string | null; tests?: boolean; mistakes?: boolean; build?: boolean; level?: number | null }): string {
  const p = new URLSearchParams()
  p.set('course', r.course)
  if (r.theory) {
    p.set('theory', r.theory)
    if (r.tab) p.set('tab', r.tab)
    if (r.print) p.set('print', String(r.print))
    return '#' + p.toString()
  }
  if (r.build) {
    p.set('build', '1')
    if (r.level) p.set('level', String(r.level))
    return '#' + p.toString()
  }
  if (r.tests || r.mistakes) {
    p.set(r.mistakes ? 'mistakes' : 'tests', '1')
    return '#' + p.toString()
  }
  if (r.sprint) {
    p.set('sprint', '1')
    if (r.print) p.set('print', String(r.print))
    return '#' + p.toString()
  }
  if (r.test) {
    p.set('test', r.test)
    if (r.parts?.length) p.set('parts', r.parts.join(','))
    if (r.n) p.set('n', String(Math.floor(r.n)))
    if (r.seed) p.set('seed', String(Math.floor(r.seed)))
    return '#' + p.toString().replace(/%2C/g, ',')
  }
  if (r.projectHome && !r.project) return '#project=' + r.course
  if (r.project) {
    p.set('project', r.project)
    if (r.t && r.t > 0) p.set('t', String(Math.floor(r.t)))
    if (r.from) p.set('from', r.from)
    return '#' + p.toString()
  }
  if (r.code) {
    if (r.topic) p.set('topic', r.topic)
    p.set('code', r.code)
    if (r.t && r.t > 0) p.set('t', String(Math.floor(r.t)))
    return '#' + p.toString()
  }
  if (r.gen) {
    if (r.topic && r.gen !== 'all') p.set('topic', r.topic)
    p.set('gen', r.gen)
    if (r.seed && r.gen !== 'all') p.set('seed', String(Math.floor(r.seed)))
    return '#' + p.toString()
  }
  if (r.chapter && !r.topic) p.set('chapter', r.chapter)
  if (r.topic) p.set('topic', r.topic)
  if (r.topic && r.q && r.q > 0) p.set('q', String(Math.floor(r.q)))
  return '#' + p.toString()
}
