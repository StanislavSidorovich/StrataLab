// The starter DBMS bank is made from the exam practice page's pick-one tasks (scripts/starterBank.ts). When a task's options or
// `why` change, this fails until the bank is made again: `UPDATE_BANK=1 npx vitest run tests/starterBank.test.ts`.
import { readFileSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { starterBank } from '../scripts/starterBank'

const FILE = 'src/data/examBanks/dbms.bank.json'

it('the tables of the reference are named bare (the schema is dbo)', () => {
  expect(starterBank().reference?.text).not.toMatch(/\bexam\./)
  expect(starterBank().reference?.text).toMatch(/^shelves \(/)
})

it('src/data/examBanks/dbms.bank.json equals the bank made from the practice tasks', () => {
  const made = starterBank()
  if (process.env.UPDATE_BANK) writeFileSync(FILE, JSON.stringify(made, null, 2) + '\n')
  const text = readFileSync(FILE, 'utf8')
  expect(JSON.parse(text), 'the starter bank is out of date: run UPDATE_BANK=1 npx vitest run tests/starterBank.test.ts').toEqual(made)
})
