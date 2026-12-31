// Progress of "Build the pipeline" (src/core/biPipeline.ts) under one localStorage key; without storage it lasts until the
// page closes.
import { useSyncExternalStore } from 'react'
import { parseProgress, PIPELINE_KEY, type PipelineProgress } from '../core/biPipeline'

const read = (): PipelineProgress | null => {
  try {
    return parseProgress(localStorage.getItem(PIPELINE_KEY))
  } catch {
    return null
  }
}

let value = read() ?? parseProgress(null)
const listeners = new Set<() => void>()

export function updatePipeline(change: (p: PipelineProgress) => PipelineProgress) {
  // read again first: another tab may have moved on
  value = change(read() ?? value)
  try {
    localStorage.setItem(PIPELINE_KEY, JSON.stringify(value))
  } catch {
    /* no storage */
  }
  listeners.forEach((l) => l())
}

export const usePipeline = (): PipelineProgress =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => value,
    () => value,
  )
