import type { HomeSet } from './types'
import { BASICS } from './basics'
import { STARTER } from './starter'
import { JOINS } from './joins'
import { ADVANCED } from './advanced'

export const HOME_SETS: Record<string, HomeSet> = { [STARTER.id]: STARTER, [JOINS.id]: JOINS, [ADVANCED.id]: ADVANCED, [BASICS.id]: BASICS }
/** The sets a lecturer can pick, easiest first; the original 12-question set stays last. */
export const HOME_LADDER: HomeSet[] = Object.values(HOME_SETS).sort((a, b) => a.ladder.rank - b.ladder.rank)
export const DEFAULT_SET = STARTER.id
export const homeSet = (id: string | null | undefined): HomeSet | null => (id && Object.prototype.hasOwnProperty.call(HOME_SETS, id) ? HOME_SETS[id] : null)
export type { HomeSet, HomeQuestion } from './types'
