// npm run dm:kit  — regenerates everything the "verify the Data Mining bank yourself" kit holds:
//   public/for-teachers/dm-bank-answers.csv      the answer key for Excel (src/core/answersCsv.ts)
//   public/for-teachers/dm-bank/*.json           copies of the banks the notebook falls back to (served by lab.quaera.app)
//   notebooks/dm-bank-check.ipynb                the Colab notebook (scripts/build-dm-notebook.py)
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createServer } from 'vite'

const BANKS = ['dm.bank.json', 'dm-figures.bank.json']
const server = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
try {
  const { answersCsv } = await server.ssrLoadModule('/src/core/answersCsv.ts')
  const banks = BANKS.map((f) => JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')))
  writeFileSync('public/for-teachers/dm-bank-answers.csv', answersCsv(banks), 'utf8')
  mkdirSync('public/for-teachers/dm-bank', { recursive: true })
  for (const f of BANKS) copyFileSync(`src/data/examBanks/${f}`, `public/for-teachers/dm-bank/${f}`)
  const py = spawnSync(process.env.PYTHON || 'python', ['scripts/build-dm-notebook.py'], { stdio: 'inherit' })
  if (py.status !== 0) process.exitCode = 1
} finally {
  await server.close()
}
