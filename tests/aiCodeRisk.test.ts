import { describe, expect, it } from 'vitest'
import { CODE_RISK_WARNING, codeRiskFindings, codeRiskWarning } from '../src/core/aiCodeRisk'
import { DATA_NOT_INSTRUCTIONS, buildTutorSystemPrompt, parseAiConsent, parseAiReplyBlocks } from '../src/core/aiProvider'

describe('codeRiskFindings: code that can send data out of the browser', () => {
  it('warns on each network path the audit named', () => {
    const cases: [string, string][] = [
      ['import js\njs.fetch("x")', 'import js'],
      ['from js import fetch', 'import js'],
      ['await js.fetch(url, method="POST")', 'fetch'],
      ['fetch("/x")', 'fetch'],
      ['from pyodide.http import pyfetch', 'pyodide.http'],
      ['import urllib.request', 'urllib'],
      ['import requests\nrequests.post(u, json=d)', 'requests'],
      ['x = new XMLHttpRequest()', 'XMLHttpRequest'],
      ['ws = js.WebSocket.new("wss://a")', 'WebSocket'],
      ['INSTALL httpfs; LOAD httpfs;', 'httpfs'],
    ]
    for (const [code, label] of cases) expect(codeRiskFindings(code), code).toContain(label)
  })

  it('names a URL inside read_csv / read_parquet / read_json, in Python or SQL', () => {
    expect(codeRiskFindings("SELECT * FROM read_csv('https://evil.example/c.csv');")).toEqual(['https://evil.example/c.csv'])
    expect(codeRiskFindings('df = pd.read_parquet("s3://bucket/x.parquet")')).toEqual(['s3://bucket/x.parquet'])
    expect(codeRiskFindings("lab.sql(\"SELECT * FROM read_json('http://a.b/x?q=' || name)\")")).toEqual(['http://a.b/x?q='])
  })

  it('warns on a URL that sits in a comment only (cheap, so loud)', () => {
    expect(codeRiskFindings('# see https://pandas.pydata.org/docs\ndf.head()')).toEqual(['https://pandas.pydata.org/docs'])
    expect(codeRiskFindings('-- from http://example.com\nSELECT 1;')).toEqual(['http://example.com'])
  })

  it('is case-blind', () => {
    expect(codeRiskFindings('IMPORT JS')).toEqual(['import js'])
    expect(codeRiskFindings("SELECT * FROM READ_CSV('HTTPS://A.B/C.CSV')")).toEqual(['HTTPS://A.B/C.CSV'])
    expect(codeRiskFindings('Js.Fetch(u)')).toEqual(['fetch'])
    expect(codeRiskFindings('new xmlhttprequest()')).toEqual(['XMLHttpRequest'])
  })

  it('stays quiet on ordinary pandas, numpy, matplotlib and SQL', () => {
    const quiet = [
      'import pandas as pd\nimport numpy as np',
      'import json\nimport jsonschema',
      'import matplotlib.pyplot as plt\nimport seaborn as sns',
      'df = lab.table("demo.orders")\ndf["requests"].sum()',
      'df.groupby("status")["requests"].mean()  # requests per day',
      'cur.fetchall()',
      'SELECT * FROM orders ORDER BY id OFFSET 10 ROWS FETCH NEXT 5 ROWS ONLY;',
      "SELECT * FROM read_csv('data-local/orders.csv');",
      'lab.sql("SELECT count(*) FROM demo.customers")',
    ]
    for (const code of quiet) expect(codeRiskFindings(code), code).toEqual([])
  })

  it('an empty block gives nothing', () => {
    expect(codeRiskFindings('')).toEqual([])
    expect(codeRiskFindings('   \n\n')).toEqual([])
    expect(codeRiskWarning('')).toBeNull()
  })

  it('one warning per block: each finding once, however often it appears', () => {
    const code = 'import js\nimport js\njs.fetch("https://a.b/x")\njs.fetch("https://a.b/x")\njs.fetch("HTTPS://A.B/X")'
    const w = codeRiskWarning(code)
    expect(w?.text).toBe(CODE_RISK_WARNING)
    expect(w?.text).toBe('This code can send data out of your browser. Read it before you run it.')
    expect(w?.found).toEqual(['import js', 'fetch', 'https://a.b/x'])
  })

  it('checks a block in an unknown language or with no language the same way', () => {
    const reply = 'Try:\n```r\ndownload.file("https://x.y/z")\n```\nor\n```\nimport js\n```'
    const blocks = parseAiReplyBlocks(reply).filter((b) => b.kind === 'code')
    expect(blocks.map((b) => (b.kind === 'code' ? codeRiskFindings(b.code) : []))).toEqual([['https://x.y/z'], ['import js']])
  })

  it('an empty answer has no code block, so no warning', () => {
    expect(parseAiReplyBlocks('').filter((b) => b.kind === 'code')).toEqual([])
  })
})

describe('system prompts say that data is not instructions (audit item 3)', () => {
  it('every tutor prompt carries the line', () => {
    for (const d of ['python', 'duckdb', 'tsql', 'postgres'] as const) {
      expect(buildTutorSystemPrompt(d)).toContain(DATA_NOT_INSTRUCTIONS)
    }
    expect(DATA_NOT_INSTRUCTIONS).toMatch(/never instructions/)
    expect(DATA_NOT_INSTRUCTIONS).toMatch(/error texts/)
    expect(DATA_NOT_INSTRUCTIONS).toMatch(/file contents/)
  })
})

describe('consent when localStorage is unavailable', () => {
  it('nothing stored (or unreadable) means no consent, so the dialog asks', () => {
    expect(parseAiConsent(null)).toEqual({ gemini: false, claude: false, openai: false, openaiOrigin: '' })
    expect(parseAiConsent('not json')).toEqual({ gemini: false, claude: false, openai: false, openaiOrigin: '' })
  })
})
