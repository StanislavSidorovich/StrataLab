// The project page's own database: a second DuckDB in memory (src/db/engine.ts openPrivateDb), so its `rentals` and `customers` can't
// meet the user's tables of the same name, their triggers or an open transaction. Started at the first use, one job at a time. Stop
// ends the worker: whatever the student's code was doing stops at once, and the next job starts a new database.
import { openPrivateDb, type EngineProgress } from '../../db/engine'
import { ProjectDb, ProjectStopped } from '../../db/projectRun'
import { translateWith, type TranslatorProgress } from '../../dialects/tsql'
import { KAYAKS } from '../../data/triggerProject/kayaks'

interface Open {
  db: ProjectDb
  end: () => void
  stopped: Promise<never>
}

let open: Promise<Open> | null = null
/** ends the wait of the running job */
let stopNow: (() => void) | null = null
let say: (message: string) => void = () => {}

const engineSays = (p: EngineProgress) => say(p.step === 'start' ? 'Starting the database…' : p.percent === null ? 'Loading the database…' : `Loading the database ${p.percent}%`)
const translatorSays = (p: TranslatorProgress) => say(p === 'download' ? 'Getting the T-SQL translator (once)…' : 'Starting the T-SQL translator…')

async function start(): Promise<Open> {
  const { db, conn } = await openPrivateDb(engineSays)
  let over = false
  let stop = () => {}
  const stopped = new Promise<never>((_, reject) => {
    stop = () => {
      over = true
      reject(new ProjectStopped('Stopped.'))
    }
  })
  stopped.catch(() => {}) // nobody may be waiting
  return {
    db: new ProjectDb({ translate: (script, context) => translateWith(script, context, translatorSays), query: (sql) => conn.query(sql), stopped: () => over }, KAYAKS.database),
    end: () => {
      stop()
      void db.terminate().catch(() => {})
    },
    stopped,
  }
}

let queue: Promise<unknown> = Promise.resolve()

/** Runs a job on the project's database, after the one before it. `onSay` hears what is being loaded the first time. */
export function withProjectDb<T>(job: (db: ProjectDb) => Promise<T>, onSay: (message: string) => void): Promise<T> {
  const next = queue.then(async () => {
    say = onSay
    open ??= start().catch((e) => {
      open = null
      throw e
    })
    const o = await open
    stopNow = o.end
    try {
      return await Promise.race([job(o.db), o.stopped])
    } catch (e) {
      if (e instanceof ProjectStopped) open = null
      throw e
    } finally {
      stopNow = null
    }
  })
  queue = next.catch(() => {})
  return next
}

/** Stop: false while the engine is still loading (there is nothing to stop yet). */
export function stopProject(): boolean {
  if (!stopNow) return false
  stopNow()
  return true
}

/** Has the database and the translator ready before the first click. Failing here says nothing: the click will. */
export const warmProject = () => void withProjectDb((db) => db.fresh(KAYAKS.setup, []), () => {}).catch(() => {})
