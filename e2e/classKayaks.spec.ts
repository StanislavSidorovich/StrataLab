// lab.quaera.app/class/kayaks: the triggers lesson for students (public/class/kayaks/index.html, one generated file), on the production
// build. The address serves the lesson and not the app, no solution link is on it, its Lab button opens the
// tabs with blanks, it fits a phone, and a browser that already has the service worker still gets it. SHOTS=<folder> keeps screenshots.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { decodeShare, shareDataFromHash } from '../src/core/shareLink'

// GitHub Pages answers /class/kayaks with a 301 to the slash form; `vite preview` has no such redirect (it gives the app), so the bare
// address is checked here only where the service worker answers it itself: offline.
const ADDRESSES = ['/class/kayaks/', '/class/kayaks/index.html']

async function onLesson(page: Page) {
  await expect(page.locator('h1').first()).toHaveText('Contents: River Kayaks, triggers step by step')
}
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
  await page.screenshot({ path: `${dir}/${test.info().project.name}-kayaks-${name}.png` })
}

test('the address serves the lesson without the solution', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 650 })
  for (const address of ADDRESSES) {
    await page.goto(address)
    await onLesson(page)
    const html = await (await page.request.get(address)).text()
    expect(html).toContain('<meta name="robots" content="noindex">')
    expect(html).not.toMatch(/solved|"solution"|<dialog|<svg role="img" aria-label="QR/i)
    await expect(page.getByRole('link', { name: /Open in Lab/ })).toHaveCount(1)
  }
  await shot(page, '1366')
  done()
})

test('Open in Lab opens a new tab with the blanks', async ({ page, context }) => {
  const done = watchErrors(page)
  await page.goto('/class/kayaks/')
  const link = page.getByRole('link', { name: 'Open in Lab', exact: true })
  await expect(link).toHaveAttribute('target', '_blank')
  const url = new URL((await link.getAttribute('href'))!)
  expect(url.origin).toBe('https://lab.quaera.app')
  const { tabs } = await decodeShare(shareDataFromHash(url.hash)!)
  expect(tabs.length).toBe(7)
  const blank = tabs.find((t) => t.sql.includes('____'))!
  expect(blank).toBeTruthy()
  // the same link, on the build under test
  const lab = await context.newPage()
  const labDone = watchErrors(lab)
  await lab.goto(`/${url.hash}`)
  await expect(lab.getByText('7 shared queries opened in new tabs').first()).toBeVisible()
  await lab.getByText(blank.title, { exact: true }).first().click()
  await expect(lab.locator('.cm-content').first()).toContainText('____')
  labDone()
  done()
})

test('the live count: nothing is sent without a class code; with one, the step is counted once', async ({ page }) => {
  const done = watchErrors(page)
  // the server is faked: nothing here reaches the real one
  const votes: string[] = []
  let requests = 0
  await page.route('**/rest/v1/rpc/*', (route) => {
    requests++
    const state = route.request().url().endsWith('lesson_room_state')
    if (!state) votes.push(`${route.request().postDataJSON().p_q_key} ${route.request().postDataJSON().p_letter}`)
    const body = state ? { q_key: 'k:1', q_label: null, open: true, counts: { A: 0, B: 0, C: 0, D: 0 }, total: 0 } : 'ok'
    return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
  })
  await page.goto('/class/kayaks/')
  await onLesson(page)
  await expect(page.getByLabel('Class code')).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(3000)
  expect(requests).toBe(0)

  await page.goto('/class/kayaks/index.html#room=ABCDE')
  await page.reload()
  await page.getByRole('button', { name: 'Go to step 1' }).click()
  await page.getByRole('button', { name: 'It works: my result matches' }).click()
  await expect(page.getByRole('button', { name: /^Marked: it works/ })).toBeDisabled()
  await expect.poll(() => votes.at(-1)).toBe('k:1 A')
  await page.reload()
  await expect(page.getByRole('button', { name: /^Marked: it works/ })).toBeDisabled()
  done()
})

test('a phone reads it without scrolling the page sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/class/kayaks/')
  await onLesson(page)
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  await expect(page.getByText('Code is easiest to run on a laptop: lab.quaera.app/class/kayaks')).toBeVisible()
  expect(await fits()).toBe(true)
  await shot(page, '390')
  for (let n = 0; n < 6; n++) {
    await page.keyboard.press('ArrowRight')
    expect(await fits(), `screen ${n + 1}`).toBe(true)
  }
  await shot(page, '390-step')
})

test.describe('with the service worker (a laptop that visited Lab before)', () => {
  test.use({ serviceWorkers: 'allow' })

  test('online and offline it is the lesson, not the app', async ({ page, context, browserName }) => {
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await page.reload() // now under the worker
    for (const address of ADDRESSES) {
      await page.goto(address)
      await onLesson(page)
    }
    test.skip(browserName !== 'chromium', 'offline with a service worker: only Chromium emulates it faithfully')
    await context.setOffline(true)
    for (const address of ['/class/kayaks', ...ADDRESSES]) {
      await page.goto(address)
      await onLesson(page)
    }
    await context.setOffline(false)
  })
})
