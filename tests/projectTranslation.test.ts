import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { PROJECT_FORMAT, readProjectFile } from '../src/core/projectFile'
import { fingerprint, langChoice, langOf, translateBundle, type Translation } from '../src/core/projectTranslation'
import { tinyLevels } from './helpers/tinyLevels'
import { tinyBilingual } from './helpers/tinyBilingual'

const read = (file: unknown) => {
  const r = readProjectFile(JSON.stringify(file))
  if (!r.ok) throw new Error(r.errors.join('\n'))
  return r.bundle
}

describe('fingerprint', () => {
  it('is the start of the SHA-256 the translation script writes', () => {
    const real = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 10)
    for (const s of ['', 'a', 'Привет, `код`', 'я'.repeat(27), 'я'.repeat(28), 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'ё'.repeat(5000), 'emoji 🚲']) expect(fingerprint(s), s.slice(0, 20)).toBe(real(s))
  })
})

describe('translateBundle', () => {
  const file = tinyBilingual()
  const bundle = read(file)
  const english = () => translateBundle(bundle, bundle.translation!)

  it('puts the English texts in by path: an entry is named by its id, else by its number', () => {
    const { project, lessons } = english()
    expect(project.intro).toBe('A bike stand in two steps.')
    expect(project.steps[1].cases[0].what).toBe('two good rows')
    expect(lessons['loan-1']!.defence![0]).toEqual({ question: 'Why `INSTEAD OF`?', answer: 'Only the good rows are written.', short: 'The trigger writes the good rows itself.' })
    expect(project.steps[0].read!.quiz[0].options[1].why).toBe('No.')
  })

  it('leaves the bundle it was given as it was', () => {
    const before = JSON.stringify(bundle)
    english()
    expect(JSON.stringify(bundle)).toBe(before)
  })

  it('keeps everything that is not a Russian text: code, ids, right answers', () => {
    const { project, lessons } = english()
    expect(project.steps[1].solution).toEqual(bundle.project.steps[1].solution)
    expect(lessons['loan-1']!.gaps!.map((g) => [g.line, g.text])).toEqual(bundle.lessons['loan-1']!.gaps!.map((g) => [g.line, g.text]))
    expect(project.steps[0].read!.quiz[0].options.map((o) => o.right)).toEqual([true, false])
  })

  const changed = (change: (t: Translation) => void) => {
    const t: Translation = structuredClone(bundle.translation!)
    change(t)
    return translateBundle(bundle, t).project.intro
  }

  it('shows the Russian text without a key, or without its fingerprint', () => {
    expect(changed((t) => delete t.text['project.intro'])).toBe(bundle.project.intro)
    expect(changed((t) => delete t.source['project.intro'])).toBe(bundle.project.intro)
    expect(changed((t) => (t.text['project.intro'] = ''))).toBe(bundle.project.intro)
  })

  it('shows the Russian text when it changed since it was translated', () => {
    expect(changed((t) => (t.source['project.intro'] = fingerprint('Прежний текст')))).toBe(bundle.project.intro)
  })

  it('does nothing with a key that has no place, and never replaces a text without Russian letters', () => {
    const t = structuredClone(bundle.translation!)
    t.text['project.steps.gone.title'] = 'Nowhere'
    t.text['project.database'] = 'other'
    t.source['project.database'] = fingerprint(bundle.project.database)
    const out = translateBundle(bundle, t)
    expect(out.project.database).toBe(bundle.project.database)
    expect(JSON.stringify(out)).not.toContain('Nowhere')
  })
})

describe('a project file and its translation', () => {
  it('is read without one, as before', () => {
    const bundle = read(tinyLevels())
    expect(bundle.translation).toBeUndefined()
    expect('translation' in bundle).toBe(false)
  })

  it('says what is wrong with a translation of another shape', () => {
    const r = readProjectFile(JSON.stringify({ ...tinyLevels(), format: PROJECT_FORMAT, translation: { lang: 'de', text: { a: 1 } } }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors).toEqual(['translation.lang should be "en".', 'translation.text should be an object of texts, one per key.', 'translation.source should be an object of texts, one per key.'])
  })

  it('asks a short answer to be a text', () => {
    const file = tinyBilingual()
    ;Object.assign(file.lessons['loan-1'].defence![0], { short: '' })
    const r = readProjectFile(JSON.stringify(file))
    expect(r.ok).toBe(false)
  })
})

describe('the language', () => {
  it('is English unless Russian was chosen', () => {
    expect([null, '', 'en', 'de', 'ru'].map(langChoice)).toEqual(['en', 'en', 'en', 'en', 'ru'])
  })
  it('is marked only on a Russian text', () => {
    expect(langOf('Правило `INSERT`')).toBe('ru')
    expect(langOf('The rule')).toBeUndefined()
  })
})
