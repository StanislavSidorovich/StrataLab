// lab.quaera.app/class/dm: class mode of the Data Mining course (src/ui/DmClass.tsx), on the production build with the real task files.
// The short address, only the class's kinds (Fix the code, pick-one) on screen, a pick-one and a Fix task solved (a double click on Check
// counts once), the end card with the test and the home tasks, the test on the class topics only, no localStorage, Python that does not
// load, and a phone. Needs public/pyodide for the Fix task. SHOTS=<folder> keeps screenshots. Run with its own E2E_PORT.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { planClass, taskKind, topicsOfGroup } from '../src/core/dmClass'
import { readCodeBook } from '../src/core/dmCode'
import { mergeBanks, type ExamBank } from '../src/core/examBank'
import { DM_CLASS_GROUPS, DM_CLASS_KINDS } from '../src/data/dmClass'

const DIR = 'src/data/dmCode'
const { sections } = readCodeBook(
  readdirSync(DIR).sort().map((name) => ({ name, chapters: JSON.parse(readFileSync(`${DIR}/${name}`, 'utf8')) })),
  ['intro', 'vis', 'prep', 'reduct', 'assoc', 'rfm', 'clust', 'som', 'superv'],
)
// the Data Mining files (dm.bank.json, dm-figures.bank.json …) are one bank
const bank = mergeBanks(readdirSync('src/data/examBanks').filter((f) => /^dm(-[^.]*)?\.bank\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(`src/data/examBanks/${f}`, 'utf8')) as ExamBank)).bank
const PLAN = planClass(sections, DM_CLASS_GROUPS, DM_CLASS_KINDS)
const TASKS = PLAN.groups.flatMap((g) => g.tasks)
const HOME = PLAN.groups.flatMap((g) => g.home)
const TOPICS = new Set(DM_CLASS_GROUPS.flatMap((g) => topicsOfGroup(bank, g)))
const ADDRESS = '#course=dm&class=1'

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
  await page.screenshot({ path: `${dir}/${test.info().project.name}-dmclass-${name}.png` })
}
async function open(page: Page, hash = ADDRESS) {
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto(`/${hash}`)
  await expect(page.getByTestId('dm-class-page')).toBeVisible()
}
const solved = (page: Page): Promise<string[]> => page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.dm-code.v1') ?? '{}').solved ?? [])
const onScreen = (page: Page) => page.locator('.ps-task:visible')
/** Moves to a step by the address, once the task screen is up (a hash set while the page mounts is overwritten by the page's own). */
async function step(page: Page, t: number) {
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await page.evaluate((h) => (location.hash = h), `${ADDRESS}&t=${t}`)
}
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)

test('the short address opens the class, /class stays the DBMS one', async ({ page }) => {
  await page.goto('/class/dm/')
  await expect(page).toHaveURL(/#course=dm&class=1$/)
  await expect(page.getByTestId('dm-class-page')).toBeVisible()
  await page.goto('/class/')
  await expect(page).toHaveURL(/#practice=exam/)
})

test('only fix and pick-one tasks of the class topics are on screen, in order, with the teacher box', async ({ page }) => {
  expect(TASKS.length).toBeGreaterThan(1)
  expect(TASKS.every((t) => ['fix', 'pick'].includes(taskKind(t)))).toBe(true)
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await open(page)
  await expect(page.getByTestId('dm-class-today')).toContainText('fix the code and pick the line')
  await expect(page.getByRole('group', { name: /^Tasks/ }).or(page.locator('.ps-chips')).first()).toBeVisible()
  for (let i = 0; i < TASKS.length; i++) {
    await expect(onScreen(page)).toContainText(TASKS[i].title)
    await expect(page).toHaveURL(new RegExp(`class=1&t=${i + 1}$`))
    if (i === 0) await shot(page, 'task-1366')
    if (i < TASKS.length - 1) await page.keyboard.press('Alt+ArrowRight')
  }
  // no write-it-yourself task is a step
  for (const h of HOME) await expect(page.locator('.ps-task', { hasText: h.task.title })).toHaveCount(0)
  await page.getByTestId('dm-class-teacher').locator('summary').click()
  await expect(page.getByTestId('dm-class-url')).toHaveText(/\/class\/dm$/)
  await expect(page.getByTestId('vote-qr')).toBeVisible()
  await shot(page, 'teacher-1366')
  done()
})

test('a pick-one task and a Fix task are solved, a double click on Check counts once, the end card has the test and the home tasks', async ({ page }) => {
  test.setTimeout(400_000)
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await open(page)
  const pick = TASKS.findIndex((t) => taskKind(t) === 'pick')
  const fix = TASKS.findIndex((t) => taskKind(t) === 'fix')
  expect(pick).toBeGreaterThanOrEqual(0)
  expect(fix).toBeGreaterThanOrEqual(0)

  await step(page, pick + 1)
  await expect(onScreen(page)).toContainText(TASKS[pick].title)
  const t = TASKS[pick]
  const wrong = t.choice!.findIndex((o) => !o.right)
  const right = t.choice!.findIndex((o) => o.right)
  await onScreen(page).getByRole('radio').nth(wrong).check()
  await onScreen(page).getByRole('button', { name: 'Check' }).click()
  await expect(onScreen(page).getByText(/^Not [A-D]/)).toBeVisible()
  expect(await solved(page)).toEqual([])
  await onScreen(page).getByRole('radio').nth(right).check()
  await onScreen(page).getByRole('button', { name: 'Check' }).dblclick()
  await expect(onScreen(page).getByText('Correct!')).toBeVisible()
  expect(await solved(page)).toEqual([t.id])

  // a Fix task: the broken code is in the cell, the right code passes Check in the browser's Python
  await step(page, fix + 1)
  await expect(onScreen(page)).toContainText(TASKS[fix].title)
  const cell = onScreen(page).locator('.cm-content')
  await cell.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(TASKS[fix].solution)
  await onScreen(page).getByRole('button', { name: 'Check' }).dblclick()
  await expect.poll(() => solved(page), { timeout: 170_000 }).toContain(TASKS[fix].id)
  expect((await solved(page)).filter((id) => id === TASKS[fix].id)).toHaveLength(1)

  // after the last task: the end card, the test, the home tasks
  await step(page, TASKS.length + 1)
  await expect(page.getByTestId('step-finish')).toBeVisible()
  await expect(page.getByTestId('dm-class-test-card')).toBeVisible()
  const home = page.getByTestId('dm-class-home')
  await expect(home).toBeVisible()
  await expect(home.locator('a[data-home]')).toHaveCount(HOME.length)
  await shot(page, 'end-1366')
  // a home link opens that task in the Code tab
  const first = HOME[0]
  await home.locator(`a[data-home="${first.task.id}"]`).click()
  await expect(page).toHaveURL(new RegExp(`&code=${first.chapter}&t=${first.t}$`))
  await expect(page.getByTestId('dm-code')).toBeVisible()
  await expect(onScreen(page)).toContainText(first.task.title)
  done()
})

test('the class test asks about the class topics only, scores, and says what to review', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 768 })
  await open(page, `${ADDRESS}&t=${TASKS.length + 1}`)
  await page.getByTestId('dm-class-start-test').click()
  await expect(page).toHaveURL(/&quiz=1/)
  const test_ = page.getByTestId('dm-test')
  await expect(test_).toHaveAttribute('data-kind', 'class')
  const ids: string[] = []
  const n = await page.locator('.ps-chips .ps-chip').count()
  expect(n).toBeGreaterThan(2)
  for (let i = 0; i < n; i++) {
    ids.push((await page.getByTestId('dm-test-question').getAttribute('data-q'))!)
    await page.getByTestId('dm-test-option').first().click()
    if (i < n - 1) await page.getByTestId('dm-test-next').click()
  }
  const byId = new Map(bank.questions.map((q) => [q.id, q] as const))
  for (const id of ids) expect(TOPICS.has(byId.get(id)!.topic), id).toBe(true)
  await shot(page, 'quiz-1366')
  await page.getByTestId('dm-test-finish').click()
  await expect(page.getByTestId('dm-score')).toBeVisible()
  await shot(page, 'result-1366')
  // "Back to the class" returns to the class, "Another set" is a new draw
  await expect(page.getByRole('link', { name: 'Back to the class' }).first()).toBeVisible()
  await expect(page.getByTestId('dm-another')).toHaveAttribute('href', /quiz=1&seed=2$/)
  await page.getByRole('link', { name: 'Back to the class' }).first().click()
  await expect(page).toHaveURL(/#course=dm&class=1(&t=\d+)?$/)
  await expect(page.getByTestId('dm-class-page')).toBeVisible()
  done()
})

test('no localStorage: the page and a pick-one task work, progress is just not saved', async ({ page }) => {
  const done = watchErrors(page)
  await page.addInitScript(() => {
    const boom = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    Object.defineProperty(window, 'localStorage', { get: boom })
  })
  await page.goto(`/${ADDRESS}`)
  await expect(page.getByTestId('dm-class-page')).toBeVisible()
  const pick = TASKS.findIndex((t) => taskKind(t) === 'pick')
  await step(page, pick + 1)
  await expect(onScreen(page)).toContainText(TASKS[pick].title)
  const right = TASKS[pick].choice!.findIndex((o) => o.right)
  await onScreen(page).getByRole('radio').nth(right).check()
  await onScreen(page).getByRole('button', { name: 'Check' }).click()
  await expect(onScreen(page).getByText('Correct!')).toBeVisible()
  done()
})

test('Python does not load: it says so, the pick-one tasks still work', async ({ page }) => {
  await page.route('**/pyodide/**', (r) => r.abort())
  await open(page)
  await expect(page.getByTestId('dm-class-python')).toBeVisible()
  await expect(page.getByTestId('dm-class-python')).toHaveAttribute('data-state', /loading|error/)
  const pick = TASKS.findIndex((t) => taskKind(t) === 'pick')
  await step(page, pick + 1)
  const right = TASKS[pick].choice!.findIndex((o) => o.right)
  await onScreen(page).getByRole('radio').nth(right).check()
  await onScreen(page).getByRole('button', { name: 'Check' }).click()
  await expect(onScreen(page).getByText('Correct!')).toBeVisible()
})

test('a phone: nothing overflows on the task, the end card and the test', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await expect(onScreen(page)).toContainText(TASKS[0].title)
  expect(await noOverflow(page)).toBe(true)
  await shot(page, 'task-390')
  await step(page, TASKS.length + 1)
  await expect(page.getByTestId('dm-class-home')).toBeVisible()
  expect(await noOverflow(page)).toBe(true)
  await shot(page, 'end-390')
  await page.getByTestId('dm-class-start-test').click()
  await expect(page.getByTestId('dm-test-question')).toBeVisible()
  expect(await noOverflow(page)).toBe(true)
  await shot(page, 'quiz-390')
  done()
})
