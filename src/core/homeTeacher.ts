// The lecturer's page asks the server for the numbers; this says what came back in words the screen can act on. Pure apart from the injected fetch.
import { ApiError } from './voteApi'
import { closeTest, fetchStats, testStatus, type HomeStats } from './homeApi'

export type TeacherLoad =
  | { kind: 'ok'; stats: HomeStats }
  /** the code exists, the key does not open it */
  | { kind: 'wrong-key' }
  | { kind: 'unknown' }
  | { kind: 'offline' }
  | { kind: 'not-set-up' }

export async function loadTeacher(code: string, secret: string, f?: typeof fetch): Promise<TeacherLoad> {
  try {
    const stats = await fetchStats(code, secret, f)
    if (stats) return { kind: 'ok', stats }
    // the server answers null for a wrong code and for a wrong key alike; the public status tells them apart
    return (await testStatus(code, f)) ? { kind: 'wrong-key' } : { kind: 'unknown' }
  } catch (e) {
    return e instanceof ApiError && e.kind === 'not-set-up' ? { kind: 'not-set-up' } : { kind: 'offline' }
  }
}

/** Closes or reopens; 'offline' when the server could not be reached (nothing changed as far as we know). */
export async function setClosed(code: string, secret: string, closed: boolean, f?: typeof fetch): Promise<'ok' | 'unknown' | 'offline'> {
  try {
    const r = await closeTest(code, secret, closed, f)
    return r === 'ok' ? 'ok' : r === 'unknown' ? 'unknown' : 'offline'
  } catch {
    return 'offline'
  }
}
