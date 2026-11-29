import { describe, expect, it } from 'vitest'
import { hashWithoutHome, homeFromHash, homeHashFor, homeNewHash, homeUrl, isHomeHash } from '../src/core/homeLink'

const KEY = '0b9d3c2e-5a4f-4f6e-9a77-2f1d8c3b4a55'

describe('homework addresses', () => {
  it('reads a new-test address', () => {
    expect(homeFromHash('#home=new&set=basics')).toEqual({ kind: 'new', set: 'basics' })
    expect(homeFromHash('#HOME=NEW')).toEqual({ kind: 'new', set: null })
  })
  it('reads a student address and a lecturer address, code in any case', () => {
    expect(homeFromHash('#home=K7M2P')).toEqual({ kind: 'test', code: 'K7M2P', key: null })
    expect(homeFromHash('#home=k7m2p')).toEqual({ kind: 'test', code: 'K7M2P', key: null })
    expect(homeFromHash(`#home=K7M2P&key=${KEY}`)).toEqual({ kind: 'test', code: 'K7M2P', key: KEY })
    expect(homeFromHash(`#key=${KEY}&home=K7M2P`)).toEqual({ kind: 'test', code: 'K7M2P', key: KEY })
  })
  it('calls a damaged code or key bad instead of guessing', () => {
    for (const h of ['#home=', '#home=K7M2', '#home=K7M2PX', '#home=K7M0P', '#home=%E0%A4%A', `#home=K7M2P&key=nope`, '#home=K7M2P&key='])
      expect(homeFromHash(h)?.kind, h).toBe('bad')
  })
  it('is null for other addresses', () => {
    for (const h of ['', '#', '#vote=K7M2P', '#lesson=sql', '#homework=1', '#practice=sql']) expect(homeFromHash(h), h).toBeNull()
    expect(isHomeHash('#vote=K7M2P')).toBe(false)
  })
  it('builds addresses and strips them', () => {
    expect(homeHashFor('K7M2P')).toBe('#home=K7M2P')
    expect(homeHashFor('K7M2P', KEY)).toBe(`#home=K7M2P&key=${KEY}`)
    expect(homeNewHash()).toBe('#home=new&set=starter')
    expect(homeUrl('https://lab.quaera.app/', 'K7M2P')).toBe('https://lab.quaera.app/#home=K7M2P')
    expect(hashWithoutHome('#home=new&set=basics&x=1')).toBe('#x=1')
    expect(hashWithoutHome('#home=K7M2P')).toBe('')
  })
})
