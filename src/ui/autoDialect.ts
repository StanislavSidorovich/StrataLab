// The tab Lab itself set to T-SQL (an opened script), for the one-time note beside the dialect switch (DialectBar.tsx).
// Closed, or the switch used, it never comes back.
import { create } from 'zustand'
import { hintSeen, markHintSeen } from '../core/onceHint'

export const useAutoTsql = create<{ tabId: string | null }>(() => ({ tabId: null }))

export function noteAutoTsql(tabId: string) {
  if (!hintSeen('auto-tsql')) useAutoTsql.setState({ tabId })
}

export function dismissAutoTsql() {
  markHintSeen('auto-tsql')
  useAutoTsql.setState({ tabId: null })
}
