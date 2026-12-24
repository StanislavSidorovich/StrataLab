// The `diagram` of a read step on a wide page: boxes in columns by level over the width of the card, arrows that cross no box, and
// one column again on a phone, for a ring of references and for more columns than fit. On invented tables.
// PROJECT_OUT=<folder> keeps the pictures.
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { Diagram } from '../src/data/triggerProject/types'
import { tinyLevels } from '../tests/helpers/tinyLevels'

const OUT = process.env.PROJECT_OUT ?? 'test-results'
const box = (id: string, order?: number, rows: string[] = [`${id}_id`], about?: string) => ({ id, title: id, order, rows, about })
const to = (from: string, target: string, label?: string) => ({ from, to: target, label })

/** As SHOP, with boxes of the heights at which a straight line past the shops would run into the head of "people". */
const LEVEL: Diagram = {
  boxes: [
    box('cities', 1, ['1 Porto', '2 Faro'], 'Where a shop stands.'),
    box('shops', 2, ['1 Norte', '3 Sul'], 'Each shop is in one city.'),
    box('people', 3, ['1 Rita'], 'Who buys.'),
    box('orders', 4, ['1 first', '2 second', '3 third'], 'An order points at all three.'),
  ],
  arrows: [to('shops', 'cities', 'city_id'), to('orders', 'cities', 'city_id'), to('orders', 'shops', 'shop_id'), to('orders', 'people', 'person_id')],
}

/** Four tables on three levels: orders refers to people too, past the column of shops. */
const SHOP: Diagram = {
  boxes: [
    box('cities', 1, ['city_id', 'name'], 'Where a shop stands.'),
    box('people', 2, ['person_id', 'name'], 'Who buys, with a card or without one.'),
    box('shops', 3, ['city_id → cities'], 'One row for each shop of the chain, open or closed.'),
    box('orders', 4, ['order_id', 'shop_id → shops', 'person_id → people'], 'An order points at a shop and at a person.'),
  ],
  arrows: [to('shops', 'cities'), to('orders', 'cities', 'city_id'), to('orders', 'shops', 'shop_id'), to('orders', 'people', 'person_id')],
}
const LONG = 'warehouse_delivery_appointment_exceptions_of_the_previous_year'
const TEN: Diagram = {
  boxes: [box('a'), box('b'), box('c'), { id: 'd', title: LONG }, box('e'), box('f'), box('g'), box('h'), box('i', undefined, []), box('j')],
  arrows: [to('e', 'a'), to('f', 'b'), to('g', 'c'), to('h', 'd'), to('i', 'e'), to('j', 'i'), to('j', 'a'), to('j', 'b'), to('j', 'c'), to('j', 'd'), to('h', 'a')],
}
const RUSSIAN: Diagram = {
  boxes: [{ ...box('города', 1), about: 'Где стоит магазин.' }, { ...box('магазины', 2), about: 'По строке на каждый магазин сети, открытый или закрытый.' }, box('заказы', 3, ['номер_заказа'])],
  arrows: [to('магазины', 'города', 'город'), to('заказы', 'магазины', 'магазин'), to('заказы', 'города')],
}

async function show(page: Page, diagram: Diagram, zoom?: number) {
  const file = tinyLevels()
  const blocks = (file.project.steps[0] as { read: { blocks: object[] } }).read.blocks
  blocks.splice(0, blocks.length, { title: 'Who refers to whom', diagram })
  if (zoom) await page.addInitScript((z) => localStorage.setItem('stratalab.practiceZoom.v2', String(z)), zoom)
  await page.goto('/#project=file')
  await page.getByTestId('project-file-input').setInputFiles({ name: 'shop.project.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
  await page.getByTestId('project-steps').getByRole('link', { name: /The bike stand/ }).click()
  const figure = page.getByTestId('diagram')
  await figure.scrollIntoViewIfNeeded()
  await expect(figure.locator('path')).toHaveCount(diagram.arrows.filter((a) => a.from !== a.to).length)
  return figure
}

/** What is wrong with the picture as drawn: boxes on each other, a line in a box or outside the picture, text out of its box. */
const faults = (figure: Locator) =>
  figure.locator('.tp-dia').evaluate((dia) => {
    const boxes = [...dia.querySelectorAll<HTMLElement>('.tp-dia-box')].map((e) => ({ e, name: e.dataset.box, r: e.getBoundingClientRect() }))
    const frame = dia.getBoundingClientRect()
    const out: string[] = []
    // the page is zoomed: screen px for one px of the drawing (not getScreenCTM, which leaves the CSS zoom out in Firefox)
    const scale = frame.width / (dia as HTMLElement).offsetWidth
    const origin = dia.querySelector('svg')!.getBoundingClientRect()
    boxes.forEach((a, i) => {
      if (a.e.scrollWidth > a.e.clientWidth + 1) out.push(`${a.name}: text wider than the box`)
      for (const b of boxes.slice(i + 1))
        if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`${a.name} over ${b.name}`)
    })
    dia.querySelectorAll<SVGPathElement>('path').forEach((p, i) => {
      const length = p.getTotalLength()
      for (let at = 0; at <= length; at += 2) {
        const q = p.getPointAtLength(at)
        const s = { x: origin.left + q.x * scale, y: origin.top + q.y * scale }
        const hit = boxes.find((b) => s.x > b.r.left + 1.5 && s.x < b.r.right - 1.5 && s.y > b.r.top + 1.5 && s.y < b.r.bottom - 1.5)
        if (hit) return out.push(`line ${i} crosses ${hit.name}`)
        if (s.x < frame.left - 1 || s.x > frame.right + 1 || s.y < frame.top - 1 || s.y > frame.bottom + 1) return out.push(`line ${i} leaves the picture`)
      }
    })
    // the level stretches of arrows that end at different boxes never lie on one another (a few px apart still reads as two)
    const flat = [...dia.querySelectorAll('path')].flatMap((p) => {
      const d = p.getAttribute('d')!.split(' m ')[0].split(' ')
      let [x, y] = [Number(d[1]), Number(d[2])]
      const runs: { y: number; a: number; b: number }[] = []
      for (let i = 3; i < d.length; i += 2) {
        if (d[i] === 'V') y = Number(d[i + 1])
        else { runs.push({ y, a: Math.min(x, Number(d[i + 1])), b: Math.max(x, Number(d[i + 1])) }); x = Number(d[i + 1]) }
      }
      return runs.map((r) => ({ ...r, end: `${x},${y}` }))
    })
    if (dia.querySelector('.tp-dia-col + .tp-dia-col'))
      flat.forEach((r, i) => flat.slice(i + 1).forEach((s) => {
        if (r.end !== s.end && Math.abs(r.y - s.y) < 4 && Math.min(r.b, s.b) - Math.max(r.a, s.a) > 1) out.push(`two lines run together at y ${r.y}`)
      }))
    return out
  })
const share = (figure: Locator) =>
  figure.evaluate((f) => f.querySelector('.tp-dia')!.getBoundingClientRect().width / f.closest('.mk-card')!.getBoundingClientRect().width)
const sideways = (page: Page) => page.getByTestId('project-page').evaluate((e) => e.scrollWidth - e.clientWidth)
const lefts = (figure: Locator) => figure.locator('.tp-dia-box').evaluateAll((l) => new Set(l.map((e) => Math.round(e.getBoundingClientRect().left))).size)

async function check(page: Page, figure: Locator, layout: 'columns' | 'stack', name: string) {
  await expect(figure).toHaveAttribute('data-layout', layout)
  await expect.poll(() => faults(figure), name).toEqual([])
  expect(await sideways(page), `${name}: sideways`).toBeLessThanOrEqual(0)
  await figure.screenshot({ path: `${OUT}/wide-${name}.png` })
}

test('columns by level over the width of the card, one column on a phone, and back', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1920, height: 1000 })
  const figure = await show(page, SHOP)
  for (const width of [1920, 1366, 375, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    await check(page, figure, width > 640 ? 'columns' : 'stack', `shop-${width}`)
    if (width <= 640) continue
    expect(await share(figure), `${width}`).toBeGreaterThan(0.8)
    expect(await lefts(figure), `${width}`).toBe(3)
  }
  expect(errors).toEqual([])
})

test('a line past a column does not run into the head of another box', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 })
  const figure = await show(page, LEVEL)
  await check(page, figure, 'columns', 'level-1920')
  await page.setViewportSize({ width: 1366, height: 800 })
  await check(page, figure, 'columns', 'level-1366')
})

test('a ring of references and a table that refers to itself stay in one column', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 })
  const ring: Diagram = { boxes: [box('a'), box('b'), box('c')], arrows: [to('a', 'b'), to('b', 'c'), to('c', 'a')] }
  await check(page, await show(page, ring), 'stack', 'ring')
  const self: Diagram = { boxes: [box('staff'), box('teams')], arrows: [to('staff', 'staff'), to('staff', 'teams')] }
  await check(page, await show(page, self), 'stack', 'self')
  await check(page, await show(page, { boxes: [box('alone')], arrows: [to('alone', 'alone')] }), 'stack', 'alone')
})

test('ten boxes, a long name and a box with no rows', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 })
  const figure = await show(page, TEN)
  await check(page, figure, 'columns', 'ten-1920')
  await page.setViewportSize({ width: 1366, height: 800 })
  await check(page, figure, 'columns', 'ten-1366')
})

test('a chain too long for the card is one column', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 })
  const ids = [...'abcdefgh']
  await check(page, await show(page, { boxes: ids.map((i) => box(i)), arrows: ids.slice(1).map((i, n) => to(i, ids[n])) }), 'stack', 'chain')
})

test('a large "Aa" and Russian text', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 })
  await check(page, await show(page, RUSSIAN, 2.16), 'columns', 'ru-aa-1920')
  await expect(page.locator('[data-zoom]').first()).toHaveAttribute('data-zoom', '2.16')
  await page.setViewportSize({ width: 375, height: 800 })
  await check(page, page.getByTestId('diagram'), 'stack', 'ru-aa-375')
})
