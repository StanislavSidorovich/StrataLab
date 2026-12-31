// npm run bi:bank -- <source.json | result.md> [--out <file>] [--partial] [--forbidden <file> | --no-forbidden]
// Writes src/data/examBanks/bi.bank.json from a source file of Business Intelligence questions, and prints what a person
// should look at. The rules are src/core/biBankImport.ts. Nothing is written when the source or the bank does not pass.
// `--partial`: a bank of another size than 7 x (16 + 4) is written too.
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { readForbidden } from './bi-forbidden.mjs'

const args = process.argv.slice(2)
const outAt = args.indexOf('--out')
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : 'src/data/examBanks/bi.bank.json'
const partialAt = args.indexOf('--partial')
const partial = partialAt >= 0 && args.splice(partialAt, 1).length > 0

const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
let code = 1
try {
  const imp = await server.ssrLoadModule('/src/core/biBankImport.ts')
  const shared = await server.ssrLoadModule('/src/core/biImportShared.ts')
  const { checkBank } = await server.ssrLoadModule('/src/core/examBank.ts')
  const forbidden = readForbidden(args, shared.parseForbidden)
  if (!forbidden) throw new Error('No list of forbidden names found: give --forbidden <file> (or --no-forbidden).')
  const file = args.find((a) => !a.startsWith('--'))
  if (!file) throw new Error('Usage: npm run bi:bank -- <source file>')
  const source = imp.parseBiSource(readFileSync(file, 'utf8'))
  const bank = imp.toBiBank(source, forbidden)
  const { errors, warnings } = checkBank(bank, true)
  const size = imp.biCountErrors(source)
  if (partial) warnings.push(...size)
  else errors.push(...size)
  const r = imp.reportBi(bank)
  const list = (o) => Object.entries(o).sort().map(([k, n]) => `${k} ${n}`).join(', ')
  console.log(`${bank.questions.length} questions, ${bank.topics.length} topics`)
  console.log(`Per chapter: ${list(r.chapters)}`)
  console.log(`Per level: ${list(r.levels)}`)
  console.log(`Right option is the longest: ${r.longestRight}, the shortest: ${r.shortestRight}, of ${r.mcqs} pick-one (a quarter is ${Math.floor(r.mcqs / 4)})`)
  if (source.doubts?.length) console.log(`The authors could not confirm ${source.doubts.length}: ${JSON.stringify(source.doubts)}`)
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
