// Direct links to a guide: https://lab.quaera.app/#guide=course-script opens the workbench with that guide on top
// (the owner sends it to classmates with the course scripts). Only known guides open; any other `guide=` is
// dropped from the address without a word. The part is removed once read, so a reload does not reopen it.

export const GUIDES = ['course-script', 'tsql'] as const
export type GuideId = (typeof GUIDES)[number]

const PARAM = /^guide=/i

/** `#guide=course-script` (also next to other parts: `#ds=x&guide=course-script`) → "course-script"; unknown → null. */
export function guideFromHash(hash: string): GuideId | null {
  const m = /(?:^#|&)guide=([^&]*)/i.exec(hash)
  if (!m) return null
  let id: string
  try {
    id = decodeURIComponent(m[1]).trim().toLowerCase()
  } catch {
    return null
  }
  return (GUIDES as readonly string[]).includes(id) ? (id as GuideId) : null
}

/** Whether the address has a `guide=` part at all, known or not. */
export const hasGuidePart = (hash: string) => /(?:^#|&)guide=/i.test(hash)

/** The address fragment without its `guide=` part ("" when nothing is left). */
export function hashWithoutGuide(hash: string): string {
  const rest = hash.replace(/^#/, '').split('&').filter((p) => p && !PARAM.test(p))
  return rest.length ? '#' + rest.join('&') : ''
}

/** The link to share: always the live site, whatever copy of Lab shows it. */
export const guideUrl = (id: GuideId) => `https://lab.quaera.app/#guide=${id}`
