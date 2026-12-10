import { describe, expect, it } from 'vitest'
import { looksLikeTsql } from '../src/core/sqlDetect'

describe('looksLikeTsql', () => {
  it.each([
    ['GO on its own line', 'create table t (a int)\ngo\nselect * from t'],
    ['GO with CRLF, a count and a semicolon', 'select 1\r\nGO 3\r\nselect 2\r\n  Go;\r\n'],
    ['[dbo].', 'SELECT * FROM [dbo].[Artists]'],
    ['IDENTITY(1,1)', 'CREATE TABLE t (id INT IDENTITY (1, 1) PRIMARY KEY)'],
    ['int identity', 'CREATE TABLE t (id int identity primary key)'],
    ['SET IDENTITY_INSERT', 'SET IDENTITY_INSERT t ON'],
    ['nvarchar', 'CREATE TABLE t (name NVARCHAR(50))'],
  ])('%s is SQL Server', (_, sql) => expect(looksLikeTsql(sql)).toBe(true))

  it.each([
    ['an empty file', ''],
    ['plain DuckDB', "CREATE TABLE t AS SELECT * FROM read_csv('a.csv');\nSELECT * FROM t LIMIT 5;"],
    ['PostgreSQL identity', 'CREATE TABLE t (id int GENERATED ALWAYS AS IDENTITY (START WITH 1, INCREMENT BY 1))'],
    ['marks in comments only', '-- go\n/* nvarchar\nGO\n[dbo].x */\nSELECT 1'],
    ['marks in quoted text only', "SELECT 'nvarchar', '[dbo].x', 'a\ngo\nb'"],
    ['go inside a line', 'SELECT go FROM moves WHERE go = 1'],
    ['TOP and square brackets alone', 'SELECT TOP 5 [name] FROM t'],
  ])('%s is not', (_, sql) => expect(looksLikeTsql(sql)).toBe(false))
})
