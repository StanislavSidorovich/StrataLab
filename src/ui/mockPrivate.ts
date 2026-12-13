// Private exam banks (a file the learner opens, e.g. past university exams): kept in this browser's IndexedDB, never sent
// anywhere and never part of the site. One entry per course + title: opening the same file again replaces it.
import type { ExamBank } from '../core/examBank'

export interface PrivateBank {
  key: string
  course: string
  title: string
  bank: ExamBank
  savedAt: number
}

const DB = 'quaera-mock'
const STORE = 'banks'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('This browser does not keep files here (IndexedDB is not available).'))
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB did not open.'))
  })
}

function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode)
        const req = f(tx.objectStore(STORE))
        tx.oncomplete = () => {
          db.close()
          resolve(req.result)
        }
        tx.onerror = tx.onabort = () => {
          db.close()
          reject(tx.error ?? new Error('IndexedDB failed.'))
        }
      }),
  )
}

export const privateKey = (course: string, title: string) => `${course}|${title}`

export async function listPrivate(course: string): Promise<PrivateBank[]> {
  const all = await run<PrivateBank[]>('readonly', (s) => s.getAll())
  return all.filter((b) => b.course === course).sort((a, b) => a.title.localeCompare(b.title))
}

/** Saves the bank, replacing the one of the same course and title. */
export async function savePrivate(bank: ExamBank): Promise<PrivateBank> {
  const entry: PrivateBank = { key: privateKey(bank.course, bank.title), course: bank.course, title: bank.title, bank, savedAt: Date.now() }
  await run('readwrite', (s) => s.put(entry))
  return entry
}

export const removePrivate = (key: string) => run('readwrite', (s) => s.delete(key)).then(() => undefined)
