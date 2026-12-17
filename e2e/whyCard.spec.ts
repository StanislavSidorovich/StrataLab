// The "Why this topic" card (src/ui/WhyCard.tsx) on the exam prep page and in class mode: open above the first task, Hide folds it
// to a title line and the choice is kept per section, no localStorage means open, a phone width has no sideways scroll, and the
// class page shows it folded to the title and the problem. Fails on any console error.
import { expect, test, type Page } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { mergeBanks } from '../src/core/examBank'
import { quickCheck } from '../src/core/whyCheck'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

const card = (page: Page) => page.getByTestId('why-card').and(page.locator(':visible'))

test('the card is open above the first task, Hide folds it and the choice survives a reload', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto('/#practice=exam&at=joins')
  await expect(card(page)).toBeVisible()
  await expect(card(page).getByTestId('why-problem')).toContainText('A loan holds only a book number')
  await expect(card(page).getByTestId('why-strip')).toBeVisible()
  await expect(card(page).getByTestId('why-trap')).toContainText('LEFT JOIN')
  await card(page).getByTestId('why-toggle').click()
  await expect(card(page).getByTestId('why-strip')).toBeHidden()
  await expect(card(page).getByTestId('why-toggle')).toHaveText(/Show/)
  await page.reload()
  await expect(card(page)).toBeVisible()
  await expect(card(page).getByTestId('why-strip')).toBeHidden()
  // another section is not folded by it
  await page.goto('/#practice=exam&at=select-null')
  await expect(card(page).getByTestId('why-strip')).toBeVisible()
  noErrors()
})

test('without localStorage the card is simply open', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } }))
  await page.goto('/#practice=exam&at=change')
  await expect(card(page).getByTestId('why-strip')).toBeVisible()
  await card(page).getByTestId('why-toggle').click()
  await expect(card(page).getByTestId('why-strip')).toBeHidden()
  noErrors()
})

test('the change strip marks the one cell that changes; the trigger strip shows a red refusal', async ({ page }) => {
  await page.goto('/#practice=exam&at=change')
  await expect(card(page).locator('td[data-changed]')).toHaveCount(1)
  await page.goto('/#practice=exam&at=triggers-views-instead')
  await expect(card(page).getByTestId('why-refused')).toContainText('This book is already out.')
})

test.describe('a phone', () => {
  test.use({ viewport: { width: 360, height: 740 } })
  test('the three panels stack and nothing makes the page wider', async ({ page }) => {
    await page.goto('/#practice=exam&at=triggers-views-instead')
    await expect(card(page)).toBeVisible()
    const strip = card(page).getByTestId('why-strip')
    await expect(strip).toHaveCSS('display', 'flex')
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(wide).toBe(0)
    const box = await card(page).boundingBox()
    expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  })
})

test('class mode shows the lesson section\'s card folded to its title and problem', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto('/#practice=exam&class=1&t=1')
  const c = page.getByTestId('class-practice').getByTestId('why-card')
  await expect(c).toBeVisible()
  await expect(c.getByTestId('why-problem-folded')).toContainText('stored procedure')
  await expect(c.getByTestId('why-strip')).toBeHidden()
  await c.getByTestId('why-toggle').click()
  await expect(c.getByTestId('why-strip')).toBeVisible()
  noErrors()
})

// ---- v0.148: full width, time and count, Inside links, "I know this"

test('the card spans both columns, with the strip laid out in a row, and there is one Mock exam button besides the rail', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#practice=exam&at=joins')
  await expect(card(page)).toBeVisible()
  const box = (await card(page).boundingBox())!
  const task = (await page.getByTestId('topic-card').and(page.locator(':visible')).boundingBox())!
  expect(box.width).toBeGreaterThan(task.width * 1.4)
  expect(box.y + box.height).toBeLessThan(task.y + 1)
  const strip = card(page).getByTestId('why-strip')
  await expect(strip).toHaveCSS('display', 'grid')
  const panels = await strip.locator('.why-panel').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
  expect(new Set(panels).size).toBe(1)
  // no table is cut off: what is wider than its panel scrolls, and nothing sticks out of the card
  const out = await card(page).locator('.why-fig').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().right > e.closest('.why')!.getBoundingClientRect().right).length)
  expect(out).toBe(0)
  // the header's Mock exam stays, the tile among the task numbers is gone
  await expect(page.getByTestId('head-mock')).toBeVisible()
  await expect(page.getByTestId('group-mock')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Mock exam/ }).and(page.locator(':visible'))).toHaveCount(2)
})

test('the title line says how long the section takes and how many tasks it has', async ({ page }) => {
  await page.goto('/#practice=exam&at=joins')
  await expect(card(page).getByTestId('why-meta')).toHaveText(/≈ \d+ min · 12 tasks/)
  // a long section is counted whole, not by its part
  await page.goto('/#practice=exam&at=procedures-vars')
  await expect(card(page).getByTestId('why-meta')).toHaveText(/· 25 tasks/)
})

test('an Inside item of a cut section jumps to the first task of its part', async ({ page }) => {
  await page.goto('/#practice=exam&at=procedures-vars')
  const links = card(page).getByTestId('why-inside-link')
  await expect(links).toHaveCount(4)
  await links.nth(2).click()
  await expect(page.getByTestId('step-title')).toContainText('Trigger basics')
  // a section that is not cut has plain text
  await page.goto('/#practice=exam&at=joins')
  await expect(card(page).getByTestId('why-inside-link')).toHaveCount(0)
})

const dir = 'src/data/examBanks'
const bank = mergeBanks(readdirSync(dir).filter((f) => /^dbms(-.*)?\.bank\.json$/.test(f)).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))).bank

async function answer(page: Page, picks: number[]) {
  const quick = page.getByTestId('why-quick')
  await expect(quick.locator('fieldset')).toHaveCount(2)
  for (const [i, p] of picks.entries()) await quick.locator('fieldset').nth(i).locator('label').nth(p).click()
  await page.getByTestId('why-quick-check').click()
}

test('"I know this": two right answers offer the Exam+ tasks; a wrong one sends to task 1; nothing is stored', async ({ page }) => {
  const noErrors = watchErrors(page)
  const qs = quickCheck(bank, 'joins', 1)!
  const right = qs.map((q) => q.options.findIndex((o) => o.right))
  await page.goto('/#practice=exam&at=joins')
  const stored = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /why|test|mock|best|attempt|quiz|check/i.test(k)))
  const before = await stored()
  await card(page).getByTestId('why-know').click()
  await answer(page, right)
  await expect(page.getByTestId('why-quick-result')).toContainText('Skip to the Exam+ tasks')
  // answering stores nothing: no key of the test, its bests or the card appears
  expect(await stored()).toEqual(before)
  await page.getByTestId('why-quick-go').click()
  await expect(page.getByTestId('step-title')).not.toContainText('· 1 /')
  noErrors()
})

test('"I know this": one wrong answer says start from task 1', async ({ page }) => {
  const noErrors = watchErrors(page)
  const qs = quickCheck(bank, 'joins', 1)!
  const right = qs.map((q) => q.options.findIndex((o) => o.right))
  await page.goto('/#practice=exam&at=joins')
  await card(page).getByTestId('why-know').click()
  await answer(page, [right[0], (right[1] + 1) % qs[1].options.length])
  await expect(page.getByTestId('why-quick-result')).toContainText('Start from task 1')
  await page.getByTestId('why-quick-go').click()
  await expect(page.getByTestId('step-title')).toContainText('· 1 /')
  noErrors()
})

test('"I know this" works without localStorage, and class mode has none', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('storage disabled') } }))
  await page.goto('/#practice=exam&at=joins')
  await card(page).getByTestId('why-know').click()
  await expect(page.getByTestId('why-quick').locator('fieldset')).toHaveCount(2)
  await page.goto('/#practice=exam&class=1&t=1')
  await expect(page.getByTestId('class-practice').getByTestId('why-card')).toBeVisible()
  await page.getByTestId('class-practice').getByTestId('why-toggle').click()
  await expect(page.getByTestId('why-know')).toHaveCount(0)
  await expect(page.getByTestId('why-inside-link')).toHaveCount(0)
})
