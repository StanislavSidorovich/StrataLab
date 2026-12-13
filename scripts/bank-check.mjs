// npm run bank:check [<file>] [--private] [--no-sql]   (no file: every public bank in src/data/examBanks)
// Checks an exam bank (`quaera-exam-bank` v1, research/exam-bank/SPEC-exam-bank-v1.md section 6) before it goes into Lab.
// The rules live in src/core/examBank.ts; the `sql.options` run (scripts/bankCheck.ts) is loaded through Vite so it can
// reuse the TypeScript the exam practice page runs. Exit code 1 on any error, 0 otherwise (warnings are printed).
import { createServer } from 'vite'

const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith('--'))
const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
let code = 1
try {
  const mod = await server.ssrLoadModule('/scripts/bankCheck.ts')
  code = !file ? await mod.runAll({ sql: !args.includes('--no-sql') }) : await mod.runCheck(file, { isPublic: !args.includes('--private') && !/past|private/i.test(file), sql: !args.includes('--no-sql') })
} catch (e) {
  console.error(e)
} finally {
  await server.close()
}
process.exit(code)
