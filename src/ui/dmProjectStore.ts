// What the Whole project chapter of the Data Mining page keeps in this browser: which tasks are solved (the practice engine's
// own progress record) and the code that solved them (for the notebook). Without localStorage it stays for the visit.
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { progressStore } from './PracticeBook'
import { readCodeBook, type DmCodeBook } from '../core/dmCode'
import { PROJECT_IDS } from '../core/dmProject'

export const useProjectProgress = progressStore('stratalab.dm-project.v1')

const CODE_KEY = 'stratalab.dm-project-code.v1'

function loadCode(): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(CODE_KEY) ?? '{}')
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string')) : {}
  } catch {
    return {}
  }
}

interface CodeState {
  code: Record<string, string>
  /** the code that passed a Check, by task id (the latest pass wins) */
  remember: (id: string, code: string) => void
}

export const useProjectCode = create<CodeState>((set, get) => ({
  code: loadCode(),
  remember: (id, code) => {
    const next = { ...get().code, [id]: code }
    set({ code: next })
    try {
      localStorage.setItem(CODE_KEY, JSON.stringify(next))
    } catch {
      /* the code stays for this visit */
    }
  },
}))

/** The code of the tasks the learner solved, by task id: what the notebook adds after the worked path. */
export function solvedCode(): Record<string, string> {
  const solved = new Set(useProjectProgress.getState().solved)
  return Object.fromEntries(Object.entries(useProjectCode.getState().code).filter(([id]) => solved.has(id)))
}

const FILES = import.meta.glob<{ default: unknown }>('../data/dmProject/*.json')

/** The stages of the project, null while the files load. */
export function useDmProject(): DmCodeBook | null {
  const [book, setBook] = useState<DmCodeBook | null>(null)
  useEffect(() => {
    let live = true
    void Promise.all(
      Object.entries(FILES)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(async ([path, load]) => ({ name: path.split('/').pop()!, chapters: (await load()).default })),
    ).then(
      (files) => {
        if (!live) return
        const read = readCodeBook(files, PROJECT_IDS)
        if (read.errors.length) console.warn(read.errors.join('\n'))
        setBook(read)
      },
      () => live && setBook({ sections: [], errors: [] }),
    )
    return () => {
      live = false
    }
  }, [])
  return book
}
