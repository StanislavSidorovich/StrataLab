// lab.quaera.app/class: the short address (public/class/index.html) and class mode on the exam page (src/ui/ClassPage.tsx).
// The /class redirect with its noise (the whole exam page since the course ended), class mode: only the lesson's Basic and Core tasks, easiest first, the theory folded, the class test and
// class quiz (the class's topics only) after the last task (double clicks), progress shared with the practice, no localStorage, a phone, and the service worker.
// Screenshots go to $SHOTS when it is set. Run with its own E2E_PORT.
import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { classHomework, classSteps } from '../src/core/classLesson'
import { PAGE_SECTIONS } from '../src/data/examPrep'
import { CLASS_LEVELS, CLASS_PARTS } from '../src/data/examPrep/classLesson'
import type { PracticeTaskCell } from '../src/data/practiceBook'

const TASKS = classSteps(CLASS_PARTS, PAGE_SECTIONS, CLASS_LEVELS).map((s) => s.section.blocks[s.task] as PracticeTaskCell)
const COUNT = TASKS.length
const HOME = classHomework(CLASS_PARTS, PAGE_SECTIONS, CLASS_LEVELS).parts
/** a task of "Trigger basics": its theory has a worked example */
const BASICS = classSteps(CLASS_PARTS, PAGE_SECTIONS, CLASS_LEVELS).findIndex((s) => s.section.id === 'procedures-trigger-basics')

function errorsOf(page: Page): string[] {
  const out: string[] = []
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR|Cross-Origin Request Blocked/.test(m.text()) && out.push(`console: ${m.text()}`))
  return out
}
async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.getByText(/saved in this browser/).waitFor({ timeout: 20_000 }).catch(() => {})
  await page.screenshot({ path: `${dir}/${name}.png` })
}
/** A small stand-in for the voting service (as in sectionTest.spec.ts). */
async function fakeServer(ctx: BrowserContext) {
  const f = { created: 0 }
  await ctx.route('**/rest/v1/rpc/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()!
    if (fn === 'lesson_create_room') {
      f.created++
      return route.fulfill({ json: { code: 'C1C1C', secret: '11111111-2222-4333-8444-555555555555' } })
    }
    if (fn === 'lesson_room_state') return route.fulfill({ json: null })
    if (fn === 'lesson_room_summary') return route.fulfill({ json: [] })
    return route.fulfill({ json: 'ok' })
  })
  return f
}

const classPage = (page: Page) => page.getByTestId('class-practice')
/** the one task on screen */
const onScreen = (page: Page) => classPage(page).locator('.ps-task:not([hidden])')

async function onClassPage(page: Page) {
  await expect(page).toHaveURL(/\/#practice=exam&class=1&t=\d+$/)
  await expect(classPage(page)).toBeVisible()
  await expect(page.getByTestId('step-title')).toHaveText(new RegExp(`^Class (tasks · \\d+ / ${COUNT}|test)$`))
}

const CLASS = '/#practice=exam&class=1'

test.describe('class mode', () => {
  test.use({ viewport: { width: 1093, height: 614 }, deviceScaleFactor: 1.25 }) // a 1366×768 laptop at 125%

  // the course is over: the short address opens the whole exam page (public/class/index.html); class mode is at `&class=1`
  test('/class, /class/ and noise all land on the whole exam page', async ({ page }) => {
    for (const path of ['/class', '/class/', '/class/index.html', '/class?utm_source=slide&x=1', '/class/#something', '/class/?a=b#practice=sql']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/#practice=exam$/)
      await expect(page.getByTestId('sql-practice')).toBeVisible()
      await expect(classPage(page)).toHaveCount(0)
    }
  })

  test('class mode: the first task; theory folded; only the lesson, easiest first', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto(CLASS)
    await onClassPage(page)
    await shot(page, 'class-first-1366x768-125')
    await expect(page.getByTestId('sql-practice')).toHaveCount(0)
    await expect(page.getByTestId('class-theory')).toHaveCount(0)
    await expect(page.getByTestId('theory-toggle')).toHaveText('Need the theory?')
    const chips = page.getByRole('group', { name: 'Tasks in this section' }).getByRole('button')
    await expect(chips).toHaveCount(COUNT)
    const levels = await chips.evaluateAll((b) => b.map((x) => (x.getAttribute('title') ?? '').split(':')[0]))
    const rank = ['Basic', 'Core', 'Exam+']
    expect(levels.map((l) => rank.indexOf(l))).toEqual(levels.map((l) => rank.indexOf(l)).sort())
    await expect(onScreen(page)).toContainText(TASKS[0].title)

    // the first task is a "Trigger rules" one: its theory is that note, not the general one of 7.3
    expect(COUNT).toBe(8)
    await page.getByTestId('theory-toggle').click()
    await expect(page.getByTestId('class-theory')).toContainText('runs in place of the statement')
    await expect(page.getByTestId('class-theory')).not.toContainText('A trigger runs by itself after')
    await shot(page, 'class-theory-rules')
    await page.getByTestId('theory-toggle').click()
    await chips.nth(BASICS).click()

    // the theory: at the left of the task, opens and folds
    const button = await page.getByTestId('theory-toggle').boundingBox()
    const task = await onScreen(page).boundingBox()
    expect(button!.x + button!.width).toBeLessThanOrEqual(task!.x)
    await page.getByTestId('theory-toggle').click()
    await expect(page.getByTestId('class-theory')).toBeVisible()
    // the short theory with its worked example at once, Go deeper folded under it
    const card = page.getByTestId('class-theory')
    await expect(card.locator('[id^="example-"]').first()).toBeVisible()
    await expect(card.getByTestId('go-deeper-toggle')).toHaveAttribute('aria-expanded', 'false')
    expect((await card.locator('[id^="example-"]').first().boundingBox())!.y).toBeLessThan((await card.getByTestId('go-deeper').boundingBox())!.y)
    await shot(page, 'class-theory-open')
    await page.getByTestId('theory-toggle').click()
    await expect(page.getByTestId('class-theory')).toHaveCount(0)

    // every task is one of the lesson's, in order
    await chips.first().click()
    for (let i = 0; i < COUNT; i++) {
      await expect(onScreen(page)).toContainText(TASKS[i].title)
      await page.getByTestId('step-next').click()
    }
    await expect(page.getByTestId('step-finish')).toBeVisible()
    await expect(page.getByTestId('step-title')).toHaveText('Class test')
    const home = page.getByTestId('class-home')
    await expect(home).toContainText('Harder tasks (Exam+) for home')
    await expect(home.getByRole('link')).toHaveCount(HOME.length)
    for (const [i, p] of HOME.entries()) {
      await expect(home.getByRole('link').nth(i)).toHaveAttribute('href', `#practice=exam&at=${p.section.id}`)
      await expect(home.getByRole('link').nth(i)).toContainText(`(${p.count})`)
    }
    await expect(page.getByTestId('section-test-start')).toBeInViewport()
    await expect(page.getByTestId('section-test-class')).toBeInViewport()
    await shot(page, 'class-end')
    await home.getByRole('link').first().click()
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    await expect(classPage(page)).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('a choice task solved in class is solved in the practice; a reload keeps the place; the practice page is as before', async ({ page }) => {
    const errors = errorsOf(page)
    const n = TASKS.findIndex((t) => t.choice)
    expect(n).toBeGreaterThanOrEqual(0)
    await page.goto(`/#practice=exam&class=1&t=${n + 1}`)
    await onScreen(page).getByRole('radio').nth(TASKS[n].choice!.findIndex((o) => o.right)).check()
    await onScreen(page).getByRole('button', { name: 'Check', exact: true }).click()
    await expect(page.getByTestId('step-solved')).toHaveText(`1 of ${COUNT} solved`)
    await page.reload()
    await expect(onScreen(page)).toContainText(TASKS[n].title)
    await expect(page.getByTestId('step-solved')).toHaveText(`1 of ${COUNT} solved`)
    await page.getByTestId('class-all').click()
    await expect(page).toHaveURL(/#practice=exam$/)
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    await expect(page.getByTestId('all-topics')).toContainText(/1\/\d+/)
    await expect(classPage(page)).toHaveCount(0)
    // and a plain practice address never is a class
    await page.goto('/#practice=exam&at=procedures-trigger-basics')
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    await expect(classPage(page)).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('a task of the class runs as soon as the engine is up, however early the page opened', async ({ page }) => {
    const errors = errorsOf(page)
    const n = TASKS.findIndex((t) => !t.choice && !t.writes && !t.prints)
    await page.goto(CLASS) // the page is up before DuckDB: the buttons wait for it, then work
    await onClassPage(page)
    if (n >= 0) await page.getByRole('group', { name: 'Tasks in this section' }).getByRole('button').nth(n).click()
    await expect(page.getByTestId('restore-tables')).toBeEnabled()
    if (n >= 0) {
      await onScreen(page).locator('.cm-content').click()
      await page.keyboard.insertText(TASKS[n].solution!)
      await page.keyboard.press('Escape')
      await onScreen(page).getByRole('button', { name: 'Check', exact: true }).click()
      await expect(page.getByTestId('step-solved')).toHaveText(`1 of ${COUNT} solved`)
    }
    expect(errors).toEqual([])
  })

  test('the Test button, the class test and Back to the class; a double click makes one room', async ({ page, context }) => {
    const errors = errorsOf(page)
    const server = await fakeServer(context)
    await page.goto(CLASS)
    await onClassPage(page)
    await page.getByTestId('class-to-test').click()
    await expect(page.getByTestId('section-test-card')).toBeVisible()
    await page.getByTestId('section-test-start').dblclick()
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    await expect(page).toHaveURL(/#mock=dbms&exam=class-[a-z0-9]+&seed=1$/)
    await expect(page.locator('.mk-top')).toContainText('Class test')
    await expect(page.getByTestId('mock-chips').getByRole('button')).toHaveCount(7)
    await expect(page.getByTestId('section-test-back')).toContainText('Back to the class')
    await page.getByTestId('section-test-back').click()
    await onClassPage(page)
    await expect(page.getByTestId('section-test-card')).toBeVisible()
    await page.getByTestId('section-test-class').dblclick()
    await expect(page).toHaveURL(/#lesson=sql&plan=p:class-[a-z0-9]+-1:1,.*-1:7,r$/)
    await page.getByTestId('room-start').click()
    await expect.poll(() => server.created).toBe(1)
    expect(errors).toEqual([])
  })

  test('the result of the class test links its parts and goes back to the class; the mock list does not offer it', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto(CLASS)
    await onClassPage(page)
    await page.getByTestId('class-to-test').click()
    await page.getByTestId('section-test-start').click()
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    await page.reload() // the address alone brings the same test back (since v0.143.0 a first visit by a test link gets no welcome over it)
    await expect(page.getByRole('button', { name: 'Got it' })).toHaveCount(0)
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    await expect(page.locator('.mk-top')).toContainText('Class test')
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press('a')
      if (i < 6) await page.keyboard.press('Alt+ArrowRight')
    }
    await page.getByTestId('mock-submit').click()
    await page.getByTestId('mock-submit-final').click().catch(() => {})
    await expect(page.getByTestId('mock-result')).toBeVisible()
    await expect(page.getByTestId('mock-review').locator('a[href^="#practice=exam&at=procedures-trigger-"]').first()).toBeVisible()
    await expect(page.getByTestId('mock-list')).toHaveText('Back to the class')
    await page.getByTestId('mock-list').click()
    await onClassPage(page)
    await page.goto('/#mock=dbms')
    await page.getByTestId('mock-all').first().locator('summary').click() // the list of all tests is folded under the presets
    await expect(page.getByTestId('mock-exam-card').first()).toBeVisible()
    await expect(page.locator('[data-testid="mock-exam-card"][data-exam^="class-"]')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  for (const width of [1440, 375]) {
    test(`pictures at ${width} px: /class and the start of the class test`, async ({ page }) => {
      await page.setViewportSize({ width, height: width > 500 ? 900 : 812 })
      await page.goto(CLASS)
      await onClassPage(page)
      await shot(page, `pic-class-${width}`)
      await page.getByTestId('class-to-test').click()
      await expect(page.getByTestId('class-home')).toBeVisible()
      await shot(page, `pic-class-end-${width}`)
      await page.getByTestId('section-test-start').click()
      await expect(page.getByTestId('mock-attempt')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1)
      await shot(page, `pic-class-test-${width}`)
    })
  }

  test('without localStorage the class still opens and walks', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } }))
    await page.goto(CLASS)
    await onClassPage(page)
    await page.getByTestId('step-next').click()
    await expect(onScreen(page)).toContainText(TASKS[1].title)
    await page.getByTestId('theory-toggle').click()
    await expect(page.getByTestId('class-theory')).toBeVisible()
    await page.getByTestId('class-to-test').click()
    await expect(page.getByTestId('section-test-card')).toBeVisible()
    expect(errors).toEqual([])
  })

  for (const width of [360, 375]) {
    test(`a phone, ${width} px: nothing sticks out`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 })
      await page.goto(CLASS)
      await onClassPage(page)
      const widest = () => classPage(page).evaluate((root) => Math.max(...[...root.querySelectorAll('header *, .ps-head *, .class-theory-off *, .ps-task:not([hidden]) > *, .ps-finish *')].map((el) => el.getBoundingClientRect().right)))
      expect(await widest()).toBeLessThanOrEqual(width + 1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1)
      await shot(page, `class-phone-${width}`)
      await expect(page.getByTestId('theory-toggle')).toHaveClass(/btn-primary/)
      await page.getByTestId('theory-toggle').click()
      await expect(page.getByTestId('class-theory')).toBeVisible()
      await expect(page.getByTestId('go-deeper-toggle').filter({ visible: true })).toHaveAttribute('aria-expanded', 'false')
      await shot(page, `class-phone-theory-${width}`)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1)
      await page.getByTestId('theory-toggle').click()
      await page.getByTestId('class-to-test').click()
      await expect(page.getByTestId('section-test-card')).toBeVisible()
      expect(await widest()).toBeLessThanOrEqual(width + 1)
      await shot(page, `class-phone-end-${width}`)
    })
  }
})

test.describe('class address with the service worker (installed app, a laptop that visited before)', () => {
  test.use({ serviceWorkers: 'allow', viewport: { width: 1280, height: 720 } })

  test('online and offline it leads to the class', async ({ page, context, browserName }) => {
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await page.reload() // now under the worker
    await page.goto('/class/?from=slide')
    await expect(page).toHaveURL(/\/#practice=exam$/)
    await page.goto(CLASS)
    await onClassPage(page)
    test.skip(browserName !== 'chromium', 'offline with a service worker: only Chromium emulates it faithfully')
    await context.setOffline(true)
    await page.goto('/class/')
    await expect(page).toHaveURL(/\/#practice=exam$/)
    await context.setOffline(false)
  })
})
