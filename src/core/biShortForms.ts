// The "Short forms: DW = data warehouse" line of a Business Intelligence tab: an abbreviation is explained on the tab where
// it is read, without touching the sentences of the text. Pure TypeScript; tests/bi.test.ts.

/** A new abbreviation of the text needs a line here (the test names the ones that have none). */
export const SHORT_FORMS: Record<string, string> = {
  BI: 'business intelligence',
  BK: 'business key',
  BQ: 'business question',
  CEO: 'chief executive officer',
  CSV: 'comma-separated values',
  DM: 'data mart',
  DW: 'data warehouse',
  EDW: 'enterprise data warehouse',
  ERP: 'enterprise resource planning',
  ETL: 'extract, transform, load',
  FK: 'foreign key',
  GPS: 'satellite positioning',
  IS: 'information system',
  JSON: 'a text format for data',
  LOB: 'line of business',
  ML: 'machine learning',
  ODS: 'operational data store',
  OLAP: 'online analytical processing',
  OLTP: 'online transaction processing',
  PK: 'primary key',
  SCD: 'slowly changing dimension',
  SK: 'surrogate key',
  STG: 'staging',
}

const words = (html: string) => html.replace(/<code>[\s\S]*?<\/code>|<pre[\s\S]*?<\/pre>/g, ' ').replace(/<[^>]+>/g, ' ')

/** The abbreviations of a tab's HTML that it does not spell out before (or right after) their first use, in order of use. */
export function shortFormsOf(html: string): string[] {
  const text = words(html)
  const flat = text.toLowerCase().replace(/-/g, ' ')
  const out: string[] = []
  for (const [, form] of text.matchAll(/\b([A-Z]{2,5})s?\b/g)) {
    const full = Object.hasOwn(SHORT_FORMS, form) ? SHORT_FORMS[form].toLowerCase().replace(/-/g, ' ') : ''
    if (!full || out.includes(form)) continue
    const said = flat.indexOf(full)
    if (said < 0 || said > text.search(new RegExp(`\\b${form}s?\\b`)) + 40) out.push(form)
  }
  return out
}

/** The line itself; empty when the tab needs none. */
export function shortFormsLine(html: string): string {
  const forms = shortFormsOf(html)
  return forms.length ? `<p class="bi-forms">Short forms: ${forms.map((f) => `<b>${f}</b> = ${SHORT_FORMS[f]}`).join('; ')}.</p>` : ''
}
