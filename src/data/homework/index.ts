import type { HomeSet } from './types'
import { BASICS } from './basics'

export const HOME_SETS: Record<string, HomeSet> = { [BASICS.id]: BASICS }
export const homeSet = (id: string | null | undefined): HomeSet | null => (id && Object.prototype.hasOwnProperty.call(HOME_SETS, id) ? HOME_SETS[id] : null)
export type { HomeSet, HomeQuestion } from './types'
