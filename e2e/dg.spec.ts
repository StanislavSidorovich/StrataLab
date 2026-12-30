// Data Governance, the fourth course: the way in from the Courses menu, the theory and its chapter tests, and the mock exam
// (`#mock=dg`): the three parts, the case on a wide screen and a phone, "select all that apply", a reload, time running out,
// the result by part and by session, blocked storage. Neither page may fail on a console error. SHOTS=<dir> saves screenshots.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { DG_EXAM, dgExam, dgPartOf } from '../src/core/dgExam'
import { drawPaper, type ExamBank } from '../src/core/examBank'
import bankFile from '../src/data/examBanks/dg.bank.json' with { type: 'json' }

const bank = bankFile as unknown as ExamBank
const paper = drawPaper(bank, dgExam(bank, DG_EXAM, 1)!, 1)
const questions = paper.items.map((it) => bank.questions.find((q) => q.id === it.id)!)
const firstB = questions.findIndex((q) => dgPartOf(q) === 'B')
const firstC = questions.findIndex((q) => dgPartOf(q) === 'C')

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  for (const dark of [false, true]) {
    await page.evaluate((d) => document.documentElement.classList.toggle('dark', d), dark)
    await page.screenshot({ path: `${dir}/${name}${dark ? '-dark' : ''}.png` })
  }
  await page.evaluate(() => document.documentElement.classList.remove('dark'))
}
const sideways = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.dc-main, .mk-root')].map((m) => m.scrollWidth - m.clientWidth)))
const chips = (page: Page) => page.getByTestId('mock-chips').getByRole('button')
const boxes = (page: Page) => page.getByRole('group', { name: 'Answers' }).getByRole('checkbox')

test.use({ viewport: { width: 1536, height: 864 } })
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.welcome-seen', '1')
  } catch {
    /* the blocked-storage test */
  }
}))

test('from the Courses menu to the theory, and a chapter to its paper of the mock exam', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: /^DG: Theory in short/ }).click()
  await expect(page).toHaveURL(/#course=dg&theory=1$/)
  // six chapters and the Exam sprint page
  await expect(page.getByTestId('theory-chapter')).toHaveCount(7)
  await expect(page.getByTestId('dg-rail-mock')).toContainText('18, 20 or 36 questions')
  await shot(page, 'theory-1536')
  await page.goto('/#course=dg&theory=ch2&tab=more')
  await expect(page.getByTestId('theory-link')).toHaveCount(0)
  await page.goto('/#mock=dg&preset=quick&topics=ch2&seed=1')
  await expect(page).toHaveURL(/#mock=dg&.*preset=quick&topics=ch2&seed=1/)
  await expect(chips(page).first()).toBeVisible()
  clean()
})

test('exam format: parts, multi, the case, a reload, time running out, the result by part and session', async ({ page }) => {
  const clean = watchErrors(page)
  await page.clock.install()
  await page.goto('/#mock=dg')
  await expect(page.getByTestId('preset-exam')).toContainText('90 minutes')
  await expect(page.getByTestId('preset-short')).toContainText('45 minutes')
  await expect(page.getByTestId('mock-dg-note')).toContainText('Unofficial student questions.')
  await shot(page, 'start-1536')
  await page.goto(`/#mock=dg&exam=${DG_EXAM}&seed=1`)
  await expect(chips(page)).toHaveCount(paper.items.length)
  await expect(page.getByTestId('mock-timer')).toContainText(/(90:00|89:\d\d)/)
  await expect(page.getByTestId('mock-part')).toHaveText('Part A: Concepts in Context')
  await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()

  // part B: ticking, unticking, several at once
  await chips(page).nth(firstB).click()
  await expect(page.getByTestId('mock-multi-rule')).toContainText('A wrong selection deducts')
  await expect(boxes(page)).toHaveCount(5)
  await boxes(page).nth(0).click()
  await boxes(page).nth(0).click()
  await expect(chips(page).nth(firstB)).not.toHaveAttribute('data-done')
  for (let i = 0; i < 5; i++) await boxes(page).nth(i).click()
  await expect(chips(page).nth(firstB)).toHaveAttribute('data-done', 'true')
  await shot(page, 'multi-1536')

  // part C: the case beside every one of its questions on a wide screen
  for (let i = firstC; i < paper.items.length; i++) {
    await chips(page).nth(i).click()
    await expect(page.getByTestId('mock-case-body')).toBeInViewport()
  }
  await shot(page, 'case-1536')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await expect(page.getByTestId('mock-case-body')).toBeInViewport()
  expect(await sideways(page)).toBeLessThanOrEqual(1)
  await shot(page, 'case-1920')

  // on a phone: a button that stays on screen, and the case under it
  await page.setViewportSize({ width: 375, height: 740 })
  await chips(page).nth(firstC).click()
  await expect(page.getByTestId('mock-case-body')).toBeHidden()
  await page.getByTestId('mock-next').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('mock-case-toggle')).toBeInViewport()
  // not only on screen: nothing lies over it
  expect(await page.getByTestId('mock-case-toggle').evaluate((b) => {
    const r = b.getBoundingClientRect()
    return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
  })).toBe(true)
  await shot(page, 'case-375-scrolled')
  await page.getByTestId('mock-case-toggle').click()
  await expect(page.getByTestId('mock-case-body')).toBeInViewport()
  await shot(page, 'case-375-open')
  expect(await sideways(page)).toBeLessThanOrEqual(1)
  await page.getByTestId('mock-case-toggle').click()
  await shot(page, 'case-375')
  await page.setViewportSize({ width: 1536, height: 864 })

  await page.reload()
  await expect(chips(page).nth(firstC)).toHaveAttribute('aria-current', 'step')
  await chips(page).nth(firstB).click()
  await expect(boxes(page).nth(4)).toHaveAttribute('aria-checked', 'true')

  await page.clock.fastForward('01:31:00')
  await expect(page.getByTestId('mock-total')).toContainText('/ 20')
  await expect(page.getByTestId('mock-dg-parts').getByRole('listitem')).toHaveCount(3)
  await expect(page.getByTestId('mock-dg-sessions').getByRole('listitem')).toHaveCount(6)
  await expect(page.getByTestId('mock-partial').first()).toContainText('share of the points')
  await shot(page, 'result-1536')
  await page.setViewportSize({ width: 375, height: 740 })
  expect(await sideways(page)).toBeLessThanOrEqual(1)
  await shot(page, 'result-375')
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.getByTestId('mock-dg-sessions').getByRole('link', { name: /Repeat chapter/ }).first().click()
  await expect(page.getByTestId('dg-theory')).toBeVisible()
  await expect(page.getByTestId('theory-unknown')).toHaveCount(0)
  await page.goto('/#mock=dg')
  await expect(page.getByTestId('preset-exam').getByTestId('mock-best')).toContainText('/ 20')
  clean()
})

// one full paper each way, answered through the screen
for (const [way, expected] of [['right', 20], ['wrong', 0], ['partial', null]] as const) {
  test(`a full exam answered ${way} gives its mark`, async ({ page }) => {
    test.setTimeout(120_000)
    const clean = watchErrors(page)
    await page.goto(`/#mock=dg&exam=${DG_EXAM}&seed=1`)
    await expect(chips(page)).toHaveCount(36)
    let want = 0
    for (const [i, q] of questions.entries()) {
      const multi = q.kind === 'multi'
      const right = q.options!.filter((o) => o.right)
      // "partial": everything right, but only one of the right options of each "select all that apply"
      const pick = way === 'wrong' ? (multi ? q.options!.filter((o) => !o.right) : q.options!.filter((o) => !o.right).slice(0, 1)) : way === 'partial' && multi ? right.slice(0, 1) : right
      want += way === 'wrong' ? 0 : paper.items[i].points * (way === 'partial' && multi ? 1 / right.length : 1)
      await chips(page).nth(i).click()
      const options = page.getByRole(multi ? 'group' : 'radiogroup', { name: 'Answers' }).getByRole(multi ? 'checkbox' : 'radio')
      for (const o of pick) await options.filter({ has: page.getByText(o.text, { exact: true }) }).click()
    }
    if (expected !== null) expect(want).toBeCloseTo(expected, 6)
    else expect(want).toBeGreaterThan(14)
    await page.getByTestId('mock-submit').click()
    await page.getByTestId('mock-submit-final').click()
    const total = await page.getByTestId('mock-total').innerText()
    expect(Number.parseFloat(total.replace(',', '.').match(/[\d.,]+(?=\s*\/\s*20)/)![0]), total).toBeCloseTo(want, 1)
    await shot(page, `result-${way}`)
    clean()
  })
}

test('a double click on Submit is one Submit, and the short exam draws its paper', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#mock=dg')
  await page.getByTestId('preset-short').click()
  await expect(chips(page).first()).toBeVisible()
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').dblclick()
  await expect(page.getByTestId('mock-result')).toBeVisible()
  await expect(page.getByTestId('mock-total')).toContainText('0')
  await expect(page).toHaveURL(/#mock=dg/)
  clean()
})

test('blocked storage: theory and mock exam still work', async ({ page }) => {
  const clean = watchErrors(page)
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get: () => { throw new DOMException('blocked', 'SecurityError') } })
  })
  await page.goto('/#course=dg&theory=1')
  await page.getByTestId('theory-to-mock').click()
  await page.getByTestId('preset-exam').click()
  await expect(chips(page).first()).toBeVisible()
  clean()
})

test('theory and start page fit a phone, light and dark', async ({ page }) => {
  const clean = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 740 })
  for (const [hash, name] of [['#course=dg&theory=1', 'theory-375'], ['#mock=dg', 'start-375']]) {
    await page.goto(`/${hash}`)
    await expect(page.getByTestId(hash.startsWith('#mock') ? 'mock-start' : 'theory')).toBeVisible()
    expect(await sideways(page), name).toBeLessThanOrEqual(1)
    await shot(page, name)
  }
  clean()
})
