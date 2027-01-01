// Calculation generators of the Data Mining course (`#course=dm&gen=<id>&seed=<n>`, src/ui/DmGenerators.tsx): the list from the Courses menu,
// a task from a seed, wrong then right answers (comma decimals), the worked solution, New numbers, a reload that keeps the seed, the link
// from a topic's card, and 375 px wide. Run with E2E_PORT=4861 so other sessions' servers stay alone. Fails on any console error.
import { expect, test, type Page } from '@playwright/test'
import { generate } from '../src/core/dmGen'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

test('Courses menu → list → scaling task: wrong, then right answers; solution; New numbers; reload keeps the seed', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: 'All courses' }).click()
  await page.getByRole('link', { name: 'Study cards and questions' }).click()
  await page.getByTestId('dm-rail-calc').click()
  await expect(page).toHaveURL(/#course=dm&gen=all$/)
  await expect(page.locator('[data-gen]:not([data-testid="dm-rail-gen"])')).toHaveCount(6)
  await page.locator('[data-gen="scaling"]:not([data-testid="dm-rail-gen"])').click()
  await expect(page).toHaveURL(/#course=dm&gen=scaling&seed=\d+$/)
  const seed = Number(await page.getByTestId('gen-seed').innerText())

  await page.goto(`/#course=dm&gen=scaling&seed=777`)
  await expect(page.getByTestId('gen-seed')).toHaveText('777')
  const p = generate('scaling', 777)!.problem
  const z = p.fields[0].answer
  const mm = p.fields[1].answer
  await page.getByTestId('gen-input-z').fill('999')
  await page.getByTestId('gen-input-mm').fill(String(mm.toFixed(2)).replace('.', ',') + ' ')
  await page.getByTestId('gen-check').click()
  await expect(page.getByTestId('gen-verdict-z')).toContainText('Not quite')
  await expect(page.getByTestId('gen-verdict-mm')).toContainText('Right')
  await page.getByTestId('gen-input-z').fill(z.toFixed(2).replace('.', ',').replace('-', '\u2212'))
  await page.getByTestId('gen-check').click()
  await expect(page.getByTestId('gen-allright')).toBeVisible()
  await page.getByTestId('gen-solution-btn').click()
  await expect(page.getByTestId('gen-solution')).toContainText('Sample standard deviation')
  await expect(page.getByTestId('gen-answers')).toContainText(`= ${z.toFixed(2)}`)

  await page.reload()
  await expect(page.getByTestId('gen-seed')).toHaveText('777')
  await expect(page.getByTestId('gen-table').locator('tbody tr')).toHaveCount(p.tables[0].rows.length)
  await page.getByTestId('gen-new').click()
  await expect(page.getByTestId('gen-seed')).not.toHaveText('777')
  expect(seed).toBeGreaterThan(0)
  await expect(page).toHaveURL(/seed=(?!777$)\d+$/)
  done()
})

test('a topic card links to its generator; an unknown generator and a seed typed by hand', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#course=dm&topic=som-02')
  await page.locator('[data-gen-link="som-update"]').click()
  await expect(page.getByTestId('gen-task')).toHaveAttribute('data-gen', 'som-update')
  await page.getByTestId('gen-seed-input').fill('42')
  await page.getByTestId('gen-seed-input').press('Enter')
  await expect(page).toHaveURL(/gen=som-update&seed=42$/)
  const f = generate('som-update', 42)!.problem.fields
  await page.getByTestId('gen-input-bmu').fill(String(f[0].answer))
  await page.getByTestId('gen-check').click()
  await expect(page.getByTestId('gen-verdict-bmu')).toContainText('Right')
  await expect(page.getByTestId('gen-verdict-c1')).toContainText('Type a number')
  await page.goto('/#course=dm&gen=nope')
  await expect(page.getByTestId('gen-unknown')).toBeVisible()
  done()
})

test('phone width: no sideways scroll on the task and its solution', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 700 })
  for (const id of ['scaling', 'assoc-rule', 'som-update', 'impute-1nn']) {
    await page.goto(`/#course=dm&gen=${id}&seed=5`)
    await page.getByTestId('gen-solution-btn').click()
    await expect(page.getByTestId('gen-solution')).toBeVisible()
    const over = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="course-page"]') as HTMLElement
      const wrap = document.querySelector('.mk-wrap') as HTMLElement
      return { page: el.scrollWidth - el.clientWidth, wrap: wrap.scrollWidth - wrap.clientWidth }
    })
    expect(over.page, id).toBeLessThanOrEqual(0)
    expect(over.wrap, id).toBeLessThanOrEqual(0)
  }
  done()
})
