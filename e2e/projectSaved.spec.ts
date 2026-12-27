// Keeping the code (src/ui/project/SavedLine.tsx): the "Saved in this browser" line, "Save a copy" as one file that opens filled,
// earlier versions, Undo after "Start again", files of before, and a browser that keeps nothing. On the invented bike stand.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { tinyLevels } from '../tests/helpers/tinyLevels'

const project = () => JSON.stringify(tinyLevels())
const MINE = '-- my own code, long enough to be worth keeping\nCREATE OR ALTER TRIGGER trg_loans_insert ON loans AFTER INSERT AS\nBEGIN\n  SET NOCOUNT ON; -- mine\nEND'
const pick = (page: Page, name: string, body: string) => page.getByTestId('project-file-input').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) })
const editor = (page: Page) => page.getByTestId('project-page').locator('.cm-content')

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

async function toRule(page: Page) {
  await page.goto('/#project=file')
  await pick(page, 'stand.project.json', project())
  await page.getByRole('link', { name: 'Start rule 1: A broken bike stays' }).click()
  await page.getByTestId('level-blank').click()
}
async function write(page: Page, code: string) {
  await page.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView())
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  if (code) await page.keyboard.insertText(code)
  await page.keyboard.press('Escape')
}
const saveCopy = async (page: Page) => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('save-copy').click()])
  return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') }
}

test('start again is undone, earlier versions come back, a copy opens filled', async ({ page, browser, baseURL }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await toRule(page)
  await write(page, MINE)
  await expect(page.getByTestId('saved-state')).toContainText(/Saved in this browser · \d\d:\d\d/)

  page.on('dialog', (d) => void d.accept())
  await page.getByTestId('project-again').click()
  await expect(editor(page)).not.toContainText('-- mine')
  await page.getByTestId('undo-again').press('Enter')
  await expect(editor(page)).toContainText('-- mine')
  await expect(page.getByTestId('project-again')).toBeFocused()

  await write(page, MINE.replace('long enough', 'long enough, and edited,'))
  await write(page, '') // a large deletion keeps what was there
  await page.getByTestId('versions-toggle').click()
  const versions = page.getByTestId('versions')
  await expect(versions).toContainText('before a large deletion')
  await versions.getByRole('button', { name: 'View' }).first().click()
  await expect(versions.locator('pre')).toContainText('-- mine')
  await page.getByTestId('version-back-0').click()
  await expect(editor(page)).toContainText('-- mine')
  await page.reload()
  await page.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView()) // the editor is made in view
  await expect(editor(page)).toContainText('-- mine')
  await expect(page.getByTestId('versions-toggle')).toBeVisible()

  const copy = await saveCopy(page)
  expect(copy.name).toMatch(/-copy-\d{4}-\d\d-\d\d\.project\.json$/)
  await expect(page.getByTestId('copy-saved')).toContainText('do not send it as an empty task')
  expect(JSON.parse(copy.text).progress.format).toBe('quaera-trigger-progress')

  // another browser: nothing of its own, so the copy goes in at once
  const other = await browser.newContext({ baseURL })
  const fresh = await other.newPage()
  const freshDone = watchErrors(fresh)
  await fresh.goto('/#project=file')
  await pick(fresh, copy.name, copy.text)
  await expect(fresh.getByTestId('copy-loaded')).toContainText('Opened with your progress')
  await fresh.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
  await fresh.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView()) // the editor is made in view
  await expect(editor(fresh)).toContainText('-- mine')
  freshDone()
  await other.close()

  // over work of the learner's own it asks first, and the old code stays among the versions
  await write(page, MINE.replace('-- mine', '-- newer'))
  await pick(page, copy.name, copy.text)
  await expect(page.getByTestId('copy-confirm')).toContainText('Now here:')
  await page.getByTestId('copy-keep').click()
  await expect(page.getByTestId('copy-confirm')).toHaveCount(0)
  await pick(page, copy.name, copy.text)
  await page.getByTestId('copy-replace').click()
  await expect(page.getByTestId('copy-loaded')).toBeVisible()
  await page.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView())
  await expect(editor(page)).toContainText('-- mine')
  await page.getByTestId('versions-toggle').click()
  await expect(page.getByTestId('versions')).toContainText('before loading a file')
  done()
})

test('a project file and a progress file of before still open', async ({ page }) => {
  const done = watchErrors(page)
  await page.goto('/#project=file')
  await pick(page, 'stand.project.json', project())
  await expect(page.getByTestId('copy-confirm')).toHaveCount(0)
  await expect(page.getByTestId('copy-loaded')).toHaveCount(0)
  const old = { format: 'quaera-trigger-progress', version: 1, project: 'kayaks', savedAt: '2026-12-26T10:00:00Z', progress: { 'only-in': { draft: '-- from an older Lab', hints: 1 } } }
  await pick(page, 'kayaks.json', JSON.stringify(old))
  await expect(page).toHaveURL(/#project=kayaks/)
  await expect(page.getByTestId('copy-loaded')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('stratalab.project-kayaks.v1'))).toContain('from an older Lab')
  // a newer one is refused with a reason, and nothing changes
  await pick(page, 'newer.json', JSON.stringify({ ...old, version: 9 }))
  await expect(page.getByTestId('project-page')).toContainText('newer Lab')
  expect(await page.evaluate(() => localStorage.getItem('stratalab.project-kayaks.v1'))).toContain('from an older Lab')
  done()
})

test('a browser that keeps nothing says so by the code, and a copy still saves', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await toRule(page)
  await write(page, MINE)
  await expect(page.getByTestId('saved-state')).toContainText('Not saved')
  expect((await saveCopy(page)).text).toContain('-- mine')
})
