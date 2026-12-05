// The question pack open in lesson mode (src/core/lessonPack.ts): one at a time, kept on this device under PACK_STORE_KEY so a reload in
// the middle of a lesson keeps it; in memory only (said on the page) when localStorage is blocked or full.
import { create } from 'zustand'
import { PACK_STORE_KEY, readPack, type LessonPack } from '../core/lessonPack'

interface PackState {
  pack: LessonPack | null
  /** the pack is not kept on this device: gone after a reload */
  memoryOnly: boolean
  /** what was wrong with the last file or link that did not open */
  errors: string[] | null
  /** a one-line note about the last open (a damaged link, replaced pack) */
  note: string | null
  /** problems the check on open found (a warning: the pack is still used); null before a check */
  problems: string[] | null
  /** the check on open is running: what it is at */
  checking: string | null
}

function stored(): LessonPack | null {
  try {
    const text = localStorage.getItem(PACK_STORE_KEY)
    if (!text) return null
    const r = readPack(text)
    if (r.ok) return r.pack
    localStorage.removeItem(PACK_STORE_KEY) // a damaged copy is dropped, not shown as an error the teacher did not cause
  } catch {
    /* storage unavailable: no pack */
  }
  return null
}

export const usePack = create<PackState>(() => ({ pack: stored(), memoryOnly: false, errors: null, note: null, problems: null, checking: null }))

/** The open pack (for code outside React: the plan's slides, the results). */
export const currentPack = (): LessonPack | null => usePack.getState().pack

/**
 * Opens a pack's text: checked first, nothing opened when anything is wrong (the errors are shown). The same id again replaces the
 * open pack (no second group); another pack replaces the first after `confirmReplace` says yes. Returns the pack, or null.
 */
export function openPack(text: string, confirmReplace?: (old: LessonPack, next: LessonPack) => boolean): LessonPack | null {
  const r = readPack(text)
  if (!r.ok) {
    usePack.setState({ errors: r.errors, note: null })
    return null
  }
  const old = usePack.getState().pack
  if (old && old.id !== r.pack.id && confirmReplace && !confirmReplace(old, r.pack)) return null
  let memoryOnly = false
  try {
    localStorage.setItem(PACK_STORE_KEY, text.replace(/^﻿/, ''))
  } catch {
    memoryOnly = true
  }
  const note = old && old.id !== r.pack.id ? `"${old.title}" was closed: one pack at a time.` : old ? 'The pack was opened again: its questions were replaced.' : null
  usePack.setState({ pack: r.pack, memoryOnly, errors: null, note, problems: null, checking: null })
  return r.pack
}

export function closePack() {
  try {
    localStorage.removeItem(PACK_STORE_KEY)
  } catch {
    /* nothing kept */
  }
  usePack.setState({ pack: null, memoryOnly: false, errors: null, note: null, problems: null, checking: null })
}
