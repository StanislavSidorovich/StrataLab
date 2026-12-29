// "Theory in short" and, under it, "Mock exam" at the top of the left panel of every course (src/ui/CourseButtons.tsx): the same
// place, size and look on DBMS, Data Mining and BPM, the theory page marked; DBMS has its section test above the tasks.
import { expect, test, type Page } from '@playwright/test'
import { CHAPTERS as BPM } from '../src/data/bpmShort/chapters'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

const minutes = BPM.reduce((n, c) => n + c.minutes, 0)
const PAGES = [
  ['rail', '#practice=exam', false],
  ['rail', '#practice=exam&at=joins', false],
  ['rail', '#practice=exam&theory=1', true],
  ['dm-rail', '#course=dm', false],
  ['dm-rail', '#course=dm&topic=eval-10', false],
  ['dm-rail', '#course=dm&sprint=1', false],
  ['dm-rail', '#course=dm&theory=1', true],
  ['bpm-rail', '#course=bpm&theory=1', true],
] as const

const boxes = async (page: Page, id: string) => {
  const theory = page.getByTestId(`${id}-theory`)
  const mock = page.getByTestId(`${id}-mock`)
  await expect(theory).toBeInViewport({ ratio: 1 })
  await expect(mock).toBeInViewport({ ratio: 1 })
  return [(await theory.boundingBox())!, (await mock.boundingBox())!]
}

for (const size of [{ width: 1920, height: 1080 }, { width: 1536, height: 864 }]) {
  test(`one block on every course at ${size.width}`, async ({ page }) => {
    const clean = watchErrors(page)
    await page.setViewportSize(size)
    const seen: { hash: string; x: number; y: number; h: number[] }[] = []
    for (const [id, hash, onTheory] of PAGES) {
      await page.goto(`/${hash}`)
      const [t, m] = await boxes(page, id)
      expect(m.y, `${hash}: the mock exam is under the theory`).toBeGreaterThan(t.y)
      expect(m.width).toBeCloseTo(t.width, 0)
      // measured from the top of the panel: Data Mining, BPM and the theory pages have a header of their own over it
      const panel = (await page.getByTestId(`${id}-theory`).locator('xpath=ancestor::nav[1]').boundingBox())!
      seen.push({ hash, x: Math.round(t.x), y: Math.round(t.y - panel.y), h: [Math.round(t.height), Math.round(m.height)] })
      const theory = page.getByTestId(`${id}-theory`)
      if (onTheory) await expect(theory).toHaveAttribute('aria-current', 'page')
      else await expect(theory).not.toHaveAttribute('aria-current', /.*/)
    }
    expect(new Set(seen.map((s) => s.x)).size, JSON.stringify(seen)).toBe(1)
    expect(new Set(seen.map((s) => s.h.join())).size, JSON.stringify(seen)).toBe(1)
    expect(new Set(seen.map((s) => s.y)).size, JSON.stringify(seen)).toBe(1)
    await expect(page.getByTestId('bpm-rail-theory')).toContainText(`8 chapters, ${minutes} min`)
    clean()
  })
}

test('the buttons open the theory and the mock exam, also without localStorage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError') } })
  })
  for (const [id, from, theory, mock] of [
    ['rail', '#practice=exam', /theory=/, /#mock=dbms/],
    ['dm-rail', '#course=dm', /#course=dm&theory=1/, /#mock=dm/],
  ] as const) {
    await page.goto(`/${from}`)
    await page.getByTestId(`${id}-theory`).click()
    await expect(page).toHaveURL(theory)
    await page.getByTestId(`${id}-mock`).click()
    await expect(page).toHaveURL(mock)
    await expect(page.getByTestId('mock-exam')).toBeVisible()
  }
  await page.goto('/#course=bpm&theory=ch2')
  await page.getByTestId('bpm-rail-theory').click()
  await expect(page).toHaveURL(/theory=ch2/) // already on the theory: the place is kept
  await page.getByTestId('bpm-rail-mock').click()
  await expect(page).toHaveURL(/#mock=bpm/)
})

test('the section test stands above the tasks of a tested section, on a phone too', async ({ page }) => {
  const clean = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#practice=exam&at=joins')
  const strip = page.getByTestId('section-strip')
  await expect(strip).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.getByTestId('section-strip-start').click()
  await expect(page.getByTestId('inline-test')).toBeVisible()
  // All topics and a section without a test have no strip
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(strip).toHaveCount(0)
  await page.goto('/#practice=exam&at=library')
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(strip).toHaveCount(0)
  await page.goto('/#course=dm')
  await expect(page.getByTestId('dm-select').locator('option').nth(1)).toHaveText('Theory in short')
  await expect(page.getByTestId('dm-select').locator('option').nth(2)).toHaveText('Mock exam')
  clean()
})
