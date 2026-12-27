// The open project, given to every part of its page.
import { createContext, useContext } from 'react'
import type { ProjectBundle } from '../../core/projectFile'
import type { ProjectStep } from '../../data/triggerProject/types'
import type { ProjectStore } from './projectStore'

/** River Kayaks, or the user's file. */
export interface Open extends ProjectBundle {
  /** where the progress is kept */
  key: string
  /** its id in the address */
  route: string
  steps: ProjectStep[]
  useProject: ProjectStore
  /** per step the questions of the defence as the file has them: what the answers are kept by, in either language */
  defenceKeys: Partial<Record<string, string[]>>
  /** the file carries a translation: the header offers EN / RU */
  bilingual: boolean
}

export const Ctx = createContext<Open | null>(null)
export const useOpen = () => useContext(Ctx)!
