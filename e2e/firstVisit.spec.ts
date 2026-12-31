// A classmate's first visit by the one link, #practice=exam: the strip about course scripts, the three-step guide behind
// it, and a new tab that starts in the database the script made. A made-up script, never a course's.
// STRIP_SHOT, GUIDE_SHOT3, NOTE_SHOT, PRACTICE_SHOT, DARK_SHOT, PHONE_SHOT, START_OVER_SHOT=path save screenshots.
import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 1280, height: 720 } })

const SCRIPT = `use master
go
drop database fest
go
create database fest
go
use fest
go
create table ARTISTS (ID int primary key, NAME varchar(40))
insert into ARTISTS values (1, 'Ana Torres'), (2, 'Blue Owls')
`

const STRIP = 'course-script-strip'
const guide = (page: Page) => page.getByRole('dialog', { name: 'Load your course script into the T-SQL tab' })
const cell = (page: Page, value: string) => page.locator(`[data-cell][title="${value}"]`)
const chip = (page: Page) => page.getByTestId('tab-database')

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return () => expect(errors, 'page errors').toEqual([])
}

async function write(page: Page, sql: string) {
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(sql)
  await page.keyboard.press('Escape')
}

async function run(page: Page, sql: string) {
  await write(page, sql)
  await page.keyboard.press('F5')
}

async function newQuery(page: Page) {
  await page.getByRole('button', { name: 'New tab' }).click()
  await page.getByRole('menuitem', { name: /New SQL query/ }).click()
}

async function toTsql(page: Page) {
  await page.getByRole('button', { name: /SQL · DuckDB/ }).click()
  await page.getByRole('menuitem', { name: /T-SQL \(SQL Server\)/ }).click()
}

async function ready(page: Page) {
  await expect(page.getByRole('banner').getByText(/DuckDB [\d.]+ · /)).toBeVisible()
}

test('the strip opens the three-step guide, and stays closed once closed', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  const strip = page.getByTestId(STRIP)
  await expect(strip).toContainText('Have your own course script (.sql)? Run it here in 3 steps →')
  // one line at the practice page's 125% text (two would be about 80)
  expect((await strip.boundingBox())!.height, 'one line').toBeLessThan(65)
  await ready(page)
  if (process.env.STRIP_SHOT) await page.screenshot({ path: process.env.STRIP_SHOT })

  await strip.getByRole('button', { name: /Run it here in 3 steps/ }).click()
  await expect(guide(page).getByTestId('course-script-steps').getByRole('listitem')).toHaveCount(3)
  const more = guide(page).getByTestId('course-script-more')
  await expect(more).not.toHaveAttribute('open', '')
  await expect(more.getByText('Start over')).toBeHidden()
  for (const img of await guide(page).getByTestId('course-script-steps').locator('img').all()) await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0)
  // the whole first view fits the screen: all three steps and "More details" without scrolling
  await expect(more.locator('summary')).toBeInViewport({ ratio: 1 })
  if (process.env.GUIDE_SHOT3) await page.screenshot({ path: process.env.GUIDE_SHOT3 })
  await more.locator('summary').click()
  await expect(more.getByText('Start over')).toBeVisible()
  await expect(more.getByText('Table names work as in SQL Server: BOOKS, dbo.BOOKS or library.dbo.BOOKS.')).toBeVisible()
  await more.getByRole('button', { name: "What works in Lab's T-SQL" }).click()
  await expect(page.getByRole('dialog', { name: /What works/ })).toBeVisible()
  await page.reload()

  await page.getByTestId(STRIP).getByRole('button', { name: 'Hide the course script tip' }).click()
  await expect(page.getByTestId(STRIP)).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId(STRIP)).toHaveCount(0)
  // the other practice pages have no strip
  await page.evaluate(() => localStorage.clear())
  await page.goto('/#practice=sql')
  await page.reload()
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId(STRIP)).toHaveCount(0)
  noErrors()
})

test('"Open your .sql file" from the practice page lands in the workbench on the file', async ({ page }) => {
  const noErrors = watchErrors(page)
  // the file picker as a plain <input type=file>, which Playwright can answer
  await page.addInitScript(() => delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker)
  await page.goto('/#practice=exam')
  await ready(page)
  await page.getByTestId(STRIP).getByRole('button', { name: /Run it here/ }).click()
  const chooser = page.waitForEvent('filechooser')
  await guide(page).getByTestId('course-script-open').click()
  await (await chooser).setFiles({ name: 'fest.sql', mimeType: 'text/plain', buffer: Buffer.from(SCRIPT) })
  await expect(page.getByTestId('sql-practice')).toHaveCount(0)
  await expect(page.locator('.cm-content').first()).toContainText('create database fest')
  // opened from the guide: T-SQL already
  await expect(page.getByRole('button', { name: /SQL · T-SQL/ })).toBeVisible()
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('F5')
  await expect(chip(page)).toContainText('fest')
  noErrors()
})

test('the strip on a phone takes two lines at most', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/#practice=exam')
  const box = (await page.getByTestId(STRIP).boundingBox())!
  expect(box.height).toBeLessThan(62)
  expect(box.x + box.width).toBeLessThanOrEqual(375)
})

test('a new tab starts in the database last used', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/')
  await ready(page)

  // no database yet: a new query next to a T-SQL tab is as before (DuckDB, no database)
  await newQuery(page)
  await toTsql(page)
  await expect(chip(page)).toHaveCount(0)
  await newQuery(page)
  await expect(page.getByRole('button', { name: /SQL · DuckDB/ })).toBeVisible()
  await expect(chip(page)).toHaveCount(0)

  // the course script, then a new tab queries its table straight away
  await toTsql(page)
  await run(page, SCRIPT)
  await expect(chip(page)).toContainText('fest')
  await newQuery(page)
  await expect(page.getByRole('button', { name: /SQL · T-SQL/ })).toBeVisible()
  await expect(chip(page)).toContainText('fest')
  await run(page, 'SELECT NAME FROM ARTISTS ORDER BY ID')
  await expect(cell(page, 'Blue Owls')).toBeVisible()
  await run(page, "SELECT NAME + '!' AS two FROM dbo.ARTISTS WHERE ID = 1")
  await expect(cell(page, 'Ana Torres!')).toBeVisible()
  await run(page, "SELECT NAME + '?' AS three FROM fest.dbo.ARTISTS WHERE ID = 1")
  await expect(cell(page, 'Ana Torres?')).toBeVisible()

  // the three-part name works from master too
  await chip(page).getByRole('button').click()
  await expect(chip(page)).toHaveCount(0)
  await run(page, "SELECT NAME + '.' AS from_master FROM fest.dbo.ARTISTS WHERE ID = 2")
  await expect(cell(page, 'Blue Owls.')).toBeVisible()

  // two databases: the one used most recently wins
  await run(page, 'use fest')
  await expect(chip(page)).toContainText('fest')
  await newQuery(page)
  await run(page, 'create database other\ngo\nuse other')
  await expect(chip(page)).toContainText('other')
  await newQuery(page)
  await expect(chip(page)).toContainText('other')
  await run(page, 'use fest')
  await expect(chip(page)).toContainText('fest')
  await newQuery(page)
  await expect(chip(page)).toContainText('fest')

  // a reload remembers it, also for a tab opened the moment the engine is ready (the list of databases may not be read yet)
  const saved = (await page.getByText('in memory, not saved').count()) === 0
  if (saved) {
    await page.reload()
    await ready(page)
    await newQuery(page)
    await expect(chip(page)).toContainText('fest')
    await run(page, 'SELECT NAME FROM ARTISTS WHERE ID = 1')
    await expect(cell(page, 'Ana Torres')).toBeVisible()
  }

  // a DuckDB tab is as before; switched to T-SQL it picks the database up
  await page.getByRole('button', { name: /SQL · T-SQL/ }).click()
  await page.getByRole('menuitem', { name: /^DuckDB/ }).click()
  await expect(chip(page)).toHaveCount(0)
  await newQuery(page)
  await expect(page.getByRole('button', { name: /SQL · DuckDB/ })).toBeVisible()
  await expect(chip(page)).toHaveCount(0)
  await toTsql(page)
  await expect(chip(page)).toContainText('fest')

  // the last used database is dropped: the next new tab is a plain one, without an error
  await run(page, 'use master\ngo\ndrop database fest')
  await expect(chip(page)).toHaveCount(0)
  await newQuery(page)
  await expect(chip(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /SQL · DuckDB/ })).toBeVisible()
  // remembered but gone (dropped in the tree, or in another browser tab)
  await toTsql(page)
  await page.evaluate(() => localStorage.setItem('stratalab.last-database', 'fest'))
  await page.reload()
  await ready(page)
  // once the tree is there, the list of databases has been read
  await expect(page.locator('aside').first().getByText('customers', { exact: true })).toBeVisible()
  await newQuery(page)
  await expect(chip(page)).toHaveCount(0)
  noErrors()
})

test('without localStorage the strip closes and new tabs still follow the database', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    Storage.prototype.getItem = blocked
    Storage.prototype.setItem = blocked
    Storage.prototype.removeItem = blocked
  })
  await page.goto('/#practice=exam')
  await ready(page)
  await page.getByTestId(STRIP).getByRole('button', { name: 'Hide the course script tip' }).click()
  await expect(page.getByTestId(STRIP)).toHaveCount(0)
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await newQuery(page)
  await toTsql(page)
  await run(page, SCRIPT)
  await expect(chip(page)).toContainText('fest')
  await newQuery(page)
  await expect(chip(page)).toContainText('fest')
  noErrors()
})

/** Drops a file on the window, as from the desktop. */
async function drop(page: Page, name: string, text: string) {
  await page.evaluate(
    ([name, text]) => {
      const data = new DataTransfer()
      data.items.add(new File([text], name, { type: 'text/plain' }))
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }))
    },
    [name, text],
  )
}

const note = (page: Page) => page.getByTestId('auto-tsql-note')
const dialectButton = (page: Page, name: 'DuckDB' | 'T-SQL') => page.getByRole('button', { name: new RegExp(`SQL · ${name}`) })

test('a dropped SQL Server script opens as T-SQL, says so once; a plain script stays DuckDB', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1'))
  await page.goto('/')
  await ready(page)

  await drop(page, 'plain.sql', 'SELECT 1 AS one;')
  await expect(page.locator('.cm-content').first()).toContainText('SELECT 1 AS one')
  await expect(dialectButton(page, 'DuckDB')).toBeVisible()
  await expect(note(page)).toHaveCount(0)

  await drop(page, 'fest.sql', SCRIPT)
  await expect(dialectButton(page, 'T-SQL')).toBeVisible()
  await expect(note(page)).toContainText('Opened as T-SQL (SQL Server). Switch here for DuckDB or PostgreSQL.')
  if (process.env.NOTE_SHOT) await page.screenshot({ path: process.env.NOTE_SHOT })
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('F5')
  await expect(chip(page)).toContainText('fest')

  // using the switch closes the note for good; a script without USE starts in the database last used
  await dialectButton(page, 'T-SQL').click()
  await page.getByRole('menuitem', { name: /T-SQL \(SQL Server\)/ }).click()
  await expect(note(page)).toHaveCount(0)
  await drop(page, 'again.sql', 'SELECT NAME FROM ARTISTS\nGO\n')
  await expect(dialectButton(page, 'T-SQL')).toBeVisible()
  await expect(chip(page)).toContainText('fest')
  await expect(note(page)).toHaveCount(0)

  // a Python file is a Python tab, whatever it says
  await drop(page, 'a.py', 'q = """\nGO\n"""')
  await expect(page.getByRole('button', { name: 'Run all' })).toBeVisible()
  noErrors()
})

test('a script dropped over the exam practice opens as T-SQL, marks or not', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  await ready(page)
  await drop(page, 'queries.sql', 'SELECT 1 AS one;')
  await expect(page.getByTestId('sql-practice')).toHaveCount(0)
  await expect(dialectButton(page, 'T-SQL')).toBeVisible()
  await expect(note(page)).toBeVisible()
  await note(page).getByRole('button', { name: 'Close this note' }).click()
  await expect(note(page)).toHaveCount(0)
  noErrors()
})

test('the first practice visit: bigger text, and two hints shown once', async ({ page }) => {
  const noErrors = watchErrors(page)
  await page.goto('/#practice=exam')
  const zoom = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--practice-zoom').trim())
  await expect.poll(zoom).toBe('1.5')
  await expect(page.getByTestId('text-size-hint')).toBeVisible()
  await expect(page.getByTestId('tables-hint')).toContainText('stay open while you solve')
  // title and one row of buttons, with the hint under them: not more than a third of the screen
  expect((await page.getByTestId('sql-practice').locator('header').boundingBox())!.height).toBeLessThan(260)
  await ready(page)
  if (process.env.PRACTICE_SHOT) await page.screenshot({ path: process.env.PRACTICE_SHOT })
  // the workbench keeps 100%
  await page.getByRole('button', { name: 'Close the practice' }).click()
  await expect.poll(zoom).toBe('1.2')

  await page.goto('/#practice=exam')
  await page.reload()
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect(page.getByTestId('text-size-hint')).toHaveCount(0)
  await expect(page.getByTestId('tables-hint')).toHaveCount(0)
  // a size the learner chose wins
  await page.getByRole('button', { name: 'Appearance' }).click()
  await page.getByRole('radio', { name: '100%' }).click()
  await page.reload()
  await expect(page.getByTestId('sql-practice')).toBeVisible()
  await expect.poll(zoom).toBe('1.2')

  // dark theme, for the screenshot
  if (process.env.DARK_SHOT) {
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.getByRole('button', { name: 'Appearance' }).click()
    await page.getByRole('radio', { name: 'Dark', exact: true }).click()
    await page.keyboard.press('Escape')
    await ready(page)
    await page.screenshot({ path: process.env.DARK_SHOT })
  }
  noErrors()
})

test('the practice page on a phone: the hints stay inside the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto('/#practice=exam')
  await expect(page.getByTestId('tables-hint')).toBeVisible()
  if (process.env.PHONE_SHOT) await page.screenshot({ path: process.env.PHONE_SHOT })
  const box = (await page.getByTestId('tables-hint').boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(390)
  const strip = (await page.getByTestId(STRIP).boundingBox())!
  expect(strip.height).toBeLessThan(65)
  // the page under the app's top bar does not scroll sideways
  expect(await page.locator('[data-practice-scroll]').evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  if (process.env.PHONE_SHOT) await page.screenshot({ path: process.env.PHONE_SHOT })
})

test('Start over clears one topic or all of them, after asking', async ({ page }) => {
  const noErrors = watchErrors(page)
  // "I know this" is on the list view of a topic, not on "One by one"; the overall counter is on the overview
  await page.addInitScript(() => localStorage.setItem('stratalab.practice-view.exam', 'list'))
  await page.goto('/#practice=exam')
  await ready(page)
  const dialog = page.getByRole('dialog', { name: 'Start over' })
  const startOver = () => page.getByTestId('sql-practice').locator('header').getByRole('button', { name: 'Start over' }).click()

  // nothing typed yet
  await startOver()
  await expect(dialog).toContainText('Nothing to clear yet')
  await expect(dialog.getByTestId('start-over-all')).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)

  // two topics marked as known
  // the section header's toggle: the "Why this topic" card under it has its own "I know this", which starts a check instead
  const known = (n: number) => page.locator('[data-section]').nth(n).getByRole('button', { name: /I know this|Known/ }).and(page.locator('[aria-pressed]'))
  const counter = page.getByTestId('practice-counter')
  await expect(counter).toContainText(' 0 known')
  await known(1).click()
  await known(2).click()
  await expect(counter).not.toContainText(' 0 known')
  const both = await counter.textContent()

  // one topic only
  const second = await page.locator('[data-section]').nth(1).getAttribute('data-section')
  await page.goto(`/#practice=exam&at=${second}`)
  await startOver()
  if (process.env.START_OVER_SHOT) await page.screenshot({ path: process.env.START_OVER_SHOT })
  await dialog.getByTestId('start-over-topic').click()
  // the overall counter is on the overview: a section's header counts its own tasks
  await page.getByTestId('all-topics').click()
  await expect(counter).not.toContainText(' 0 known')
  expect(await counter.textContent()).not.toBe(both)
  await expect(known(1)).toHaveAttribute('aria-pressed', 'false')

  // a typed answer, then everything
  await page.locator('[data-testid="all-topics"]').click()
  // a task with an editor (the editor is made once the task is on screen)
  const cell = page.locator('[data-section]').nth(1).locator('[id^="task-"]:not([data-testid="choice-task"])').first()
  await cell.scrollIntoViewIfNeeded()
  await cell.locator('.cm-content').click()
  await page.keyboard.insertText('SELECT 12345')
  await expect(cell.locator('.cm-content')).toContainText('SELECT 12345')
  await startOver()
  await dialog.getByTestId('start-over-all').click()
  await expect(counter).toContainText(' 0 known')
  await expect(page.getByText('SELECT 12345')).toHaveCount(0)
  await page.reload()
  await expect(counter).toContainText(' 0 known')
  await expect(page.getByText('SELECT 12345')).toHaveCount(0)
  noErrors()
})
