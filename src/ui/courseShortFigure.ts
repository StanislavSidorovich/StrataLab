// The figures of "Theory in short" of BPM, Data Governance and Business Intelligence (src/data/biShort/figures/) (src/data/bpmShort/figures/, written by
// scripts/bpm-short-figures.py; src/data/dgShort/figures/), inline so that they take the theme's colours; the looks are
// dmShortFigure.css and bpmShort.css (both courses use the `.bpm-fig` classes).
import './dmShortFigure.css'

const BPM = import.meta.glob('../data/bpmShort/figures/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const DG = import.meta.glob('../data/dgShort/figures/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** A text of the section with each `<!--fig:name-->` mark replaced by the course's figure. */
function figuresOf(files: Record<string, string>) {
  const byName: Record<string, string> = Object.fromEntries(Object.entries(files).map(([path, svg]) => [path.slice(path.lastIndexOf('/') + 1, -4), svg]))
  return (html: string) => html.replace(/<!--fig:([\w-]+)-->/g, (_, name: string) => `<figure class="th-fig bpm-fig" data-figure="${name}">${byName[name] ?? ''}</figure>`)
}

const BI = import.meta.glob('../data/biShort/figures/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const biByName: Record<string, string> = Object.fromEntries(Object.entries(BI).map(([path, svg]) => [path.slice(path.lastIndexOf('/') + 1, -4), svg]))
const biFigure = (name: string) => `<figure class="th-fig bpm-fig" data-figure="${name}">${biByName[name]}</figure>`

/** Business Intelligence: a picture not drawn yet leaves no gap, and one named after a tab's ``` block takes its place. */
export const biFigures = (html: string) =>
  html
    .replace(/<pre class="bi-pre" data-fig="([\w-]+)">[\s\S]*?<\/pre>/g, (block, name: string) => (biByName[name] ? biFigure(name) : block))
    .replace(/<!--fig:([\w-]+)-->/g, (_, name: string) => (biByName[name] ? biFigure(name) : ''))

export const bpmFigures = figuresOf(BPM)
export const dgFigures = figuresOf(DG)
