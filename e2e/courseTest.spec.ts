// The short tests of BPM and Data Governance: from the end of a chapter and from the list of topics, the explanation after each
// answer, "Repeat my mistakes" until all are right, "My mistakes" (also from the mock exam, with its case), a reload, a double
// click, blocked storage, no network, and a phone. No console error. SHOTS=<dir> saves screenshots at three sizes, both themes.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { ExamBank } from '../src/core/examBank'
import dgFile from '../src/data/examBanks/dg.bank.json' with { type: 'json' }

const bank = dgFile as unknown as ExamBank
const plain = (s: string) => s.replace(/`/g, '')

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
const sideways = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.dc-main, .mk-root')].map((m) => m.scrollWidth - m.clientWidth)))
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  const before = page.viewportSize()!
  for (const [w, h] of [[1920, 1080], [1536, 864], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h })
    for (const dark of [false, true]) {
      await page.evaluate((d) => document.documentElement.classList.toggle('dark', d), dark)
      expect(await sideways(page), `${name} ${w}`).toBeLessThanOrEqual(0)
      await page.screenshot({ path: `${dir}/${name}-${w}${dark ? '-dark' : ''}.png` })
    }
  }
  await page.evaluate(() => document.documentElement.classList.remove('dark'))
  await page.setViewportSize(before)
}

const count = (page: Page) => page.getByTestId('test-count')
/** Answers the question on screen, right or wrong, without checking it. */
async function answer(page: Page, right: boolean) {
  const id = await page.getByTestId('test-question').getAttribute('data-q')
  const q = bank.questions.find((x) => x.id === id)!
  const options = page.getByRole(q.kind === 'multi' ? 'group' : 'radiogroup', { name: 'Answers' }).locator('.mk-opt')
  const texts = await options.locator('.mk-opttext').allTextContents()
  const isRight = texts.map((t) => q.options!.find((o) => plain(o.text) === t)!.right === true)
  if (q.kind === 'multi' && right) for (let i = 0; i < isRight.length; i++) isRight[i] && (await options.nth(i).click())
  else await options.nth(isRight.indexOf(right)).click()
  return q
}
/** Goes through the whole run; `right` says how to answer the question of that place. Returns the number of questions. */
async function walk(page: Page, right: (i: number) => boolean) {
  await expect(count(page)).toBeVisible()
  const n = Number((await count(page).textContent())!.split(' of ')[1])
  for (let i = 0; i < n; i++) {
    await expect(count(page)).toHaveText(`Question ${i + 1} of ${n}`)
    await answer(page, right(i))
    await page.getByTestId('test-check').click()
    await expect(page.getByTestId('test-verdict')).toContainText(right(i) ? 'Right.' : /Not right|Partly right/)
    await page.getByTestId('test-next').click()
  }
  await expect(page.getByTestId('test-result')).toBeVisible()
  return n
}

test.use({ viewport: { width: 1536, height: 864 } })
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.welcome-seen', '1')
  } catch {
    /* the blocked-storage test */
  }
}))

test('a chapter: from its last tab, a test, then the mistakes until all are right', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dg&theory=ch1&tab=more')
  await expect(page.getByTestId('chapter-test')).toContainText('10 questions')
  await shot(page, 'chapter-end')
  await page.getByTestId('chapter-test').click()
  await expect(page).toHaveURL(/#course=dg&test=ch1$/)
  await expect(count(page)).toHaveText('Question 1 of 10')
  await expect(page.getByTestId('test-check')).toBeDisabled()
  await shot(page, 'question')
  await answer(page, false)
  await page.getByTestId('test-check').click()
  await shot(page, 'feedback')
  await page.getByTestId('test-next').click()
  // the other nine: one more wrong
  for (let i = 1; i < 10; i++) {
    await answer(page, i !== 3)
    await page.getByTestId('test-check').click()
    await page.getByTestId('test-next').click()
  }
  await expect(page.getByTestId('test-summary')).toContainText('2 to repeat')
  await expect(page.getByTestId('test-next-chapter')).toHaveAttribute('href', '#course=dg&theory=ch2')
  await expect(page.getByTestId('test-study').first()).toHaveAttribute('href', '#course=dg&theory=ch1')
  await shot(page, 'result')
  await page.getByTestId('test-repeat').click()
  expect(await walk(page, (i) => i > 0)).toBe(2)
  await page.getByTestId('test-repeat').click()
  expect(await walk(page, () => true)).toBe(1)
  await expect(page.getByTestId('test-summary')).toHaveText('Every answer is right.')
  await expect(page.getByTestId('test-repeat')).toHaveCount(0)
  // nothing left to repeat
  await page.goto('/#course=dg&mistakes=1')
  await expect(page.getByTestId('test-empty')).toContainText('Nothing to repeat')
  clean()
})

test('the list of topics, a reload in the middle and double clicks', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dg&theory=1')
  await page.getByTestId('theory-to-tests').click()
  await expect(page).toHaveURL(/#course=dg&tests=1$/)
  await expect(page.getByTestId('tests-topic')).toHaveCount(bank.topics.filter((t) => bank.questions.some((q) => q.topic === t.id && !q.case)).length)
  await expect(page.getByTestId('tests-chapter')).toHaveCount(6)
  await shot(page, 'tests-list')
  const topic = page.getByTestId('tests-topic').first()
  await expect(topic).toContainText('not tried')
  await topic.click()
  const id = (await page.getByTestId('test-question').getAttribute('data-q'))!
  await answer(page, true)
  await page.getByTestId('test-check').dblclick()
  await expect(page.getByTestId('test-verdict')).toBeVisible()
  await expect(count(page)).toContainText('Question 1 of')
  await page.reload()
  await expect(page.getByTestId('test-question')).toHaveAttribute('data-q', id)
  await expect(page.getByTestId('test-verdict')).toContainText('Right.')
  await page.getByTestId('test-next').dblclick()
  await expect(count(page)).toContainText('Question 2 of')
  await page.getByTestId('test-leave').click()
  await expect(page.getByTestId('tests-topic').first()).toContainText('1 of')
  await page.getByTestId('tests-topic').first().click()
  await expect(count(page)).toContainText('Question 2 of')
  await page.goto('/#course=dg&test=no-such-topic')
  await expect(page.getByTestId('test-none')).toBeVisible()
  clean()
})

test('BPM: the test of a chapter in two parts is at the end of the second', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=bpm&theory=ch3b&tab=more')
  await expect(page.getByTestId('chapter-test')).toContainText('10 questions')
  await page.goto('/#course=bpm&theory=ch3a&tab=more')
  await expect(page.getByTestId('theory')).toHaveAttribute('data-tab', 'more')
  await expect(page.getByTestId('chapter-test-card')).toHaveCount(0)
  await page.goto('/#course=bpm&test=ch3')
  await expect(page.getByTestId('test-question')).toBeVisible()
  await page.goto('/#course=bpm&tests=1')
  await expect(page.getByTestId('tests-chapter')).toHaveCount(8)
  clean()
})

test('a wrong case question of the mock exam comes back in My mistakes with its case, on a phone', async ({ page }) => {
  const clean = watchErrors(page)
  const q = bank.questions.filter((x) => x.case).sort((a, b) => b.stem.length - a.stem.length)[0]
  await page.addInitScript((id) => localStorage.setItem('stratalab.dg-progress', JSON.stringify({ [id]: 'w', 'gone-from-the-bank': 'w' })), q.id)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#course=dg&mistakes=1')
  await expect(count(page)).toHaveText('Question 1 of 1')
  await expect(page.getByTestId('mock-case-body')).toBeVisible()
  await expect(page.getByTestId('test-check')).toBeInViewport()
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  await shot(page, 'case')
  await page.getByTestId('mock-case-toggle').click()
  await expect(page.getByTestId('mock-case-body')).toBeHidden()
  clean()
})

test('with storage blocked the test still runs', async ({ page }) => {
  const clean = watchErrors(page)
  await page.addInitScript(() => {
    for (const s of ['localStorage', 'sessionStorage']) Object.defineProperty(window, s, { get: () => { throw new Error('blocked') } })
  })
  await page.goto('/#course=dg&test=dg-value-chain-s2')
  expect(await walk(page, (i) => i > 0)).toBe(3)
  await expect(page.getByTestId('test-repeat')).toContainText('(1)')
  await page.getByTestId('test-all').click()
  await expect(page.getByTestId('mistakes-count')).toHaveText('1 question to get right')
  clean()
})

test('with no network after the page has loaded, a test starts and finishes', async ({ page, context }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dg&theory=ch1&tab=more')
  await expect(page.getByTestId('chapter-test')).toBeVisible()
  await context.setOffline(true)
  await page.getByTestId('chapter-test').click()
  await walk(page, () => true)
  await context.setOffline(false)
  clean()
})
