// Where a student or a professor checks the exam answer keys outside Lab (the panel in src/ui/VerifyKeys.tsx and the static
// page public/for-teachers/). The run itself stays outside Lab on purpose: Colab is Google's, SQL Server is Microsoft's, so the
// check is not "our own engine marking our own homework". `tests/answerKeyChecks.test.ts` keeps /for-teachers/ on these values.

/** The Data Mining check notebook on GitHub, opened by Colab (works once the file is on `main`). */
export const DM_COLAB_URL = 'https://colab.research.google.com/github/StanislavSidorovich/StrataLab/blob/main/notebooks/dm-bank-check.ipynb'

/** Path of the DBMS check script inside the site. */
export const DBMS_CHECK_PATH = 'for-teachers/dbms-check.sql'

/** The teachers' page, per course (static HTML, anchors `#verify-dm` and `#verify-dbms`). */
export const TEACHERS_PATH = 'for-teachers/'
export const teachersAnchor = (course: AnswerKeyCourse) => `${TEACHERS_PATH}#verify-${course}`

export type AnswerKeyCourse = 'dm' | 'dbms'

/** The result line the script prints at the end, built from the numbers in `answerKeyChecks.json`. */
export const dbmsResultLine = (c: { pass: number; fail: number; skip: number }) => `RESULT: PASS ${c.pass} / FAIL ${c.fail} / SKIP ${c.skip}`

/** An address inside the site that holds wherever the app is served from (`base: './'`, a hash route, a sub-path). */
export function siteUrl(path: string, base: string = import.meta.env.BASE_URL, here: string = location.href): string {
  return new URL(path, new URL(base, here)).href
}
