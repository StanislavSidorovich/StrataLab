// The Data Mining calculation generators (src/core/dmGen.ts): each solution is recomputed here from the printed task (its table and
// statement, not the builder's own data) with a different formulation, over many seeds; the cards' own worked examples are
// reproduced exactly; degenerate data is rejected; answers are read the way the page promises.
import { describe, expect, it } from 'vitest'
import { GENERATORS, checkField, fix, generate, generatorsForTopic, parseAnswer, solveAssoc, solveLie, solveMeanImpute, solveNn, solveScaling, solveSom, type GenProblem } from '../src/core/dmGen'

const SEEDS = Array.from({ length: 1500 }, (_, i) => i + 1)
const get = (p: GenProblem, id: string) => p.fields.find((f) => f.id === id)!.answer
const num = (s: string | number) => Number(s)
const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 9)

describe('every generator, many seeds', () => {
  for (const g of GENERATORS) {
    it(`${g.id}: always yields a task, the same one for the same seed, a different one for another`, () => {
      const seen = new Set<string>()
      for (const s of SEEDS) {
        const a = generate(g.id, s)
        expect(a, `seed ${s}`).not.toBeNull()
        expect(JSON.stringify(generate(g.id, s)!.problem)).toBe(JSON.stringify(a!.problem))
        seen.add(JSON.stringify([a!.problem.statement, a!.problem.tables]))
        for (const f of a!.problem.fields) expect(Number.isFinite(f.answer)).toBe(true)
        expect(a!.problem.steps.length).toBeGreaterThan(1)
      }
      expect(seen.size).toBeGreaterThan(SEEDS.length * 0.9)
    })
  }
  it('has a topic for each generator and links topics both ways', () => {
    expect(generatorsForTopic('prep-08').map((g) => g.id)).toEqual(['scaling'])
    expect(generatorsForTopic('assoc-04').map((g) => g.id)).toEqual(['assoc-rule'])
    expect(generatorsForTopic('prep-05').map((g) => g.id)).toEqual(['impute-mean', 'impute-1nn'])
    expect(generatorsForTopic('nope')).toEqual([])
  })
})

describe('scaling', () => {
  it('matches an independent computation', () => {
    for (const s of SEEDS) {
      const p = generate('scaling', s)!.problem
      const rows = p.tables[0].rows
      const v = rows.map((r) => num(r[1]))
      const who = p.fields[0].label.replace('z-score of ', '')
      const x = v[rows.findIndex((r) => r[0] === who)]
      const n = v.length
      const mean = v.reduce((a, b) => a + b) / n
      const s2 = (v.reduce((a, b) => a + b * b, 0) - n * mean * mean) / (n - 1)
      near(get(p, 'z'), (x - mean) / Math.sqrt(s2))
      near(get(p, 'mm'), (x - Math.min(...v)) / (Math.max(...v) - Math.min(...v)))
      expect(Math.max(...v)).toBeGreaterThan(Math.min(...v))
    }
  })
  it('reproduces card prep-08: [6, 6, 10, 14, 14]', () => {
    const base = { what: 'x', unit: 'u', labels: ['a', 'b', 'c', 'd', 'e'], values: [6, 6, 10, 14, 14] }
    const at10 = solveScaling({ ...base, target: 2 })!
    expect(get(at10, 'z')).toBe(0)
    expect(get(at10, 'mm')).toBe(0.5)
    const at14 = solveScaling({ ...base, target: 4 })!
    expect(get(at14, 'z')).toBe(1)
    expect(get(at14, 'mm')).toBe(1)
    expect(at14.steps[1].lines.join(' ')).toContain('s = √(64 / 4) = √16 = 4')
  })
  it('reproduces bank questions: sample std, negative z', () => {
    const p = solveScaling({ what: 'x', unit: 'u', labels: ['C1', 'C2', 'C3', 'C4', 'C5'], values: [14, 18, 22, 22, 24], target: 0 })!
    expect(get(p, 'z')).toBe(-1.5)
    expect(fix(get(p, 'z'), 2)).toBe('-1.50')
  })
  it('rejects a column with no spread', () => expect(solveScaling({ what: 'x', unit: 'u', labels: ['a', 'b', 'c'], values: [7, 7, 7], target: 0 })).toBeNull())
})

describe('association rule', () => {
  it('matches an independent computation', () => {
    for (const s of SEEDS) {
      const p = generate('assoc-rule', s)!.problem
      const m = /Support\(\{(.+)\} → \{(.+)\}\)/.exec(p.fields[0].label)!
      const bs = p.tables[0].rows.map((r) => new Set(String(r[1]).split(', ')))
      const c = (f: (b: Set<string>) => boolean) => bs.filter(f).length
      const n = bs.length
      const cx = c((b) => b.has(m[1]))
      const cy = c((b) => b.has(m[2]))
      const cxy = c((b) => b.has(m[1]) && b.has(m[2]))
      expect(cxy).toBeGreaterThan(0)
      near(get(p, 'support'), cxy / n)
      near(get(p, 'confidence'), cxy / cx)
      near(get(p, 'lift'), (cxy * n) / (cx * cy)) // lift = P(XY) / (P(X) P(Y))
    }
  })
  const make = (n: number, both: number, xOnly: number, yOnly: number) => {
    const b: string[][] = []
    for (let i = 0; i < n; i++) b.push(i < both ? ['X', 'Y'] : i < both + xOnly ? ['X'] : i < both + xOnly + yOnly ? ['Y'] : ['Z'])
    return b
  }
  it('reproduces card assoc-04: Milk 400, Bread 800, both 300 of 1000', () => {
    const p = solveAssoc({ baskets: make(1000, 300, 100, 500), x: 'X', y: 'Y' })!
    expect(get(p, 'support')).toBe(0.3)
    expect(get(p, 'confidence')).toBe(0.75)
    near(get(p, 'lift'), 0.9375)
    expect(fix(get(p, 'lift'), 2)).toBe('0.94')
  })
  it('reproduces card assoc-03 and assoc-02: 200 / 100 / 50 of 1000', () => {
    const p = solveAssoc({ baskets: make(1000, 50, 150, 50), x: 'X', y: 'Y' })!
    expect(get(p, 'confidence')).toBe(0.25)
    expect(get(p, 'support')).toBe(0.05)
    const r = solveAssoc({ baskets: make(1000, 50, 150, 50), x: 'Y', y: 'X' })!
    expect(get(r, 'confidence')).toBe(0.5)
  })
  it('rejects zero support, an item never bought, and Y in every basket', () => {
    expect(solveAssoc({ baskets: [['X'], ['Y'], ['Z']], x: 'X', y: 'Y' })).toBeNull()
    expect(solveAssoc({ baskets: [['X'], ['Y']], x: 'W', y: 'Y' })).toBeNull()
    expect(solveAssoc({ baskets: [['X', 'Y'], ['Y']], x: 'X', y: 'Y' })).toBeNull()
  })
})

describe('SOM', () => {
  it('matches an independent computation', () => {
    for (const s of SEEDS) {
      const p = generate('som-update', s)!.problem
      const w = p.tables[0].rows.map((r) => [num(r[1]), num(r[2])])
      const st = p.statement.join(' ')
      const x = /x = \[(\d+), (\d+)\]/.exec(st)!.slice(1).map(Number)
      const alpha = Number(/α = (\d+(?:\.\d+)?)/.exec(st)![1])
      const hn = Number(/h = ([\d.]+) for N(\d)/.exec(st)![1])
      const nbAt = Number(/h = ([\d.]+) for N(\d)/.exec(st)![2]) - 1
      const dist = w.map((wi) => Math.hypot(x[0] - wi[0], x[1] - wi[1]))
      const best = Math.min(...dist)
      expect(dist.filter((d) => Math.abs(d - best) < 1e-9)).toHaveLength(1)
      const c = dist.indexOf(best)
      expect(get(p, 'bmu')).toBe(c + 1)
      near(get(p, 'c1'), w[c][0] * (1 - alpha) + alpha * x[0])
      near(get(p, 'c2'), w[c][1] * (1 - alpha) + alpha * x[1])
      near(get(p, 'n1'), w[nbAt][0] * (1 - alpha * hn) + alpha * hn * x[0])
      near(get(p, 'n2'), w[nbAt][1] * (1 - alpha * hn) + alpha * hn * x[1])
      expect(nbAt).not.toBe(c)
    }
  })
  it('reproduces card som-02: w1 = [1, 2], w2 = [5, 5], x = [2, 4], α = 0.5', () => {
    const p = solveSom({ w: [[1, 2], [5, 5]], x: [2, 4], alpha: 0.5, neighbour: 0, neighbourAt: 1 })!
    expect(get(p, 'bmu')).toBe(1)
    expect(get(p, 'c1')).toBe(1.5)
    expect(get(p, 'c2')).toBe(3)
    expect([get(p, 'n1'), get(p, 'n2')]).toEqual([5, 5])
    expect(p.steps[0].lines.join(' ')).toContain('√5 = 2.236068')
  })
  it('reproduces bank dm-som-02-005: neighbour N2 with h = 0.25, α = 0.6', () => {
    const p = solveSom({ w: [[0.2, 0.7], [0.6, 0.4], [0.9, 0.1]].map((a) => a.slice(0, 2)), x: [0.2, 0.8], alpha: 0.6, neighbour: 0.25, neighbourAt: 1 })!
    expect(get(p, 'bmu')).toBe(1)
    near(get(p, 'n1'), 0.54)
    near(get(p, 'n2'), 0.46)
  })
  it('rejects a tie for the BMU, an input on the BMU, and a BMU named as the neighbour', () => {
    expect(solveSom({ w: [[0, 0], [2, 0], [9, 9]], x: [1, 0], alpha: 0.5, neighbour: 0.5, neighbourAt: 2 })).toBeNull()
    expect(solveSom({ w: [[3, 3], [9, 9]], x: [3, 3], alpha: 0.5, neighbour: 0.5, neighbourAt: 1 })).toBeNull()
    expect(solveSom({ w: [[3, 4], [9, 9]], x: [3, 3], alpha: 0.5, neighbour: 0.5, neighbourAt: 0 })).toBeNull()
  })
})

describe('Lie Factor', () => {
  it('matches an independent computation', () => {
    for (const s of SEEDS) {
      const p = generate('lie-factor', s)!.problem
      const [vo, vn, so, sn] = (/from ([\d.]+) to ([\d.]+)\. .* from ([\d.]+) \w+ to ([\d.]+)/.exec(p.statement[0]) ?? []).slice(1).map(Number)
      expect(vn).not.toBe(vo)
      near(get(p, 'lf'), (sn / so - 1) / (vn / vo - 1))
    }
  })
  it('reproduces card vis-12 (100 → 150, 2.0 → 5.0 = 3.0) and bank vis-12-002 (0.67)', () => {
    const p = solveLie({ what: 'Sales', unit: 'cm', valueOld: 100, valueNew: 150, sizeOld: 2, sizeNew: 5 })!
    expect(get(p, 'lf')).toBe(3)
    expect(p.steps[2].lines.join(' ')).toContain('exaggerates')
    expect(fix(get(solveLie({ what: 'x', unit: 'cm²', valueOld: 400, valueNew: 600, sizeOld: 12, sizeNew: 16 })!, 'lf'), 2)).toBe('0.67')
  })
  it('a shrinking value with a shrinking bar is positive; the fair band is named', () => {
    const p = solveLie({ what: 'x', unit: 'cm', valueOld: 200, valueNew: 100, sizeOld: 4, sizeNew: 2 })!
    expect(get(p, 'lf')).toBe(1)
    expect(p.steps[2].lines.join(' ')).toContain('acceptable')
  })
  it('rejects no change in the data and a zero start', () => {
    expect(solveLie({ what: 'x', unit: 'cm', valueOld: 50, valueNew: 50, sizeOld: 2, sizeNew: 3 })).toBeNull()
    expect(solveLie({ what: 'x', unit: 'cm', valueOld: 0, valueNew: 50, sizeOld: 2, sizeNew: 3 })).toBeNull()
  })
})

describe('imputation', () => {
  it('conditional mean matches an independent computation', () => {
    for (const s of SEEDS) {
      const p = generate('impute-mean', s)!.problem
      const rows = p.tables[0].rows
      const miss = rows.find((r) => r[2] === 'missing')!
      const obs = rows.filter((r) => r[2] !== 'missing')
      const grp = obs.filter((r) => r[1] === miss[1]).map((r) => num(r[2]))
      expect(grp.length).toBeGreaterThan(0)
      near(get(p, 'cond'), grp.reduce((a, b) => a + b) / grp.length)
      near(get(p, 'global'), obs.reduce((a, r) => a + num(r[2]), 0) / obs.length)
      expect(Math.abs(get(p, 'cond') - get(p, 'global'))).toBeGreaterThan(1e-9)
    }
  })
  it('reproduces card prep-05: Android 2000, 3000, missing; iOS 5000', () => {
    const p = solveMeanImpute({ what: 'x', groupName: 'OS', valueName: 'Revenue', rows: [{ id: 'A', group: 'Android', value: 2000 }, { id: 'B', group: 'Android', value: 3000 }, { id: 'C', group: 'Android', value: null }, { id: 'D', group: 'iOS', value: 5000 }] })!
    expect(get(p, 'cond')).toBe(2500)
    expect(fix(get(p, 'global'), 2)).toBe('3333.33')
  })
  it('rejects a group with nothing observed, and a conditional mean equal to the global mean', () => {
    expect(solveMeanImpute({ what: 'x', groupName: 'g', valueName: 'v', rows: [{ id: 'A', group: 'a', value: null }, { id: 'B', group: 'b', value: 4 }] })).toBeNull()
    expect(solveMeanImpute({ what: 'x', groupName: 'g', valueName: 'v', rows: [{ id: 'A', group: 'a', value: null }, { id: 'B', group: 'a', value: 4 }, { id: 'C', group: 'b', value: 4 }] })).toBeNull()
  })
  it('1-NN matches an independent computation', () => {
    for (const s of SEEDS) {
      const p = generate('impute-1nn', s)!.problem
      const rows = p.tables[0].rows
      const q = rows[rows.length - 1]
      const cand = rows.slice(0, -1).map((r) => ({ d: Math.hypot(num(r[1]) - num(q[1]), num(r[2]) - num(q[2])), v: num(r[3]) }))
      const sorted = [...cand].sort((a, b) => a.d - b.d)
      expect(sorted[1].d - sorted[0].d).toBeGreaterThan(1e-9)
      expect(sorted[0].d).toBeGreaterThan(0)
      near(get(p, 'dist'), sorted[0].d)
      expect(get(p, 'value')).toBe(sorted[0].v)
    }
  })
  it('reproduces bank dm-sup-03-001: Rita (14, 15) → Diogo, 16', () => {
    const rows = [['Ana', 17, 13, 15], ['Bruno', 11, 12, 13], ['Carla', 16, 17, 18], ['Diogo', 13, 15, 16], ['Tiago', 10, 14, 11]].map(([id, a, b, v]) => ({ id: id as string, f: [a, b] as [number, number], value: v as number }))
    const p = solveNn({ what: 'x', featureNames: ['Quiz', 'Lab'], valueName: 'Project', rows, query: { id: 'Rita', f: [14, 15] } })!
    expect(get(p, 'value')).toBe(16)
    expect(get(p, 'dist')).toBe(1)
  })
  it('1-NN rejects a tie and a zero distance', () => {
    const rows = [{ id: 'a', f: [0, 0] as [number, number], value: 1 }, { id: 'b', f: [2, 0] as [number, number], value: 2 }, { id: 'c', f: [9, 9] as [number, number], value: 3 }]
    expect(solveNn({ what: 'x', featureNames: ['p', 'q'], valueName: 'v', rows, query: { id: 'm', f: [1, 0] } })).toBeNull()
    expect(solveNn({ what: 'x', featureNames: ['p', 'q'], valueName: 'v', rows, query: { id: 'm', f: [0, 0] } })).toBeNull()
  })
})

describe('rejection happens in the real generators', () => {
  it('some seeds draw again (degenerate data was dropped), and every task still comes out', () => {
    const redrawn = (id: string) => SEEDS.filter((s) => generate(id, s)!.rejected > 0).length
    for (const id of ['assoc-rule', 'som-update', 'impute-mean', 'impute-1nn']) expect(redrawn(id), id).toBeGreaterThan(0)
  })
})

describe('reading the answer', () => {
  it('accepts comma decimals, spaces, a real minus sign and a plus', () => {
    expect(parseAnswer('12,50')).toBe(12.5)
    expect(parseAnswer(' 12.5 ')).toBe(12.5)
    expect(parseAnswer('−1,5')).toBe(-1.5)
    expect(parseAnswer('1 234,5')).toBe(1234.5)
    expect(parseAnswer('+.5')).toBe(0.5)
    expect(parseAnswer('3.')).toBe(3)
  })
  it('refuses what is not one number', () => {
    for (const bad of ['', 'abc', '1,2,3', '1,234.5', '1.2.3', '--1', '1e3', '0,5%']) expect(parseAnswer(bad), bad).toBeNull()
  })
  const f = (answer: number, decimals = 2) => ({ id: 'a', label: 'a', answer, decimals })
  it('is right within half a unit of the last asked decimal', () => {
    expect(checkField(f(1 / 3), '0,33')).toBe('right')
    expect(checkField(f(1 / 3), '0.338')).toBe('right') // 0.0047 away
    expect(checkField(f(1 / 3), '0.34')).toBe('wrong') // 0.0067 away
  })
  it('wrong, empty and not-a-number are told apart; whole-number fields need the exact number', () => {
    expect(checkField(f(1 / 3), '0.3')).toBe('wrong')
    expect(checkField(f(1 / 3), '  ')).toBe('empty')
    expect(checkField(f(1 / 3), 'x')).toBe('nan')
    expect(checkField(f(-1.5), '-1,5')).toBe('right')
    expect(checkField(f(3, 0), '3')).toBe('right')
    expect(checkField(f(3, 0), '3.4')).toBe('wrong')
  })
  it('rounds half up once, at the end', () => {
    expect(fix(0.375, 2)).toBe('0.38')
    expect(fix(2.675, 2)).toBe('2.68')
    expect(fix(-0.001, 2)).toBe('0.00')
    expect(fix(-1.5, 2)).toBe('-1.50')
  })
})
