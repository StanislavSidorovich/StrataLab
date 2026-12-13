// Lab's own exam banks. A course can have several files: `<course>.bank.json` and `<course>-<name>.bank.json`
// (`dbms.bank.json` is generated from the practice tasks, `dbms-slides.bank.json` and the like are written by hand).
// A new file in this folder is picked up by name, with no code change; the page merges the files of a course
// (`mergeBanks`, src/core/examBank.ts) and loads them only when `#mock=` is open (one chunk per file).
import { mergeBanks, type ExamBank } from '../../core/examBank'

const FILES = import.meta.glob<{ default: unknown }>('./*.bank.json')

/** The course a file belongs to: its name up to the first `-` or `.`. */
export const courseOfFile = (path: string) => /([^/\\]+?)(?:[-.][^/\\]*)?\.bank\.json$/.exec(path)?.[1] ?? ''

/** Courses with at least one public file. */
export const publicCourses = () => [...new Set(Object.keys(FILES).map(courseOfFile))]

/** The merged public bank of a course, or null when it has no file. */
export async function loadPublicBank(course: string): Promise<ExamBank | null> {
  const paths = Object.keys(FILES).filter((p) => courseOfFile(p) === course).sort()
  if (!paths.length) return null
  const banks = await Promise.all(paths.map(async (p) => (await FILES[p]()).default as unknown as ExamBank))
  return mergeBanks(banks).bank
}
