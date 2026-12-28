/** One study card of the Data Mining course page (`#course=dm`). The text is plain: formulas are readable lines, no LaTeX. */
export interface DmCard {
  /** the card's id, also the id of the bank topic it belongs to (`kmeans-01`, `prep-07`) */
  id: string
  title: string
  level: 'Basic' | 'Core' | 'Exam+'
  oneLine: string
  /** the idea in plain words, before the formula: sentences and small tables of two or three columns, in reading order; a table row of one cell is a group heading */
  plain?: (string | { rows: string[][] })[]
  /** a picture of the card's own idea, drawn by scripts/dm-figures.py (`card-*`); `see` says what to notice in it */
  figure?: { src: string; caption: string; see: string }
  /** lines of the rule or formula, shown in monospace */
  formula: string[]
  /** folded under `summary`, closed at first: the formula then moves here, with more steps of a calculation after it */
  fold?: { summary: string; steps: string[] }
  /** the worked example: the set-up, then its steps, one line each */
  example: string[]
  trap: string
  remember: string[]
}
