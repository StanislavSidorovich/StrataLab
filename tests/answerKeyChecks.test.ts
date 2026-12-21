// The "Verify the answer key" panel (src/ui/VerifyKeys.tsx) quotes counts from src/data/answerKeyChecks.json. They must equal the
// banks, so a bank that grew without a new run of the check fails here. Run the check, then update the file (and the matching
// numbers on public/for-teachers/index.html, which this test also reads).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import checks from '../src/data/answerKeyChecks.json'
import { DBMS_CHECK_PATH, DM_COLAB_URL, dbmsResultLine, siteUrl, teachersAnchor } from '../src/core/answerKeyLinks'
import { mergeBanks, type ExamBank } from '../src/core/examBank'

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
// the three files scripts/dbms-check/extract.mjs reads (BANK_FILES); dbms-modeling holds drawing questions with no SQL and is not in the script
const DBMS_FILES = ['dbms.bank.json', 'dbms-slides.bank.json', 'dbms-open.bank.json']
const teachers = read('public/for-teachers/index.html')

describe('answer key checks record', () => {
  it('DBMS: PASS + FAIL + SKIP equals the questions in the DBMS banks', () => {
    const banks = DBMS_FILES.map((f) => JSON.parse(read(`src/data/examBanks/${f}`)) as ExamBank)
    const n = mergeBanks(banks).bank.questions.length
    const { pass, fail, skip } = checks.dbms
    expect(pass + fail + skip, 'the DBMS bank changed: run public/for-teachers/dbms-check.sql and update answerKeyChecks.json').toBe(n)
    expect(fail).toBe(0)
  })

  it('DM: the counts equal the text, figure and calculation questions of the DM banks', () => {
    const text = JSON.parse(read('src/data/examBanks/dm.bank.json')).questions
    const figure = JSON.parse(read('src/data/examBanks/dm-figures.bank.json')).questions
    expect(checks.dm.text).toBe(text.length)
    expect(checks.dm.figure).toBe(figure.length)
    expect(checks.dm.calc).toBe([...text, ...figure].filter((q: { calc?: boolean }) => q.calc).length)
    expect(checks.dm.result).toBe('ALL CHECKS PASSED')
  })

  it('dates look like dates and versions like versions', () => {
    for (const c of [checks.dm, checks.dbms]) {
      expect(c.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(c.labVersion).toMatch(/^\d+\.\d+\.\d+$/)
    }
  })

  it('the script prints the line the panel shows, and /for-teachers/ agrees with the data and with the shared links', () => {
    const sql = read(`public/${DBMS_CHECK_PATH}`)
    expect(sql).toContain("N'RESULT: PASS '")
    expect(sql).toContain("N'STOPPED:")
    expect(dbmsResultLine(checks.dbms)).toBe('RESULT: PASS 127 / FAIL 0 / SKIP 24')
    expect(teachers).toContain(dbmsResultLine(checks.dbms))
    expect(teachers).toContain(`<b>${checks.dbms.pass} / ${checks.dbms.pass}</b>`)
    expect(teachers).toContain(`href="${DM_COLAB_URL}"`)
    expect(teachers).toContain('id="verify-dm"')
    expect(teachers).toContain('id="verify-dbms"')
    expect(teachers).toContain('href="dbms-check.sql" download="dbms-check.sql"')
  })

  it('addresses hold under a base path and when the page is on a hash route', () => {
    expect(siteUrl(DBMS_CHECK_PATH, './', 'https://lab.quaera.app/#course=dm&topic=x')).toBe('https://lab.quaera.app/for-teachers/dbms-check.sql')
    expect(siteUrl(DBMS_CHECK_PATH, '/lab/', 'https://example.org/lab/#mock=dbms')).toBe('https://example.org/lab/for-teachers/dbms-check.sql')
    expect(siteUrl(teachersAnchor('dbms'), './', 'https://lab.quaera.app/')).toBe('https://lab.quaera.app/for-teachers/#verify-dbms')
  })
})
