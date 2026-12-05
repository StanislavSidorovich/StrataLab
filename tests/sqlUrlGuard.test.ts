import { describe, expect, it } from 'vitest'
import { outsideUrls, sqlUrlRefusal } from '../src/core/sqlUrlGuard'

const SITE = 'https://lab.quaera.app'

describe('lab.sql URL guard', () => {
  it('lets a statement with no URL through', () => {
    expect(sqlUrlRefusal('SELECT * FROM main.orders WHERE note = \'a/b\'', SITE)).toBeNull()
    expect(sqlUrlRefusal('', SITE)).toBeNull()
  })

  it('refuses a URL outside the site, in code, a string or a comment', () => {
    expect(outsideUrls("SELECT * FROM read_csv('https://example.com/a.csv?d=x')", SITE)).toEqual(['https://example.com/a.csv?d=x'])
    expect(outsideUrls('SELECT 1 -- see https://example.com/d', SITE)).toEqual(['https://example.com/d'])
    expect(outsideUrls('SELECT 1 /* http://example.com */', SITE)).toEqual(['http://example.com'])
  })

  it('reads the scheme and host in any case', () => {
    expect(outsideUrls("SELECT * FROM read_csv('HTTPS://EXAMPLE.COM/b.csv')", SITE)).toEqual(['HTTPS://EXAMPLE.COM/b.csv'])
    expect(outsideUrls("SELECT * FROM read_parquet('HTTPS://LAB.QUAERA.APP/datasets/northwind/Orders.parquet')", SITE)).toEqual([])
  })

  it('refuses the other file systems DuckDB knows', () => {
    for (const u of ['s3://bucket/x.parquet', 'hf://datasets/a/b.csv', 'gcs://b/x', 'az://c/x', 'abfss://c@a/x', 'r2://b/x'])
      expect(outsideUrls(`SELECT * FROM '${u}'`, SITE), u).toEqual([u])
  })

  it('refuses a protocol-relative //host', () => {
    expect(outsideUrls("SELECT * FROM read_csv('//example.com/a.csv')", SITE)).toEqual(['//example.com/a.csv'])
    expect(outsideUrls("SELECT * FROM read_csv('//lab.quaera.app/datasets/x.csv')", SITE)).toEqual([])
  })

  it('keeps this site, refuses a look-alike', () => {
    expect(outsideUrls("SELECT * FROM 'https://lab.quaera.app/datasets/sakila/actor.parquet'", SITE)).toEqual([])
    expect(outsideUrls("SELECT * FROM 'https://lab.quaera.app.evil.com/x.csv'", SITE)).toEqual(['https://lab.quaera.app.evil.com/x.csv'])
    expect(outsideUrls("SELECT * FROM 'https://lab.quaera.app@evil.com/x.csv'", SITE)).toEqual(['https://lab.quaera.app@evil.com/x.csv'])
    expect(outsideUrls("SELECT * FROM 'http://lab.quaera.app/x.csv'", SITE)).toEqual(['http://lab.quaera.app/x.csv'])
    expect(outsideUrls("SELECT * FROM 'http://127.0.0.1:4817/datasets/x.parquet'", 'http://127.0.0.1:4817')).toEqual([])
  })

  it('says what was refused and what to do instead', () => {
    const msg = sqlUrlRefusal("SELECT * FROM read_csv('https://example.com/a.csv'), read_csv('s3://b/x')", SITE)!
    expect(msg).toContain('https://example.com/a.csv and 1 more')
    expect(msg).toContain("Open file")
    expect(msg).toContain('outside Lab')
  })

  it('shortens a long URL and handles a long statement', () => {
    const long = `https://example.com/${'a'.repeat(500)}`
    expect(sqlUrlRefusal(`SELECT '${long}'`, SITE)!).toContain('…')
    const big = `SELECT ${Array.from({ length: 20000 }, (_, i) => `c${i}`).join(', ')} FROM t`
    const t0 = performance.now()
    expect(sqlUrlRefusal(big, SITE)).toBeNull()
    expect(sqlUrlRefusal(`${big} -- https://example.com/x`, SITE)).not.toBeNull()
    expect(performance.now() - t0).toBeLessThan(500)
  })
})
