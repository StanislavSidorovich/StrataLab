// npm run dg:bank -- <source.json | result.md> [--out <file>]
// Writes src/data/examBanks/dg.bank.json from a source file of Data Governance questions and cases, and prints what a person
// should look at. The rules are src/core/dgBankImport.ts. Nothing is written when the source or the bank does not pass.
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const args = process.argv.slice(2)
const outAt = args.indexOf('--out')
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : 'src/data/examBanks/dg.bank.json'
const file = args.find((a) => !a.startsWith('--'))
if (!file) {
  console.error('Usage: npm run dg:bank -- <source file>')
  process.exit(1)
}
const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
let code = 1
try {
  const imp = await server.ssrLoadModule('/src/core/dgBankImport.ts')
  const { checkBank } = await server.ssrLoadModule('/src/core/examBank.ts')
  const bank = imp.toDgBank(imp.parseDgSource(readFileSync(file, 'utf8')))
  const { errors, warnings } = checkBank(bank, true)
  const r = imp.reportDg(bank)
  const list = (o) => Object.entries(o).sort().map(([k, n]) => `${k} ${n}`).join(', ')
  console.log(`${bank.questions.length} questions, ${bank.topics.length} topics, ${bank.cases.length} cases`)
  console.log(`Per part: ${list(r.parts)}`)
  console.log(`Per session: ${list(r.sessions)}`)
  console.log(`Right option is the longest: ${r.longestRight.count} of ${r.longestRight.of}`)
  console.log(`Same stem twice: ${r.duplicateStems.join(', ') || 'none'}`)
  console.log(`Wording that points at the course: ${r.courseWording.join(', ') || 'none'}`)
  console.log(`Long dashes: ${r.longDashes.join(', ') || 'none'}`)
  for (const w of warnings) console.log(`WARN   ${w}`)
  for (const e of errors) console.log(`ERROR  ${e}`)
  if (errors.length) console.log('Nothing written.')
  else {
    writeFileSync(out, `${JSON.stringify(bank, null, 2)}\n`)
    console.log(`Written: ${out}`)
    code = 0
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  console.log('Nothing written.')
} finally {
  await server.close()
}
process.exit(code)
