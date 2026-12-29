// DBMS "Theory in short" (`#practice=exam&theory=<chapter>&tab=<tab>`, src/ui/DbmsTheory.tsx): the ways in, tabs, keys, the
// browser's Back, direct and wrong links, print, a phone, the dark theme, blocked storage.
// SHOTS=<dir> saves every tab at three sizes in both themes. Fails on any console error.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { tabsOf } from '../src/core/dmShort'
import { CHAPTERS } from '../src/data/dbmsShort/chapters'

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
/** how far the chapter runs past the window, and the page past its width */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const m = document.querySelector('.dc-main')!
    return { down: m.scrollHeight - m.clientHeight, side: document.documentElement.scrollWidth - innerWidth, inner: m.scrollWidth - m.clientWidth }
  })
const at = async (page: Page, chapter: string, tab: string) => {
  await expect(page.getByTestId('theory')).toHaveAttribute('data-chapter', chapter)
  await expect(page.getByTestId('theory')).toHaveAttribute('data-tab', tab)
}
const dark = (page: Page, on: boolean) => page.evaluate((d) => document.documentElement.classList.toggle('dark', d), on)

test.use({ viewport: { width: 1536, height: 864 } })
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.welcome-seen', '1')
  } catch {
    /* the blocked-storage test */
  }
}))

test('the ways in, tabs, arrows, the browser Back and Read more', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('top-theory')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('top-theory')).toContainText('about 62 minutes')
  await expect(page.getByTestId('rail-theory')).toContainText('8 chapters, 62 min')
  await shot(page, 'entry-1536')
  await page.getByTestId('top-theory').click()
  await at(page, 'er', 'ideas')
  await expect(page.getByTestId('theory-intro')).toContainText('How to prepare')
  await expect(page.getByTestId('theory-chapter')).toHaveCount(8)
  await expect(page.getByTestId('theory-back')).toBeDisabled()
  await page.getByTestId('theory-next').dblclick() // one step
  await at(page, 'er', 'symbols')
  await page.keyboard.press('ArrowRight')
  await at(page, 'er', 'howto')
  await page.keyboard.press('ArrowLeft')
  await at(page, 'er', 'symbols')
  await page.goBack()
  await at(page, 'er', 'howto')
  await page.getByRole('tab', { selected: true }).focus()
  await page.keyboard.press('End')
  await at(page, 'er', 'more')
  await page.keyboard.press('Home')
  await at(page, 'er', 'ideas')
  for (let i = 1; i < tabsOf(CHAPTERS[0]).length; i++) await page.getByTestId('theory-next').click()
  await expect(page.getByTestId('theory-chapter').first().getByLabel('read')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('theory-chapter').first().getByLabel('read')).toBeVisible()

  // Read more opens the exam page's section; Back returns to the tab
  await page.goto('/#practice=exam&theory=select&tab=more')
  await page.getByRole('link', { name: 'JOINs' }).click()
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId('section-head')).toContainText('JOINs')
  await page.goBack()
  await at(page, 'select', 'more')

  // the list's way out, and the rail's way in again
  await page.getByTestId('theory-rail-back').click()
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await page.getByTestId('rail-theory').click()
  await at(page, 'er', 'ideas')
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await expect(page.getByTestId('dbms-theory')).toBeHidden()
  clean()
})

test('direct and wrong links, a task, the end, print', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#practice=exam&theory=triggers&tab=tables')
  await at(page, 'triggers', 'tables')
  await expect(page.locator('.th-panel [data-figure="trig-tables"] svg')).toBeVisible()
  await page.goto('/#practice=exam&theory=nothing')
  await at(page, 'er', 'ideas')
  await expect(page.getByTestId('theory-unknown')).toContainText('no chapter “nothing”')
  await page.goto('/#practice=exam&theory=views&tab=nothing')
  await at(page, 'views', 'ideas')
  await expect(page.getByTestId('theory-unknown')).toContainText('no tab “nothing”')

  await page.goto('/#practice=exam&theory=group&tab=try')
  await expect(page.getByTestId('theory-answer')).toBeHidden()
  await page.getByTestId('theory-show').click()
  await expect(page.getByTestId('theory-answer')).toContainText('510.00')

  await page.goto('/#practice=exam&theory=views&tab=more')
  await expect(page.getByTestId('theory-next')).toBeDisabled()
  await expect(page.getByTestId('theory-mock')).toHaveAttribute('href', /#mock=dbms/)

  await page.goto('/#practice=exam&theory=triggers')
  await page.emulateMedia({ media: 'print' })
  const sheet = page.getByTestId('theory-print')
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('1 row(s) rejected')
  await expect(sheet.getByRole('button')).toHaveCount(0)
  const c = CHAPTERS.find((x) => x.id === 'triggers')!
  await expect(sheet.locator('[data-figure]')).toHaveCount(JSON.stringify(c).split('<!--fig:').length - 1)
  await expect(page.getByTestId('dbms-theory')).toBeHidden()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/print-triggers.png`, fullPage: true })
  await page.emulateMedia({ media: 'screen' })
  clean()
})

test('every tab at three sizes and two themes: no side scroll', async ({ page }) => {
  test.setTimeout(600_000)
  const clean = watchErrors(page)
  const tall: string[] = []
  await page.goto('/#practice=exam&theory=1')
  await at(page, 'er', 'ideas')
  for (const size of [{ width: 1920, height: 1080 }, { width: 1536, height: 864 }, { width: 375, height: 760 }]) {
    await page.setViewportSize(size)
    for (const c of CHAPTERS)
      for (const t of tabsOf(c)) {
        await page.evaluate((h) => (location.hash = h), `#practice=exam&theory=${c.id}&tab=${t.id}`)
        await at(page, c.id, t.id)
        if (t.id === 'try') for (const b of await page.getByTestId('theory-show').all()) await b.click()
        const o = await overflow(page)
        expect(o.side, `${size.width} ${c.id}/${t.id} is wider than the window`).toBeLessThanOrEqual(0)
        expect(o.inner, `${size.width} ${c.id}/${t.id} is wider than its column`).toBeLessThanOrEqual(0)
        if (o.down > 0 && size.width > 400 && t.id !== 'try') tall.push(`${size.width} ${c.id}/${t.id}: ${o.down}px`)
        if (process.env.SHOTS) {
          for (const theme of ['light', 'dark']) {
            await dark(page, theme === 'dark')
            await shot(page, `${size.width}-${c.id}-${t.id}-${theme}`)
            // what is under the fold
            if (o.down > 0) {
              await page.evaluate(() => document.querySelector('.dc-main')!.scrollTo({ top: 100_000 }))
              await shot(page, `${size.width}-${c.id}-${t.id}-${theme}-end`)
              await page.evaluate(() => document.querySelector('.dc-main')!.scrollTo({ top: 0 }))
            }
          }
          await dark(page, false)
        }
      }
  }
  console.log(`tabs that scroll:\n${tall.join('\n') || 'none'}`)
  clean()
})

test('a phone: the select leads there', async ({ page }) => {
  const clean = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 760 })
  await page.goto('/#practice=exam')
  await shot(page, 'entry-375')
  await page.getByLabel('Go to section').selectOption('theory')
  await at(page, 'er', 'ideas')
  await page.getByTestId('theory-select').selectOption('triggers')
  await at(page, 'triggers', 'ideas')
  clean()
})

test('a browser that does not let the page save', async ({ page }) => {
  const clean = watchErrors(page)
  await page.addInitScript(() => {
    const no = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    Storage.prototype.getItem = no
    Storage.prototype.setItem = no
  })
  await page.goto('/#practice=exam&theory=1')
  await at(page, 'er', 'ideas')
  for (let i = 1; i < tabsOf(CHAPTERS[0]).length; i++) await page.getByTestId('theory-next').click()
  await expect(page.getByTestId('theory-chapter').first().getByLabel('read')).toBeVisible()
  clean()
})
