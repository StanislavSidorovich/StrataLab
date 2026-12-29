// The figures of the BPM "Theory in short" (src/data/bpmShort/figures/, written by scripts/bpm-short-figures.py), inline so
// that they take the theme's colours; the looks are dmShortFigure.css and bpmShort.css.
import './dmShortFigure.css'

const FILES = import.meta.glob('../data/bpmShort/figures/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const byName: Record<string, string> = Object.fromEntries(Object.entries(FILES).map(([path, svg]) => [path.slice(path.lastIndexOf('/') + 1, -4), svg]))

/** A text of the section with each `<!--fig:name-->` mark replaced by the figure. */
export const withFigures = (html: string) => html.replace(/<!--fig:([\w-]+)-->/g, (_, name: string) => `<figure class="th-fig bpm-fig" data-figure="${name}">${byName[name] ?? ''}</figure>`)
