// `exam` plays dbo's part (v0.145.0): `FROM books` works on the exam page and in a T-SQL tab, also after USE and back.
// Fails on any console error or uncaught page error.
import { expect, test, type Page } from '@playwright/test'

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

async function write(page: Page, editor: ReturnType<Page['locator']>, sql: string) {
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(sql)
  await page.keyboard.press('Escape') // the completion list would cover what comes next
}

test('books is exam.books on the exam page and in a T-SQL tab, before and after USE', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await page.addInitScript(() => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    localStorage.setItem('stratalab.demo-offered', '1')
    if (!localStorage.getItem('stratalab.tabs.v1'))
      localStorage.setItem('stratalab.tabs.v1', JSON.stringify({ tabs: [{ id: 't1', title: 'Course', sql: '', dialect: 'tsql' }], activeTab: 't1' }))
  })
  await page.goto('/#practice=exam')
  const task = page.locator('#task-ex1-no-city')
  await task.scrollIntoViewIfNeeded()
  await write(page, task.locator('.cm-content'), 'select full_name from members where city is null order by full_name;')
  await task.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(task.getByRole('status').filter({ hasText: 'Correct!' })).toBeVisible()

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeEnabled()
  const editor = page.locator('.cm-content').first()
  const title = page.locator('[data-cell][title="The Salt Road"]')
  const run = async (sql: string) => {
    await write(page, editor, sql)
    await editor.click()
    await page.keyboard.press('F5')
  }
  await run('SELECT title FROM books ORDER BY title;')
  await expect(title).toBeVisible()
  await run("CREATE DATABASE Shop;\nGO\nUSE Shop;\nGO\nCREATE TABLE books (title VARCHAR(20));\nINSERT INTO books VALUES ('mine');\nSELECT title FROM books;")
  await expect(page.locator('[data-cell][title="mine"]')).toBeVisible()
  await run('USE master;\nGO\nSELECT title FROM books ORDER BY title;')
  await expect(title).toBeVisible()
  expectNoErrors()
})
