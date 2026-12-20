// The walk page for teachers (public/for-teachers/): it loads with its pictures, every "Try it" link opens a real page of
// the site, a phone width does not scroll sideways, and there are no em dashes. SHOTS=<dir> saves full-page pictures.
import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('stratalab.welcome-seen', '1')))

async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
}

/** What each link must open (a test id, or text=…); a link with no entry fails the test. `class/` is added by the class page's own branch. */
const OPENS: Record<string, string | null> = {
  '../#practice=exam&class=1': 'class-practice',
  '../#practice=exam&task=ex7-fix-one-row': 'sql-practice',
  '../#practice=exam&section=procedures&test=1': 'mock-attempt',
  '../#practice=exam&at=procedures-trigger-basics&deeper=procedures-4-inserted-deleted': 'sql-practice',
  '../#mock=dbms': 'mock-exam',
  '../#sqlserver=check': 'sqlserver-page',
  '../#course=dm': 'text=Study cards and self-check questions',
  '../#course=dm&gen=scaling&seed=7': 'text=z-score and min-max scaling',
  '../#mock=dm': 'mock-exam',
  // the verify blocks (5b, 5c): downloads and outside pages, only listed, not opened here
  'https://colab.research.google.com/github/StanislavSidorovich/StrataLab/blob/main/notebooks/dm-bank-check.ipynb': null,
  'dm-bank-answers.csv': null,
  'dbms-check.sql': null,
  '../tour/': null,
  '../tour/#chapter=4': null,
}

async function load(page: Page) {
  await page.goto('/for-teachers/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Find the gap the same day')
  const imgs = page.locator('figure img')
  for (const img of await imgs.all()) {
    await img.scrollIntoViewIfNeeded()
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true)
    expect((await img.getAttribute('alt'))!.length).toBeGreaterThan(10)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
}

test('loads with its pictures and every Try it link opens its page', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await load(page)
  await shot(page, 'for-teachers-1920')
  if (process.env.EXPORT_JPG === '1') {
    await page.addStyleTag({ content: '.tools { display: none !important; }' })
    await page.screenshot({ path: 'public/for-teachers/quaera-lab-for-teachers.jpg', fullPage: true, type: 'jpeg', quality: 90 })
    await page.reload()
    await load(page)
  }
  if (process.env.EXPORT_PDF === '1') {
    await page.pdf({ path: 'public/for-teachers/quaera-lab-for-teachers.pdf', format: 'A4', printBackground: true })
  }
  expect(await page.locator('body').innerText()).not.toContain('—')

  // Two-column layout on desktop: 1|2, 3|mock, 4|5, next|about
  const box = async (id: string) => (await page.locator(`#${id}`).boundingBox())!
  const [b1, b2, b3, bMock, b4, b5, bNext, bAbout] = await Promise.all(
    ['class', 'end', 'home', 'mock', 'trust', 'dm', 'next', 'about'].map(box),
  )
  for (const [l, r] of [[b1, b2], [b3, bMock], [b4, b5], [bNext, bAbout]]) {
    expect(l.x).toBeLessThan(r.x)
    expect(Math.abs(l.y - r.y)).toBeLessThan(4)
    expect(Math.abs(l.height - r.height)).toBeLessThan(4)
  }

  // Accent switcher (Green <-> Mystic slate)
  await page.getByRole('button', { name: 'Mystic' }).click()
  expect(await page.evaluate(() => document.documentElement.dataset.accent)).toBe('slate')
  await shot(page, 'for-teachers-1920-mystic')
  await page.getByRole('button', { name: 'Green' }).click()
  expect(await page.evaluate(() => document.documentElement.dataset.accent)).toBeUndefined()

  // Text size control (+10% / +20%) scales body font and never overflows
  const fontSize = () => page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize))
  const fs100 = await fontSize()
  await page.getByRole('button', { name: '+10%' }).click()
  expect(await fontSize()).toBeGreaterThan(fs100 * 1.08)
  await page.getByRole('button', { name: '+20%' }).click()
  const fs120 = await fontSize()
  expect(fs120).toBeGreaterThan(fs100 * 1.18)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await shot(page, 'for-teachers-1366-120')
  await page.getByRole('button', { name: '100%' }).click()

  // Click-to-zoom lightbox opens full-size screenshot and closes on Escape
  await page.locator('#class figure img').first().click()
  await expect(page.locator('#lightbox')).toHaveClass(/open/)
  await expect(page.locator('#lightbox-img')).toHaveAttribute('src', /class\.webp/)
  await page.keyboard.press('Escape')
  await expect(page.locator('#lightbox')).not.toHaveClass(/open/)

  const hrefs = await page.locator('a.try').evaluateAll((l) => l.map((a) => a.getAttribute('href')!))
  expect([...new Set(hrefs)].sort()).toEqual(Object.keys(OPENS).sort())
  for (const href of new Set(hrefs)) {
    const id = OPENS[href]
    if (!id) continue
    await page.goto('about:blank')
    await page.goto(new URL(href, new URL('/for-teachers/', test.info().project.use.baseURL)).toString())
    await expect(id.startsWith('text=') ? page.getByText(id.slice(5)).first() : page.getByTestId(id).first(), href).toBeVisible()
  }
})

for (const [name, width, scheme] of [['375', 375, 'light'], ['375-dark', 375, 'dark']] as const) {
  test(`a phone width, ${scheme}: no sideways scroll`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width, height: 800 })
    await load(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await shot(page, `for-teachers-${name}`)
  })
}
