// "Code: Light / Dark" on the project page: one choice for every code block and the editor, kept in this browser. Where the
// browser keeps nothing the choice lasts as long as the page.
import { create } from 'zustand'
import { codeChoice, type CodeTheme } from '../../core/codeTheme'
import { useLab } from '../store'

const KEY = 'stratalab.project-code.v1'

function load(): CodeTheme | null {
  try {
    return codeChoice(localStorage.getItem(KEY))
  } catch {
    return null
  }
}

const usePick = create<{ pick: CodeTheme | null; choose: (pick: CodeTheme) => void }>((set) => ({
  pick: load(),
  choose: (pick) => {
    try {
      localStorage.setItem(KEY, pick)
    } catch {
      /* not kept */
    }
    set({ pick })
  },
}))

export function useCodeTheme() {
  const app = useLab((s) => s.theme)
  const pick = usePick((s) => s.pick)
  const theme = pick ?? app
  const choose = usePick((s) => s.choose)
  return { theme, toggle: () => choose(theme === 'dark' ? 'light' : 'dark') }
}
