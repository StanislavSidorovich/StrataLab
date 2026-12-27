// The first look at a trigger project (River Kayaks): a new student reads the code first, only the open level looks picked, a jump
// to a late rule says which rules are missing, also when cases fail because of it, and the Data button covers nothing.
import { expect, test, type Page } from '@playwright/test'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { ownSolution } from '../src/core/triggerProject'
import { tinyLevels } from '../tests/helpers/tinyLevels'

const KEY = 'stratalab.project-kayaks.v1'
const RULES = KAYAKS.steps.filter((s) => !s.read)
const at = (n: number) => `/#project=kayaks&step=${RULES[n - 1].id}`
const own = (n: number) => ({ passed: { code: ownSolution(RULES[n - 1]), from: 'own', level: 'tiles' } })

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}
/** progress kept before the page first loads: no reload while the database engine is still coming */
const seed = (page: Page, progress: unknown) => page.addInitScript(([k, v]) => {
  if (sessionStorage.getItem('seeded')) return
  localStorage.setItem(k, v)
  sessionStorage.setItem('seeded', '1')
}, [KEY, JSON.stringify(progress)])
/** the same on a page already open: put in, then loaded again once the step is drawn */
const reseed = async (page: Page, progress: unknown) => {
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(progress)])
  await page.reload()
  await expect(page.getByTestId('project-check')).toBeVisible()
}
const pressed = (page: Page, level: string) => expect(page.getByTestId(`level-${level}`)).toHaveAttribute('aria-pressed', 'true')
const check = async (page: Page) => {
  await page.getByTestId('project-check').click()
  await expect(page.getByTestId('project-score').or(page.getByTestId('project-passed'))).toBeVisible({ timeout: 120_000 })
}

test('a new student opens See; ready code from Start from here is no work of one’s own; a draft keeps the editor', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto(at(1))
  await pressed(page, 'see')
  await page.goto(at(6))
  await expect(page.getByTestId('start-from-here')).toContainText('Rules 1, 2, 3, 4 and 5 are not done yet.')
  await pressed(page, 'see')
  await page.getByTestId('start-from-here').getByRole('button').click()
  await expect(page.getByTestId('start-from-here')).toHaveCount(0)
  await page.goto(at(2)) // now holds ready code, and nothing of the student's
  await pressed(page, 'see')
  await page.goto(at(1))
  await reseed(page, { [RULES[0].id]: { draft: '-- my old draft' } })
  await pressed(page, 'blank')
  await reseed(page, { [RULES[0].id]: { passed: { code: ownSolution(RULES[0]), from: 'own' } } }) // from before the levels
  await pressed(page, 'blank')
  done()
})

test('the missing rules are named: one, and with a gap', async ({ page }) => {
  await seed(page, { [RULES[0].id]: own(1), [RULES[2].id]: own(3) })
  await page.goto(at(3))
  await expect(page.getByTestId('start-from-here')).toContainText('Rule 2 is not done yet.')
  await page.goto(at(5))
  await expect(page.getByTestId('start-from-here')).toContainText('Rules 2 and 4 are not done yet.')
})

test('rule 6 alone: the cases that lack the earlier triggers say so, and Start from here there makes them pass', async ({ page }) => {
  const done = watchErrors(page)
  await seed(page, { [RULES[0].id]: own(1) })
  await page.goto(at(6))
  await pressed(page, 'see')
  await check(page)
  const note = page.getByTestId('needs-earlier')
  await expect(note).toContainText('Cases 6f and 6h need the triggers of Rules 2, 3, 4 and 5, which are not in your file yet')
  await expect(page.getByTestId('project-score')).not.toContainText('Compare Expected with Got')
  await note.getByRole('button', { name: 'Start from here' }).press('Enter') // by the keyboard
  await expect(note).toHaveCount(0)
  await expect(page.getByTestId('project-check')).toBeFocused()
  await check(page)
  await expect(page.getByTestId('project-passed')).toBeVisible()
  done()
})

test('a mistake of one’s own is not blamed on the missing rules, and Start from here keeps the code', async ({ page }) => {
  const mine = 'CREATE OR ALTER TRIGGER trg_rentals_status ON rentals AFTER INSERT, UPDATE AS\nBEGIN\n  SET NOCOUNT ON; -- does nothing yet\nEND'
  await seed(page, { [RULES[5].id]: { level: 'blank', draft: mine } })
  await page.goto(at(6))
  await check(page)
  const failed = (await page.getByTestId('project-score').innerText()).match(/Not yet: ([^.]+)\./)![1].split(', ')
  const named = (await page.getByTestId('needs-earlier').count()) ? await page.getByTestId('needs-earlier').innerText() : ''
  // 6a asks for a status only this trigger writes: no earlier rule helps it
  expect(failed).toContain('6a')
  expect(named).not.toContain('6a')
  await page.getByTestId('start-from-here').getByRole('button').click()
  await expect(page.locator('.tp-editor .cm-content')).toContainText('does nothing yet')
  await check(page)
  await expect(page.getByTestId('needs-earlier')).toHaveCount(0)
})

test('only the open level is filled, with a ring and bold letters, readable in both themes', async ({ page }) => {
  await page.goto(at(1))
  const look = () => page.getByTestId('project-levels').locator('button').evaluateAll((l) => {
    const rgb = (c: string) => {
      const n = c.match(/[\d.]+/g)!.map(Number).slice(0, 3)
      return c.startsWith('color(') ? n.map((v) => v * 255) : n
    }
    const lum = (c: string) => rgb(c).reduce((s, v, i) => s + [0.2126, 0.7152, 0.0722][i] * (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), 0)
    return l.map((e) => {
      const s = getComputedStyle(e)
      const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x)
      return { on: e.getAttribute('aria-pressed') === 'true', bg: s.backgroundColor, weight: s.fontWeight, ring: s.outlineStyle, contrast: (a + 0.05) / (b + 0.05), dots: e.querySelector('.tp-dots')!.textContent }
    })
  })
  for (const theme of ['light', 'dark']) {
    await page.evaluate((dark) => document.documentElement.classList.toggle('dark', dark), theme === 'dark')
    for (const level of ['see', 'type', 'blank']) {
      await page.getByTestId(`level-${level}`).click()
      await page.mouse.move(0, 0)
      const all = await look()
      const on = all.filter((l) => l.on)
      const off = all.filter((l) => !l.on)
      expect(on).toHaveLength(1)
      expect(new Set(off.map((l) => l.bg)).size, `${theme} ${level}: the others look alike`).toBe(1)
      expect(off[0].bg).not.toBe(on[0].bg)
      expect([on[0].weight, on[0].ring]).toEqual(['700', 'solid'])
      for (const l of all) expect(l.contrast, `${theme} ${level}`).toBeGreaterThan(4.5)
      expect(all.map((l) => l.dots)).toEqual(['●○○○○', '●●○○○', '●●●○○', '●●●●○', '●●●●●'])
    }
  }
})

test('a rule solved without EXISTS does not name it; the rule in simple words comes first', async ({ page }) => {
  for (const rule of [4, 5, 6]) {
    await page.goto(at(rule))
    await page.getByTestId('level-lines').click()
    await expect(page.getByTestId('condition-builder')).toContainText('Not sure about the condition? Pick each line in words first.')
  }
  await expect(page.locator('[data-fold="1"] h3 + *')).toHaveAttribute('data-testid', 'project-simple')
  await expect(page.getByTestId('project-simple')).toContainText('In simple words. When a new rental is saved')
  await expect(page.getByTestId('project-brief')).toBeVisible()
})

test('on a narrow window the Data button is in the header: it lies over nothing of the page', async ({ page }) => {
  for (const width of [518, 375]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(at(6))
    await page.getByTestId('project-levels').getByTestId('level-tiles').click()
    const button = page.locator('.mk-top').getByTestId('data-header')
    await expect(button).toBeVisible()
    await expect(button).toHaveCSS('position', 'static')
    for (const target of [page.locator('[data-fold="1"]'), page.getByRole('button', { name: /Start again/ }).first()]) {
      await target.scrollIntoViewIfNeeded()
      const [b, head] = await Promise.all([button.boundingBox(), page.locator('.tp-root .mk-top').boundingBox()])
      expect(b!.y + b!.height).toBeLessThanOrEqual(head!.y + head!.height)
    }
    expect(await page.getByTestId('project-page').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
    await button.press('Enter')
    await expect(page.getByTestId('data-panel')).toBeVisible()
    await button.press('Enter')
    await expect(page.getByTestId('data-panel')).toHaveCount(0)
  }
})

test('a project from a file without "simple" looks as before; with no localStorage See still opens', async ({ page }) => {
  const done = watchErrors(page)
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied') } }))
  await page.goto(at(1))
  await pressed(page, 'see')
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'a.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyLevels())) })
  await expect(page.getByTestId('project-steps')).toBeVisible()
  await expect(page.getByTestId('project-simple')).toHaveCount(0)
  done()
})

test('Esc closes the Data panel and gives the focus back to the button that is shown', async ({ page }) => {
  for (const [width, where] of [[1440, 'map'], [518, 'header']] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(at(1))
    await page.getByTestId(`data-${where}`).press('Enter')
    await expect(page.getByTestId('data-panel')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('data-panel')).toHaveCount(0)
    await expect(page.getByTestId(`data-${where}`)).toBeFocused()
  }
})
