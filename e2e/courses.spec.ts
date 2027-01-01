// The Courses page (`#courses`), the short Courses menu and the course switcher of the headers: every card leads where it says,
// "Continue" follows the last course page, old links still work, a phone and the keyboard. No console error.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

test.use({ viewport: { width: 1536, height: 864 } })
// (a blank page between two addresses has no storage)
test.beforeEach(({ page }) => page.addInitScript(() => location.protocol.startsWith('http') && localStorage.setItem('stratalab.welcome-seen', '1')))

const card = (page: Page, id: string) => page.locator(`[data-testid="course-card"][data-course="${id}"]`)
const switchTo = async (page: Page, name: string) => {
  await page.getByTestId('course-switch').click()
  await page.getByRole('menu', { name: 'Course' }).getByRole('menuitem', { name }).click()
}

// [course, theory, tests, mock, special link, where it goes, what is on that page]
const CARDS = [
  ['dbms', 'dbms-theory', 'mock-exam', 'SQL practice', /#practice=exam$/, 'sql-practice'],
  ['dm', 'course-page', 'dm-picker', 'Whole project', /#project=dm$/, 'project-home'],
  ['bpm', 'bpm-theory', 'test-list', null, null, null],
  ['dg', 'dg-theory', 'test-list', 'Exam sprint', /#course=dg&theory=sprint$/, 'dg-theory'],
  ['bi', 'bi-theory', 'test-list', 'Build the pipeline', /#course=bi&build=1$/, 'bi-pipeline'],
] as const

test('all five cards in view, with numbers; every button and special link leads where it says; Back returns', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#courses')
  await expect(page.getByTestId('course-card')).toHaveCount(5)
  await expect(page.getByTestId('courses-start')).toBeVisible()
  await expect(page.getByTestId('course-size')).toHaveText(Array(5).fill(/^\d+ chapters · \d+ min to read · \d+ questions$/))
  await expect(page.getByTestId('course-progress')).toHaveText(Array(5).fill('No chapter read yet'))
  for (const c of await page.getByTestId('course-card').all()) await expect(c).toBeInViewport({ ratio: 1 })
  await expect(card(page, 'bpm').getByRole('link', { name: /Draw it in Quaera Flow/ })).toHaveAttribute('href', 'https://flow.quaera.app')

  for (const [id, theory, tests, special, url, at] of CARDS) {
    await page.goto('/#courses')
    await card(page, id).getByTestId('course-theory').click()
    await expect(page.getByTestId(theory), `${id} theory`).toBeVisible()
    await page.goBack()
    await expect(page.getByTestId('courses-page')).toBeVisible()
    await card(page, id).getByTestId('course-tests').click()
    await expect(page.getByTestId(tests), `${id} tests`).toBeVisible()
    await page.goBack()
    await card(page, id).getByTestId('course-mock').click()
    await expect(page).toHaveURL(new RegExp(`#mock=${id}$`))
    await expect(page.getByTestId('mock-exam')).toBeVisible()
    await page.goBack()
    if (!special) continue
    await card(page, id).getByRole('link', { name: special }).click()
    await expect(page).toHaveURL(url)
    await expect(page.getByTestId(at), `${id} ${special}`).toBeVisible()
    await expect(page.getByTestId('courses-page')).toHaveCount(0)
  }
  clean()
})

test('Continue follows the last course page, and the card counts the chapter that was read', async ({ page }) => {
  await page.goto('/#course=dg&theory=ch3')
  await expect(page.getByTestId('dg-theory')).toBeVisible()
  const tabs = await page.getByRole('tab').count()
  for (let i = 0; i < tabs; i++) await page.getByRole('tab').nth(i).click()
  await page.goto('/#courses')
  await expect(page.getByTestId('courses-continue')).toHaveText(/Continue: Data Governance, chapter 3/)
  await expect(card(page, 'dg').getByTestId('course-progress')).toContainText('1 of 6 chapters read')
  await page.getByTestId('courses-continue').click()
  await expect(page).toHaveURL(/#course=dg&theory=ch3/)
})

test('a broken stored place and a blocked storage do no harm', async ({ page }) => {
  const clean = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.course-last.v1', '{oops'))
  await page.goto('/#courses')
  await expect(page.getByTestId('courses-start')).toBeVisible()
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new Error('blocked')
    }
    Storage.prototype.setItem = () => {
      throw new Error('blocked')
    }
  })
  await page.reload()
  await expect(page.getByTestId('course-card')).toHaveCount(5)
  await expect(page.getByTestId('courses-start')).toBeVisible()
  clean()
})

test('the Courses menu is short; a name opens that course theory', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/')
  const button = page.getByRole('button', { name: 'Courses', exact: true })
  await button.click()
  const menu = page.getByRole('menu', { name: 'Courses' })
  await expect(menu.getByRole('menuitem')).toHaveText([/^All courses/, /^Database Management Systems/, /^Data Mining/, /^Business Process/, /^Data Governance/, /^Business Intelligence/, /^Verify the answer keys/])
  await menu.getByRole('menuitem', { name: /^Database Management Systems/ }).click()
  await expect(page).toHaveURL(/#practice=exam&theory=1/)
  await expect(page.getByTestId('dbms-theory')).toBeVisible()
})

test('the switcher keeps the kind of page; Escape closes it; All courses', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=bpm&theory=1')
  await switchTo(page, 'Database Management Systems')
  await expect(page.getByTestId('dbms-theory')).toBeVisible()
  await switchTo(page, 'Data Mining')
  await expect(page).toHaveURL(/#course=dm&theory=1/)
  await switchTo(page, 'Business Intelligence')
  await expect(page.getByTestId('bi-theory')).toBeVisible()
  await page.getByTestId('theory-to-tests').click()
  await switchTo(page, 'Data Governance')
  await expect(page).toHaveURL(/#course=dg&tests=1$/)
  await page.goto('/#mock=dg')
  await switchTo(page, 'Data Mining')
  await expect(page).toHaveURL(/#mock=dm$/)
  await page.goBack()
  await expect(page).toHaveURL(/#mock=dg$/)
  await page.getByTestId('course-switch').click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu', { name: 'Course' })).toHaveCount(0)
  await expect(page.getByTestId('course-switch')).toBeFocused()
  // by keyboard: Enter opens, the arrow moves, Enter goes
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Database Management Systems' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#mock=dm$/)
  await switchTo(page, 'All courses')
  await expect(page.getByTestId('courses-page')).toBeVisible()
  await card(page, 'dg').getByTestId('course-theory').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('dg-theory')).toBeVisible()
  clean()
})

test('old links still work', async ({ page }) => {
  const clean = watchErrors(page)
  for (const [address, testid] of [
    ['/#mock=bpm', 'mock-exam'],
    ['/#course=bpm&theory=1', 'bpm-theory'],
    ['/#practice=exam', 'sql-practice'],
    ['/#practice=python', 'sql-practice'],
    ['/#course=dbms&theory=1', 'dbms-theory'],
  ] as const) {
    await page.goto('about:blank')
    await page.goto(address)
    await expect(page.getByTestId(testid), address).toBeVisible()
  }
  clean()
})

test('a phone: one column, nothing sideways, on the page and in the headers', async ({ page }) => {
  const sideways = () => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.mk-root, .dc-main, .mk-top')].map((m) => m.scrollWidth - m.clientWidth)))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#courses')
  await expect(page.getByTestId('course-size')).toHaveText(Array(5).fill(/questions/))
  expect(await sideways()).toBeLessThanOrEqual(1)
  const boxes = await Promise.all((await page.getByTestId('course-card').all()).map((c) => c.boundingBox()))
  expect(new Set(boxes.map((b) => Math.round(b!.x))).size).toBe(1)
  for (const address of ['/#course=dm&theory=1', '/#course=bpm&theory=1', '/#mock=dbms', '/#practice=exam&theory=1']) {
    await page.goto(address)
    await expect(page.getByTestId('course-switch')).toBeVisible()
    expect(await sideways(), address).toBeLessThanOrEqual(1)
  }
})

test('a scheme on each card, and "How it works" as the sixth cell with no link; reduced motion keeps them still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/#courses')
  await expect(page.getByTestId('course-art')).toHaveCount(5)
  await expect(page.getByTestId('courses-how')).toContainText('Check yourself on a mock exam')
  await expect(page.getByTestId('courses-how').getByRole('link')).toHaveCount(0)
  await card(page, 'bi').hover()
  expect(await card(page, 'bi').evaluate((c) => c.getAnimations({ subtree: true }).filter((a) => 'animationName' in a).length)).toBe(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(() => card(page, 'bi').evaluate((c) => c.getAnimations({ subtree: true }).filter((a) => 'animationName' in a).length)).toBeGreaterThan(0)
})
