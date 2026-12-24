// "EN / RU" on the project page, for a file that carries its translation: one choice, kept in this browser, English at first.
// Where the browser keeps nothing the choice lasts as long as the page. Only the texts of the project change.
import { create } from 'zustand'
import { langChoice, type ProjectLang } from '../../core/projectTranslation'

const KEY = 'stratalab.project-lang.v1'

function load(): ProjectLang {
  try {
    return langChoice(localStorage.getItem(KEY))
  } catch {
    return 'en'
  }
}

export const useProjectLang = create<{ lang: ProjectLang; choose: (lang: ProjectLang) => void }>((set) => ({
  lang: load(),
  choose: (lang) => {
    try {
      localStorage.setItem(KEY, lang)
    } catch {
      /* not kept */
    }
    set({ lang })
  },
}))
