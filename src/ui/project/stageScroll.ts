// Moving between the stages of a step: a press on the map glides there, and the map follows a page scrolled by hand. The page is
// never moved on its own.
import { useEffect, type RefObject } from 'react'

/** The start of a stage under what stays at the top (its scroll-margin-top); at once for "reduce motion". */
export const scrollToStage = (el: HTMLElement, block: ScrollLogicalPosition = 'start') =>
  el.scrollIntoView({ block, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })

const SCROLL_KEYS = ['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' ']

export function useStageScroll(grid: RefObject<HTMLElement | null>, setStage: (n: number) => void) {
  useEffect(() => {
    const page = grid.current?.closest<HTMLElement>('.tp-root')
    if (!page) return
    let handled = 0
    const hand = () => { handled = Date.now() }
    // the scroll bar of the page is a hand; a press on anything in it (Check, a fold) is not, and ends what a wheel began
    const press = (e: Event) => { handled = e.target === page ? Date.now() : 0 }
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && e.target.closest('input, textarea, select, button, [contenteditable="true"]')
      handled = !typing && !e.ctrlKey && !e.metaKey && SCROLL_KEYS.includes(e.key) ? Date.now() : 0
    }
    /** the stage one is reading: the last one that has reached the upper third of the window */
    const scroll = () => {
      // a page moved by the code (a result of Check, a press on the map) is not a hand
      if (Date.now() - handled > 1000) return
      handled = Date.now() // a touchpad or a thrown page keeps scrolling after the last event of the hand
      const all = [...page.querySelectorAll<HTMLElement>('[data-fold], .tp-codecard, [data-testid="project-stage6"], [data-testid="project-file"]')]
      const end = page.scrollTop + page.clientHeight >= page.scrollHeight - 2
      const line = page.getBoundingClientRect().top + page.clientHeight * (end ? 0.9 : 0.35)
      const at = all.filter((el) => el.getBoundingClientRect().top <= line).pop() ?? all[0]
      if (at) setStage(Number(at.dataset.stage))
    }
    page.addEventListener('wheel', hand, { passive: true })
    page.addEventListener('touchmove', hand, { passive: true })
    page.addEventListener('pointerdown', press)
    page.addEventListener('keydown', key)
    page.addEventListener('scroll', scroll, { passive: true })
    return () => {
      page.removeEventListener('wheel', hand)
      page.removeEventListener('touchmove', hand)
      page.removeEventListener('pointerdown', press)
      page.removeEventListener('keydown', key)
      page.removeEventListener('scroll', scroll)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
