// "Theory in short" (`#course=dm&theory=<chapter>&tab=<tab>`, src/ui/DmTheory.tsx): the way in, tabs, Back / Next, keys,
// the browser's Back, direct and wrong links, read marks, print, a phone, the dark theme, blocked storage.
// SHOTS=<dir> saves every tab at 1536x864 (and prints which ones need scrolling). Fails on any console error.
import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { tabsOf, type ShortChapter } from '../src/core/dmShort'

const CHAPTERS = JSON.parse(readFileSync('src/data/dmShort/chapters.json', 'utf8')) as ShortChapter[]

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
const at = (page: Page, chapter: string, tab: string) => expect(page.getByTestId('theory')).toHaveAttribute('data-chapter', chapter).then(() => expect(page.getByTestId('theory')).toHaveAttribute('data-tab', tab))

test.use({ viewport: { width: 1536, height: 864 } })
test.beforeEach(({ page }) => page.addInitScript(() => {
  try {
    localStorage.setItem('stratalab.welcome-seen', '1')
  } catch {
    /* the blocked-storage test */
  }
}))

test('the way in, tabs, arrows, Back of the browser and the read mark', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dm')
  await expect(page.getByTestId('list-theory')).toContainText('about 57 minutes')
  await page.getByTestId('list-theory').click()
  await at(page, 'intro', 'ideas')
  await expect(page.getByTestId('theory-chapter')).toHaveCount(9)
  await expect(page.getByTestId('theory-back')).toBeDisabled()
  await page.getByTestId('theory-next').dblclick() // one step
  await at(page, 'intro', 'crisp')
  await page.keyboard.press('ArrowRight')
  await at(page, 'intro', 'phases')
  await page.keyboard.press('ArrowLeft')
  await at(page, 'intro', 'crisp')
  await page.goBack()
  await at(page, 'intro', 'phases')

  // the tablist has one tab stop; arrows move the focus with the selection
  await page.getByRole('tab', { selected: true }).focus()
  await page.keyboard.press('End')
  await at(page, 'intro', 'more')
  await expect(page.getByRole('tab', { name: 'Also & more' })).toBeFocused()
  await page.keyboard.press('Home')
  await at(page, 'intro', 'ideas')

  // every tab seen: the chapter is read, and stays so after a reload
  const rail = page.getByTestId('theory-chapter').first()
  for (let i = 1; i < tabsOf(CHAPTERS[0]).length; i++) await page.getByTestId('theory-next').click()
  await expect(rail.getByLabel('read')).toBeVisible()
  await page.reload()
  await expect(rail.getByLabel('read')).toBeVisible()

  // Next on the last tab is the next chapter, scrolled to its top; an open answer does not come along
  await page.getByTestId('theory-next').click()
  await at(page, 'vis', 'ideas')
  await page.getByRole('tab', { name: 'Try it' }).click()
  await page.getByTestId('theory-show').click()
  await expect(page.getByTestId('theory-answer')).toBeVisible()
  await page.locator('[data-testid="theory-chapter"][data-chapter="prep"]').click()
  await at(page, 'prep', 'ideas')
  await page.getByRole('tab', { name: 'Try it' }).click()
  await expect(page.getByTestId('theory-answer')).toBeHidden()

  // a Read more link opens the card, and Back returns to the tab
  await page.goto('/#course=dm&theory=clust&tab=more')
  await page.getByRole('link', { name: 'HDBSCAN' }).click()
  await expect(page.getByTestId('course-card')).toHaveAttribute('data-card', 'hdbscan-01')
  await page.goBack()
  await at(page, 'clust', 'more')
  clean()
})

test('direct and wrong links, the end of the section, print', async ({ page }) => {
  const clean = watchErrors(page)
  await page.goto('/#course=dm&theory=clust&tab=dbscan')
  await at(page, 'clust', 'dbscan')
  await expect(page.locator('.th-panel [data-figure="clust-dbscan"] svg')).toBeVisible()

  await page.goto('/#course=dm&theory=nothing')
  await at(page, 'intro', 'ideas')
  await expect(page.getByTestId('theory-unknown')).toContainText('no chapter “nothing”')
  await page.goto('/#course=dm&theory=som&tab=nothing')
  await at(page, 'som', 'ideas')
  await expect(page.getByTestId('theory-unknown')).toContainText('no tab “nothing”')

  await page.goto('/#course=dm&theory=superv&tab=more')
  await expect(page.getByTestId('theory-next')).toBeDisabled()
  await expect(page.getByTestId('theory-sprint')).toHaveAttribute('href', '#course=dm&sprint=1')
  await expect(page.getByTestId('theory-mock')).toHaveAttribute('href', /#mock=dm/)

  await page.goto('/#course=dm&theory=clust')
  await page.emulateMedia({ media: 'print' })
  const sheet = page.getByTestId('theory-print')
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('the answer is 3.5 and 11')
  await expect(sheet.getByRole('button')).toHaveCount(0)
  // every figure of the chapter is on paper: ideas, tabs, mix-ups and the reminder
  const clust = CHAPTERS.find((c) => c.id === 'clust')!
  await expect(sheet.locator('[data-figure]')).toHaveCount(JSON.stringify(clust).split('<!--fig:').length - 1)
  await expect(page.getByTestId('course-page')).toBeHidden()
  await shot(page, 'print-clust')
  await page.emulateMedia({ media: 'screen' })
  await expect(sheet).toBeHidden()
  clean()
})

test('every tab: no side scroll, and what runs past 1536x864', async ({ page }) => {
  const clean = watchErrors(page)
  const tall: string[] = []
  for (const size of [{ width: 1536, height: 864 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(size)
    for (const c of CHAPTERS)
      for (const t of tabsOf(c)) {
        await page.goto(`/#course=dm&theory=${c.id}&tab=${t.id}`)
        await at(page, c.id, t.id)
        const o = await overflow(page)
        expect(o.side, `${c.id}/${t.id} is wider than the window`).toBeLessThanOrEqual(0)
        expect(o.inner, `${c.id}/${t.id} is wider than its column`).toBeLessThanOrEqual(0)
        if (o.down > 0) tall.push(`${size.width}x${size.height} ${c.id}/${t.id}: ${o.down}px`)
        await shot(page, `${size.width}-${c.id}-${t.id}`)
      }
  }
  console.log(`tabs that scroll:\n${tall.join('\n') || 'none'}`)
  clean()
})

test('a phone and the dark theme', async ({ page }) => {
  const clean = watchErrors(page)
  await page.setViewportSize({ width: 375, height: 760 })
  for (const c of CHAPTERS)
    for (const t of tabsOf(c)) {
      await page.goto(`/#course=dm&theory=${c.id}&tab=${t.id}`)
      await at(page, c.id, t.id)
      const o = await overflow(page)
      expect(o.side, `${c.id}/${t.id} is wider than the phone`).toBeLessThanOrEqual(0)
      expect(o.inner, `${c.id}/${t.id} is wider than its column`).toBeLessThanOrEqual(0)
    }
  await page.goto('/#course=dm&theory=clust&tab=kmeans')
  await expect(page.getByTestId('theory-select')).toBeVisible()
  await shot(page, 'phone-clust-kmeans')
  await page.setViewportSize({ width: 1536, height: 864 })
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  for (const [c, t] of [['clust', 'kmeans'], ['clust', 'dbscan'], ['assoc', 'measures'], ['rfm', 'segments'], ['som', 'umatrix']]) {
    await page.goto(`/#course=dm&theory=${c}&tab=${t}`)
    await at(page, c, t)
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await shot(page, `dark-${c}-${t}`)
  }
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
  await page.goto('/#course=dm&theory=1')
  await at(page, 'intro', 'ideas')
  for (let i = 1; i < tabsOf(CHAPTERS[0]).length; i++) await page.getByTestId('theory-next').click()
  await expect(page.getByTestId('theory-chapter').first().getByLabel('read')).toBeVisible()
  clean()
})

test('the left panel leads there from All topics and from an open topic; on a phone the select does', async ({ page }) => {
  const clean = watchErrors(page)
  const entry = page.getByTestId('dm-rail-theory')
  for (const size of [{ width: 1536, height: 864 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(size)
    for (const [name, hash] of [['all', '#course=dm'], ['topic', '#course=dm&topic=eval-10']]) {
      await page.goto(`/${hash}`)
      await expect(entry).toBeInViewport({ ratio: 1 })
      await expect(entry).toContainText(`Nine chapters, ${CHAPTERS.reduce((n, c) => n + c.minutes, 0)} min`)
      await expect(page.getByTestId('dm-rail-mock')).toBeInViewport({ ratio: 1 })
      // with the chapters folded the whole list stands above the buttons: nothing is hidden behind them
      if (name === 'all') {
        const note = (await page.getByTestId('dm-rail-project-note').boundingBox())!
        expect(note.y + note.height, `${size.width}: the last line of the list is under the buttons`).toBeLessThanOrEqual((await entry.boundingBox())!.y)
      }
      await shot(page, `rail-${size.width}-${name}`)
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      await shot(page, `rail-${size.width}-${name}-dark`)
      await page.evaluate(() => document.documentElement.classList.remove('dark'))
    }
    // with chapters folded out the list scrolls under the foot, and its last row can still be reached
    for (const fold of await page.getByTestId('dm-rail-fold').all()) if ((await fold.getAttribute('aria-expanded')) === 'false') await fold.click()
    await page.getByTestId('dm-rail-project').scrollIntoViewIfNeeded()
    await page.getByTestId('dm-rail-project').click({ trial: true })
    await expect(entry).toBeInViewport({ ratio: 1 })
  }
  await entry.click()
  await at(page, 'intro', 'ideas')

  await page.setViewportSize({ width: 375, height: 760 })
  await page.goto('/#course=dm&topic=eval-10')
  await page.getByTestId('dm-select').selectOption('theory')
  await at(page, 'intro', 'ideas')
  clean()
})

test('the cut decision tree says where it goes on, side by side and in one column', async ({ page }) => {
  const clean = watchErrors(page)
  const panel = page.locator('.th-panel')
  for (const [width, height, shown, hidden] of [
    [1536, 864, 'continues at the top right', 'continues below'],
    [375, 760, 'continues below', 'continues at the top right'],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/#course=dm&theory=superv&tab=method')
    await expect(panel.getByText(shown, { exact: true })).toBeVisible()
    await expect(panel.getByText(hidden, { exact: true })).toBeHidden()
    await shot(page, `tree-${width}`)
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await panel.getByText(shown, { exact: true }).scrollIntoViewIfNeeded()
    await shot(page, `tree-${width}-dark`)
    await page.evaluate(() => document.documentElement.classList.remove('dark'))
  }
  clean()
})
