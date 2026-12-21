// "Verify the answer key" (src/ui/VerifyKeys.tsx): opened from the DM course page, the DBMS exam page, both mock start screens and the
// Courses menu; links, Esc, the hash kept, the plain address for a blocked link, a phone. Chromium. Fails on any console error.
// SHOTS=<folder> saves screenshots (light and dark, 1440 and 375).
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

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

test.use({ viewport: { width: 1440, height: 900 } })
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

const dialog = (page: Page) => page.getByTestId('verify-dialog')

async function closesWithEsc(page: Page, hash: string) {
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  expect(new URL(page.url()).hash).toBe(hash)
}

test('DM course page: button opens the DM panel, Colab link and plain address, Esc keeps the hash', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#course=dm')
  await page.getByTestId('verify-open').click()
  await expect(dialog(page)).toHaveAttribute('aria-modal', 'true')
  await expect(page.getByTestId('verify-dm-body')).toBeVisible()
  const colab = page.getByTestId('verify-colab')
  await expect(colab).toHaveAttribute('href', /^https:\/\/colab\.research\.google\.com\/github\/StanislavSidorovich\/StrataLab\/blob\/main\/notebooks\/dm-bank-check\.ipynb$/)
  await expect(colab).toHaveAttribute('target', '_blank')
  await expect(page.getByTestId('verify-plain-url')).toHaveValue(/dm-bank-check\.ipynb$/)
  await expect(page.getByTestId('verify-pass')).toContainText('ALL CHECKS PASSED')
  await expect(page.getByTestId('verify-last')).toContainText(/Last checked: \d+ \w+ \d{4}, Lab v\d+\.\d+\.\d+, ALL CHECKS PASSED/)
  await expect(page.getByTestId('verify-teachers')).toHaveAttribute('href', /\/for-teachers\/#verify-dm$/)
  await shot(page, `verify-dm-${test.info().project.name}`)
  await closesWithEsc(page, '#course=dm')
  done()
})

test('DBMS exam page: download link points under the site, the expected line and its terms', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#practice=exam')
  await page.getByTestId('head-verify').click()
  await expect(page.getByTestId('verify-dbms-body')).toBeVisible()
  const dl = page.getByTestId('verify-download')
  await expect(dl).toHaveAttribute('download', 'dbms-check.sql')
  const href = await dl.getAttribute('href')
  expect(new URL(href!).pathname).toBe('/for-teachers/dbms-check.sql')
  const res = await page.request.get(href!)
  expect(res.ok()).toBe(true)
  expect(await res.text()).toContain('RESULT: PASS')
  await expect(page.getByTestId('verify-pass')).toContainText('RESULT: PASS 127 / FAIL 0 / SKIP 24')
  await expect(dialog(page)).toContainText('STOPPED:')
  await expect(page.getByTestId('verify-plain-url')).toHaveValue(href!)
  await expect(page.getByTestId('verify-teachers')).toHaveAttribute('href', /\/for-teachers\/#verify-dbms$/)
  await shot(page, `verify-dbms-${test.info().project.name}`)
  await closesWithEsc(page, '#practice=exam')
  done()
})

for (const course of ['dm', 'dbms']) {
  test(`mock start screen (${course}): the button replaces the muted link and opens that course`, async ({ page }) => {
    const done = watchErrors(page)
    await page.goto(`/#mock=${course}`)
    const b = page.getByTestId('mock-verify')
    await expect(b).toBeVisible()
    await expect(b).toHaveJSProperty('tagName', 'BUTTON')
    await b.focus() // Safari does not focus a button on click, so the page would have nothing to give back
    await b.click()
    await expect(page.getByTestId(`verify-${course}-body`)).toBeVisible()
    await page.getByTestId('verify-close').click()
    await expect(dialog(page)).toHaveCount(0)
    expect(new URL(page.url()).hash).toBe(`#mock=${course}`)
    await expect(b).toBeFocused() // focus returns to where it came from
    done()
  })
}

test('Courses menu row opens the panel; the tabs switch course; Tab stays inside', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari Tab skips buttons and links unless the user turned that on; the trap cannot be driven with plain Tab')
  const done = watchErrors(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Courses', exact: true }).click()
  await page.getByRole('menuitem', { name: /^Verify the answer keys/ }).click()
  await expect(dialog(page)).toBeVisible()
  await page.getByTestId('verify-tab-dbms').click()
  await expect(page.getByTestId('verify-dbms-body')).toBeVisible()
  await page.getByTestId('verify-tab-dm').click()
  await expect(page.getByTestId('verify-dm-body')).toBeVisible()
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid=verify-dialog]'))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  done()
})

test('phone width: nothing runs off the screen', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/#course=dm')
  await page.getByTestId('verify-open').click()
  for (const c of ['dm', 'dbms']) {
    await page.getByTestId(`verify-tab-${c}`).click()
    const over = await page.evaluate(() => {
      const d = document.querySelector('[data-testid=verify-dialog]') as HTMLElement
      return d.scrollWidth - d.clientWidth
    })
    expect(over).toBeLessThanOrEqual(0)
    await shot(page, `verify-${c}-375-${test.info().project.name}`)
  }
  done()
})

test('dark theme: text keeps contrast on the panel and the pass box', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/#course=dm')
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await page.getByTestId('verify-open').click()
  const ratio = await page.evaluate(() => {
    const lum = (c: string) => {
      const [r, g, b] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const el = document.querySelector('[data-testid=verify-pass]') as HTMLElement
    const s = getComputedStyle(el)
    const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x)
    return (a + 0.05) / (b + 0.05)
  })
  expect(ratio).toBeGreaterThan(4.5)
  await shot(page, 'verify-dm-dark-check')
})

// the screenshot set: SHOTS=<folder> npx playwright test e2e/verifyKeys.spec.ts -g screenshots
test('screenshots: both courses, light and dark, 1440 and 375', async ({ page }) => {
  test.skip(!process.env.SHOTS, 'only with SHOTS')
  for (const [w, h] of [[1440, 900], [375, 740]]) {
    for (const dark of [false, true]) {
      for (const c of ['dm', 'dbms']) {
        await page.setViewportSize({ width: w, height: h })
        await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' })
        await page.goto('about:blank')
        await page.goto('/#course=dm')
        await page.evaluate((d) => document.documentElement.classList.toggle('dark', d), dark)
        await page.getByTestId('verify-open').click()
        await page.getByTestId(`verify-tab-${c}`).click()
        await shot(page, `verify-${c}-${dark ? 'dark' : 'light'}-${w}`)
      }
    }
  }
})
