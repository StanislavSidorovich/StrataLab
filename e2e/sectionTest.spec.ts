// The end-of-section test of `#practice=exam` (src/core/sectionTest.ts): the card at the end of section 7 and the row in the list, the test
// (one question per screen, keyboard, reload keeps the place, score, What to review linking the part and its Go deeper step, best score),
// `&test=1`, the class quiz in lesson mode (one room for two clicks, the room's own Start), no network (the self-test works, the class
// button says it cannot reach the room), and 375 px. Screenshots go to $SHOTS when it is set. Run with its own E2E_PORT.
import { mkdirSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const SECRET = '11111111-2222-4333-8444-555555555555'
const CODE = 'S7S7S'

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
  await page.getByText(/saved in this browser/).waitFor({ timeout: 20_000 }).catch(() => {}) // the engine's loading bar is not part of the picture
  await page.screenshot({ path: `${dir}/${name}.png` })
}

interface Fake {
  created: number
  q: { key: string | null; label: string | null }
}
/** A small stand-in for the voting service (as in lessonPack.spec.ts). */
async function fakeServer(ctx: BrowserContext): Promise<Fake> {
  const f: Fake = { created: 0, q: { key: null, label: null } }
  await ctx.route('**/rest/v1/rpc/**', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()!
    const body = JSON.parse(route.request().postData() ?? '{}')
    switch (fn) {
      case 'lesson_create_room':
        f.created++
        return route.fulfill({ json: { code: CODE, secret: SECRET } })
      case 'lesson_set_question':
        f.q = { key: body.p_q_key, label: body.p_q_label }
        return route.fulfill({ json: 'ok' })
      case 'lesson_room_state':
        return route.fulfill({ json: body.p_code === CODE ? { q_key: f.q.key, q_label: f.q.label, open: true, counts: { A: 0, B: 0, C: 0, D: 0 }, total: 0, ask_number: false } : null })
      case 'lesson_room_summary':
        return route.fulfill({ json: [] })
    }
    return route.fulfill({ json: 'ok' })
  })
  return f
}

test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    localStorage.setItem('stratalab.practice-view.exam', 'list') // the section as a list: the card is under its last task
  }),
)

/** Alt+→ walks one task on; the page may not have its key handler yet, so it is pressed until the end-of-section card is there. */
const expectFinish = (page: Page) =>
  expect(async () => {
    await page.keyboard.press('Alt+ArrowRight')
    await expect(page.getByTestId('step-finish')).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 30_000 })

const stem = (page: Page) => page.getByTestId('mock-stem')

test.describe('section test', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('card and strip, test by keyboard, reload keeps the place, review links, best score', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto('/#practice=exam&at=procedures-trigger-rules')
    // the card sits at the end of the last part of the section; the strip stands above the tasks of every part
    await expect(page.getByTestId('section-test-card')).toBeVisible()
    await expect(page.getByTestId('section-strip')).toBeVisible()
    await expect(page.getByTestId('rail-test')).toHaveCount(0) // no test rows in the left list
    await page.goto('/#practice=exam&at=procedures-vars')
    await expect(page.getByTestId('section-test-card')).toHaveCount(0) // not in the first part
    await page.locator('[data-testid="section-strip"][data-section="procedures"]').getByTestId('section-strip-start').click()
    // inside the page: its own address, the rail stays and the strip gives way to the test
    await expect(page).toHaveURL(/#practice=exam&at=procedures-[a-z-]+&test=1&seed=1$/)
    await expect(page.getByTestId('inline-test')).toBeVisible()
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    await expect(page.getByTestId('section-strip')).toBeHidden()
    await expect(page.getByTestId('section-test-bar')).toBeVisible()
    await expect(page.getByTestId('mock-chips').getByRole('button')).toHaveCount(7)
    await expect(page.getByTestId('mock-timer')).toHaveCount(0) // no clock on a section test
    await shot(page, 'section-test-question')

    // keyboard only: A to D answer, Alt+→ moves on; question 3 is answered, then a reload keeps the place and the answers
    await page.keyboard.press('a')
    await page.keyboard.press('Alt+ArrowRight')
    await page.keyboard.press('b')
    await page.keyboard.press('Alt+ArrowRight')
    await page.keyboard.press('c')
    const third = await stem(page).innerText()
    await page.reload()
    await expect(stem(page)).toHaveText(third)
    await expect(page.getByTestId('mock-chips').getByRole('button', { name: /^Question 3/ })).toHaveAttribute('aria-current', /true|step/)
    await expect(page.getByTestId('mock-chips').getByRole('button', { name: /^Question 1,/ })).toHaveAttribute('aria-label', /answered/)

    // finish: answer the rest, submit, result
    for (let i = 3; i < 7; i++) {
      await page.keyboard.press('a')
      if (i < 6) await page.keyboard.press('Alt+ArrowRight')
    }
    await page.getByTestId('mock-submit').click()
    await page.getByTestId('mock-submit-final').click().catch(() => {})
    await expect(page.getByTestId('mock-result')).toBeVisible()
    await expect(page.getByTestId('mock-total')).toContainText('/ 7')
    await expect(page.getByTestId('mock-list')).toHaveText('Back to the tasks')
    await shot(page, 'section-test-result')
    // What to review: each missed topic links to its part and its Go deeper step; the links open the part
    const review = page.getByTestId('mock-review')
    await expect(review).toBeVisible()
    const links = review.locator('a')
    expect(await links.count()).toBeGreaterThan(1)
    await expect(review.locator('a[href^="#practice=exam&at=procedures-"]').first()).toBeVisible()
    await expect(review.getByRole('link', { name: /^Go deeper: / }).first()).toBeVisible()
    await expect(page.getByTestId('section-review-q').first()).toBeVisible()
    await page.waitForTimeout(800) // a link is not taken in the first 0.6 s after the result shows (the second click of a double click on Submit)
    await review.getByRole('link', { name: /^Go deeper: / }).first().click()
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    await expect(page.getByTestId('go-deeper-toggle').first()).toHaveAttribute('aria-expanded', 'true')

    // the best score is kept and shown on the card
    await page.goto('/#practice=exam&at=procedures-trigger-rules')
    await expect(page.getByTestId('section-test-card')).toContainText(/Best so far: \d+ \/ 7/)
    expect(errors).toEqual([])
  })

  test('one task per screen: the card comes after the last task of the section', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('stratalab.practice-view.exam', 'step'))
    await page.goto('/#practice=exam&section=procedures-trigger-rules&t=7')
    await expect(page.getByTestId('section-test-card')).toHaveCount(0)
    await expectFinish(page)
    await expect(page.getByTestId('section-test-card')).toBeVisible()
    await page.getByTestId('section-test-start').click()
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
  })

  test('&test=1 opens the test inside the page; Back to the tasks returns to the section', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto('/#practice=exam&section=procedures&test=1')
    await expect(page).toHaveURL(/#practice=exam&at=procedures-[a-z-]+&test=1&seed=1$/)
    await expect(page.getByTestId('inline-test')).toBeVisible()
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    await page.getByTestId('section-test-back').click()
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    await expect(page).toHaveURL(/#practice=exam/)
    await expect(page).not.toHaveURL(/test=1/)
    await expect(page.getByTestId('inline-test')).toHaveCount(0)
    await expect(page.getByTestId('mock-exam')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('inline: the rail stays, Escape and the browser Back return to the tasks, answers survive a reload, the result links go to the tasks', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto('/#practice=exam&at=procedures-vars')
    const row = page.getByTestId('section-strip-start')
    const rail = page.getByTestId('all-topics')
    await expect(row).toBeVisible()
    const before = await rail.boundingBox()
    await row.click()
    await expect(page.getByTestId('inline-test')).toBeVisible()
    await expect(page.getByTestId('mock-question')).toBeFocused() // focus on the first question
    expect(await page.getByTestId('mock-chips').getByRole('button').count()).toBe(7)
    // no layout jump of the rail; no Why card, no theory, no tasks on screen
    const after = await rail.boundingBox()
    expect(after!.x).toBe(before!.x)
    expect(after!.width).toBe(before!.width)
    await expect(page.getByTestId('head-test-tag')).toBeVisible()
    await expect(page.locator('[data-testid="why-card"]:visible')).toHaveCount(0)
    // the browser's Back
    await page.goBack()
    await expect(page.getByTestId('inline-test')).toHaveCount(0)
    await expect(page).toHaveURL(/#practice=exam&at=procedures-vars$/)
    // an answer is kept for a reload and the way back
    await row.click()
    await expect(page.getByTestId('mock-question')).toBeFocused()
    await page.keyboard.press('a')
    await expect(page.getByTestId('mock-chips').getByRole('button', { name: /^Question 1,/ })).toHaveAttribute('aria-label', /answered/)
    await page.reload()
    await expect(page.getByTestId('inline-test')).toBeVisible()
    await expect(page.getByTestId('mock-chips').getByRole('button', { name: /^Question 1,/ })).toHaveAttribute('aria-label', /answered/)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('inline-test')).toHaveCount(0)
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    // a section in the rail leaves the test
    await row.click()
    await expect(page.getByTestId('inline-test')).toBeVisible()
    await page.getByTestId('all-topics').click()
    await expect(page.getByTestId('inline-test')).toHaveCount(0)
    await expect(page).not.toHaveURL(/test=1/)
    // the result: its links go to the section's tasks in the same view
    await page.goto('/#practice=exam&at=procedures-vars') // All topics has no strip: back to the section
    await row.click()
    await page.getByTestId('mock-submit').click()
    await page.getByTestId('mock-submit-final').click()
    await expect(page.getByTestId('mock-result')).toBeFocused()
    await expect(page.getByTestId('mock-list')).toHaveText('Back to the tasks')
    await page.waitForTimeout(800)
    const link = page.getByTestId('mock-review').locator('a[href^="#practice=exam&at=procedures-"]').first()
    await expect(link).toBeVisible()
    await link.click()
    await expect(page.getByTestId('inline-test')).toHaveCount(0)
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    await expect(page).toHaveURL(/#practice=exam&(at|section)=procedures-/)
    expect(errors).toEqual([])
  })

  test('an old #mock=dbms&exam=sect-… link still opens the full-screen test', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto('/#mock=dbms&exam=sect-procedures&seed=1')
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    await expect(page.locator('.mk-root')).toBeVisible()
    await expect(page.getByTestId('inline-test')).toHaveCount(0)
    await expect(page.getByTestId('section-test-back')).toHaveText(/Back to the section/)
    expect(errors).toEqual([])
  })

  test('a phone width: the test replaces the tasks and fits 375 px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/#practice=exam&at=procedures-vars&test=1')
    await expect(page.getByTestId('inline-test')).toBeVisible()
    expect(await page.evaluate(() => document.querySelector('[data-testid="inline-test"]')!.scrollWidth <= document.querySelector('[data-testid="inline-test"]')!.clientWidth + 1)).toBe(true)
    await shot(page, 'inline-test-375')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('inline-test')).toHaveCount(0)
  })

  test('a section with no test or an unknown test link says so and does not crash', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto('/#mock=dbms&exam=sect-library&seed=1')
    await expect(page.getByText('This section has no test questions yet.')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('a phone width: the test and the strip fit 375 px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/#mock=dbms&exam=sect-procedures&seed=1')
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await shot(page, 'section-test-375')
  })

  test('a phone width: the end-of-section card fits 375 px', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/#practice=exam&section=procedures-trigger-rules&t=7')
    await expectFinish(page)
    await expect(page.getByTestId('section-test-card')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await shot(page, 'section-test-card-375')
  })
})

test.describe('class quiz', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('Run as class quiz: the same questions in the room, one room for a double click and for coming back', async ({ context, page }) => {
    const errors = errorsOf(page)
    const f = await fakeServer(context)
    await page.goto('/#mock=dbms&exam=sect-procedures&seed=1')
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    const first = await page.getByTestId('mock-stem').innerText()
    await page.getByTestId('section-test-class').dblclick()
    await expect(page).toHaveURL(/#lesson=sql&plan=p:sect-procedures-1:1,.*p:sect-procedures-1:7,r$/)
    await expect(page.getByTestId('lesson-position')).toContainText('of 8')
    await expect(page.getByText(first.split('\n')[0].slice(0, 40), { exact: false }).first()).toBeVisible()
    await page.getByTestId('room-start').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    await expect.poll(() => f.q.key).toBe('p:sect-procedures-1:1')
    await shot(page, 'section-test-class-quiz')
    expect(f.created).toBe(1)
    // back to the test and again: the same plan, the same room (resumed, not made again)
    await page.goBack().catch(() => {})
    await page.goto('/#mock=dbms&exam=sect-procedures&seed=1')
    await page.getByTestId('section-test-class').click()
    await expect(page.getByTestId('room-code')).toHaveText(CODE)
    expect(f.created).toBe(1)
    expect(errors).toEqual([])
  })

  test('from the section page too, and with the room unreachable the class button says so while the test still works', async ({ context, page }) => {
    const errors = errorsOf(page)
    await context.route('**/rest/v1/rpc/**', (r) => r.abort('failed'))
    await page.goto('/#practice=exam&at=procedures-trigger-rules')
    await page.getByTestId('section-test-card').getByTestId('section-test-class').click()
    await expect(page.getByTestId('section-test-room-problem')).toContainText('Cannot reach the quiz room')
    await expect(page).toHaveURL(/#practice=exam/)
    // the self-test is not touched
    await page.getByTestId('section-test-start').click()
    const inline = page.getByTestId('inline-test')
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    await inline.getByTestId('section-test-class').click()
    await expect(inline.getByTestId('section-test-room-problem')).toContainText('Cannot reach the quiz room')
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    // open anyway: the questions are on the lesson page, to count hands
    await inline.getByTestId('section-test-class').click()
    await expect(page).toHaveURL(/#lesson=sql&plan=p:sect-procedures-1:1/)
    await expect(page.getByTestId('lesson-position')).toBeVisible()
    expect(errors).toEqual([])
  })
})

test.describe('class quiz: the slide and the way out', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('long SQL is a block with a clause per line, and every slide fits', async ({ context, page }) => {
    const errors = errorsOf(page)
    await fakeServer(context)
    page.on('dialog', (d) => void d.accept()) // the second section's pack replaces the first
    let blocks = 0
    for (const id of ['joins', 'group-by']) {
      await page.goto(`/#mock=dbms&exam=sect-${id}&seed=1`)
      await page.getByTestId('section-test-class').click()
      await expect(page.getByTestId('lesson-position')).toContainText('of 8')
      for (let q = 1; q <= 7; q++) {
        await expect(page.getByTestId('lesson-position')).toContainText(`${q} of 8`)
        const queries = page.getByTestId('opt-query')
        if (await queries.count()) {
          blocks += await queries.count()
          for (const t of await queries.allInnerTexts()) if (t.startsWith('SELECT')) expect(t.split('\n').length).toBeGreaterThan(1)
          await expect(queries.first().locator('.tok-keyword').first()).toBeVisible()
        }
        await page.waitForTimeout(600) // the fit settles
        await shot(page, `quiz-${id}-${q}`)
        const over = await page.getByTestId('lesson-fit').evaluate((el) => el.getBoundingClientRect().bottom - window.innerHeight)
        expect.soft(over, `${id} question ${q} runs past the window`).toBeLessThanOrEqual(0)
        await page.keyboard.press('ArrowRight')
      }
    }
    expect(blocks).toBeGreaterThan(3)
    expect(errors).toEqual([])
  })

  test('Exit lesson goes back to the section; a quiz link opened directly goes to the exam page', async ({ context, page }) => {
    const errors = errorsOf(page)
    await fakeServer(context)
    await page.goto('/#practice=exam&at=procedures-trigger-rules')
    await page.getByTestId('section-test-card').getByTestId('section-test-class').click()
    await expect(page.getByTestId('lesson-position')).toBeVisible()
    await page.reload() // the way back survives a reload (the pack stays open for the tab)
    const exit = page.getByRole('button', { name: 'Exit lesson' })
    await expect(exit).toHaveAttribute('title', 'Back to the topics')
    await exit.click()
    await expect(page).toHaveURL(/#practice=exam&at=procedures-trigger-rules$/)
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    await expect(page.getByTestId('section-test-card')).toBeVisible()
    // the same link with nothing noted
    await page.getByTestId('section-test-card').getByTestId('section-test-class').click()
    await expect(page.getByTestId('lesson-position')).toBeVisible()
    await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('stratalab.quizReturn.')).forEach((k) => sessionStorage.removeItem(k)))
    await page.reload()
    await page.getByRole('button', { name: 'Exit lesson' }).click()
    await expect(page).toHaveURL(/#practice=exam$/)
    await expect(page.getByTestId('sql-practice')).toBeVisible()
    expect(errors).toEqual([])
  })
})

test.describe('every section', () => {
  test.use({ viewport: { width: 1366, height: 768 } })
  const SECTIONS = ['select-null', 'joins', 'subqueries', 'group-by', 'change', 'constraints', 'procedures', 'triggers-views']

  test('each test opens with 7 questions and reviews link to the section', async ({ page }) => {
    const errors = errorsOf(page)
    for (const id of SECTIONS) {
      await page.goto(`/#mock=dbms&exam=sect-${id}&seed=1`)
      await expect(page.getByTestId('section-test-bar')).toBeVisible()
      await expect(page.getByTestId('mock-chips').getByRole('button')).toHaveCount(7)
      await expect(page.getByTestId('section-test-note')).toHaveCount(0)
    }
    await page.goto('/#mock=dbms&exam=sect-joins&seed=1')
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press('a')
      if (i < 6) await page.keyboard.press('Alt+ArrowRight')
    }
    await page.getByTestId('mock-submit').click()
    await page.getByTestId('mock-submit-final').click().catch(() => {})
    await expect(page.getByTestId('mock-result')).toBeVisible()
    await expect(page.getByTestId('mock-review').locator('a[href="#practice=exam&at=joins"]').first()).toBeVisible()
    expect(errors).toEqual([])
  })

  test('a test left half way: reload keeps it; another section starts its own (one attempt per course, as in the mock exam)', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto('/#mock=dbms&exam=sect-joins&seed=1')
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    await page.keyboard.press('a')
    await page.reload()
    await expect(page.getByTestId('mock-chips').getByRole('button', { name: /^Question 1,/ })).toHaveAttribute('aria-label', /, answered/)
    await page.goto('/#mock=dbms&exam=sect-change&seed=1')
    await expect(page.getByTestId('section-test-back')).toHaveAttribute('href', '#practice=exam&at=change')
    await expect(page.getByTestId('mock-chips').getByRole('button')).toHaveCount(7)
    await expect(page.getByTestId('mock-chips').getByRole('button', { name: /, answered/ })).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('one by one: class tasks first, then at home; numbers stay the section\'s', async ({ page }) => {
    const errors = errorsOf(page)
    await page.addInitScript(() => localStorage.setItem('stratalab.practice-view.exam', 'step'))
    await page.goto('/#practice=exam&section=joins')
    await expect(page.getByTestId('group-class')).toBeVisible()
    await expect(page.getByTestId('group-home')).toBeVisible()
    const nums = async (id: string) => (await page.getByTestId(id).locator('.ps-chip').allInnerTexts()).map((t) => Number(t.trim()))
    const inClass = await nums('group-class')
    const home = await nums('group-home')
    expect([...inClass, ...home].sort((a, b) => a - b)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1))
    expect(home).toHaveLength(5)
    // the section opens on the first class task, and Next walks in class order
    await expect(page.getByTestId('group-class').locator('.ps-chip[aria-current="step"]')).toHaveText(String(inClass[0]))
    await expect(page).toHaveURL(new RegExp(`[&]t=${inClass[0]}(&|$)`))
    await page.getByTestId('step-next').click()
    await expect(page).toHaveURL(new RegExp(`[&]t=${inClass[1]}(&|$)`))
    await expect(page.getByTestId('step-title')).toContainText(`· ${inClass[1]} / 14`)
    // a task's own address is the section's number
    await page.goto(`/#practice=exam&section=joins&t=${home[0]}`)
    await expect(page.getByTestId('group-home').locator('.ps-chip[aria-current="step"]')).toHaveText(String(home[0]))
    await shot(page, 'groups-1366')
    await page.getByTestId('group-deeper').click()
    await expect(page.getByTestId('go-deeper-toggle').first()).toHaveAttribute('aria-expanded', 'true')
    await page.getByTestId('group-test').click()
    await expect(page).toHaveURL(/#practice=exam&at=joins&test=1&seed=1$/)
    await expect(page.getByTestId('inline-test')).toBeVisible()
    await page.goBack()
    await expect(page.getByTestId('inline-test')).toHaveCount(0)
    await page.getByTestId('head-mock').click()
    await expect(page.getByTestId('mock-exam')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('a phone: the section list has the tests, and the groups fit 360 px', async ({ page }) => {
    const errors = errorsOf(page)
    await page.setViewportSize({ width: 360, height: 780 })
    await page.addInitScript(() => localStorage.setItem('stratalab.practice-view.exam', 'step'))
    for (const id of SECTIONS.slice(0, 6)) {
      await page.goto(`/#practice=exam&section=${id}`)
      await expect(page.getByTestId('task-groups')).toBeVisible()
      // the practice page itself (at 360 px the app's own top bar behind it is 14 px too wide, as before this test)
      const wide = await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid="sql-practice"] [data-testid="task-groups"] *, [data-testid="sql-practice"] select')).filter((e) => e.getBoundingClientRect().right > window.innerWidth).length)
      expect(wide, id).toBe(0)
    }
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/#practice=exam&section=joins')
    await expect(page.getByTestId('task-groups')).toBeVisible()
    await shot(page, 'groups-375')
    const select = page.getByLabel('Go to section')
    await expect(select.locator('option[value^="test:"]')).toHaveCount(8)
    await select.selectOption('test:subqueries')
    await expect(page).toHaveURL(/#practice=exam&at=subqueries&test=1&seed=1$/)
    await expect(page.getByTestId('inline-test')).toBeVisible()
    await expect(page.getByTestId('mock-attempt')).toBeVisible()
    expect(errors).toEqual([])
  })
})
