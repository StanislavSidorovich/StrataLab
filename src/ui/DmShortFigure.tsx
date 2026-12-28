// A figure of "Theory in short" (src/data/dmShort/figures/, written by scripts/dm-short-build.py), inline so that it takes the
// theme's colours. Made to be used on its own too: <DmShortFigure name="clust-dbscan" />.
import './dmShortFigure.css'

const FILES = import.meta.glob('../data/dmShort/figures/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const byName: Record<string, string> = Object.fromEntries(Object.entries(FILES).map(([path, svg]) => [path.slice(path.lastIndexOf('/') + 1, -4), svg]))

export const DM_SHORT_FIGURES = Object.keys(byName)

const figureHtml = (name: string) => `<figure class="th-fig" data-figure="${name}">${byName[name] ?? ''}</figure>`

/** A text of the section with each `<!--fig:name-->` mark replaced by the figure. */
export const withFigures = (html: string) => html.replace(/<!--fig:([\w-]+)-->/g, (_, name: string) => figureHtml(name))

export function DmShortFigure({ name }: { name: string }) {
  return <div dangerouslySetInnerHTML={{ __html: figureHtml(name) }} />
}
