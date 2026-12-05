// "Build a quiz" and the plan builder's contents (v0.97.0) on the production build: the example pack (tagged with length and section)
// opens; Light for 5 minutes and Deep for 10 give the summary line and the notes; the plan starts on the model slide and walks to a
// question; the contents fold by source and section, and the level and length filters narrow it; a Custom mix that does not add up
// to 100 blocks Build; a dataset without a pack builds too. No console errors.
import { expect, test, type Page } from '@playwright/test'

const FIXTURE = 'tests/fixtures/lesson-pack-demo.json'
const K = (n: number) => `p:demo-shop-quiz:${n}`

function errorsOf(page: Page): string[] {
  const out: string[] = []
  page.on('pageerror', (e) => out.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && out.push(`console: ${m.text()}`))
  return out
}

test.describe('build a quiz', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('the example pack: Light and Deep, summary, start; contents fold and filter', async ({ page }, info) => {
    const errors = errorsOf(page)
    await page.goto('/#lesson=sql')
    await expect(page.getByTestId('plan-builder')).toBeVisible()

    // no pack: the dataset is the source; the demo shop has only 2 long questions
    await page.getByTestId('quiz-dataset').selectOption('shop')
    await page.getByTestId('quiz-mix').selectOption('deep')
    await page.getByTestId('quiz-minutes').fill('10')
    await page.getByTestId('quiz-build').click()
    await expect(page.getByTestId('quiz-summary')).toHaveText('10 questions, ≈10 min: 4 quick, 4 medium, 2 long ticked from Demo shop')
    await expect(page.getByTestId('quiz-notes')).toHaveText('Only 2 long questions to choose from: 2 quick instead.')
    await expect(page.getByTestId('plan-pick-d4')).toBeChecked() // a long one
    // Shuffle keeps the counts
    const before = await page.getByTestId('quiz-summary').textContent()
    await page.getByTestId('quiz-shuffle').click()
    await expect(page.getByTestId('quiz-summary')).toHaveText(before!)
    await page.getByRole('button', { name: 'Clear', exact: true }).click()

    // a Custom mix must add up to 100
    await page.getByTestId('quiz-mix').selectOption('custom')
    await page.getByTestId('quiz-custom-short').fill('50')
    await expect(page.getByTestId('quiz-error')).toHaveText('The three shares add up to 110, not 100.')
    await expect(page.getByTestId('quiz-build')).toBeDisabled()
    await page.getByTestId('quiz-custom-medium').fill('30')
    await expect(page.getByTestId('quiz-error')).toHaveCount(0)
    await page.getByTestId('quiz-minutes').fill('3')
    await expect(page.getByTestId('quiz-error')).toHaveText('Minutes: a whole number from 5 to 40.')
    await expect(page.getByTestId('quiz-build')).toBeDisabled()

    // the example pack: its questions carry length and section
    await page.getByTestId('pack-file').setInputFiles(FIXTURE)
    await expect(page.getByTestId('pack-title')).toHaveText('Demo shop quiz (example pack)')
    await expect(page.getByTestId('quiz-source')).toHaveText('from the pack Demo shop quiz (example pack)')
    await expect(page.getByTestId(`plan-len-${K(2)}`)).toHaveText('Long')
    await expect(page.getByTestId(`plan-len-${K(3)}`)).toHaveText('Quick')
    await expect(page.getByTestId('pack-untagged')).toHaveCount(0)
    await expect(page.getByTestId('toc-section-p-aggregation')).toContainText('Aggregation (2')

    await page.getByTestId('quiz-mix').selectOption('light')
    await page.getByTestId('quiz-minutes').fill('5')
    await page.getByTestId('quiz-build').click()
    await expect(page.getByTestId('quiz-summary')).toHaveText('5 questions, ≈5 min: 2 quick, 2 medium, 1 long ticked from Demo shop quiz (example pack)')
    await expect(page.getByTestId('quiz-notes')).toHaveText('Only 2 quick questions to choose from: 1 long instead.')
    await expect(page.getByTestId('pack-ticked')).toHaveText('5 of 6 ticked')

    await page.getByTestId('quiz-mix').selectOption('deep')
    await page.getByTestId('quiz-minutes').fill('10')
    await page.getByTestId('quiz-build').click()
    await expect(page.getByTestId('quiz-summary')).toHaveText('6 questions, ≈7 min: 2 quick, 2 medium, 2 long ticked from Demo shop quiz (example pack)')
    await expect(page.getByTestId('quiz-notes')).toHaveText('All 6 questions are ticked, ≈7 min: fewer than 10 minutes.')
    // the model slide first and Results last stay; the pack's questions in file order between them
    await expect(page.getByTestId('plan-link')).toHaveValue(new RegExp(`#lesson=sql&plan=s,${[1, 2, 3, 4, 5, 6].map(K).join(',')},r$`))
    // a hand untick updates the summary
    await page.getByTestId(`plan-pick-${K(5)}`).uncheck()
    await expect(page.getByTestId('quiz-summary')).toHaveText('5 questions, ≈5 min: 2 quick, 2 medium, 1 long ticked from Demo shop quiz (example pack)')
    await page.screenshot({ path: info.outputPath('quiz-1366.png'), fullPage: true })

    // the contents: fold a section, a source, all; the filters
    await page.getByTestId('toc-section-p-aggregation').getByRole('button').click()
    await expect(page.getByTestId(`plan-pick-${K(1)}`)).toHaveCount(0)
    await expect(page.getByTestId(`plan-pick-${K(2)}`)).toBeVisible()
    await page.getByTestId('toc-p').click()
    await expect(page.getByTestId(`plan-pick-${K(2)}`)).toHaveCount(0)
    await expect(page.getByTestId('toc-count-p')).toHaveText('(6, 5 ticked)')
    await page.getByTestId('toc-expand-all').click()
    await expect(page.getByTestId(`plan-pick-${K(1)}`)).toBeVisible()
    await page.getByTestId('toc-collapse-all').click()
    await expect(page.getByTestId('plan-pick-w1')).toHaveCount(0)
    await expect(page.getByTestId('plan-pick-s')).toHaveCount(0)
    await page.getByTestId('toc-expand-all').click()
    await page.getByTestId('plan-length').selectOption('long')
    await expect(page.getByTestId(`plan-pick-${K(2)}`)).toBeVisible()
    await expect(page.getByTestId(`plan-pick-${K(1)}`)).toHaveCount(0)
    await expect(page.getByTestId('plan-pick-w12')).toBeVisible()
    await expect(page.getByTestId('plan-pick-w1')).toHaveCount(0)
    await expect(page.getByTestId('plan-pick-t:inner-join:1')).toHaveCount(0) // tasks have no length
    await page.getByTestId('plan-level').selectOption('easy')
    await expect(page.getByTestId(`plan-pick-${K(2)}`)).toBeVisible() // q2: easy and long
    await expect(page.getByTestId('plan-pick-w12')).toHaveCount(0) // tricky
    await page.getByTestId('plan-length').selectOption('')
    await page.getByTestId('plan-level').selectOption('')

    // start: the model slide, then the first question
    await page.getByTestId('plan-open').click()
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 1 of 7')
    await page.getByRole('button', { name: 'Next' }).first().click()
    await expect(page.getByTestId('lesson-position')).toHaveText('Step 2 of 7')
    await expect(page.getByText('How many customers does the shop have?')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('a pack without length tags: all medium, said once', async ({ page }) => {
    const errors = errorsOf(page)
    await page.goto('/#lesson=sql')
    await expect(page.getByTestId('plan-builder')).toBeVisible()
    const pack = {
      format: 'quaera-lesson-pack',
      version: 1,
      id: 'untagged',
      title: 'Untagged',
      questions: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: `q${n}`, question: `Question ${n}?`, right: 0, options: [{ text: 'yes' }, { text: 'no' }] })),
    }
    await page.getByTestId('pack-file').setInputFiles({ name: 'untagged.lesson-pack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) })
    await expect(page.getByTestId('pack-untagged')).toHaveText('This pack has no length tags: every question counts as medium (≈45 s).')
    await expect(page.getByTestId('plan-len-p:untagged:1')).toHaveText('Medium')
    await page.getByTestId('quiz-minutes').fill('5')
    await page.getByTestId('quiz-build').click()
    await expect(page.getByTestId('quiz-summary')).toHaveText('5 questions, ≈5 min: 0 quick, 5 medium, 0 long ticked from Untagged')
    await expect(page.getByTestId('quiz-notes')).toContainText('No quick questions to choose from')
    expect(errors).toEqual([])
  })
})
