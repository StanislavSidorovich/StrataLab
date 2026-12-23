// "What do you need to do now?" on the project page (src/ui/project/Recipes.tsx): where it is and is not, inserting into the middle
// of a text and into an empty editor, undo, a double click, a reload, the keyboard, 375 px, light and dark.
import { expect, test, type Page } from '@playwright/test'
import { RECIPES, skeletonOf } from '../src/data/triggerProject/recipes'
import { tinyLevels } from '../tests/helpers/tinyLevels'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const skeleton = (id: string) => skeletonOf(RECIPES.find((r) => r.id === id)!)

const open = async (page: Page) => {
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'levels.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyLevels())) })
  await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
}
const editor = (page: Page) => page.getByTestId('project-page').locator('.cm-content')
const text = (page: Page) => page.getByTestId('project-page').locator('.cm-line').allTextContents().then((l) => l.join('\n'))
const panel = (page: Page) => page.getByTestId('recipes')
const toggle = (page: Page) => page.getByTestId('recipes-open')
const insert = (page: Page) => page.getByTestId('recipe-insert')
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

test('only on Lines and Blank; insert in the middle of a text, undo, reload', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1500, height: 900 })
  await open(page)
  for (const level of ['see', 'tiles', 'type']) {
    await page.getByTestId(`level-${level}`).click()
    await expect(toggle(page)).toHaveCount(0)
  }

  // Lines: there to read and copy, nothing to insert into
  await page.getByTestId('level-lines').click()
  await expect(panel(page)).toHaveCount(0)
  await toggle(page).click()
  await page.getByTestId('recipe-keep-good').click()
  await expect(page.getByTestId('recipe')).toContainText('A frequent mistake.')
  await expect(insert(page)).toHaveCount(0)
  await page.getByTestId('recipe-copy').click()
  await expect(page.getByTestId('recipe').getByRole('status')).toHaveText(/Copied|Copying is blocked/)

  // Blank, an empty editor: the skeleton as it is, then Check names the blank
  await page.getByTestId('level-blank').click()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await toggle(page).click()
  await page.getByTestId('recipe-keep-good').click()
  await insert(page).dblclick()
  await expect.poll(() => text(page)).toBe(skeleton('keep-good')) // once, not twice
  await expect(editor(page)).toBeFocused()
  await page.getByTestId('project-check').click()
  await expect(page.getByTestId('project-problem')).toContainText('There is still a blank to fill in')

  // the first blank is selected: typing fills it
  await insert(page).click()
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => text(page)).toBe(skeleton('keep-good'))

  // the middle of a written text
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('first\nsecond')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  await page.getByTestId('recipe-allow-null').click()
  await insert(page).click()
  const middle = `first\n${skeleton('allow-null')}\nsecond`
  await expect.poll(() => text(page)).toBe(middle)
  await page.keyboard.type('b.broken = 0') // over the selected blank
  await expect.poll(() => text(page)).toBe(middle.replace('____', 'b.broken = 0'))
  await page.keyboard.press('ControlOrMeta+z') // the typing
  await page.keyboard.press('ControlOrMeta+z') // the skeleton, and only it
  await expect.poll(() => text(page)).toBe('first\nsecond')

  await insert(page).click()
  const kept = await text(page)
  await page.reload()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  // the editor is made when it comes into sight
  await toggle(page).scrollIntoViewIfNeeded()
  await expect.poll(() => text(page)).toBe(kept)
  // no cursor yet after a reload: the end of the text, not above its first line
  await toggle(page).click()
  await page.getByTestId('recipe-overlap').click()
  await insert(page).click()
  await expect.poll(() => text(page)).toBe(`${kept}\n${skeleton('overlap')}`)
  done()
})

test('by keyboard, at 375 px, light and dark', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1500, height: 900 })
  await open(page)
  await page.getByTestId('level-blank').click()
  await toggle(page).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('recipe-keep-good')).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Space')
  await expect(page.getByTestId('recipe-parent')).toHaveAttribute('aria-pressed', 'true')
  for (let i = 0; i < 10; i++) await page.keyboard.press('Tab') // the other nine questions, then Insert
  await expect(insert(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(() => text(page)).toBe(skeleton('parent'))
  await expect(editor(page)).toBeFocused()

  for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width: 1500, height: 900 })
    await page.evaluate((t) => localStorage.setItem('stratalab.theme', t), theme)
    await page.reload()
    await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0)
    await toggle(page).click()
    await page.getByTestId('recipe-parent').click()
    await panel(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${OUT}/recipes-1500-${theme}.png` })
    await panel(page).screenshot({ path: `${OUT}/recipes-panel-1500-${theme}.png` })
    await page.setViewportSize({ width: 375, height: 800 })
    await panel(page).screenshot({ path: `${OUT}/recipes-panel-375-${theme}.png` })
    for (const r of RECIPES) {
      await page.getByTestId(`recipe-${r.id}`).click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `no sideways scroll: ${r.id}`).toBeLessThanOrEqual(0)
      expect(await panel(page).evaluate((e) => e.scrollWidth - e.clientWidth), `nothing wider than the panel: ${r.id}`).toBeLessThanOrEqual(0)
    }
  }
  done()
})
