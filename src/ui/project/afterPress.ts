// What is shown when a field is left must not move the button being pressed: the field loses the focus as the pointer goes down,
// and a line added then would take the button from under it, so the press would be lost.
let down = false
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => (down = true), true)
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => (down = false), true)
}

/** Runs `change` at once, or, while a pointer is down, after the click it makes. */
export function afterPress(change: () => void): void {
  if (!down) return change()
  const then = () => {
    window.removeEventListener('pointerup', then)
    window.removeEventListener('pointercancel', then)
    setTimeout(change)
  }
  window.addEventListener('pointerup', then)
  window.addEventListener('pointercancel', then)
}
