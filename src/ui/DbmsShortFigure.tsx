// The figures of the DBMS "Theory in short" (src/data/dbmsShort/figures/, written by scripts/dbms-short-figures.mjs), inline so
// that they take the theme's colours; the looks are the Data Mining ones (dmShortFigure.css) and a few of their own.
import './dmShortFigure.css'

const FILES = import.meta.glob('../data/dbmsShort/figures/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const byName: Record<string, string> = Object.fromEntries(Object.entries(FILES).map(([path, svg]) => [path.slice(path.lastIndexOf('/') + 1, -4), svg]))

/** A text of the section with each `<!--fig:name-->` mark replaced by the figure. */
export const withFigures = (html: string) => html.replace(/<!--fig:([\w-]+)-->/g, (_, name: string) => `<figure class="th-fig" data-figure="${name}">${byName[name] ?? ''}</figure>`)
