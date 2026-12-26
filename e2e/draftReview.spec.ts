// "Review my draft" on Blank (src/ui/project/DraftReview.tsx), Peek, writing missed parts again, Tab in the editor and the
// defence card that is there from the start, on River Kayaks and the invented bike stand. PROJECT_OUT=<folder> keeps the pictures.
import { expect, test, type Page } from '@playwright/test'
import { ownSolution } from '../src/core/triggerProject'
import { KAYAKS } from '../src/data/triggerProject/kayaks'
import { tinyLevels } from '../tests/helpers/tinyLevels'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const RIGHT = ownSolution(KAYAKS.steps.find((s) => s.id === 'only-in')!)
const DRAFT = `create or alter trigger trg_kayak_rent

NOCOUNT

instead of insert

insert into rentals (kayak_id, customer_id, start_at, hours, voucher_code)
select i.kayak_id, i.customer_id, i.start_at, i.hours, i.voucher_code
from inserted i
where k.status = 'In'`

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && errors.push(`console.error: ${m.text()}`))
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

const editor = (page: Page) => page.getByTestId('project-page').locator('.tp-editor .cm-content')
const draft = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('stratalab.project-kayaks.v1') ?? '{}')['only-in']?.draft as string)
async function write(page: Page, code: string) {
  await page.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView())
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  if (code) await page.keyboard.insertText(code)
}
/** a step with gaps opens on See; the review and the editor are on Blank */
async function openBlank(page: Page) {
  await page.goto('/#project=kayaks&step=only-in')
  await page.getByTestId('level-blank').click()
}
const notes = (page: Page) => page.getByTestId('review-note')

test('review a draft, open a note step by step, peek, pass, write the missed part again', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await openBlank(page)

  // an empty editor
  await write(page, '')
  await page.getByTestId('project-review').click()
  await expect(page.getByTestId('review-summary')).toContainText('The editor is empty')
  await expect(notes(page)).toHaveCount(0)

  await write(page, DRAFT)
  await expect(page.getByTestId('review-summary')).toContainText('Already right: 1 of 4')
  await expect(notes(page)).toHaveCount(3)
  await page.getByTestId('review-more').click()
  await expect(notes(page)).not.toHaveCount(3)
  await page.getByTestId('review-more').click()

  // one step at a time
  const first = notes(page).first()
  await expect(first).toContainText('Line 1')
  await expect(first.getByTestId('note-question')).toHaveCount(0)
  await expect(page.locator('.tp-editor .tp-spot')).not.toHaveCount(0)
  await first.getByRole('button', { name: 'Ask me a question' }).click()
  await expect(first.getByTestId('note-question')).toContainText('called')
  await expect(page.getByTestId('ghost-line')).toHaveCount(0)
  await first.getByRole('button', { name: 'Show the shape of the line' }).click()
  await expect(page.getByTestId('ghost-line')).toContainText('CREATE OR ALTER TRIGGER ____ ON ____')
  await first.getByRole('button', { name: 'Show the line' }).click()
  await expect(page.getByTestId('ghost-line')).toContainText('trg_rentals_insert ON rentals')
  expect(await draft(page), 'a ghost line is not part of the draft').toBe(DRAFT)
  await page.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView())
  await page.screenshot({ path: `${OUT}/review-1366-light.png` })

  // peek closes when typing
  await page.getByTestId('review-parts').getByRole('button', { name: 'Peek' }).last().click()
  await expect(page.getByTestId('review-peek')).toContainText("k.status = 'In'")
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' ')
  await expect(page.getByTestId('review-peek')).toHaveCount(0)

  // Check has the last word
  await write(page, RIGHT)
  await expect(page.getByTestId('review-clean')).toBeVisible()
  await page.getByTestId('project-check').click()
  await expect(page.getByTestId('project-passed')).toBeVisible()
  await expect(page.getByTestId('review-passed')).toBeVisible()
  await expect(notes(page)).toHaveCount(0)

  page.once('dialog', (d) => void d.accept())
  await page.getByTestId('write-again').getByRole('button').click()
  await expect(editor(page)).toContainText('-- Write again:')
  await expect(editor(page)).toContainText('FROM inserted i')
  await expect(editor(page)).not.toContainText("'In'")

  // after a reload the draft is there, the review is closed
  await page.reload()
  await expect(page.getByTestId('project-review')).toBeVisible()
  await expect(page.getByTestId('draft-review')).toHaveCount(0)

  // a phone, both themes
  await page.setViewportSize({ width: 375, height: 800 })
  await write(page, DRAFT)
  await page.getByTestId('project-review').click()
  await notes(page).first().getByRole('button').click()
  await notes(page).first().getByRole('button').click()
  await expect(page.getByTestId('ghost-line')).toBeVisible()
  expect(await page.evaluate(() => document.querySelector('.tp-root')!.scrollWidth <= window.innerWidth), 'nothing wider than the phone').toBe(true)
  await page.getByTestId('draft-review').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/review-375-light.png` })
  await page.getByTestId('code-theme').selectOption('dark')
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await page.screenshot({ path: `${OUT}/review-375-dark.png` })
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.getByRole('region', { name: 'Your trigger' }).evaluate((e) => e.scrollIntoView())
  await page.screenshot({ path: `${OUT}/review-1366-dark.png` })
  done()
})

test('Tab indents in the editor, Esc then Tab leaves it', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await openBlank(page)
  const lines = () => draft(page)

  await write(page, 'ab\ncd')
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Tab') // in the middle of a line: at the cursor
  await expect.poll(lines).toBe('a  b\ncd')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Tab') // several lines: all of them
  await expect.poll(lines).toBe('  a  b\n  cd')
  await page.keyboard.press('Shift+Tab')
  await expect.poll(lines).toBe('a  b\ncd')
  await page.keyboard.press('Shift+Tab') // nothing to take out
  await expect.poll(lines).toBe('a  b\ncd')
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(lines).toBe('  a  b\n  cd')

  await write(page, '')
  await page.keyboard.press('Tab')
  await page.keyboard.type('x1')
  await page.keyboard.press('Enter') // the indent stays
  await page.keyboard.type('y1')
  await expect.poll(lines).toBe('  x1\n  y1')

  await write(page, '\tx\n\ty') // pasted with tab characters
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Shift+Tab') // one level less: two of the four columns of a tab
  await expect.poll(lines).toBe('  x\n  y')

  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(editor(page)).not.toBeFocused()
  await expect.poll(lines).toBe('  x\n  y')
  done()
})

test('the defence is there before the step is passed, and a link leads to it', async ({ page }) => {
  const done = watchErrors(page)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'levels.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyLevels())) })
  await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
  const card = page.getByTestId('project-defence')
  await expect(card.locator('summary')).toContainText('0 of 1 written')
  await expect(card.getByRole('textbox')).toBeHidden()
  await page.screenshot({ path: `${OUT}/defence-link-1366.png` })
  await page.getByTestId('defence-link').click()
  await expect(card).toBeInViewport()
  await expect(page.getByTestId('defence-early')).toContainText('Best after your own Check passes')
  await expect(card.getByRole('button', { name: 'Show the sample answer' })).toBeDisabled()
  await card.getByRole('textbox').fill('to keep the good rows')
  await card.getByRole('button', { name: 'Show the sample answer' }).click()
  await expect(card).toContainText('Only the good rows are written.')
  await expect(page.locator('.tp-defend-link')).toContainText('1 of 1 written')
  await page.screenshot({ path: `${OUT}/defence-1366.png` })
  done()
})

/** the stage labels of the cards, in the order they stand, each said once */
const stages = (page: Page) => page.locator('.tp-root .tp-stage-tag').evaluateAll((tags) => [...new Set(tags.filter((t) => (t as HTMLElement).checkVisibility()).map((t) => Number(/Stage (\d)/i.exec(t.textContent ?? '')?.[1])))])
const ALL = [1, 2, 3, 4, 5, 6, 7]

for (const width of [1366, 375]) {
  test(`stages 1 to 7 are all there before Check, after See and after Blank, ${width} px`, async ({ page }) => {
    const done = watchErrors(page)
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/#project=file')
    await page.getByTestId('project-file-input').setInputFiles({ name: 'levels.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tinyLevels())) })
    await page.getByTestId('project-steps').getByRole('link', { name: /A broken bike stays/ }).click()
    await expect.poll(() => stages(page)).toEqual(ALL)
    await expect(page.getByTestId('check-waiting')).toContainText('press Check')
    await page.getByTestId('stage-6').click()
    await expect(page.getByTestId('project-stage6')).toBeInViewport()

    await page.getByTestId('project-check').click()
    await expect(page.getByTestId('project-passed')).toBeInViewport()
    expect(await stages(page)).toEqual(ALL)

    await page.getByTestId('level-blank').click()
    await write(page, tinyLevels().project.steps[1].solution![0])
    await page.keyboard.press('Escape') // the list of names lies over the buttons
    await page.getByTestId('project-review').click()
    await page.getByTestId('project-check').click()
    await expect(page.getByTestId('project-passed')).toBeInViewport()
    await expect(page.getByTestId('project-why')).toContainText('Why it matters')
    expect(await stages(page)).toEqual(ALL)
    await page.screenshot({ path: `${OUT}/stage6-${width}.png` })
    done()
  })
}
