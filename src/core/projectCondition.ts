// "Build the condition": the lines of an EXISTS (or NOT EXISTS), each picked as column, sign, column before any code is written.
// The data is a lesson's (`conditions`); nothing is run here, a line is right when it says what the sample says. Pure.
import type { ConditionBuild, ConditionLine, ConditionOp } from '../data/triggerProject/types'

export const OPS: readonly ConditionOp[] = ['=', '<>', '<', '<=', '>', '>=', 'IS NULL', 'IS NOT NULL']
export const unary = (op: string) => op === 'IS NULL' || op === 'IS NOT NULL'

export interface Pick {
  left: string
  op: string
  right: string
}

export const NO_PICK: Pick = { left: '', op: '', right: '' }

export const packPick = (p: Pick) => `${p.left}\n${p.op}\n${p.right}`
export const unpackPick = (s: string | undefined): Pick => {
  const [left = '', op = '', right = ''] = (s ?? '').split('\n')
  return { left, op, right }
}

export const complete = (p: Pick) => !!p.left && !!p.op && (unary(p.op) || !!p.right)

const MIRROR: Record<string, string> = { '=': '=', '<>': '<>', '<': '>', '>': '<', '<=': '>=', '>=': '<=' }

/** Right as the sample writes it, or with its two sides swapped (`a < b` is `b > a`). */
export function lineRight(line: ConditionLine, p: Pick): boolean {
  if (p.op && unary(line.op)) return p.left === line.left && p.op === line.op
  if (p.left === line.left && p.op === line.op && p.right === line.right) return true
  return p.right === line.left && p.left === line.right && p.op === MIRROR[line.op]
}

/** Why a wrong line is wrong: the words for the sign picked, when the line has them, else the line's own. */
export function whyWrong(line: ConditionLine, p: Pick): string {
  const sign = p.left === line.right && p.right === line.left ? MIRROR[p.op] : p.op
  return (sign && sign !== line.op && line.ops?.[sign as ConditionOp]) || line.why
}

/** What the two lists of columns offer: the sample's and the extra ones, in an order that says nothing. */
export function options(c: ConditionBuild): { left: string[]; right: string[] } {
  const sorted = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'en'))
  return {
    left: sorted(c.lines.flatMap((l) => [l.left, ...(l.lefts ?? [])])),
    right: sorted(c.lines.flatMap((l) => [l.right, ...(l.rights ?? [])])),
  }
}

const sentence = (p: { left: string; op: string; right?: string }) => (unary(p.op) ? `${p.left} ${p.op}` : `${p.left} ${p.op} ${p.right}`)

/** The condition the sample's lines make. */
export function conditionCode(c: ConditionBuild): string {
  const where = c.lines.map((l, i) => `  ${i ? '  AND' : 'WHERE'} ${sentence(l)}`)
  return [`${c.not ? 'NOT ' : ''}EXISTS (`, `  ${c.from}`, ...where, ')'].join('\n')
}

/** What is wrong with the conditions of a lesson, for the reader of a project file. */
export function conditionProblems(conditions: readonly ConditionBuild[]): string[] {
  const out: string[] = []
  conditions.forEach((c, i) => {
    if (c.looks !== 'other' && c.looks !== 'same') out.push(`conditions[${i + 1}].looks should be "other" or "same".`)
    c.lines.forEach((l, j) => {
      const at = `conditions[${i + 1}].lines[${j + 1}]`
      if (!OPS.includes(l.op)) out.push(`${at}.op should be one of ${OPS.join(' ')}.`)
      else if (!unary(l.op) && !l.right) out.push(`${at}.right is missing: "${l.op}" compares two sides.`)
    })
  })
  return out
}
