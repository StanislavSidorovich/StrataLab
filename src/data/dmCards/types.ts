/** One study card of the Data Mining course page (`#course=dm`). The text is plain: formulas are readable lines, no LaTeX. */
export interface DmCard {
  /** the card's id, also the id of the bank topic it belongs to (`kmeans-01`, `prep-07`) */
  id: string
  title: string
  level: 'Basic' | 'Core' | 'Exam+'
  oneLine: string
  /** a picture of the card's own idea, drawn by scripts/dm-figures.py (`card-*`); `see` says what to notice in it */
  figure?: { src: string; caption: string; see: string }
  /** lines of the rule or formula, shown in monospace */
  formula: string[]
  /** the worked example: the set-up, then its steps, one line each */
  example: string[]
  trap: string
  remember: string[]
}
