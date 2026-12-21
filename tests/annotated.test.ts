// Annotated code (src/core/annotated.ts): the format, the guard on every content file, the saved "Hide notes" choice.
import { describe, expect, it } from 'vitest'
import { annotate, codeLines, HIDE_NOTES_KEY, notesFit, notesOf, readHideNotes, splitComments, writeHideNotes } from '../src/core/annotated'
import { SECTIONS } from '../src/data/examPrep'
import { DEEP_THEORY } from '../src/data/deepTheory'

describe('annotate', () => {
  it('builds the code and one note per line, null where a line has none', () => {
    const a = annotate([['SELECT 1;', 'one'], ['GO'], ['PRINT 2;', null]])
    expect(a.code).toBe('SELECT 1;\nGO\nPRINT 2;')
    expect(a.notes).toEqual(['one', null, null])
    expect(a.notes.length).toBe(codeLines(a.code))
  })
  it('refuses a row with a newline in it, which would shift every later note', () => {
    expect(() => annotate([['a\nb', 'x']])).toThrow()
  })
})

describe('notesFit / notesOf', () => {
  it('fits only when the counts match and one note exists', () => {
    expect(notesFit('a\nb', ['x', null])).toBe(true)
    expect(notesFit('a\nb', ['x'])).toBe(false)
    expect(notesFit('a\nb', [null, null])).toBe(false)
    expect(notesFit('a', undefined)).toBe(true)
  })
  it('hands back no notes for a wrong array, so no note can sit under the wrong line', () => {
    expect(notesOf('a\nb', ['x'])).toBeNull()
    expect(notesOf('a\nb', ['x', 'y'])).toEqual(['x', 'y'])
    expect(notesOf('a', undefined)).toBeNull()
  })
})

describe('every content file keeps its notes in line', () => {
  it('the exam prep page: examples and syntax of every section', () => {
    for (const s of SECTIONS)
      for (const b of s.blocks) {
        if (b.kind === 'example' && b.notes) expect(notesFit(b.code, b.notes), `${s.id}: ${b.id}`).toBe(true)
        if (b.kind === 'note' && b.syntaxNotes) expect(b.syntax && notesFit(b.syntax, b.syntaxNotes), `${s.id}: ${b.topic}`).toBe(true)
      }
  })
  it('the Go deeper blocks have notes in sections 1, 2, 7 and 8 (the format is used, not only defined)', () => {
    const counts = (id: string) => DEEP_THEORY.find((s) => s.sectionId === id)!.steps.filter((x) => x.notes || x.example?.notes || x.quizzes?.some((q) => q.notes)).length
    expect(counts('select-null')).toBeGreaterThanOrEqual(1)
    expect(counts('joins')).toBeGreaterThanOrEqual(1)
    expect(counts('procedures')).toBeGreaterThanOrEqual(10)
    expect(counts('triggers-views')).toBeGreaterThanOrEqual(7)
  })
})

describe('the saved "Hide notes" choice', () => {
  const store = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
  }
  it('shows notes by default and remembers a hide', () => {
    const s = store()
    expect(readHideNotes(s)).toBe(false)
    writeHideNotes(true, s)
    expect(s.m.get(HIDE_NOTES_KEY)).toBe('1')
    expect(readHideNotes(s)).toBe(true)
    writeHideNotes(false, s)
    expect(readHideNotes(s)).toBe(false)
  })
  it('works without localStorage, and when it throws', () => {
    expect(readHideNotes(null)).toBe(false)
    expect(() => writeHideNotes(true, null)).not.toThrow()
    const bad = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') }, removeItem: () => { throw new Error('denied') } }
    expect(readHideNotes(bad)).toBe(false)
    expect(() => writeHideNotes(true, bad)).not.toThrow()
  })
})

describe('splitComments: the # comment of a line becomes its note', () => {
  it('splits at the first # outside quotes and trims the padding', () => {
    expect(splitComments("a = 1        # one\nb = '#333'  # a colour")).toEqual({ code: "a = 1\nb = '#333'", notes: ['one', 'a colour'] })
    expect(splitComments('s = "it\\"s # here"')).toEqual({ code: 's = "it\\"s # here"', notes: undefined })
  })
  it('keeps a line that is only a comment, and code without comments, as it is', () => {
    expect(splitComments('# setup\nx\n\ny  #')).toEqual({ code: '# setup\nx\n\ny', notes: undefined })
  })
})
