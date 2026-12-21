// The pictures of the study cards (`figure` of a DmCard): each file exists, is drawn by scripts/dm-figures.py, is the card's own
// (never a question's picture, which would show that question's answer), and its words agree with its colours.
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkFigureColours, type ColourDeclaration } from '../src/core/figureColours'
import { DM_CARDS } from '../src/data/dmCards'

const DECL = (JSON.parse(readFileSync('scripts/dm-figures-colours.json', 'utf8')) as { figures: ColourDeclaration }).figures
const SCRIPT = readFileSync('scripts/dm-figures.py', 'utf8')
const BANK = readFileSync('src/data/examBanks/dm-figures.bank.json', 'utf8')
const WITH = DM_CARDS.filter((c) => c.figure)

describe('study card figures', () => {
  it('about twenty cards have one', () => {
    expect(WITH.length).toBeGreaterThanOrEqual(20)
  })

  it('each file exists, has a drawing function and no bank question shows it', () => {
    for (const { id, figure } of WITH) {
      const name = /^figures\/dm\/(card-[a-z-]+)\.svg$/.exec(figure!.src)?.[1]
      expect(name, `${id}: ${figure!.src}`).toBeTruthy()
      expect(existsSync(`public/${figure!.src}`), `${id}: ${figure!.src}`).toBe(true)
      expect(SCRIPT, id).toContain(`def fig_${name!.replace(/-/g, '_')}(`)
      expect(BANK).not.toContain(figure!.src)
      expect(figure!.caption.trim(), id).not.toBe('')
      expect(figure!.see.trim(), id).not.toBe('')
    }
  })

  it('captions and "Notice" lines pair colours with the right meaning', () => {
    for (const { id, figure } of WITH) {
      const q = { id, kind: 'mcq', figure: { src: figure!.src, caption: figure!.caption }, why: figure!.see }
      expect(checkFigureColours(q, DECL), id).toEqual([])
    }
  })
})
