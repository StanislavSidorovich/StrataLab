// Calculation generators for the Data Mining course page (`#course=dm&gen=<id>&seed=<n>`): the same kind of task with new numbers from a
// seed, the answer typed by the learner, then a worked solution (formula, numbers put in, every intermediate value). Pure TypeScript.
//
// Conventions (from the course cards, src/data/dmCards, checked in research/exam-bank/out/dm-cards-calc-check.py):
//  - z-score uses the SAMPLE standard deviation (n - 1) (card prep-08); min-max is (v - min) / (max - min).
//  - support = frq(X, Y) / n, confidence = frq(X, Y) / frq(X), expected confidence = frq(Y) / n, lift = confidence / expected (assoc-02..04).
//  - SOM: d_i = ||x - w_i||, BMU = nearest, w_i(t+1) = w_i + alpha * h * (x - w_i), h = 1 for the BMU (som-02).
//  - Lie factor = ((size_new - size_old) / size_old) / ((value_new - value_old) / value_old), fair range [0.95, 1.05] (vis-12).
//  - Imputation: conditional mean = mean of the observed values in the same group; 1-NN = the value of the nearest complete row by Euclidean distance (prep-05, sup-03).
// Rounding is done once, in the last line of each answer; every step before it works on the unrounded number.
import { hashString, mulberry32 } from './examBank'

export interface GenField {
  id: string
  label: string
  /** the exact value, unrounded */
  answer: number
  /** decimals asked for; 0 = a whole number that must match exactly */
  decimals: number
}
export interface GenTable {
  caption?: string
  columns: string[]
  rows: (string | number)[][]
}
export interface GenStep {
  title: string
  lines: string[]
}
export interface GenProblem {
  statement: string[]
  tables: GenTable[]
  fields: GenField[]
  steps: GenStep[]
}
export interface Generator {
  id: string
  title: string
  summary: string
  /** the bank topics whose page links to this generator */
  topics: string[]
  build: (rng: () => number) => GenProblem | null
}

// ------------------------------------------------------------------ numbers

/** Round half up at `d` decimals, written as text (`-0` becomes `0`). */
export function fix(x: number, d: number): string {
  const p = 10 ** d
  const v = Math.sign(x) * Math.round(Math.abs(x) * p + 1e-9) / p
  return (v === 0 ? 0 : v).toFixed(d)
}
/** An unrounded value for a step: up to 6 decimals, no trailing zeros. */
export function show(x: number): string {
  const s = String(Number(x.toFixed(6)))
  return s === '-0' ? '0' : s
}
const sq = (x: number) => x * x
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0)

/** The learner's text as a number: spaces and a minus sign "−" are fine, `12,50` is 12.5. Null when it is not one number. */
export function parseAnswer(text: string): number | null {
  let t = text.replace(/[\s  ]/g, '').replace(/[−–]/g, '-')
  if (!t) return null
  const commas = (t.match(/,/g) ?? []).length
  if (commas > 1 || (commas === 1 && t.includes('.'))) return null
  t = t.replace(',', '.')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null
  return Number(t)
}
export type FieldVerdict = 'empty' | 'nan' | 'right' | 'wrong'
/** Right when the typed number is within half a unit of the last asked decimal of the exact value (exact for whole-number fields). */
export function checkField(f: GenField, text: string): FieldVerdict {
  if (!text.trim()) return 'empty'
  const x = parseAnswer(text)
  if (x === null) return 'nan'
  const tol = f.decimals === 0 ? 1e-9 : 0.5 * 10 ** -f.decimals + 1e-9
  return Math.abs(x - f.answer) <= tol ? 'right' : 'wrong'
}
export const toleranceText = (f: GenField) => (f.decimals === 0 ? 'a whole number' : `${f.decimals} decimals, within ±${0.5 * 10 ** -f.decimals} of the exact value`)

const int = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1))
const pick = <T,>(rng: () => number, a: readonly T[]): T => a[Math.floor(rng() * a.length)]
function sample<T>(rng: () => number, a: readonly T[], n: number): T[] {
  const left = [...a]
  const out: T[] = []
  while (out.length < n && left.length) out.push(left.splice(Math.floor(rng() * left.length), 1)[0])
  return out
}

// ------------------------------------------------------------------ 1. z-score and min-max (prep-08)

export interface ScalingInput {
  what: string
  unit: string
  labels: string[]
  values: number[]
  target: number
}
/** null when the column has no spread (max = min, so std = 0 and both formulas divide by zero). */
export function solveScaling(inp: ScalingInput): GenProblem | null {
  const { values: v, labels, target: t } = inp
  const n = v.length
  const mean = sum(v) / n
  const ss = sum(v.map((x) => sq(x - mean)))
  const s = Math.sqrt(ss / (n - 1))
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  if (hi === lo || s === 0) return null
  const x = v[t]
  const z = (x - mean) / s
  const mm = (x - lo) / (hi - lo)
  const who = labels[t]
  return {
    statement: [
      `${inp.what}, ${n} observations:`,
      `Standardise the column with the z-score, using the sample standard deviation (n − 1) as the course does, and scale it to [0, 1] with min-max. Give both values for ${who} (${x}).`,
    ],
    tables: [{ columns: ['Observation', inp.unit], rows: v.map((x2, i) => [labels[i], x2]) }],
    fields: [
      { id: 'z', label: `z-score of ${who}`, answer: z, decimals: 2 },
      { id: 'mm', label: `min-max value of ${who}`, answer: mm, decimals: 2 },
    ],
    steps: [
      { title: 'Mean', lines: ['μ = (sum of the values) / n', `μ = (${v.join(' + ')}) / ${n} = ${sum(v)} / ${n} = ${show(mean)}`] },
      {
        title: 'Sample standard deviation',
        lines: [
          's = √( Σ(v − μ)² / (n − 1) )',
          `Σ(v − μ)² = ${v.map((x2) => `(${x2} − ${show(mean)})²`).join(' + ')}`,
          `= ${v.map((x2) => show(sq(x2 - mean))).join(' + ')} = ${show(ss)}`,
          `s = √(${show(ss)} / ${n - 1}) = √${show(ss / (n - 1))} = ${show(s)}`,
        ],
      },
      { title: 'z-score', lines: ['z = (v − μ) / s', `z = (${x} − ${show(mean)}) / ${show(s)} = ${show(z)}`, `Answer, rounded to 2 decimals: z = ${fix(z, 2)}`] },
      {
        title: 'Min-max',
        lines: ['v\' = (v − min) / (max − min)', `min = ${lo}, max = ${hi}`, `v' = (${x} − ${lo}) / (${hi} − ${lo}) = ${x - lo} / ${hi - lo} = ${show(mm)}`, `Answer, rounded to 2 decimals: ${fix(mm, 2)}`],
      },
    ],
  }
}
const SCALING_CONTEXTS = [
  { what: 'Parcels delivered by each courier in one day', unit: 'Parcels', lo: 8, hi: 40, prefix: 'C' },
  { what: 'Session length of each visitor in minutes', unit: 'Minutes', lo: 5, hi: 60, prefix: 'S' },
  { what: 'Monthly spend of each customer in euros', unit: 'Spend (EUR)', lo: 20, hi: 200, prefix: 'K' },
  { what: 'Exam score of each student', unit: 'Score', lo: 5, hi: 20, prefix: 'P' },
  { what: 'Daily sales of each shop in units', unit: 'Units', lo: 30, hi: 150, prefix: 'T' },
]
function buildScaling(rng: () => number): GenProblem | null {
  const c = pick(rng, SCALING_CONTEXTS)
  const n = int(rng, 5, 6)
  const values = Array.from({ length: n }, () => int(rng, c.lo, c.hi))
  return solveScaling({ what: c.what, unit: c.unit, labels: values.map((_, i) => `${c.prefix}${i + 1}`), values, target: int(rng, 0, n - 1) })
}

// ------------------------------------------------------------------ 2. support, confidence, lift (assoc-02..04)

export interface AssocInput {
  baskets: string[][]
  x: string
  y: string
}
/** null when the rule is degenerate: X or Y never bought (a division by zero), zero support, or Y in every basket (lift is then always 1). */
export function solveAssoc(inp: AssocInput): GenProblem | null {
  const { baskets, x, y } = inp
  const n = baskets.length
  const tids = (pred: (b: string[]) => boolean) => baskets.flatMap((b, i) => (pred(b) ? [`T${i + 1}`] : []))
  const tx = tids((b) => b.includes(x))
  const ty = tids((b) => b.includes(y))
  const txy = tids((b) => b.includes(x) && b.includes(y))
  if (!tx.length || !ty.length || !txy.length || ty.length === n) return null
  const support = txy.length / n
  const conf = txy.length / tx.length
  const expc = ty.length / n
  const lift = conf / expc
  const list = (t: string[]) => `${t.length} (${t.join(', ')})`
  return {
    statement: [
      `A shop recorded ${n} baskets. Consider the rule {${x}} → {${y}}.`,
      'Give its support, its confidence and its lift. Items are counted once per basket.',
    ],
    tables: [{ columns: ['Basket', 'Items'], rows: baskets.map((b, i) => [`T${i + 1}`, b.join(', ')]) }],
    fields: [
      { id: 'support', label: `Support({${x}} → {${y}})`, answer: support, decimals: 2 },
      { id: 'confidence', label: `Confidence({${x}} → {${y}})`, answer: conf, decimals: 2 },
      { id: 'lift', label: `Lift({${x}} → {${y}})`, answer: lift, decimals: 2 },
    ],
    steps: [
      { title: 'Count the baskets', lines: [`n = ${n}`, `frq(${x}) = ${list(tx)}`, `frq(${y}) = ${list(ty)}`, `frq(${x}, ${y}) = ${list(txy)}`] },
      { title: 'Support', lines: ['Support(X → Y) = frq(X, Y) / n', `= ${txy.length} / ${n} = ${show(support)}`, `Answer, rounded to 2 decimals: ${fix(support, 2)}`] },
      { title: 'Confidence', lines: ['Confidence(X → Y) = frq(X, Y) / frq(X)', `= ${txy.length} / ${tx.length} = ${show(conf)}`, `Answer, rounded to 2 decimals: ${fix(conf, 2)}`] },
      {
        title: 'Lift',
        lines: [
          'Expected Confidence(Y) = frq(Y) / n',
          `= ${ty.length} / ${n} = ${show(expc)}`,
          'Lift(X → Y) = Confidence(X → Y) / Expected Confidence(Y)',
          `= ${show(conf)} / ${show(expc)} = ${show(lift)}`,
          `Answer, rounded to 2 decimals: ${fix(lift, 2)} (${lift > 1 ? '> 1: positive association' : lift < 1 ? '< 1: negative association' : '= 1: independent'})`,
        ],
      },
    ],
  }
}
const ITEMS = ['Bread', 'Milk', 'Eggs', 'Beer', 'Diapers', 'Cheese']
function buildAssoc(rng: () => number): GenProblem | null {
  const items = sample(rng, ITEMS, 5)
  const n = int(rng, 8, 12)
  const baskets: string[][] = []
  while (baskets.length < n) {
    const b = items.filter(() => rng() < 0.5)
    if (b.length) baskets.push(b)
  }
  const [x, y] = sample(rng, items, 2)
  return solveAssoc({ baskets, x, y })
}

// ------------------------------------------------------------------ 3. SOM: best matching unit and one update (som-02)

export interface SomInput {
  w: number[][]
  x: number[]
  alpha: number
  /** neighbourhood value of each neuron; the BMU's is always 1 and is not read */
  neighbour: number
  /** index of the neuron that has `neighbour`, never the BMU */
  neighbourAt: number
}
/** null on a tie for the best matching unit, when the input sits on the BMU (no movement), or when the named neighbour is the BMU. */
export function solveSom(inp: SomInput): GenProblem | null {
  const { w, x, alpha } = inp
  const d2 = w.map((wi) => sum(wi.map((v, k) => sq(x[k] - v))))
  const order = d2.map((_, i) => i).sort((a, b) => d2[a] - d2[b])
  const c = order[0]
  if (d2[order[1]] - d2[c] < 1e-9 || d2[c] === 0 || inp.neighbourAt === c) return null
  const h = w.map((_, i) => (i === c ? 1 : i === inp.neighbourAt ? inp.neighbour : 0))
  const upd = (i: number) => w[i].map((v, k) => v + alpha * h[i] * (x[k] - v))
  const nb = inp.neighbourAt
  const vec = (a: number[]) => `[${a.map(show).join(', ')}]`
  const wc = upd(c)
  const wn = upd(nb)
  return {
    statement: [
      `A SOM has ${w.length} neurons with 2-dimensional weight vectors. The input is x = ${vec(x)}, the learning rate is α = ${alpha}.`,
      `The neighbourhood value is h = 1 for the best matching unit (BMU), h = ${inp.neighbour} for N${nb + 1}, and h = 0 for the other neurons.`,
      `Find the BMU by Euclidean distance, then apply one update step. Give the BMU's number and the new weights of the BMU and of N${nb + 1}.`,
    ],
    tables: [{ columns: ['Neuron', 'w₁', 'w₂'], rows: w.map((wi, i) => [`N${i + 1}`, wi[0], wi[1]]) }],
    fields: [
      { id: 'bmu', label: 'BMU (neuron number, 1 to ' + w.length + ')', answer: c + 1, decimals: 0 },
      { id: 'c1', label: `new w₁ of the BMU N${c + 1}`, answer: wc[0], decimals: 2 },
      { id: 'c2', label: `new w₂ of the BMU N${c + 1}`, answer: wc[1], decimals: 2 },
      { id: 'n1', label: `new w₁ of N${nb + 1}`, answer: wn[0], decimals: 2 },
      { id: 'n2', label: `new w₂ of N${nb + 1}`, answer: wn[1], decimals: 2 },
    ],
    steps: [
      {
        title: 'Competition: distance from x to every neuron',
        lines: [
          'd_i = ||x − w_i|| = √((x₁ − w_i1)² + (x₂ − w_i2)²)',
          ...w.map((wi, i) => `d(x, N${i + 1}) = √((${x[0]} − ${wi[0]})² + (${x[1]} − ${wi[1]})²) = √${show(d2[i])} = ${show(Math.sqrt(d2[i]))}`),
          `The smallest distance is d(x, N${c + 1}) = ${show(Math.sqrt(d2[c]))}, so the BMU is N${c + 1}. Answer: ${c + 1}`,
        ],
      },
      {
        title: `Adaptation of the BMU N${c + 1} (h = 1)`,
        lines: [
          'w(t+1) = w(t) + α × h × (x − w(t))',
          `w₁ = ${w[c][0]} + ${alpha} × 1 × (${x[0]} − ${w[c][0]}) = ${show(wc[0])}`,
          `w₂ = ${w[c][1]} + ${alpha} × 1 × (${x[1]} − ${w[c][1]}) = ${show(wc[1])}`,
          `Answer, rounded to 2 decimals: [${fix(wc[0], 2)}, ${fix(wc[1], 2)}]`,
        ],
      },
      {
        title: `Adaptation of the neighbour N${nb + 1} (h = ${inp.neighbour})`,
        lines: [
          `α × h = ${alpha} × ${inp.neighbour} = ${show(alpha * inp.neighbour)}`,
          `w₁ = ${w[nb][0]} + ${show(alpha * inp.neighbour)} × (${x[0]} − ${w[nb][0]}) = ${show(wn[0])}`,
          `w₂ = ${w[nb][1]} + ${show(alpha * inp.neighbour)} × (${x[1]} − ${w[nb][1]}) = ${show(wn[1])}`,
          `Answer, rounded to 2 decimals: [${fix(wn[0], 2)}, ${fix(wn[1], 2)}]`,
        ],
      },
      { title: 'The other neurons', lines: ['With h = 0 they do not move: w(t+1) = w(t).'] },
    ],
  }
}
function buildSom(rng: () => number): GenProblem | null {
  const w = Array.from({ length: 4 }, () => [int(rng, 0, 9), int(rng, 0, 9)])
  const x = [int(rng, 0, 9), int(rng, 0, 9)]
  return solveSom({ w, x, alpha: pick(rng, [0.2, 0.25, 0.4, 0.5, 0.6]), neighbour: pick(rng, [0.25, 0.5]), neighbourAt: int(rng, 0, 3) })
}

// ------------------------------------------------------------------ 4. Tufte's lie factor (vis-12)

export interface LieInput {
  what: string
  valueOld: number
  valueNew: number
  sizeOld: number
  sizeNew: number
  unit: string
}
/** null when the data did not change (the data effect is 0) or a starting value is 0 (relative change undefined). */
export function solveLie(inp: LieInput): GenProblem | null {
  const { valueOld: vo, valueNew: vn, sizeOld: so, sizeNew: sn, unit } = inp
  if (vo === 0 || so === 0 || vn === vo) return null
  const data = (vn - vo) / vo
  const graphic = (sn - so) / so
  const lf = graphic / data
  const fair = lf >= 0.95 && lf <= 1.05
  return {
    statement: [
      `${inp.what} rises from ${vo} to ${vn}. In the chart the bar grows from ${so} ${unit} to ${sn} ${unit}.`,
      'Compute Tufte\'s Lie Factor. Is the graphic honest (does it fall in [0.95, 1.05])?',
    ],
    tables: [],
    fields: [{ id: 'lf', label: 'Lie Factor', answer: lf, decimals: 2 }],
    steps: [
      { title: 'Effect in the data', lines: ['(value_new − value_old) / value_old', `= (${vn} − ${vo}) / ${vo} = ${vn - vo} / ${vo} = ${show(data)}`] },
      { title: 'Effect in the graphic', lines: ['(size_new − size_old) / size_old', `= (${sn} − ${so}) / ${so} = ${show(sn - so)} / ${so} = ${show(graphic)}`] },
      {
        title: 'Lie Factor',
        lines: [
          'Lie Factor = effect in the graphic / effect in the data',
          `= ${show(graphic)} / ${show(data)} = ${show(lf)}`,
          `Answer, rounded to 2 decimals: ${fix(lf, 2)}`,
          fair ? 'It lies in [0.95, 1.05]: the graphic is acceptable.' : lf > 1.05 ? 'It is above 1.05: the graphic exaggerates the change.' : 'It is below 0.95: the graphic understates the change.',
        ],
      },
    ],
  }
}
const LIE_CONTEXTS = [
  { what: 'Quarterly sales (units)', unit: 'cm' },
  { what: 'Battery life (hours)', unit: 'cm' },
  { what: 'Monthly sign-ups', unit: 'px' },
  { what: 'Annual revenue (thousand EUR)', unit: 'mm' },
]
function buildLie(rng: () => number): GenProblem | null {
  const c = pick(rng, LIE_CONTEXTS)
  const valueOld = int(rng, 4, 40) * 10
  const valueNew = Math.max(10, valueOld + int(rng, -12, 24) * 5)
  const sizeOld = int(rng, 10, 40) / 10
  const sizeNew = int(rng, 8, 90) / 10
  return solveLie({ what: c.what, unit: c.unit, valueOld, valueNew, sizeOld, sizeNew })
}

// ------------------------------------------------------------------ 5a. conditional mean imputation (prep-05)

export interface MeanImputeInput {
  what: string
  groupName: string
  valueName: string
  rows: { id: string; group: string; value: number | null }[]
}
/** null when there is not exactly one missing value, its group has no observed value (undefined), or the conditional mean equals the global mean (nothing to tell them apart). */
export function solveMeanImpute(inp: MeanImputeInput): GenProblem | null {
  const miss = inp.rows.filter((r) => r.value === null)
  if (miss.length !== 1) return null
  const m = miss[0]
  const seen = inp.rows.filter((r) => r.value !== null) as { id: string; group: string; value: number }[]
  const same = seen.filter((r) => r.group === m.group)
  if (!same.length) return null
  const gm = sum(seen.map((r) => r.value)) / seen.length
  const cm = sum(same.map((r) => r.value)) / same.length
  if (Math.abs(cm - gm) < 1e-9) return null
  return {
    statement: [
      `${inp.what}. One ${inp.valueName} is missing (${m.id}).`,
      `Impute it with the conditional mean: the mean of the observed ${inp.valueName} of rows in the same ${inp.groupName}. Also give the global mean of the observed values.`,
    ],
    tables: [{ columns: ['ID', inp.groupName, inp.valueName], rows: inp.rows.map((r) => [r.id, r.group, r.value === null ? 'missing' : r.value]) }],
    fields: [
      { id: 'cond', label: `value imputed for ${m.id} (conditional mean)`, answer: cm, decimals: 2 },
      { id: 'global', label: 'global mean of the observed values', answer: gm, decimals: 2 },
    ],
    steps: [
      { title: 'Global mean', lines: ['Global mean = (sum of the observed values) / n_obs', `= (${seen.map((r) => r.value).join(' + ')}) / ${seen.length} = ${sum(seen.map((r) => r.value))} / ${seen.length} = ${show(gm)}`, `Answer, rounded to 2 decimals: ${fix(gm, 2)}`] },
      {
        title: `Conditional mean for ${inp.groupName} = ${m.group}`,
        lines: [
          `Rows of ${m.group} with an observed value: ${same.map((r) => r.id).join(', ')}`,
          `= (${same.map((r) => r.value).join(' + ')}) / ${same.length} = ${sum(same.map((r) => r.value))} / ${same.length} = ${show(cm)}`,
          `Impute ${m.id} = ${fix(cm, 2)} (answer, rounded to 2 decimals)`,
        ],
      },
    ],
  }
}
const MEAN_CONTEXTS = [
  { what: 'Revenue per user in euros, by operating system', groupName: 'OS', valueName: 'Revenue', groups: ['Android', 'iOS', 'Web'], lo: 20, hi: 100, idp: 'U' },
  { what: 'Spend per order, by subscription plan', groupName: 'Plan', valueName: 'Spend', groups: ['Basic', 'Premium', 'Student'], lo: 20, hi: 140, idp: 'O' },
  { what: 'Trip time in minutes, by city zone', groupName: 'Zone', valueName: 'Minutes', groups: ['North', 'Centre', 'South'], lo: 10, hi: 60, idp: 'R' },
]
function buildMeanImpute(rng: () => number): GenProblem | null {
  const c = pick(rng, MEAN_CONTEXTS)
  const k = int(rng, 2, 3)
  const groups = c.groups.slice(0, k)
  const n = int(rng, 7, 9)
  const missingAt = int(rng, 0, n - 1)
  const rows = Array.from({ length: n }, (_, i) => ({ id: `${c.idp}${i + 1}`, group: pick(rng, groups), value: i === missingAt ? null : int(rng, c.lo, c.hi) * 5 }))
  return solveMeanImpute({ what: c.what, groupName: c.groupName, valueName: c.valueName, rows })
}

// ------------------------------------------------------------------ 5b. 1-nearest-neighbour imputation (sup-03)

export interface NnInput {
  what: string
  featureNames: [string, string]
  valueName: string
  rows: { id: string; f: [number, number]; value: number }[]
  query: { id: string; f: [number, number] }
}
/** null when two complete rows share the smallest distance (a tie), or the nearest row sits exactly on the query (distance 0). */
export function solveNn(inp: NnInput): GenProblem | null {
  const { rows, query: q, featureNames: fn } = inp
  const d2 = rows.map((r) => sq(q.f[0] - r.f[0]) + sq(q.f[1] - r.f[1]))
  const order = d2.map((_, i) => i).sort((a, b) => d2[a] - d2[b])
  const c = order[0]
  if (d2[order[1]] - d2[c] < 1e-9 || d2[c] === 0) return null
  const best = rows[c]
  return {
    statement: [
      `${inp.what}. The ${inp.valueName} of ${q.id} is missing.`,
      `Impute it with 1-nearest-neighbour: use the ${inp.valueName} of the complete row closest to ${q.id} by Euclidean distance on ${fn[0]} and ${fn[1]} (both on the same scale, so no scaling is needed). Give that distance and the imputed value.`,
    ],
    tables: [{ columns: ['ID', fn[0], fn[1], inp.valueName], rows: [...rows.map((r) => [r.id, r.f[0], r.f[1], r.value]), [q.id, q.f[0], q.f[1], 'missing']] }],
    fields: [
      { id: 'dist', label: `distance from ${q.id} to its nearest row`, answer: Math.sqrt(d2[c]), decimals: 2 },
      { id: 'value', label: `value imputed for ${q.id}`, answer: best.value, decimals: 0 },
    ],
    steps: [
      {
        title: `Distance from ${q.id} (${q.f[0]}, ${q.f[1]}) to every complete row`,
        lines: ['d = √((a₁ − b₁)² + (a₂ − b₂)²)', ...rows.map((r, i) => `d(${q.id}, ${r.id}) = √((${q.f[0]} − ${r.f[0]})² + (${q.f[1]} − ${r.f[1]})²) = √${d2[i]} = ${show(Math.sqrt(d2[i]))}`)],
      },
      {
        title: 'The nearest row',
        lines: [`The smallest distance is d(${q.id}, ${best.id}) = √${d2[c]} = ${show(Math.sqrt(d2[c]))}. Answer, rounded to 2 decimals: ${fix(Math.sqrt(d2[c]), 2)}`, `1-NN copies its value: ${q.id} = ${best.value}. Answer: ${best.value}`],
      },
    ],
  }
}
const NN_CONTEXTS = [
  { what: 'Coursework grades on a 0 to 20 scale', featureNames: ['Quiz', 'Lab'] as [string, string], valueName: 'Project', idp: 'S' },
  { what: 'Store metrics, all standardised to the same range', featureNames: ['Footfall', 'Promo'] as [string, string], valueName: 'Returns', idp: 'Store ' },
]
function buildNn(rng: () => number): GenProblem | null {
  const c = pick(rng, NN_CONTEXTS)
  const n = int(rng, 5, 6)
  const rows = Array.from({ length: n }, (_, i) => ({ id: `${c.idp}${i + 1}`, f: [int(rng, 0, 20), int(rng, 0, 20)] as [number, number], value: int(rng, 5, 20) }))
  return solveNn({ what: c.what, featureNames: c.featureNames, valueName: c.valueName, rows, query: { id: `${c.idp}${n + 1}`, f: [int(rng, 0, 20), int(rng, 0, 20)] } })
}

// ------------------------------------------------------------------ the list

export const GENERATORS: Generator[] = [
  { id: 'scaling', title: 'z-score and min-max scaling', summary: 'Standardise one value of a small column and scale it to [0, 1].', topics: ['prep-08'], build: buildScaling },
  { id: 'assoc-rule', title: 'Support, confidence and lift', summary: 'Count a rule X → Y in a small basket table.', topics: ['assoc-02', 'assoc-03', 'assoc-04'], build: buildAssoc },
  { id: 'som-update', title: 'SOM: best matching unit and one update', summary: 'Find the BMU by Euclidean distance, then move it and one neighbour.', topics: ['som-02'], build: buildSom },
  { id: 'lie-factor', title: 'Tufte\'s Lie Factor', summary: 'Graphic effect divided by data effect, and whether it is honest.', topics: ['vis-12'], build: buildLie },
  { id: 'impute-mean', title: 'Imputation: conditional mean', summary: 'Fill a missing value with the mean of its group; compare with the global mean.', topics: ['prep-05'], build: buildMeanImpute },
  { id: 'impute-1nn', title: 'Imputation: 1-nearest neighbour', summary: 'Fill a missing value from the closest complete row.', topics: ['sup-03', 'prep-05'], build: buildNn },
]
export const generatorById = (id: string) => GENERATORS.find((g) => g.id === id) ?? null
export const generatorsForTopic = (topic: string) => GENERATORS.filter((g) => g.topics.includes(topic))

export interface Generated {
  problem: GenProblem
  /** how many seeds-worth of data were thrown away as degenerate before this one */
  rejected: number
}
/** The same (id, seed) always gives the same task. Degenerate data (see each solve function) is dropped and drawn again from the same stream. */
export function generate(id: string, seed: number): Generated | null {
  const g = generatorById(id)
  if (!g) return null
  const rng = mulberry32(hashString(`${id}|${seed}`))
  for (let rejected = 0; rejected < 500; rejected++) {
    const problem = g.build(rng)
    if (problem) return { problem, rejected }
  }
  return null
}
export const newSeed = () => 1 + Math.floor(Math.random() * 999999)
