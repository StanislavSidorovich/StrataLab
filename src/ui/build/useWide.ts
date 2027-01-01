// True on a laptop-sized window (1100 px and up): the Clean step puts its task into the left column there; below, above the grid.
import { useEffect, useState } from 'react'

export const WIDE_QUERY = '(min-width: 1100px)'

/** From this width the Model step draws its tables in one row and fits the height of the window (fitModel.css). */
export const ONE_ROW_QUERY = '(min-width: 1300px)'

export function useWide(): boolean {
  return useMedia(WIDE_QUERY)
}

export function useMedia(query: string): boolean {
  const get = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : true)
  const [wide, setWide] = useState(get)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const m = window.matchMedia(query)
    const on = () => setWide(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return wide
}
