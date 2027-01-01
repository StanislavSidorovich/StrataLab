// BPM, the third course: "Theory in short" (`#course=bpm&theory=<chapter>&tab=<tab>`) and the mock exam (`#mock=bpm`), the way
// in from the Courses menu, the links between them, time running out, a reload, blocked storage, a phone. Neither page may
// start DuckDB. SHOTS=<dir> saves screenshots at three sizes in both themes. Fails on any console error.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { tabsOf } from '../src/core/dmShort'
import { CHAPTERS } from '../src/data/bpmShort/chapters'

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
const sideways = (page: Page) => page.evaluate(() => {
  const m = document.querySelector('.dc-main, .mk-root')
  return Math.max(document.documentElement.scrollWidth - innerWidth, m ? m.scrollWidth - m.clientWidth : 0)
})
const dark = (page: Page, on: boolean) => page.evaluate((d) => document.documentElement.classList.toggle('dark', d), on)
const at = async (page: Page, chapter: string, tab: string) => {
  await expect(page.getByTestId('theory')).toHaveAttribute('data-chapter', chapter)
  await expect(page.getByTestId('theory')).toHaveAttribute('data-tab', tab)
}
const chips = (page: Page) => page.getByTestId('mock-chips').getByRole('button')

test.use({ viewport: { width: 1536, height: 864 } })
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.welcome-seen', '1')
  } catch {
    /* the blocked-storage test */
  }
}))

test('from the Courses menu to the theory, its tabs and on to the chapter questions, without DuckDB', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Business Process Management/ }).click()
  await expect(page).toHaveURL(/#course=bpm&theory=1$/)
  await at(page, 'ch1', 'ideas')
  await expect(page.getByTestId('theory-chapter')).toHaveCount(10)
  await page.getByTestId('theory-next').click()
  await at(page, 'ch1', tabsOf(CHAPTERS[0])[1].id)
  await page.reload()
  await at(page, 'ch1', tabsOf(CHAPTERS[0])[1].id)

  const engine: string[] = []
  page.on('request', (r) => {
    if (/duckdb/i.test(r.url()) && r.url().endsWith('.wasm')) engine.push(r.url())
  })
  await page.goto('/#course=bpm&theory=ch3a&tab=more')
  await expect(page.getByTestId('theory-link')).toHaveCount(0)
  await page.goto('/#mock=bpm&preset=quick&topics=ch3&seed=1')
  await expect(chips(page)).toHaveCount(10)
  await expect(page).toHaveURL(/#mock=bpm&.*preset=quick&topics=ch3&seed=1/)
  expect(engine).toEqual([])
  clean()
})

test('a mistyped address says so and stays in the section', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=bpm&theory=ch9')
  await expect(page.getByTestId('theory-unknown')).toBeVisible()
  await expect(page.getByTestId('theory')).toHaveAttribute('data-chapter', 'ch1')
  await page.goto('/#mock=bpm&preset=quick&topics=ch9&seed=1')
  await expect(page.getByTestId('mock-exam')).toBeVisible()
  clean()
})

test('exam format: the card, 30 questions, a reload, time running out, and a wrong answer leads to its chapter', async ({ page }) => {
  const clean = watchErrors(page)
  await page.clock.install()
  await page.goto('/#mock=bpm')
  await expect(page.getByTestId('mock-start')).toBeVisible()
  await expect(page.getByTestId('preset-exam')).toContainText('The official format is not announced')
  await expect(page.getByTestId('preset-exam')).toContainText('30 questions')
  await expect(page.getByTestId('preset-short')).toContainText('10 questions')
  await expect(page.getByTestId('mock-bpm-note')).toContainText('Unofficial')
  await expect(page.getByTestId('mock-verify')).toHaveCount(0)
  await shot(page, 'mock-start-1536')
  await page.getByTestId('preset-exam').click()
  await expect(chips(page)).toHaveCount(30)
  await expect(page.getByTestId('mock-timer')).toContainText(/4[45]:\d\d/)
  await page.getByRole('radiogroup', { name: 'Answers' }).getByRole('radio').first().click()
  await chips(page).nth(2).click()
  const stem = await page.getByTestId('mock-stem').innerText()
  await shot(page, 'mock-attempt-1536')
  await page.reload()
  await expect(chips(page).nth(2)).toHaveAttribute('aria-current', 'step')
  await expect(page.getByTestId('mock-stem')).toHaveText(stem, { useInnerText: true })
  await page.clock.fastForward('46:00')
  await expect(page.getByTestId('mock-review')).toBeVisible()
  await expect(page.getByTestId('mock-total')).toContainText('/ 30')
  await shot(page, 'mock-result-1536')
  const link = page.getByTestId('mock-study').first()
  await expect(link).toContainText(/Theory in short: chapter [1-8]/)
  await link.click()
  await expect(page.getByTestId('bpm-theory')).toBeVisible()
  await expect(page.getByTestId('theory-unknown')).toHaveCount(0)
  clean()
})

test('BPM marks stay apart from the other courses', async ({ page }) => {
  await page.goto('/#mock=bpm')
  await page.getByTestId('preset-short').click()
  await expect(chips(page)).toHaveCount(10)
  await page.getByTestId('mock-submit').click()
  await page.getByTestId('mock-submit-final').click()
  await expect(page.getByTestId('mock-review')).toBeVisible()
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('quaera.mock.')))
  expect(keys).toContain('quaera.mock.bpm')
  expect(keys.filter((k) => /\.(dm|dbms)$/.test(k))).toEqual([])
})

test('blocked storage: both pages still work', async ({ page }) => {
  const clean = watchErrors(page)
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get: () => { throw new DOMException('blocked', 'SecurityError') } })
  })
  await page.goto('/#course=bpm&theory=ch2')
  await at(page, 'ch2', 'ideas')
  await page.getByTestId('theory-next').click()
  await page.getByTestId('theory-to-mock').click()
  await page.getByTestId('preset-short').click()
  await expect(chips(page)).toHaveCount(10)
  clean()
})

test('every tab fits three sizes, light and dark, and its figures are drawn', async ({ page }) => {
  test.setTimeout(600_000)
  const clean = watchErrors(page)
  for (const [w, h] of [[375, 740], [1536, 864], [1920, 1080]] as const) {
    await page.setViewportSize({ width: w, height: h })
    for (const c of CHAPTERS) {
      for (const t of tabsOf(c)) {
        await page.goto(`/#course=bpm&theory=${c.id}&tab=${t.id}`)
        await at(page, c.id, t.id)
        expect(await sideways(page), `${w} ${c.id}/${t.id}`).toBeLessThanOrEqual(1)
        const small = await page.locator('.bpm-fig svg:visible').evaluateAll((list) => list.filter((s) => s.getBoundingClientRect().width < 40).length)
        expect(small, `${w} ${c.id}/${t.id} figures`).toBe(0)
        if (['ch3a', 'ch6a', 'ch7', 'ch8'].includes(c.id)) {
          await shot(page, `${c.id}-${t.id}-${w}`)
          await dark(page, true)
          await shot(page, `${c.id}-${t.id}-${w}-dark`)
          await dark(page, false)
        }
      }
    }
    await page.goto('/#mock=bpm')
    await expect(page.getByTestId('mock-start')).toBeVisible()
    expect(await sideways(page), `${w} mock`).toBeLessThanOrEqual(1)
    await shot(page, `mock-${w}`)
    await dark(page, true)
    await shot(page, `mock-${w}-dark`)
    await dark(page, false)
  }
  clean()
})
