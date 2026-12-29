// Which tabs of "Theory in short" have been on screen, kept in this browser (in memory when it does not let the page save).
import { SHORT_KEY } from '../core/dmShort'
import { seenStore } from './seenStore'

export const { see: seeTab, useSeen: useShortSeen } = seenStore(SHORT_KEY)
