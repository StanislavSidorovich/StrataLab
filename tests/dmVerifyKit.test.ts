// The "verify the Data Mining bank yourself" kit (notebooks/dm-bank-check.ipynb, public/for-teachers/dm-bank-answers.csv,
// public/for-teachers/dm-bank/) must stay in step with the bank and the scripts. Regenerate with `npm run dm:kit`;
// the notebook itself is run headlessly by `npm run dm:kit-run` (Python, slower, not part of this suite).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { answersCsv, correctAnswer } from '../src/core/answersCsv'

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
const BANKS = ['dm.bank.json', 'dm-figures.bank.json']
const banks = BANKS.map((f) => JSON.parse(read(`src/data/examBanks/${f}`)))
const all = banks.flatMap((b) => b.questions)
const nb = JSON.parse(read('notebooks/dm-bank-check.ipynb'))
const src = (c: { source: string | string[] }) => (Array.isArray(c.source) ? c.source.join('') : c.source)

describe('Data Mining check notebook', () => {
  it('expects the counts the bank has now (the pass/fail logic hard-codes none)', () => {
    expect(nb.metadata.quaera.expected).toEqual({ text: banks[0].questions.length, figure: banks[1].questions.length, calc: all.filter((q: { calc?: boolean }) => q.calc).length })
    const first = src(nb.cells[0])
    const { text, figure, calc } = nb.metadata.quaera.expected
    expect(first).toContain(`${text} text questions, ${figure} figure questions, ${calc} calculation questions`)
    const logic = nb.cells.filter((c: { cell_type: string; metadata: { quaera_source?: string } }) => c.cell_type === 'code' && !c.metadata.quaera_source).map(src).join('\n')
    expect(logic).not.toMatch(new RegExp(`\\b(${text}|${figure}|${calc})\\b`))
  })

  it('embeds the current scripts, byte for byte', () => {
    for (const [file, hash] of Object.entries(nb.metadata.quaera.sources as Record<string, string>)) {
      expect(createHash('sha256').update(read(file).replace(/\n+$/, '')).digest('hex'), `${file} changed: run npm run dm:kit`).toBe(hash)
    }
    const cells = nb.cells.filter((c: { metadata: { quaera_source?: string } }) => c.metadata.quaera_source)
    expect(cells.length).toBe(Object.keys(nb.metadata.quaera.sources).length)
    for (const c of cells) {
      const body = src(c).replace(/^%%writefile [^\n]*\n/, '')
      expect(body, c.metadata.quaera_source).toBe(read(c.metadata.quaera_source).replace(/\n+$/, ''))
    }
  })

  it('has no stored outputs and a markdown cell before every code cell group', () => {
    for (const c of nb.cells) if (c.cell_type === 'code') expect(c.outputs).toEqual([])
    expect(nb.cells[0].cell_type).toBe('markdown')
    nb.cells.forEach((c: { cell_type: string }, i: number) => {
      if (c.cell_type === 'code' && i > 0 && nb.cells[i - 1].cell_type === 'code') expect(nb.cells[i - 1].metadata.quaera_source, `cell ${i}`).toBeTruthy()
    })
  })

  it('serves the fallback copies of the banks unchanged', () => {
    for (const f of BANKS) expect(read(`public/for-teachers/dm-bank/${f}`)).toBe(read(`src/data/examBanks/${f}`))
  })
})

describe('Data Mining answer key CSV', () => {
  // git may turn the CRLF of the file into LF (autocrlf); both are valid CSV, so compare with line ends normalised
  const eol = (t: string) => t.replace(/\r\n/g, '\n')
  const csv = eol(readFileSync('public/for-teachers/dm-bank-answers.csv', 'utf8'))
  it('is the generated file, UTF-8 with BOM and `;` separators', () => {
    expect(csv).toBe(eol(answersCsv(banks)))
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.split('\n')[0]).toBe('\uFEFFid;topic;type;level;calc;stem;correct_answer;source')
  })
  it('has one row per question and parses back (quotes, semicolons, line breaks, Greek)', () => {
    const rows: string[][] = []
    let row: string[] = [], f = '', q = false
    const body = csv.slice(1)
    for (let i = 0; i < body.length; i++) {
      const c = body[i]
      if (q) { if (c === '"' && body[i + 1] === '"') { f += '"'; i++ } else if (c === '"') q = false; else f += c }
      else if (c === '"') q = true
      else if (c === ';') { row.push(f); f = '' }
      else if (c === '\r') { /* with \n */ }
      else if (c === '\n') { row.push(f); rows.push(row); row = []; f = '' }
      else f += c
    }
    expect(rows.length).toBe(all.length + 1)
    expect(new Set(rows.map((r) => r.length))).toEqual(new Set([8]))
    all.forEach((qn: Parameters<typeof correctAnswer>[0], i: number) => expect(rows[i + 1][6]).toBe(correctAnswer(qn)))
    expect(/[\u0370-\u03ff]/.test(csv)).toBe(all.some((x: { stem: string }) => /[\u0370-\u03ff]/.test(x.stem)))
  })
  it('quotes risky fields', () => {
    const b = { questions: [{ id: 'x', topic: 't', kind: 'tf' as const, stem: '=SUM(A1); "q"\nline', answer: true, sourceRef: 'a;b' }] }
    expect(answersCsv([b])).toBe('\uFEFFid;topic;type;level;calc;stem;correct_answer;source\r\nx;t;tf;;;" =SUM(A1); ""q""\nline";True;"a;b"\r\n')
  })
})
