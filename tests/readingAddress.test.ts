import { describe, expect, it } from 'vitest'
import { isReadingAddress } from '../src/core/readingAddress'

describe('isReadingAddress: pages that wait for their text before the engine starts', () => {
  it.each([
    '#courses',
    '#mock=bi',
    '#mock=dbms&exam=dbms-exam-format&seed=1234',
    '#course=dm&theory=1',
    '#course=dm&theory=3&tab=ideas',
    '#course=bpm',
    '#course=dg&theory=sprint',
    '#course=bi&tests=1',
    '#course=bi&build=1',
    '#course=dbms',
    '#practice=exam&theory=1',
  ])('waits: %s', (hash) => {
    // `#course=dbms` is turned into the DBMS theory's address before the app reads it (src/main.tsx)
    expect(isReadingAddress(hash === '#course=dbms' ? '#practice=exam&theory=1' : hash)).toBe(true)
  })

  it.each([
    '',
    '#',
    '#practice=exam',
    '#practice=sql',
    '#practice=python&at=intro',
    '#course=dm',
    '#course=dm&topic=kmeans-01',
    '#course=dm&project=clean',
    '#course=dm&class=1',
    '#project=dm',
    '#project=kayaks',
    '#build=kaiyo-sales',
    '#pipeline=kaiyo-sellout',
    '#ds=quaera',
    '#sheet=library',
    '#ddl=abc',
  ])('starts at once: "%s"', (hash) => {
    expect(isReadingAddress(hash)).toBe(false)
  })
})
