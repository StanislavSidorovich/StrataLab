// npm run bpm:bank -- <source.json | result.md>
// Writes src/data/examBanks/bpm.bank.json from a source file of BPM questions and prints what a person should look at.
// The rules are src/core/bpmBankImport.ts. Nothing is written when the bank does not pass the checker or a `check` fails.
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const file = process.argv.slice(2).find((a) => !a.startsWith('--'))
if (!file) {
  console.error('Usage: npm run bpm:bank -- <source file>')
  process.exit(1)
}
const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
let code = 1
try {
  const imp = await server.ssrLoadModule('/src/core/bpmBankImport.ts')
  const { checkBank } = await server.ssrLoadModule('/src/core/examBank.ts')
  const bank = imp.toBpmBank(imp.parseBpmSource(readFileSync(file, 'utf8')))
  const { errors, warnings } = checkBank(bank, true)
  const r = imp.reportBpm(bank)
  console.log(`${bank.questions.length} questions, ${bank.topics.length} topics`)
  console.log(`Per chapter: ${Object.entries(r.chapters).map(([k, n]) => `${k} ${n}`).join(', ')}`)
  console.log(`Levels: ${Object.entries(r.levels).map(([k, n]) => `${k} ${n}`).join(', ')}`)
  console.log(`Right answer in position A ${r.positions[0]}, B ${r.positions[1]}, C ${r.positions[2]}, D ${r.positions[3]}`)
  console.log(`Right option is the longest: ${r.longestRight.count} of ${r.longestRight.of}`)
  console.log(`Checks recomputed: ${r.checked}, failed: ${r.failed.join(', ') || 'none'}`)
  console.log(`A wrong option shows the same number: ${r.twins.join(', ') || 'none'}`)
  console.log(`Calculation questions with no check: ${r.unchecked.join(', ') || 'none'}`)
  console.log(`Same stem twice: ${r.duplicateStems.join(', ') || 'none'}`)
  console.log(`Wording that points at the course: ${r.courseWording.join(', ') || 'none'}`)
  console.log(`Long dashes: ${r.longDashes.join(', ') || 'none'}`)
  for (const id of r.held) console.log(`HELD   ${id}: ${imp.HELD[id]}`)
  for (const w of warnings) console.log(`WARN   ${w}`)
  for (const e of errors) console.log(`ERROR  ${e}`)
  if (errors.length || r.failed.length) console.log('Nothing written.')
  else {
    writeFileSync('src/data/examBanks/bpm.bank.json', `${JSON.stringify(bank, null, 2)}\n`)
    console.log('Written: src/data/examBanks/bpm.bank.json')
    code = 0
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
} finally {
  await server.close()
}
process.exit(code)
