// T-SQL databases in the real page: a course-shaped script run twice with F5 starts on a clean slate both times, the
// tree lists its database, the tab stays in it after a reload, and the plain run (no IF) goes the same way.
// SHOT=path saves a screenshot of the tree.
import { expect, test, type Page } from '@playwright/test'

const COURSE = `use master
go
if DB_ID('Garage') is not null
  drop database Garage
  go
create database Garage
go
use Garage
go
create table cars(Plate varchar(20) primary key, Color varchar(10))
create table fines(ID int identity(1,1) primary key, Plate varchar(20) references cars(Plate), Amount int)
go
create or alter trigger tr_cars on cars instead of delete as
  delete fines from deleted d where fines.Plate = d.Plate;
  delete cars from deleted d where cars.Plate = d.Plate;
go
insert into cars values ('AA', 'Red'), ('BB', 'Blue')
insert into fines values ('AA', 10), ('BB', 20)
delete from cars where Plate = 'AA'
select ID, Plate, Amount from fines
`

// No IF, no variables: DuckDB gets the translated statements in one go, not through the interpreter.
const PLAIN = `create database Shop
go
use Shop
go
create table items(id int identity primary key, name varchar(20));
create table sales(item int references items(id), qty int);
create table notes(txt varchar(20));
insert into items(name) values ('pen'), ('ink');
select name from items order by id;
`

// The result grid is plain divs; each value cell carries data-cell and its text as the title.
const cell = (page: Page, value: string) => page.locator(`[data-cell][title="${value}"]`)

async function openTsqlTab(page: Page, sql: string) {
  await page.addInitScript((code) => {
    localStorage.setItem('stratalab.welcome-seen', '1')
    localStorage.setItem('stratalab.demo-offered', '1')
    if (!localStorage.getItem('stratalab.tabs.v1'))
      localStorage.setItem('stratalab.tabs.v1', JSON.stringify({ tabs: [{ id: 't1', title: 'Course', sql: code, dialect: 'tsql' }], activeTab: 't1' }))
  }, sql)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Practice', exact: true })).toBeEnabled()
}

async function runAll(page: Page) {
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('F5')
}

async function replaceScript(page: Page, sql: string) {
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(sql)
  await page.keyboard.press('Escape') // the completion list would cover the editor for the next click
}

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  return () => expect(errors, 'console errors and page errors').toEqual([])
}

test('a course script runs on a clean slate twice, and the tab stays in its database', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await openTsqlTab(page, COURSE)
  const chip = page.getByTestId('tab-database')
  for (let round = 0; round < 2; round++) {
    await runAll(page)
    await expect(chip).toContainText('Garage')
    await expect(cell(page, 'BB')).toBeVisible()
    await expect(page.getByText(/already exists|already an object|Msg 2627/i)).toHaveCount(0)
  }
  const tree = page.locator('aside').first()
  await expect(tree.getByText('DATABASES (1)')).toBeVisible()
  await tree.getByRole('button', { name: 'Garage', exact: true }).click()
  await expect(tree.getByText('cars', { exact: true })).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

  // Playwright's WebKit cannot open the saved database at all, so there is nothing to find after a reload there.
  if (await page.getByText('in memory, not saved').count()) return expectNoErrors()
  await page.reload()
  await expect(chip).toContainText('Garage')
  await replaceScript(page, 'select Color from cars')
  await runAll(page)
  await expect(cell(page, 'Blue')).toBeVisible()
  await replaceScript(page, 'use master')
  await runAll(page)
  await expect(chip).toHaveCount(0)
  expectNoErrors()
})

test('the plain run makes a database too, without asking for a dataset', async ({ page }) => {
  const expectNoErrors = watchErrors(page)
  await openTsqlTab(page, PLAIN)
  await runAll(page)
  await expect(page.getByTestId('tab-database')).toContainText('Shop')
  await expect(cell(page, 'ink')).toBeVisible()
  await expect(page.locator('aside').first().getByText('DATABASES (1)')).toBeVisible()
  await replaceScript(page, 'select name from Shop.dbo.items order by id desc')
  await runAll(page)
  await expect(cell(page, 'pen')).toBeVisible()
  expectNoErrors()
})
