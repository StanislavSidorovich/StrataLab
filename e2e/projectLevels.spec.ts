// "How much is on you" on the project page (src/ui/project/Levels.tsx), on the invented bike stand: a read step, all five levels of
// one trigger with hints, another right answer, a reload, the clean export, keyboard, no storage, 375 px, light and dark.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { LEVEL_TRIGGER, tinyLevels } from '../tests/helpers/tinyLevels'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const body = () => JSON.stringify(tinyLevels())
const open = async (page: Page, text = body()) => {
  if (!page.url().includes('#project=file')) await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'levels.project.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  await expect(page.getByTestId('project-page').getByRole('heading', { level: 1 })).toContainText('Bike Stand')
}
const step = (page: Page, name: RegExp) => page.getByTestId('project-steps').getByRole('link', { name }).click()
const check = (page: Page) => page.getByTestId('project-check').click()
const passed = (page: Page) => expect(page.getByTestId('project-passed')).toContainText('1 of 1 cases pass')
const blank = (page: Page, n: number) => page.getByTestId('level-board').locator(`[data-blank="${n}"]`)
const tile = (page: Page, name: string) => page.getByTestId('level-tiles').getByRole('button', { name, exact: true })
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

test('a read step, then the five levels of one trigger, a reload, the export', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1500, height: 900 })
  await open(page)

  // ---- a step without code ----
  await expect(page.getByTestId('project-page')).toHaveAttribute('data-step', 'map-0')
  await expect(page.getByTestId('read-status')).toContainText('2 to go')
  await expect(page.getByTestId('project-check')).toHaveCount(0)
  const map = page.getByTestId('project-stages')
  await expect(map).toHaveAttribute('data-current', '2')
  await expect(map.getByRole('button')).toHaveCount(0)
  await expect(page.getByTestId('stage-all')).toHaveAttribute('open', '') // the first step explains the whole map
  await page.getByRole('radio', { name: 'a dock' }).check()
  await page.getByRole('radio', { name: 'bike 2' }).check()
  await expect(page.getByTestId('read-status')).toContainText('done')
  await expect(page.getByTestId('project-steps').locator('[data-done="read"]')).toHaveCount(1)
  await expect(page.getByTestId('project-export-open')).toContainText('0 of 2 rules')
  await expect(page.getByTestId('project-export')).toBeDisabled()
  await expect(page.getByTestId('export-left')).toContainText('step 2 trg_loans_insert, step 3 docks_rules')
  await page.getByRole('link', { name: 'Start rule 1: A broken bike stays' }).click()

  // ---- See: reading; the export takes it and the page says whose code it is ----
  await expect(page.getByTestId('level-see')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('annotated-code').last()).toContainText('Only bikes that are not broken.')
  await expect(page.getByTestId('stage-all')).not.toHaveAttribute('open')
  await expect(map).toHaveAttribute('data-current', '1')
  await page.getByTestId('stage-5').click()
  await expect(page.getByRole('region', { name: 'Your trigger' })).toBeInViewport()
  await expect(page.getByTestId('stage-now')).toContainText('5. Write it.')
  await expect(page.getByTestId('code-block')).toHaveCount(3)
  await page.getByTestId('notes-toggle').last().click() // the questions stay without the notes
  await expect(page.getByTestId('code-block')).toHaveCount(3)
  await page.getByTestId('notes-toggle').last().click()
  await check(page)
  await passed(page)
  await expect(page.getByTestId('project-file')).toContainText('the solution, level See')
  await expect(page.getByTestId('project-steps').locator('[data-done]')).toHaveCount(1) // reading does not finish the step
  await expect(page.getByTestId('export-left')).not.toContainText('trg_loans_insert')
  await expect(page.getByTestId('project-why')).toHaveCount(0)
  await expect(map).toHaveAttribute('data-current', '6')
  await page.getByRole('button', { name: 'Next level: Tiles' }).click()
  await expect(page.getByTestId('code-block')).toHaveCount(3)

  // ---- Tiles: empty, a wrong tile, moving, dragging ----
  await check(page)
  await expect(page.getByTestId('project-problem')).toContainText('Blanks 1, 2 and 3 are still empty.')
  await tile(page, 'AFTER INSERT').click()
  await blank(page, 1).click()
  await expect(blank(page, 1)).toContainText('AFTER INSERT')
  await expect(tile(page, 'AFTER INSERT')).toBeDisabled()
  await blank(page, 1).click() // the tile goes back
  await expect(tile(page, 'AFTER INSERT')).toBeEnabled()
  await blank(page, 1).click() // the blank first, then the tile
  await tile(page, 'INSTEAD OF INSERT').click()
  await blank(page, 2).scrollIntoViewIfNeeded()
  await tile(page, 'deleted').dragTo(blank(page, 2))
  await expect(blank(page, 2)).toContainText('deleted')
  await tile(page, 'b.broken = 0').click()
  await blank(page, 3).click()
  await check(page)
  await expect(page.getByTestId('project-score').or(page.getByTestId('project-problem'))).toBeVisible()
  await expect(page.getByTestId('level-made')).toHaveCount(1)
  await tile(page, 'inserted').click()
  await blank(page, 2).click()
  await expect(tile(page, 'deleted')).toBeEnabled()
  await page.screenshot({ path: `${OUT}/levels-tiles.png` })
  // two answers opened: this level once more
  for (const n of [1, 2]) for (let i = 0; i < 3; i++) await page.getByTestId(`hints-${n}`).getByRole('button').click()
  await page.getByTestId('project-check').dblclick()
  await passed(page)
  await expect(page.getByTestId('level-hints')).toHaveText('Answers opened: 2 of 3. Other hints: 4.')
  await expect(page.getByTestId('level-advice')).toContainText('Tiles once more')
  await expect(page.getByTestId('project-file')).toContainText('level Tiles')

  // ---- Type: by keyboard, other case and spaces ----
  await page.getByTestId('level-type').click()
  await blank(page, 1).focus()
  await page.keyboard.type('  instead of   insert ')
  await page.keyboard.press('Enter')
  await page.keyboard.type('insert into')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Inserted')
  // the levels keep what was typed
  await page.getByTestId('project-levels').getByTestId('level-tiles').click()
  await expect(blank(page, 2)).toContainText('inserted')
  await page.getByTestId('level-type').click()
  await expect(blank(page, 3)).toHaveValue('Inserted')
  await page.getByTestId('hints-4').getByRole('button').click()
  await expect(page.getByTestId('hint-text-4')).toContainText('The bike works.')
  await page.getByTestId('hints-4').getByRole('button').click()
  await expect(blank(page, 4)).toHaveAttribute('placeholder', 'b.b····· = 0')
  await blank(page, 4).fill('NOT b.broken <> 0') // another right answer
  await page.keyboard.press('ControlOrMeta+Enter')
  await passed(page)
  await expect(page.getByTestId('project-file')).toContainText('level Type')
  await page.getByRole('button', { name: 'Next level: Lines' }).click()

  // ---- Lines: another right trigger, one line left out on purpose ----
  await expect(page.getByTestId('level-board')).not.toContainText('INSERT INTO')
  await expect(page.getByTestId('code-block')).toHaveCount(3)
  await blank(page, 1).fill('create or alter trigger trg_loans_insert on loans')
  await blank(page, 2).fill('instead of insert as')
  await blank(page, 3).fill('insert loans (bike_id, rider)')
  await blank(page, 4).fill('select bike_id, rider\nfrom inserted')
  await blank(page, 5).fill('--')
  await check(page)
  await expect(page.getByTestId('project-problem')).toContainText('Line 6 is still empty.')
  await blank(page, 6).fill('where bike_id in (select bike_id from bikes where broken = 0);')
  await check(page)
  await passed(page)
  await page.screenshot({ path: `${OUT}/levels-lines.png` })
  await page.reload()
  await expect(page.getByTestId('level-lines')).toHaveAttribute('aria-pressed', 'true')
  await expect(blank(page, 4)).toHaveValue('select bike_id, rider\nfrom inserted')

  // ---- Blank: an empty editor ----
  await page.getByTestId('level-blank').click()
  await expect(page.getByTestId('code-block')).toHaveCount(0)
  await page.getByTestId('project-plan').click()
  await expect(page.getByTestId('project-plan-list').getByRole('listitem')).toHaveText([/When does the code run/, /What do we save/, /Which rows are good/])
  await check(page)
  await expect(page.getByTestId('project-problem')).toHaveAttribute('data-kind', 'empty')
  await page.getByTestId('project-page').locator('.cm-content').click()
  await page.keyboard.insertText(LEVEL_TRIGGER.replace('BEGIN', 'BEGIN -- mine'))
  await page.keyboard.press('Escape')
  await check(page)
  await passed(page)
  await expect(page.getByTestId('level-advice')).toHaveCount(0)

  // going back for practice does not take the own code away
  await page.getByTestId('project-levels').getByTestId('level-tiles').click()
  await check(page)
  await passed(page)
  const save = async (what: string) => {
    const dl = page.waitForEvent('download')
    await page.getByTestId(what).click()
    const file = await dl
    await file.saveAs(`${OUT}/export.sql`)
    return [file.suggestedFilename(), readFileSync(`${OUT}/export.sql`, 'utf8')]
  }
  expect(await save('project-export')).toEqual(['bike_stand_export.sql', `USE bike_stand;\nGO\n\n${LEVEL_TRIGGER}\nGO\n`])
  await page.getByRole('checkbox', { name: 'Keep comments' }).check()
  expect((await save('project-export'))[1]).toContain('BEGIN -- mine')
  await page.getByTestId('export-more').locator('> summary').click() // the rest of stage 7 waits under its one line
  expect((await save('project-study'))[1]).toContain('CREATE TABLE bikes')
  await page.getByTestId('project-export-open').click()
  await expect(page.getByTestId('project-export')).toBeFocused()

  // ---- the defence: the sample answer waits for one's own ----
  const defence = page.getByTestId('project-defence')
  const fold = defence.locator('details')
  await expect(fold).not.toHaveAttribute('open')
  await expect(defence.locator('summary')).toContainText('0 of 1 written')
  await expect(defence.getByRole('textbox')).toBeHidden()
  await defence.locator('summary').focus()
  await page.keyboard.press('Enter') // by keyboard
  await expect(defence.getByRole('button', { name: 'Show the sample answer' })).toBeDisabled()
  await defence.getByRole('textbox').fill('to keep the good rows')
  await defence.getByRole('button', { name: 'Show the sample answer' }).click()
  await expect(defence).toContainText('Only the good rows are written.')
  await expect(defence.locator('summary')).toContainText('1 of 1 written')
  await defence.locator('summary').click()
  await defence.locator('summary').click()
  await expect(defence.getByRole('textbox')).toHaveValue('to keep the good rows') // closing keeps it
  await page.reload()
  await expect(fold).not.toHaveAttribute('open')
  await expect(defence.locator('summary')).toContainText('1 of 1 written')
  await defence.locator('summary').click()
  await expect(defence.getByRole('textbox')).toHaveValue('to keep the good rows')
  await expect(page.locator('.tp-level [aria-label="passed"]')).toHaveCount(5)

  // ---- an updated file with other blanks: what fits stays, nothing breaks ----
  const p = tinyLevels()
  p.lessons['loan-1'].gaps.splice(1, 1)
  await open(page, JSON.stringify(p))
  await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
  await expect(page.getByTestId('level-board').locator('[data-filled]')).toHaveCount(2)
  await expect(page.getByTestId('project-steps').locator('[data-done="own"]')).toHaveCount(1)
  done()
})

test('the solution on Blank is not one\'s own code until it is written again', async ({ page }) => {
  await open(page)
  await step(page, /A broken bike stays/)
  await page.getByTestId('level-blank').click()
  for (let i = 0; i < 3; i++) await page.getByTestId('project-hint').click()
  await page.getByTestId('project-solution-show').click()
  await page.getByRole('button', { name: 'Put it in the editor' }).click()
  await check(page)
  await expect(page.getByTestId('project-passed')).toContainText('this code is the solution')
  await expect(page.getByTestId('project-file')).toContainText('the solution, level Blank')
  page.once('dialog', (d) => void d.accept())
  await page.getByTestId('project-again').click()
  await expect(page.getByTestId('project-solution')).toHaveCount(0)
  await page.getByTestId('project-page').locator('.cm-content').click()
  await page.keyboard.insertText(LEVEL_TRIGGER)
  await page.keyboard.press('Escape')
  await check(page)
  await passed(page)
  await expect(page.getByTestId('project-file')).toContainText('your code, level Blank')
})

test('without localStorage the levels work until the page is closed', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('denied', 'SecurityError') } })
  })
  await open(page)
  await step(page, /A broken bike stays/)
  await page.getByTestId('code-theme').selectOption('dark')
  await expect(page.getByTestId('project-page')).toHaveAttribute('data-code', 'dark')
  await page.getByTestId('level-type').click()
  for (const [i, v] of ['INSTEAD OF INSERT', 'INSERT INTO', 'inserted', 'b.broken = 0'].entries()) await blank(page, i + 1).fill(v)
  await check(page)
  await passed(page)
})

for (const theme of ['light', 'dark'] as const)
  test(`looks, ${theme}: every level at 1500 and 375 px, nothing wider than the screen, readable level buttons`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('stratalab.theme', t), theme)
    const root = page.getByTestId('project-page')
    await page.setViewportSize({ width: 1500, height: 1000 })
    await open(page)
    const shot = async (name: string, width: number) => {
      expect(await root.evaluate((e) => Math.max(e.scrollWidth - e.clientWidth, document.documentElement.scrollWidth - innerWidth)), `${name} ${width}`).toBeLessThanOrEqual(0)
      await page.screenshot({ path: `${OUT}/levels-${name}-${width}-${theme}.png` })
    }
    for (const width of [1500, 375]) {
      await page.setViewportSize({ width, height: 1000 })
      await page.goto('/#project=file&step=map-0')
      await shot('read', width)
      await page.goto('/#project=file&step=loan-1')
      for (const l of ['see', 'tiles', 'type', 'lines', 'blank']) {
        await page.getByTestId('project-levels').getByTestId(`level-${l}`).click()
        await page.getByTestId('project-levels').evaluate((e) => e.scrollIntoView())
        await shot(l, width)
      }
    }
    const poor = await page.locator('.tp-level').evaluateAll((l) => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
      const lum = (color: string) => {
        c.fillStyle = color
        c.fillRect(0, 0, 1, 1)
        const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      return l.map((e) => {
        const s = getComputedStyle(e)
        const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x)
        return [e.textContent, (a + 0.05) / (b + 0.05)] as const
      }).filter(([, r]) => r < 4.5)
    })
    expect(poor).toEqual([])
  })

test('the card of the code takes the whole width: See has its notes beside the code, the others their side column', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await open(page)
  await step(page, /A broken bike stays/)
  const card = page.getByRole('region', { name: 'Your trigger' })
  const beside = (a: string, b: string) => card.evaluate((root, [a, b]) => {
    const [x, y] = [root.querySelector(a)!.getBoundingClientRect(), root.querySelector(b)!.getBoundingClientRect()]
    return y.left >= x.right - 1 && y.top < x.bottom
  }, [a, b])
  for (const width of [1280, 1366, 1536, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await page.getByTestId('level-see').click()
    const grid = (await page.locator('.tp-grid').boundingBox())!
    expect((await card.boundingBox())!.width, `${width}`).toBeGreaterThan(grid.width - 2)
    const noted = card.locator('.ac-row[data-noted]')
    expect(await noted.evaluateAll((l) => l.filter((r) => r.querySelector('.ac-note')!.getBoundingClientRect().left < r.querySelector('.ac-code')!.getBoundingClientRect().right).length), `notes beside, ${width}`).toBe(0)
    for (const l of ['tiles', 'type', 'lines', 'blank']) {
      await page.getByTestId(`level-${l}`).click()
      expect(await beside('.tp-desk-main', '.tp-desk-side'), `${l} ${width}`).toBe(true)
      await expect(page.getByTestId('project-side')).toContainText('Tables of this rule')
    }
  }
  // the map still goes to the card
  await page.getByTestId('stage-5').click()
  await expect(card).toBeInViewport()
  await page.setViewportSize({ width: 900, height: 800 })
  expect(await beside('.tp-desk-main', '.tp-desk-side')).toBe(false)
  done()
})

/** The invented trigger with a tail of comment lines, so that it is taller than the window. */
function tall() {
  const p = tinyLevels()
  const tail = Array.from({ length: 40 }, (_, i) => `\n  -- line ${i + 1} of a long body`).join('')
  const s = p.project.steps[1] as { solution: string[] }
  s.solution = [s.solution[0].replace('\nEND', `${tail}\n  SELECT 1 FROM inserted;\nEND`)]
  p.lessons['loan-1'].solutionNotes = []
  p.lessons['loan-1'].gaps.push({ line: s.solution[0].split('\n').length - 1, text: 'inserted', level: 'tiles', means: 'The new rows.', decoys: [] })
  p.lessons['loan-1'].gaps.sort((a, b) => a.line - b.line)
  return JSON.stringify(p)
}

test('tiles stay in sight, and a tile can be dragged to a blank that starts off screen', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 700 })
  await open(page, tall())
  await step(page, /A broken bike stays/)
  await page.getByTestId('project-levels').getByTestId('level-tiles').click()
  const last = page.getByTestId('level-board').locator('[data-blank]').last()
  await page.getByTestId('level-board').evaluate((e) => e.scrollIntoView())
  const b = tile(page, 'b.broken = 0')
  await expect(b).toBeInViewport()
  await expect(last).not.toBeInViewport()
  const from = (await b.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(600, 400, { steps: 5 })
  await expect.poll(async () => {
    await page.mouse.move(600 + Math.random() * 4, 640)
    // inside the box of the code, which is what scrolls on a wide screen
    const there = await last.evaluate((e) => e.getBoundingClientRect().bottom < e.closest('.tp-desk-main')!.getBoundingClientRect().bottom - 8)
    if (there) await page.mouse.move(600, 400, { steps: 3 }) // away from the edge: the page stands still
    return there
  }, { intervals: [20] }).toBe(true)
  await expect(b, 'the tiles followed').toBeInViewport()
  // and none of them is under the map, also at the very end of the code
  await last.evaluate((e) => { const code = e.closest('.tp-desk-main')!; code.scrollTop = code.scrollHeight })
  const under = await page.locator('.tp-bank').evaluate((bank) => document.querySelector('[data-testid="project-stages"]')!.getBoundingClientRect().bottom - bank.getBoundingClientRect().top)
  expect(under).toBeLessThanOrEqual(1)
  const to = (await last.boundingBox())!
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(last).toContainText('b.broken = 0')

  // the narrow screen: a bar at the bottom, and the blank in focus stops above it
  await page.setViewportSize({ width: 375, height: 700 })
  await page.getByTestId('level-board').evaluate((e) => e.scrollIntoView())
  const bar = page.locator('.tp-bank')
  await expect(bar).toBeInViewport()
  expect((await bar.boundingBox())!.y + (await bar.boundingBox())!.height).toBeGreaterThan(690)
  const blanks = page.getByTestId('level-board').locator('[data-blank]')
  for (const i of [0, 1, 2, 3]) {
    await blanks.nth(i).focus()
    await expect.poll(async () => (await blanks.nth(i).boundingBox())!.y + (await blanks.nth(i).boundingBox())!.height <= (await bar.boundingBox())!.y, { message: `blank ${i + 1} above the bar` }).toBe(true)
  }
  // press a tile, then a blank, by keyboard
  await tile(page, 'deleted').focus()
  await page.keyboard.press('Enter')
  await blanks.nth(1).focus()
  await page.keyboard.press('Enter')
  await expect(blanks.nth(1)).toContainText('deleted')
  done()
})

/** Every text inside a block of code, and every blank, with a contrast under 4.5 against what is behind it. */
const poorInCode = (page: Page) => page.locator('.tp-root').evaluate((root) => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const rgb = (color: string) => {
    c.clearRect(0, 0, 1, 1)
    c.fillStyle = color
    c.fillRect(0, 0, 1, 1)
    return [...c.getImageData(0, 0, 1, 1).data]
  }
  const lum = ([r, g, b]: number[]) => {
    const [x, y, z] = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * x + 0.7152 * y + 0.0722 * z
  }
  const behind = (e: Element | null): number[] => {
    for (; e; e = e.parentElement) {
      const bg = rgb(getComputedStyle(e).backgroundColor)
      if (bg[3] > 250) return bg
    }
    return [255, 255, 255]
  }
  const out: string[] = []
  for (const box of root.querySelectorAll('pre.gd-code, .ac-grid, .tp-code, .tp-line textarea, .tp-line-given, .tp-skeleton, .tp-editor .cm-editor'))
    for (const e of [box, ...box.querySelectorAll('*')]) {
      const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
      if (!own || !e.getClientRects().length || (e as HTMLButtonElement).disabled) continue
      const [a, b] = [lum(rgb(getComputedStyle(e).color)), lum(behind(e))].sort((x, y) => y - x)
      if ((a + 0.05) / (b + 0.05) < 4.5) out.push(`${e.className} "${e.textContent!.slice(0, 30)}" ${((a + 0.05) / (b + 0.05)).toFixed(2)}`)
    }
  return out
})

for (const app of ['light', 'dark'] as const)
  test(`code colours under the ${app} app theme: coloured everywhere, both code themes readable, the choice kept`, async ({ page }) => {
    const done = watchErrors(page)
    await page.addInitScript((t) => localStorage.setItem('stratalab.theme', t), app)
    await page.setViewportSize({ width: 1366, height: 800 })
    await open(page)
    await step(page, /A broken bike stays/)
    const root = page.getByTestId('project-page')
    const pick = page.getByTestId('code-theme')
    await expect(root).toHaveAttribute('data-code', app) // without a choice the code follows the app
    for (const code of [app, app === 'light' ? 'dark' : 'light']) {
      if (code !== app) await pick.selectOption(code)
      await expect(root).toHaveAttribute('data-code', code)
      for (const level of ['see', 'tiles', 'type', 'lines', 'blank']) {
        await page.getByTestId('project-levels').getByTestId(`level-${level}`).click()
        if (level === 'blank') {
          await page.getByTestId('project-plan').scrollIntoViewIfNeeded()
          await page.locator('.tp-editor .cm-content').click()
          await page.keyboard.press('ControlOrMeta+a')
          await page.keyboard.insertText("CREATE TRIGGER t ON loans INSTEAD OF INSERT AS -- why\nIF EXISTS (SELECT 1 FROM inserted) THROW 50001, 'no', 1;")
          await page.keyboard.press('Escape')
          await page.getByTestId('recipes-open').click()
          await page.getByTestId('recipe-keep-good').click()
          for (const [word, name] of [['CREATE', 'kw'], ["'no'", 'str'], ['50001', 'num'], ['-- why', 'com']] as const)
            await expect.poll(() => page.locator('.tp-editor .cm-line span').filter({ hasText: word }).first().evaluate((e, n) => getComputedStyle(e).color === getComputedStyle(e).getPropertyValue(`--c-${n}`) || getComputedStyle(e).color !== getComputedStyle(e.closest('.cm-line')!).color, name)).toBe(true)
        } else {
          const block = level === 'see' ? '.tp-desk .ac-grid' : level === 'lines' ? '.tp-line-given, .tp-lines' : '.tp-code'
          if (level !== 'lines') await expect(page.locator(block).first().locator('.tp-t-kw').first()).toBeVisible()
        }
        expect(await poorInCode(page), `${app} app, ${code} code, ${level}`).toEqual([])
      }
    }
    const other = app === 'light' ? 'dark' : 'light'
    await page.reload()
    await expect(root).toHaveAttribute('data-code', other)
    await expect(page.locator('html')).toHaveClass(app === 'dark' ? /dark/ : /^(?!.*\bdark\b)/)
    done()
  })

test('a tile held over a blank near an edge: nothing scrolls, and the tile lands in it', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 700 })
  // one more blank in the middle of the long body, so there is code above it and below it
  const p = JSON.parse(tall())
  const line = p.project.steps[1].solution[0].split('\n').findIndex((l: string) => l.includes('line 20 of')) + 1
  p.lessons['loan-1'].gaps.push({ line, text: 'long', level: 'tiles', means: 'A word.', decoys: [] })
  p.lessons['loan-1'].gaps.sort((a: { line: number }, b: { line: number }) => a.line - b.line)
  await open(page, JSON.stringify(p))
  await step(page, /A broken bike stays/)
  await page.getByTestId('project-levels').getByTestId('level-tiles').click()
  const code = page.locator('.tp-codecard .tp-desk-main')
  const middle = page.locator('.tp-code-line', { hasText: 'line 20 of' }).locator('[data-blank]')
  const scrolled = () => code.evaluate((e) => [e.scrollTop, e.closest('.tp-root')!.scrollTop].map(Math.round))
  for (const edge of ['bottom', 'top'] as const) {
    await code.evaluate((e) => e.closest('.tp-codecard')!.scrollIntoView())
    // the blank 20px inside the edge of the box
    await middle.evaluate((e, edge) => {
      const box = e.closest<HTMLElement>('.tp-desk-main')!
      const [b, x] = [box.getBoundingClientRect(), e.getBoundingClientRect()]
      const zoom = b.height / box.offsetHeight
      box.scrollTop += (edge === 'bottom' ? x.bottom - (b.bottom - 20) : x.top - (b.top + 20)) / zoom
    }, edge)
    const free = page.locator('.tp-bank .tp-tile:not([disabled])', { hasText: 'long' })
    const from = (await free.boundingBox())!
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(600, 330, { steps: 5 })
    const at = (await middle.boundingBox())!
    const was = await scrolled()
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(100)
      await page.mouse.move(at.x + at.width / 2 + (i % 2), at.y + at.height / 2)
    }
    expect(await scrolled(), `${edge}: held over the blank`).toEqual(was)
    // the browser scrolls a box by itself near an edge (a driven pointer does not always set it off): what it moves is put back
    await code.evaluate((e, by) => { e.scrollTop += by; e.closest('.tp-root')!.scrollTop += by }, edge === 'bottom' ? 6 : -6)
    await expect.poll(scrolled, { message: `${edge}: moved by the browser` }).toEqual(was)
    // a turn of the wheel is the student scrolling: it is not put back. A made event: a driven wheel does not reach the page in every browser while it drags
    await code.evaluate((e, by) => {
      document.dispatchEvent(new WheelEvent('wheel'))
      e.closest('.tp-root')!.scrollTop += by
    }, edge === 'bottom' ? 40 : -40)
    await page.waitForTimeout(150)
    expect((await scrolled())[1], `${edge}: the wheel`).not.toBe(was[1])
    await code.evaluate((e, [top, root]) => { e.scrollTop = top; e.closest('.tp-root')!.scrollTop = root }, was)
    // off the blank, at the same height, the code moves again
    await expect.poll(async () => {
      await page.mouse.move(600 + Math.random() * 4, at.y + at.height / 2)
      return (await scrolled())[0]
    }, { message: `${edge}: beside the blank` })[edge === 'bottom' ? 'toBeGreaterThan' : 'toBeLessThan'](was[0])
    await page.mouse.move(600, 330)
    await page.waitForTimeout(300) // the last frames of the scroll
    const to = (await middle.boundingBox())!
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2)
    await page.mouse.move(to.x + to.width / 2 + 1, to.y + to.height / 2) // a second dragover: the blank takes the drop
    await page.mouse.up()
    await expect(middle, edge).toContainText('long')
    await middle.click() // back to the bank
  }
  done()
})

test('an opened statement takes the width of its case, with rows expected or none', async ({ page }) => {
  const p = tinyLevels()
  const s = p.project.steps[1] as { cases: { id: string; columns: string[]; expect: string; do: string }[] }
  const long = `INSERT INTO loans (bike_id, rider) VALUES (1, 'a rider with a very long name to make this line long'), (2, 'another');`
  s.cases.push({ ...s.cases[0], id: 'none', columns: ['bike_id', 'rider', 'loan_id'], expect: '', do: long })
  s.cases.push({ ...s.cases[0], id: 'two', columns: ['bike_id', 'rider'], expect: '', do: long })
  await open(page, JSON.stringify(p))
  await step(page, /A broken bike stays/)
  for (const width of [1366, 375]) {
    await page.setViewportSize({ width, height: 800 })
    for (const id of ['none', 'two']) {
      const row = page.getByTestId(`case-${id}`)
      const statement = row.locator('.tp-statement')
      if (!(await statement.getAttribute('open') !== null)) await statement.locator('summary').click()
      const [a, b] = [(await row.boundingBox())!, (await statement.locator('pre').boundingBox())!]
      expect(b.width, `${id} ${width}`).toBeGreaterThan(a.width - 30)
    }
  }
})

test('a diagram: an arrow per reference, never over the text of a box, in words for a screen reader', async ({ page }) => {
  const done = watchErrors(page)
  for (const [width, app] of [[1366, 'light'], [375, 'dark']] as const) {
    await page.setViewportSize({ width, height: 800 })
    await page.addInitScript((t) => localStorage.setItem('stratalab.theme', t), app)
    await open(page)
    await page.goto('/#project=file&step=map-0')
    // WebKit reports a reload that cuts the engine's own downloads as page errors
    await expect(page.getByText(/^DuckDB \d/)).toBeAttached({ timeout: 120_000 })
    await page.reload() // the app theme is read when the page loads
    const figure = page.getByTestId('diagram')
    await figure.scrollIntoViewIfNeeded()
    await expect(figure.locator('.tp-dia-box .tp-dia-head b')).toHaveText(['docks', 'riders', 'bikes', 'loans'])
    await expect(figure.locator('path')).toHaveCount(4)
    await expect(figure).toHaveAttribute('data-layout', width > 640 ? 'columns' : 'stack')
    // in one column every line stays in the margin on the left of the boxes (the columns are in diagramWide.spec.ts)
    if (width <= 640) {
      const beyond = await figure.locator('.tp-dia').evaluate((dia) => {
        const edge = Math.min(...[...dia.querySelectorAll('.tp-dia-box')].map((b) => b.getBoundingClientRect().left))
        const scale = dia.getBoundingClientRect().width / (dia as HTMLElement).offsetWidth
        const left = dia.querySelector('svg')!.getBoundingClientRect().left
        return [...dia.querySelectorAll('path')].map((p) => { const b = p.getBBox(); return left + (b.x + b.width) * scale - edge }).filter((d) => d > 1)
      })
      expect(beyond, `${width}`).toEqual([])
    }
    // each arrow starts level with its line in the box and ends level with a head, whatever the zoom of the page
    await expect.poll(() => figure.locator('.tp-dia').evaluate((dia) => {
      const mids = (q: string) => [...dia.querySelectorAll(q)].map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2 })
      const near = (y: number, all: number[]) => all.some((m) => Math.abs(m - y) < 2.5)
      // screen px for one px of the drawing, as in diagramWide.spec.ts (getScreenCTM leaves the CSS zoom out in Firefox)
      const scale = dia.getBoundingClientRect().width / (dia as HTMLElement).offsetWidth
      const top = dia.querySelector('svg')!.getBoundingClientRect().top
      return [...dia.querySelectorAll<SVGPathElement>('path')].filter((p) => {
        const at = (length: number) => top + p.getPointAtLength(length).y * scale
        return !near(at(0), mids('[data-port]')) || !near(at(p.getTotalLength() - 0.1), mids('[data-head]').flatMap((m) => [m, m + 4, m + 5]))
      }).length
    })).toBe(0)
    await expect(figure.getByRole('listitem').filter({ hasText: 'Refers to docks (dock_id), bikes (bike_id), riders.' })).toHaveCount(1)
    expect(await page.getByTestId('project-page').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
    await figure.screenshot({ path: `${OUT}/diagram-${width}-${app}.png` })
  }
  done()
})

test('the header with "Code: …" keeps the close button on the line of the others', async ({ page }) => {
  await open(page)
  for (const [width, rows] of [[1920, 1], [1366, 1], [375, 2]] as const) {
    await page.setViewportSize({ width, height: 800 })
    await step(page, /A broken bike stays/)
    const tops = await page.locator('.tp-root .mk-top > :is(button, a)').evaluateAll((l) => new Set(l.filter((e) => e.getClientRects().length).map((e) => Math.round((e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2) / 10))).size)
    expect(tops, `${width}`).toBeLessThanOrEqual(rows)
    await expect(page.getByTestId('code-theme')).toBeVisible()
  }
})

/** The tiny project with cases of every shape: none expected, a wide table (about as wide as the widest of a real project), an
 *  odd number of them, and a refusal the case asks for. */
function manyCases() {
  const p = tinyLevels()
  const s = p.project.steps[1] as { cases: { id: string; what: string; columns: string[]; expect: string; do: string; check: string; fails?: boolean }[] }
  const one = s.cases[0]
  const wide = { ...one, id: 'wide', columns: ['a_long_column_one', 'a_long_column_two', 'a_long_column_three'], check: `SELECT 'a fairly long value' AS a_long_column_one, '2026-12-24 10:00' AS a_long_column_two, 'another long value' AS a_long_column_three`, expect: 'a fairly long value|2026-12-24 10:00|another long value' }
  s.cases.push({ ...one, id: 'none', check: `SELECT 1 AS n WHERE 1 = 0`, columns: ['n'], expect: '' }, wide, { ...one, id: 'other' }, { ...wide, id: 'last' })
  return JSON.stringify(p)
}

test('cases: two in a row before Check, nothing cut; a passed one stays short, a failed one takes the row with Expected beside Got', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 900 })
  await open(page, manyCases())
  await step(page, /A broken bike stays/)
  const list = page.getByTestId('project-cases')
  const cards = list.locator('.tp-case')
  const n = await cards.count()
  expect(n % 2).toBe(1) // the last one stands alone
  const boxes = () => cards.evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width } }))
  const cut = () => list.locator('.tp-rows').evaluateAll((l) => l.filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth).length)
  const columns = async () => new Set((await boxes()).map((b) => Math.round(b.x))).size
  await expect(list.getByRole('table', { name: /^Got/ })).toHaveCount(0)
  await expect(list).not.toContainText('not run yet')
  for (const width of [1366, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await columns(), `${width}`).toBe(2)
    const b = await boxes()
    expect(b[0].y, 'read by rows').toBe(b[1].y)
    expect(b[2].y).toBeGreaterThan(b[0].y)
    expect(await cut(), `${width}`).toBe(0)
  }
  for (const width of [900, 375]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await columns(), `${width}`).toBe(1)
    expect(await page.getByTestId('project-page').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  }

  // See: the finished code, so the cases pass, except the two whose rows the project does not make
  await page.setViewportSize({ width: 1366, height: 900 })
  await check(page)
  await expect(page.getByTestId('project-score')).toBeVisible()
  const listWidth = (await list.boundingBox())!.width
  const failed = list.locator('.tp-case[data-result="fail"]')
  const ok = list.locator('.tp-case[data-result="pass"]')
  expect(await failed.count()).toBeGreaterThan(0)
  expect(await ok.count()).toBeGreaterThan(0)
  for (const row of await failed.all()) {
    expect((await row.boundingBox())!.width, 'a failed case takes the row').toBeGreaterThan(listWidth - 2)
    const [a, b] = [(await row.getByRole('table', { name: /^Expected/ }).or(row.locator('.tp-none').first()).first().boundingBox())!, (await row.locator('.tp-pair .tp-cell').nth(1).boundingBox())!]
    expect(b.x, 'Got beside Expected').toBeGreaterThan(a.x + a.width - 1)
  }
  const first = ok.first()
  expect((await first.boundingBox())!.width).toBeLessThan(listWidth / 2)
  await expect(first.getByRole('table', { name: /^Got/ })).toHaveCount(0)
  await first.locator('.tp-got > summary').click()
  await expect(first.locator('.tp-got .tp-lab')).toHaveText('Got')
  expect(await cut()).toBe(0)
  await page.getByTestId('project-cases').screenshot({ path: `${OUT}/cases-after-check.png` })
  done()
})

test('Lines: the hint button stands beside its field, an opened hint goes under it, on a phone below', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await open(page)
  await step(page, /A broken bike stays/)
  await page.getByTestId('level-lines').click()
  const field = blank(page, 1)
  const button = page.getByTestId('hints-1').locator('.tp-hint-btn')
  const box = async (l: ReturnType<typeof blank>) => (await l.boundingBox())!
  const [f, b] = [await box(field), await box(button)]
  expect(b.x, 'to the right').toBeGreaterThan(f.x + f.width - 1)
  expect(b.y, 'on the same line').toBeLessThan(f.y + f.height)
  expect(f.width, 'the note stands beside, the field takes the larger half').toBeGreaterThan((await box(page.getByTestId('level-board'))).width * 0.45)
  await button.click()
  await button.click()
  const hint = page.getByTestId('hints-1').locator('.tp-blank-hint').last()
  const h = await box(hint)
  expect(h.y, 'under the field').toBeGreaterThanOrEqual(f.y + f.height - 1)
  expect(h.width, 'as wide as field and button').toBeGreaterThan(f.width)
  await field.fill('one\ntwo\nthree')
  await expect(field).toHaveAttribute('rows', '3')
  await page.setViewportSize({ width: 375, height: 800 })
  const [pf, pb] = [await box(blank(page, 2)), await box(page.getByTestId('hints-2').getByRole('button'))]
  expect(pb.y, 'below on a phone').toBeGreaterThanOrEqual(pf.y + pf.height - 1)
  expect(await page.getByTestId('project-page').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
})

test('Guess first and the questions stand in two columns, in one on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await open(page)
  const side = async (a: string, b: string) => {
    const [x, y] = [(await page.locator(a).first().boundingBox())!, (await page.locator(b).first().boundingBox())!]
    return y.x >= x.x + x.width - 1
  }
  const quiz = '.tp-quiz > div:nth-child(1)'
  expect(await side(quiz, '.tp-quiz > div:nth-child(2)'), 'read step').toBe(true)
  await page.setViewportSize({ width: 900, height: 900 })
  expect(await side(quiz, '.tp-quiz > div:nth-child(2)')).toBe(false)
  await page.setViewportSize({ width: 1366, height: 900 })
  await step(page, /A broken bike stays/)
  await page.getByTestId('project-guess').locator('.tp-quizfold > summary').click()
  expect(await side('.tp-guess-ask', '.tp-guesscols > .tp-guess')).toBe(true)
  // the keyboard goes from the statement to the answers, then to the button
  await page.locator('.tp-guess-ask summary').focus()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('project-guess').getByRole('checkbox').first()).toBeFocused()
  await page.setViewportSize({ width: 900, height: 900 })
  expect(await side('.tp-guess-ask', '.tp-guesscols > .tp-guess')).toBe(false)
})
