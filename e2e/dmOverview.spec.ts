// The overview that opens before a chapter of the Data Mining course (`#course=dm&chapter=<id>`): from the list on the left, the
// phone's select and All topics; the Introduction's course map; marks of progress; topic links still open the topic; Back, old
// addresses, no saved progress, blocked storage, Theory only, the class page, phone and dark theme. Production build;
// SHOTS=<folder> keeps screenshots. Fails on any console error.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { mergeBanks, type ExamBank } from '../src/core/examBank'

const bank = mergeBanks(readdirSync('src/data/examBanks').filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')) as ExamBank)).bank
const PARTS = [...new Set(bank.topics.map((t) => t.part!))]
const topicsOf = (p: string) => bank.topics.filter((t) => t.part === p)

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR|Cross-Origin Request Blocked/.test(m.text()) && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${test.info().project.name}-p2-${name}.png` })
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const overview = (page: Page) => page.getByTestId('chapter-overview')
const row = (page: Page, ch: string) => page.locator(`[data-testid="dm-rail-chapter"][data-chapter="${ch}"]`)
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('a chapter name opens its overview, a topic link opens the topic, Back returns', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm')
  await expect(page.getByTestId('dm-rail-topic')).toHaveCount(0)
  await row(page, 'prep').click()
  await expect(page).toHaveURL(/#course=dm&chapter=prep$/)
  await expect(overview(page)).toHaveAttribute('data-chapter', 'prep')
  await expect(row(page, 'prep')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('dm-rail-topic')).toHaveCount(topicsOf('prep').length)
  await expect(page.getByTestId('overview-topic')).toHaveCount(topicsOf('prep').length)
  for (const id of ['overview-problem', 'overview-work', 'overview-trap', 'overview-builds']) await expect(page.getByTestId(id)).toBeVisible()
  await expect(page.getByTestId('course-map')).toHaveCount(0)
  await expect(page.getByTestId('theory-only')).toHaveCount(0)
  await page.locator('[data-testid="overview-topic"][data-topic="prep-05"]').click()
  // a topic with Code tasks opens on its first one, so the address may name it
  await expect(page).toHaveURL(/#course=dm&topic=prep-05(&code=prep&t=\d+)?$/)
  await expect(page.getByTestId('course-card')).toHaveAttribute('data-card', 'prep-05')
  await page.goBack()
  await expect(overview(page)).toHaveAttribute('data-chapter', 'prep')
  await page.goForward()
  await page.getByTestId('topic-chapter').click()
  await expect(overview(page)).toHaveAttribute('data-chapter', 'prep')
  // the arrow only folds
  const url = page.url()
  await page.locator('[data-testid="dm-rail-fold"][data-chapter="prep"]').click()
  await expect(page.getByTestId('dm-rail-topic')).toHaveCount(0)
  expect(page.url()).toBe(url)
  // a topic link of the list still opens the topic itself
  await page.locator('[data-testid="dm-rail-fold"][data-chapter="vis"]').click()
  await page.locator('[data-topic-id="vis-02"]').click()
  await expect(page).toHaveURL(/#course=dm&topic=vis-02(&code=vis&t=\d+)?$/)
  await page.getByTestId('course-all-topics').click()
  await page.locator('[data-testid="list-chapter"][data-chapter="som"]').click()
  await expect(overview(page)).toHaveAttribute('data-chapter', 'som')
  done()
})

test('the Introduction is the map of the course, with the exam as the mock page says it', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#course=dm&chapter=intro')
  await expect(page.getByTestId('course-map').locator('li')).toHaveCount(PARTS.length)
  await expect(page.getByTestId('map-link')).toHaveCount(PARTS.length - 1)
  await expect(page.getByTestId('exam-facts')).toContainText('30 questions in 45 minutes, marked out of 20')
  await page.locator('[data-testid="map-link"][data-chapter="assoc"]').click()
  await expect(overview(page)).toHaveAttribute('data-chapter', 'assoc')
  done()
})

test('every chapter fits about one screen at 1366, light and dark, no sideways scroll', async ({ page }) => {
  test.setTimeout(240_000)
  const done = watchErrors(page)
  for (const [w, h] of [[1440, 900], [1366, 768], [375, 812]] as const) {
    await page.setViewportSize({ width: w, height: h })
    for (const p of PARTS) {
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.goto(`/#course=dm&chapter=${p}`)
        await expect(overview(page)).toHaveAttribute('data-chapter', p)
        expect(await sideways(page), `${p} ${w}`).toBeLessThanOrEqual(1)
        await shot(page, `${p}-${w}-${scheme}`)
        if (w === 1366 && scheme === 'light') {
          const height = await overview(page).evaluate((el) => el.getBoundingClientRect().height)
          console.log(`overview ${p}: ${Math.round(height)} px of a 768 px window`)
          // about one screen: the Introduction also holds the map of the course, clustering has 30 topics after the 2026/27 slides, in three columns
          expect(height, p).toBeLessThanOrEqual(p === 'intro' ? 1000 : p === 'clust' ? 1050 : 800)
        }
      }
    }
  }
  done()
})

test('progress marks: none saved, then one answered; Theory only and a blocked storage change nothing', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#course=dm&chapter=reduct')
  const n = bank.questions.filter((q) => q.topic === 'prep-14').length
  await expect(page.getByTestId('overview-mark')).toHaveText(`0/${n}`)
  const id = bank.questions.find((q) => q.topic === 'prep-14')!.id
  await page.evaluate((q) => {
    localStorage.setItem('stratalab.dm-theory-only.v1', '1')
    localStorage.setItem('stratalab.dm-progress', JSON.stringify({ [q]: 'r' }))
  }, id)
  await page.reload()
  await expect(overview(page)).toBeVisible()
  await expect(page.getByTestId('overview-mark')).toHaveText(`1/${n}`)
  await expect(page.getByTestId('overview-topic')).toHaveCount(1)
  await expect(page.getByTestId('overview-start')).toBeVisible()
  done()
})

test('localStorage blocked: the overview still opens', async ({ page }) => {
  const done = watchErrors(page)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get: () => { throw new DOMException('denied', 'SecurityError') } })
  })
  await page.goto('/#course=dm&chapter=vis')
  await expect(overview(page)).toHaveAttribute('data-chapter', 'vis')
  await expect(page.getByTestId('overview-topic')).toHaveCount(topicsOf('vis').length)
  done()
})

test('a phone: from the select and from a topic; an unknown chapter says so; old addresses and the class page are as before', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#course=dm')
  await page.getByTestId('dm-select').selectOption('chapter:clust')
  await expect(overview(page)).toHaveAttribute('data-chapter', 'clust')
  await expect(page.getByTestId('dm-select')).toHaveValue('chapter:clust')
  await page.locator('[data-testid="overview-topic"][data-topic="kmeans-01"]').click()
  await expect(page.getByTestId('dm-select')).toHaveValue('kmeans-01')
  await page.goto('/#course=dm&chapter=nope')
  await expect(page.getByTestId('course-unknown')).toContainText('no chapter “nope”')
  await expect(page.getByTestId('course-parts')).toBeVisible()
  await page.goto('/#course=dm&topic=prep-05&q=2')
  await expect(page.getByTestId('course-card')).toBeAttached()
  await expect(overview(page)).toHaveCount(0)
  await page.goto('/#course=dm&class=1')
  await expect(page.getByTestId('dm-class-page')).toBeVisible()
  await expect(overview(page)).toHaveCount(0)
  done()
})
