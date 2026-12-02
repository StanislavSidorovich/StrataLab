// A stand-in for supabase/0004_homework.sql + 0005_homework_reveal.sql + 0006_homework_ids.sql (set `no0006` for a project without 0006, `no0005` to behave as a project that has run only 0004), written in plain TypeScript with the same rules, so the client can be tested without the
// database (the migration itself is run by the owner; its checks are in the file's header). Used by the unit tests and, bundled by
// esbuild, by the browser check. `fetchFor(server)` is a `fetch` that answers `/rest/v1/rpc/<fn>` calls from it.
type J = unknown
type Obj = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const norm = (s: string) => s.replace(/\s+/g, ' ').toLowerCase().replace(/[\s;]+$/, '').trim()

export class FakeHomeServer {
  tests = new Map<string, { code: string; secret: string; set: string; title: string; createdAt: number; closesAt: number; closed: boolean; key: Obj; scored: string[]; reveal: string }>()
  students = new Map<string, Map<string, { name: string | null; at: number }>>()
  answers = new Map<string, { answer: J; correct: boolean; retries: number; at: number }>() // `${code}|${token}|${q}`
  now = () => Date.now()
  /** set to make every call fail like a lost connection */
  offline = false
  /** a function not in the project (0004 not run) */
  missing = false
  /** 0005 not run: no `reveal` in the status, no home_set_reveal / home_answers_reveal, and home_submit still sends `right` (as 0004 does) */
  no0005 = false
  /** 0006 not run: 4-character student ids and no roster */
  no0006 = false
  calls: { fn: string; args: Obj }[] = []
  browserCap = 500

  private open(t: { closed: boolean; closesAt: number }) {
    return !t.closed && t.closesAt > this.now()
  }

  handle(fn: string, a: Obj): J {
    this.calls.push({ fn, args: a })
    switch (fn) {
      case 'home_create': return this.create(a)
      case 'home_status': return this.status(a)
      case 'home_join': return this.join(a)
      case 'home_submit': return this.submit(a)
      case 'home_stats': return this.stats(a)
      case 'home_close': return this.close(a)
      case 'home_set_reveal': return this.setReveal(a)
      case 'home_answers_reveal': return this.reveal(a)
      default: throw new Error(`no function ${fn}`)
    }
  }

  private create(a: Obj): J {
    const bad = { error: 'bad' }
    const title = String(a.p_title ?? '').trim()
    if (typeof a.p_set !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(a.p_set) || title.length < 1 || title.length > 80) return bad
    const closes = a.p_closes_at ? Date.parse(a.p_closes_at) : this.now() + 30 * 86400_000
    if (!(closes > this.now()) || closes > this.now() + 90 * 86400_000) return bad
    const key = a.p_key
    if (!key || typeof key !== 'object' || Array.isArray(key) || Object.keys(key).length === 0 || Object.keys(key).length > 40) return bad
    for (const [k, v] of Object.entries<Obj>(key)) {
      if (!/^[A-Za-z0-9:_-]{1,40}$/.test(k) || !v || typeof v !== 'object') return bad
      if (v.kind === 'choice') { if (!['A', 'B', 'C', 'D'].includes(v.right)) return bad }
      else if (v.kind === 'tap' || v.kind === 'type') {
        if (!Array.isArray(v.accept) || v.accept.length < 1 || v.accept.length > 3) return bad
        for (const g of v.accept) if (!Array.isArray(g) || g.length < 1 || g.length > 10 || g.some((x: unknown) => typeof x !== 'string' || x.length < 1 || x.length > 30)) return bad
      } else if (v.kind === 'write') { if (!/^[0-9a-f]{64}$/.test(v.hash ?? '')) return bad }
      else return bad
    }
    if (!Array.isArray(a.p_scored) || a.p_scored.some((s: unknown) => typeof s !== 'string' || !(s in key))) return bad
    for (const [c, t] of this.tests) if (t.closesAt < this.now() - 30 * 86400_000) this.tests.delete(c)
    if ([...this.tests.values()].filter((t) => t.createdAt > this.now() - 3600_000).length >= 30) return { error: 'busy' }
    let code = ''
    do code = Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('')
    while (this.tests.has(code))
    const secret = crypto.randomUUID()
    this.tests.set(code, { code, secret, set: a.p_set, title, createdAt: this.now(), closesAt: closes, closed: false, key, scored: a.p_scored, reveal: 'close' })
    return { code, secret }
  }

  private status(a: Obj): J {
    const t = this.tests.get(a.p_code)
    return t ? { title: t.title, set: t.set, closed: !this.open(t), closes_at: new Date(t.closesAt).toISOString(), ...(this.no0005 ? {} : { reveal: t.reveal }) } : null
  }

  private join(a: Obj): J {
    if (!/^[A-Z2-9]{5}$/.test(a.p_code ?? '') || !a.p_token || (a.p_name && String(a.p_name).trim().length > 60)) return { error: 'bad' }
    const t = this.tests.get(a.p_code)
    if (!t) return { error: 'unknown' }
    if (!this.open(t)) return { error: 'closed' }
    const m = this.students.get(a.p_code) ?? new Map()
    this.students.set(a.p_code, m)
    const name = String(a.p_name ?? '').trim() || null
    const have = m.get(a.p_token)
    if (have) { if (name) have.name = name; return { ok: true } }
    if (m.size >= this.browserCap) return { error: 'full' }
    m.set(a.p_token, { name, at: this.now() })
    return { ok: true }
  }

  private correct(key: Obj, ans: J): boolean {
    if (key.kind === 'choice') return ans === key.right
    if (key.kind === 'write') return (ans as Obj).hash === key.hash
    return key.accept.every((g: string[], i: number) => g.some((x) => norm(x) !== '' && norm(x) === norm((ans as string[])[i])))
  }

  private shapeOk(key: Obj, ans: J): boolean {
    if (key.kind === 'choice') return typeof ans === 'string' && ['A', 'B', 'C', 'D'].includes(ans)
    if (key.kind === 'write') { const o = ans as Obj; return !!o && typeof o === 'object' && typeof o.sql === 'string' && o.sql.length <= 4000 && /^[0-9a-f]{64}$/.test(o.hash ?? '') }
    return Array.isArray(ans) && ans.length === key.accept.length && ans.every((x) => typeof x === 'string' && x.length <= 30)
  }

  private submit(a: Obj): J {
    if (!/^[A-Z2-9]{5}$/.test(a.p_code ?? '') || !a.p_token || !/^[A-Za-z0-9:_-]{1,40}$/.test(a.p_q_key ?? '') || a.p_answer == null) return { error: 'bad' }
    const t = this.tests.get(a.p_code)
    if (!t) return { error: 'unknown' }
    if (!this.open(t)) return { error: 'closed' }
    const key = t.key[a.p_q_key]
    if (!key || !this.shapeOk(key, a.p_answer)) return { error: 'bad' }
    const ok = this.correct(key, a.p_answer)
    const right = key.kind === 'choice' ? key.right : key.kind === 'write' ? undefined : key.accept.map((g: string[]) => g[0])
    const m = this.students.get(a.p_code) ?? new Map()
    this.students.set(a.p_code, m)
    if (!m.has(a.p_token)) {
      if (m.size >= this.browserCap) return { error: 'full' }
      m.set(a.p_token, { name: null, at: this.now() })
    }
    const id = `${a.p_code}|${a.p_token}|${a.p_q_key}`
    const old = this.answers.get(id)
    if (!old) {
      this.answers.set(id, { answer: a.p_answer, correct: ok, retries: 0, at: this.now() })
      return { correct: ok, first: true, retries: 0, ...(this.no0005 ? { right } : {}) }
    }
    if (JSON.stringify(old.answer) === JSON.stringify(a.p_answer)) return { correct: old.correct, first: true, retries: old.retries, ...(this.no0005 ? { right } : {}) }
    if (old.retries >= 20) return { error: 'limit' }
    old.retries++
    return { correct: ok, first: false, retries: old.retries, ...(this.no0005 ? { right } : {}) }
  }

  private stats(a: Obj): J {
    const t = this.tests.get(a.p_code)
    if (!t || t.secret !== a.p_secret) return null
    const rows = [...this.answers.entries()].filter(([id]) => id.startsWith(a.p_code + '|')).map(([id, v]) => ({ token: id.split('|')[1], q: id.split('|')[2], ...v }))
    const label = (x: J) => (typeof x === 'string' ? x : Array.isArray(x) ? x.map(norm).join(' | ') : (x as Obj).hash)
    const questions = Object.keys(t.key).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((q) => {
      const r = rows.filter((x) => x.q === q)
      const wrong = new Map<string, { count: number; example: string }>()
      for (const x of r.filter((y) => !y.correct)) {
        const l = label(x.answer)
        const w = wrong.get(l) ?? { count: 0, example: typeof x.answer === 'object' && !Array.isArray(x.answer) ? String((x.answer as Obj).sql).slice(0, 300) : l }
        w.count++
        wrong.set(l, w)
      }
      const sig = r.filter((x) => typeof (x.answer as Obj)?.pasted === 'boolean')
      const times = r.map((x) => Math.max(0, Math.round((x.at - (this.students.get(a.p_code)?.get(x.token)?.at ?? x.at)) / 1000))).sort((p, q2) => p - q2)
      const med = times.length ? (times.length % 2 ? times[(times.length - 1) / 2] : Math.round((times[times.length / 2 - 1] + times[times.length / 2]) / 2)) : null
      return {
        ...(this.no0005 ? {} : { pasted_n: sig.length, pasted: sig.filter((x) => (x.answer as Obj).pasted === true).length, median_s: med }),
        q_key: q, n: r.length, right: r.filter((x) => x.correct).length, share: r.length ? r.filter((x) => x.correct).length / r.length : null,
        top_wrong: [...wrong.entries()].sort((x, y) => y[1].count - x[1].count || (x[0] < y[0] ? -1 : 1)).slice(0, 3).map(([answer, w]) => ({ answer, count: w.count, example: w.example })),
      }
    })
    const per = new Map<string, { scoredN: number; ok: number }>()
    for (const x of rows) {
      const p = per.get(x.token) ?? { scoredN: 0, ok: 0 }
      if (t.scored.includes(x.q)) { p.scoredN++; if (x.correct) p.ok++ }
      per.set(x.token, p)
    }
    const distribution = Array.from({ length: t.scored.length + 1 }, (_, score) => ({ score, students: [...per.values()].filter((p) => p.ok === score).length }))
    const names = this.students.get(a.p_code) ?? new Map()
    return {
      title: t.title, set: t.set, closed: !this.open(t), closes_at: new Date(t.closesAt).toISOString(), students: names.size, started: per.size,
      finished: [...per.values()].filter((p) => p.scoredN === t.scored.length).length, scored: t.scored, questions, distribution,
      ...(this.no0006 ? {} : { roster: [...names.entries()].sort((x, y) => x[1].at - y[1].at || (x[0] < y[0] ? -1 : 1)).map(([token, st]) => ({ name: st.name ?? '', student: token.slice(0, 8), joined: new Date(st.at).toISOString() })) }),
      rows: rows.map((x) => ({ name: names.get(x.token)?.name ?? '', student: x.token.slice(0, this.no0006 ? 4 : 8), q_key: x.q, answer: typeof x.answer === 'object' && !Array.isArray(x.answer) ? (x.answer as Obj).sql : label(x.answer), correct: x.correct, at: new Date(x.at).toISOString(), retries: x.retries, ...(this.no0005 ? {} : { pasted: typeof (x.answer as Obj)?.pasted === 'boolean' ? (x.answer as Obj).pasted : null }) })),
    }
  }

  private setReveal(a: Obj): J {
    if (!/^[A-Z2-9]{5}$/.test(a.p_code ?? '') || !a.p_secret || !['never', 'finish', 'close'].includes(a.p_reveal)) return 'invalid'
    const t = this.tests.get(a.p_code)
    if (!t || t.secret !== a.p_secret) return 'unknown'
    t.reveal = a.p_reveal
    return 'ok'
  }

  private reveal(a: Obj): J {
    if (!/^[A-Z2-9]{5}$/.test(a.p_code ?? '') || !a.p_token) return null
    const t = this.tests.get(a.p_code)
    if (!t) return null
    let ok = false
    if (t.reveal === 'close') ok = !this.open(t)
    else if (t.reveal === 'finish') ok = t.scored.length > 0 && t.scored.every((q: string) => this.answers.has(`${a.p_code}|${a.p_token}|${q}`))
    if (!ok) return { allowed: false, mode: t.reveal }
    const answers: Obj = {}
    for (const [q, k] of Object.entries<Obj>(t.key)) answers[q] = k.kind === 'choice' ? k.right : k.kind === 'write' ? null : k.accept.map((g: string[]) => g[0])
    return { allowed: true, mode: t.reveal, answers }
  }

  private close(a: Obj): J {
    if (!/^[A-Z2-9]{5}$/.test(a.p_code ?? '') || !a.p_secret || typeof a.p_closed !== 'boolean') return 'invalid'
    const t = this.tests.get(a.p_code)
    if (!t || t.secret !== a.p_secret) return 'unknown'
    t.closed = a.p_closed
    return 'ok'
  }
}

/** A `fetch` over a server. `slow` makes the reply wait (a double click lands while the first call is out). */
export function fetchFor(s: FakeHomeServer, slowMs = 0): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    if (s.offline) throw new TypeError('Failed to fetch')
    const fn = String(url).split('/rpc/')[1]
    if (s.missing || (s.no0005 && (fn === 'home_set_reveal' || fn === 'home_answers_reveal'))) return { ok: false, status: 404, json: async () => ({}), text: async () => '{"code":"PGRST202"}' } as unknown as Response
    if (slowMs) await new Promise((r) => setTimeout(r, slowMs))
    const body = s.handle(fn, JSON.parse(String(init?.body ?? '{}')))
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response
  }) as typeof fetch
}
