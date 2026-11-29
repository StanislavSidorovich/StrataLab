import { describe, expect, it } from 'vitest'
import { insertChip } from '../src/core/homeChips'

describe('insertChip: where a tapped word goes', () => {
  it('into an empty box, with a space after', () => {
    expect(insertChip('', null, 'SELECT')).toEqual({ text: 'SELECT ', caret: 7 })
  })
  it('at the end after a word: one space before, one after', () => {
    expect(insertChip('SELECT *', null, 'FROM')).toEqual({ text: 'SELECT * FROM ', caret: 14 })
  })
  it('no second space when the text already ends in white space', () => {
    expect(insertChip('SELECT ', { a: 7, b: 7 }, 'name')).toEqual({ text: 'SELECT name ', caret: 12 })
    expect(insertChip('SELECT\n', { a: 7, b: 7 }, 'name').text).toBe('SELECT\nname ')
  })
  it('in the middle of the text, at the caret; no extra space before existing white space', () => {
    expect(insertChip('SELECT FROM t', { a: 7, b: 7 }, 'name')).toEqual({ text: 'SELECT name FROM t', caret: 12 })
    expect(insertChip('a  b', { a: 1, b: 1 }, 'X').text).toBe('a X  b')
  })
  it('a selection is replaced', () => {
    expect(insertChip('SELECT x FROM t', { a: 7, b: 8 }, 'name').text).toBe('SELECT name FROM t')
  })
  it('an opening bracket keeps the next word close; a closing bracket and a comma stick to the word before', () => {
    expect(insertChip('SELECT ', { a: 7, b: 7 }, 'COUNT(')).toEqual({ text: 'SELECT COUNT(', caret: 13 })
    expect(insertChip('COUNT(', { a: 6, b: 6 }, '*').text).toBe('COUNT(* ')
    expect(insertChip('COUNT(*', { a: 7, b: 7 }, ')').text).toBe('COUNT(*) ')
    expect(insertChip('SELECT a', { a: 8, b: 8 }, ',').text).toBe('SELECT a, ')
    expect(insertChip('SELECT a ', { a: 9, b: 9 }, ',')).toEqual({ text: 'SELECT a, ', caret: 10 }) // the space the word chip added is taken back
    expect(insertChip('COUNT(* ', { a: 8, b: 8 }, ')').text).toBe('COUNT(*) ')
  })
  it('a quote takes no space on either side, so text typed after it goes inside', () => {
    expect(insertChip("WHERE city = ", { a: 13, b: 13 }, "'")).toEqual({ text: "WHERE city = '", caret: 14 })
    expect(insertChip("WHERE city = 'Lisbon", { a: 20, b: 20 }, "'").text).toBe("WHERE city = 'Lisbon'")
    expect(insertChip("WHERE city = 'Lisbon'", { a: 21, b: 21 }, 'AND').text).toBe("WHERE city = 'Lisbon' AND ")
  })
  it('two taps in a row (the caret moves on) give two words, not one on top of the other', () => {
    const one = insertChip('', null, 'SELECT')
    const two = insertChip(one.text, { a: one.caret, b: one.caret }, 'SELECT')
    expect(two.text).toBe('SELECT SELECT ')
  })
  it('a caret that is no longer inside the text (it was shortened) is pulled back; a negative one goes to the start', () => {
    expect(insertChip('ab', { a: 50, b: 60 }, 'X').text).toBe('ab X ')
    expect(insertChip('ab', { a: -3, b: -1 }, 'X').text).toBe('X ab')
  })
})
