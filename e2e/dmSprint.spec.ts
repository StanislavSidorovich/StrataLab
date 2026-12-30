// "Exam sprint" (`#course=dm&sprint=1`, src/ui/DmSprint.tsx): the whole way, a reload in the middle, keys, a double click,
// the print view, a phone, the dark theme, blocked storage. It reads the facts file, so a new file needs no change here.
// SHOTS=<dir> saves screenshots. Fails on any console error.
import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { factsFor, parseSprint, sprintKey } from '../src/core/sprint'
import { CARD_TOPIC } from '../src/data/dmCards'

const FACTS = parseSprint(JSON.parse(readFileSync('src/data/dmSprint.json', 'utf8'))).facts
const N = factsFor(FACTS, 30).length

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
  await page.screenshot({ path: `${dir}/${name}.png` })
}
test.use({ viewport: { width: 1920, height: 1080 } })
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.welcome-seen', '1')
  } catch {
    /* the blocked-storage test */
  }
}))

const card = (page: Page) => page.getByTestId('sprint-card')

test('the whole way, a reload in the middle and the end', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dm')
  await page.getByTestId('list-sprint').click()
  await expect(page.getByTestId('sprint-30')).toContainText(`${N} fact`)
  await expect(page.getByTestId('sprint-60')).toContainText(`${FACTS.length} fact`)
  await shot(page, '1-start-1920')
  await page.getByTestId('sprint-30').click()
  await expect(card(page)).toHaveAttribute('data-fact', FACTS[0].id)
  await expect(page.getByTestId('sprint-answer')).toHaveCount(0)
  await shot(page, '2-question-1920')
  await expect(page.getByTestId('sprint-time')).not.toContainText('0:00', { timeout: 5000 }) // the time runs, and stops nothing
  await page.keyboard.press('1') // no mark before the answer is open
  await expect(card(page)).toHaveAttribute('data-fact', FACTS[0].id)
  await page.locator('body').click({ position: { x: 1800, y: 900 } })
  await page.keyboard.press('Space')
  await expect(page.getByTestId('sprint-answer')).toBeVisible()
  await shot(page, '3-answer-1920')
  await page.keyboard.press('2') // the first one goes to the end
  await expect(card(page)).toHaveAttribute('data-fact', FACTS[1].id)
  await page.getByTestId('sprint-show').click()
  await page.getByTestId('sprint-knew').dblclick() // one mark, and the next answer stays closed
  await expect(page.getByTestId('sprint-count')).toContainText(`1 of ${N} known`)
  await expect(card(page)).toHaveAttribute('data-fact', FACTS[2 % N].id)
  await expect(page.getByTestId('sprint-answer')).toHaveCount(0)

  await page.reload()
  await expect(page.getByTestId('sprint-count')).toContainText(`1 of ${N} known`)
  await expect(card(page)).toHaveAttribute('data-fact', FACTS[2 % N].id)
  for (let i = 0; i < N - 1; i++) {
    await page.getByTestId('sprint-show').click()
    await page.getByTestId('sprint-knew').click()
  }
  await expect(page.getByTestId('sprint-done')).toContainText(`${N - 1} of ${N} known the first time`)
  await expect(page.getByTestId('sprint-repeated').getByRole('link')).toHaveText([FACTS[0].title])
  await expect(page.getByTestId('sprint-mock')).toHaveAttribute('href', /#mock=dm/)
  await shot(page, '4-end-1920')
  await page.getByTestId('sprint-again').click()
  await expect(card(page)).toHaveAttribute('data-fact', FACTS[0].id)
  await page.getByTestId('sprint-show').click()
  await page.getByTestId('sprint-fullcard').click()
  await expect(page).toHaveURL(new RegExp(`topic=${FACTS[0].topic}`))
  await page.goBack()
  await expect(card(page)).toHaveAttribute('data-fact', FACTS[0].id)
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('sprint-over').click()
  await expect(page.getByTestId('sprint-start')).toBeVisible()
  await expect(page.getByTestId('sprint-30')).not.toContainText('known')
  clean()
})

/** Open the answer of one fact: everything before it is marked known. */
async function openFact(page: Page, id: string) {
  const known = FACTS.slice(0, FACTS.findIndex((f) => f.id === id)).map((f) => f.id)
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [sprintKey('dm'), JSON.stringify({ minutes: 60, known, repeated: [], seconds: 0 })])
  await page.reload()
  await expect(card(page)).toHaveAttribute('data-fact', id)
  await page.getByTestId('sprint-show').click()
}
const rowsOf = (f: (typeof FACTS)[number]) => f.rows?.length ?? 0
const longest = [...FACTS].sort((a, b) => (b.fact?.length ?? 0) - (a.fact?.length ?? 0))[0]
const tallest = [...FACTS].sort((a, b) => rowsOf(b) - rowsOf(a))[0]

test('the longest fact and the longest table, wide and on a phone; a card that is not there has no link', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dm&sprint=1')
  for (const [width, height] of [[1920, 1080], [375, 740]]) {
    await page.setViewportSize({ width, height })
    for (const f of [tallest, longest]) {
      await openFact(page, f.id)
      await expect(card(page).locator('tr')).toHaveCount(rowsOf(f))
      // nothing is cut off sideways, and the marks can be pressed
      const over = await page.evaluate(() => Math.max(...['.dc-main', '.sp-card'].map((q) => document.querySelector(q)!.scrollWidth - document.querySelector(q)!.clientWidth)))
      expect(over).toBeLessThanOrEqual(0)
      await expect(page.getByTestId('sprint-knew')).toBeInViewport()
      await shot(page, `7-${f.id}-${width}`)
      await page.getByTestId('sprint-mixup').scrollIntoViewIfNeeded()
      await expect(page.getByTestId('sprint-mixup')).toBeInViewport()
    }
  }
  for (const f of FACTS) {
    if (CARD_TOPIC[f.topic]) continue
    await openFact(page, f.id)
    await expect(page.getByTestId('sprint-fullcard'), f.id).toHaveCount(0)
  }
  clean()
})

test('the print view: every fact of the length, light, no buttons on paper', async ({ page }) => {
  const clean = watchErrors(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/#course=dm&sprint=1&print=60')
  await expect(page.getByTestId('sprint-print-fact')).toHaveCount(factsFor(FACTS, 60).length)
  await expect(page.getByTestId('sprint-print')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await expect(page.getByTestId('sprint-do-print')).toBeHidden()
  await expect(page.getByTestId('course-page')).toBeHidden()
  const tall = await page.evaluate(() => [document.documentElement.scrollHeight, document.querySelector('.sp-print')!.getBoundingClientRect().height])
  expect(tall[0]).toBeGreaterThanOrEqual(tall[1])
  await shot(page, '6-print-1920')
  clean()
})

test('a phone, dark, with a storage that refuses', async ({ page }) => {
  const clean = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 740 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error('blocked')
    }
    Storage.prototype.getItem = () => {
      throw new Error('blocked')
    }
  })
  await page.goto('/#course=dm&sprint=1')
  await expect(page.getByTestId('sprint-unsaved')).toBeVisible()
  await page.getByTestId('sprint-30').click()
  await page.getByTestId('sprint-show').click()
  await expect(page.getByTestId('sprint-knew')).toBeInViewport()
  const over = await page.evaluate(() => {
    const m = document.querySelector('.dc-main')!
    return m.scrollWidth - m.clientWidth
  })
  expect(over).toBeLessThanOrEqual(0)
  await shot(page, '5-answer-375-dark')
  await page.getByTestId('sprint-knew').click()
  await expect(page.getByTestId('sprint-count')).toContainText(`1 of ${N} known`)
  clean()
})
