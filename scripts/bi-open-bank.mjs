// npm run bi:open -- <source.json | result.md> [--out <file>] [--forbidden <file> | --no-forbidden]
// Writes src/data/examBanks/bi-open.bank.json from a source file of Business Intelligence open questions. The rules are
// src/core/biOpenImport.ts. Nothing is written when the source or the bank does not pass.
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { readForbidden } from './bi-forbidden.mjs'

const args = process.argv.slice(2)
const outAt = args.indexOf('--out')
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : 'src/data/examBanks/bi-open.bank.json'

const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
let code = 1
try {
  const { parseBiSource } = await server.ssrLoadModule('/src/core/biBankImport.ts')
  const { toBiOpenBank } = await server.ssrLoadModule('/src/core/biOpenImport.ts')
  const shared = await server.ssrLoadModule('/src/core/biImportShared.ts')
  const { checkBank } = await server.ssrLoadModule('/src/core/examBank.ts')
  const forbidden = readForbidden(args, shared.parseForbidden)
  if (!forbidden) throw new Error('No list of forbidden names found: give --forbidden <file> (or --no-forbidden).')
  const file = args.find((a) => !a.startsWith('--'))
  if (!file) throw new Error('Usage: npm run bi:open -- <source file>')
  const source = parseBiSource(readFileSync(file, 'utf8'))
  const bi = JSON.parse(readFileSync('src/data/examBanks/bi.bank.json', 'utf8'))
  const bank = toBiOpenBank(source, bi, forbidden)
  const { errors, warnings } = checkBank(bank, true, [bi])
  const count = (part) => bank.questions.filter((q) => q.part === part).length
  console.log(`${bank.questions.length} open questions: ${count('lecture')} lecture, ${count('practice')} practice`)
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
