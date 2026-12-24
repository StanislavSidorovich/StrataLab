// The invented bike stand with a few of its texts in Russian and their English kept beside them, and a short answer in the
// defence. For tests/projectTranslation.test.ts and e2e/projectLang.spec.ts.
import { createHash } from 'node:crypto'
import { tinyLevels } from './tinyLevels'

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 10)

type Node = Record<string, unknown>

export function tinyBilingual() {
  const file = structuredClone(tinyLevels())
  const text: Record<string, string> = {}
  const source: Record<string, string> = {}
  // the English of a key stays where the file had it; the file gets the Russian
  const ru = (key: string, russian: string, english?: string) => {
    const path = key.split('.')
    const last = path.pop()!
    let node = file as unknown as Node
    for (const part of path) node = (Array.isArray(node) && !/^\d+$/.test(part) ? (node as unknown as Node[]).find((x) => x.id === part) : node[part]) as Node
    text[key] = english ?? (node[last] as string)
    node[last] = russian
    source[key] = sha(russian)
  }
  const defence = file.lessons['loan-1'].defence![0] as Node
  defence.short = 'x'
  ru('project.intro', 'Стоянка велосипедов в два шага.', 'A bike stand in two steps.')
  ru('project.steps.map-0.title', 'Стоянка', 'The bike stand')
  ru('project.steps.map-0.read.blocks.0.title', 'Таблицы')
  ru('project.steps.map-0.read.quiz.0.question', 'На что ссылается выдача?')
  ru('project.steps.map-0.read.quiz.0.options.1.why', 'Нет.')
  ru('project.steps.loan-1.title', 'Выдача велосипеда', 'Lend a bike')
  ru('project.steps.loan-1.cases.' + (file.project.steps[1] as { cases: { id: string }[] }).cases[0].id + '.what', 'две хорошие строки', 'two good rows')
  ru('lessons.loan-1.gaps.0.means', 'Когда срабатывает триггер.')
  ru('lessons.loan-1.blocks.0.question', 'Когда выполняется код?')
  ru('lessons.loan-1.defence.0.question', 'Почему `INSTEAD OF`?')
  ru('lessons.loan-1.defence.0.answer', 'Записываются только хорошие строки.')
  ru('lessons.loan-1.defence.0.short', 'Триггер сам записывает хорошие строки.', 'The trigger writes the good rows itself.')
  return { ...file, translation: { lang: 'en' as const, text, source } }
}
